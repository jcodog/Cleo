import type { EventPayload } from "@workspace/shared/twitchEventSub"
import { redisAdmission } from "./redisAdmission"
import { parseCommand } from "./parseCommand"

export type Track = {
  title: string
  artist: string
  url: string
}

export type MusicPlayer = {
  request(query: string): Promise<Track | null>
  queue(): Promise<readonly (Track | null)[]>
  current(): Promise<Track | null>
  skip(): Promise<boolean>
}

type Options = {
  redisUrl?: string
  signal?: AbortSignal
  broadcasterId?: string
  botId: string
  getPlayer: (onRateLimit: (delayMs: number) => void) => Promise<MusicPlayer>
}

const maxQueryLength = 180

function canSkip(event: EventPayload<"chatMessage">) {
  return (
    event.chatter_user_id === event.broadcaster_user_id ||
    event.badges?.some((badge) => badge.set_id === "moderator")
  )
}

const segments = new Intl.Segmenter()

function shorten(text: string, limit: number) {
  if (text.length <= limit) return text
  let result = ""
  for (const { segment } of segments.segment(text)) {
    if (result.length + segment.length >= limit) break
    result += segment
  }
  return result + "…"
}

function describe(prefix: string, tracks: readonly (Track | null)[]) {
  const separator = " | "
  const budget = Math.min(
    120,
    Math.floor(
      (240 - prefix.length - separator.length * (tracks.length - 1)) /
        tracks.length
    )
  )
  return (
    prefix +
    tracks
      .map((track) => {
        if (!track) return "Unavailable item"
        const available = budget - " by ".length
        const artist = shorten(
          track.artist,
          Math.max(Math.floor(available / 2), available - track.title.length)
        )
        return shorten(track.title, available - artist.length) + " by " + artist
      })
      .join(separator)
  )
}

export async function handleCommand(
  event: EventPayload<"chatMessage">,
  {
    broadcasterId,
    botId,
    getPlayer,
  }: Omit<Options, "getPlayer"> & { getPlayer: () => Promise<MusicPlayer> }
): Promise<string | null> {
  if (
    !broadcasterId ||
    event.broadcaster_user_id !== broadcasterId ||
    event.chatter_user_id === botId
  )
    return null

  const command = parseCommand(event.message.text)
  if (!command) return null

  try {
    switch (command.type) {
      case "request": {
        if (command.query.length > maxQueryLength) {
          return "That request is a little too long."
        }
        const player = await getPlayer()
        const track = await player.request(command.query)
        return track
          ? describe("Queued: ", [track])
          : "I couldn't find that song."
      }
      case "queue": {
        const tracks = await (await getPlayer()).queue()
        return tracks.length
          ? describe("Up next: ", tracks.slice(0, 3))
          : "The queue is empty. Any requests?"
      }
      case "current": {
        const track = await (await getPlayer()).current()
        return track
          ? describe("Now playing: ", [track])
          : "Nothing is playing right now."
      }
      case "skip": {
        if (!canSkip(event)) return "Nice try. Mods and the streamer only. 😉"
        return (await (await getPlayer()).skip())
          ? "Next song coming up!"
          : "There's nothing to skip."
      }
      case "help":
        return "Try 'Cleo play <song>', 'Cleo what's next?', 'Cleo what's playing?' or 'Cleo skip' (mods and the streamer only)."
    }
  } catch {
    return "Music controls are unavailable right now."
  }
}

export function createMusicCommandHandler(options: Options) {
  const shared =
    options.redisUrl && options.broadcasterId
      ? redisAdmission(options.redisUrl, options.broadcasterId, options.signal)
      : undefined
  let pauseMs = 0
  const seen = new Map<string, number>()
  const cooldowns = new Map<string, number>()
  let busy = false
  let nextCommandAt = 0

  const getPlayer = () =>
    options.getPlayer((delayMs) => {
      pauseMs = Math.max(pauseMs, delayMs)
      nextCommandAt = Math.max(nextCommandAt, performance.now() + delayMs)
    })

  return async (
    event: EventPayload<"chatMessage">,
    now = performance.now(),
    current?: () => boolean
  ): Promise<string | null> => {
    if (
      !options.broadcasterId ||
      event.broadcaster_user_id !== options.broadcasterId ||
      event.chatter_user_id === options.botId
    )
      return null

    const command = parseCommand(event.message.text)
    if (!command || (command.type === "skip" && !canSkip(event))) return null
    if (busy || now < nextCommandAt) return null

    busy = true
    try {
      if (shared) {
        const requester =
          command.type === "request" ? event.chatter_user_id : undefined
        if (
          options.signal?.aborted ||
          !(await shared.admit(
            event.message_id,
            requester,
            command.type === "request" && command.query.length <= maxQueryLength
          )) ||
          (current && !current())
        )
          return null
      } else {
        for (const [id, expires] of seen) {
          if (expires <= now) seen.delete(id)
        }
        if (seen.has(event.message_id)) return null

        if (command.type === "request") {
          for (const [id, expires] of cooldowns) {
            if (expires <= now) cooldowns.delete(id)
          }
          if (cooldowns.has(event.chatter_user_id)) return null
          if (command.query.length <= maxQueryLength)
            cooldowns.set(event.chatter_user_id, now + 60_000)
        }

        seen.set(event.message_id, now + 120_000)
      }
      nextCommandAt = now + 2_000
      pauseMs = 0
      const reply = await handleCommand(event, { ...options, getPlayer })
      if (shared && pauseMs) await shared.pause(pauseMs)
      return reply
    } catch {
      // An ambiguous admission may already have committed. Never replay it.
      return null
    } finally {
      busy = false
    }
  }
}
