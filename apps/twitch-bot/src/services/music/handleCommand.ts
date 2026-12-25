import type { EventPayload } from "@workspace/shared/twitchEventSub"
import { parseCommand } from "./parseCommand"

export type Track = {
  title: string
  artist: string
}

export type MusicPlayer = {
  request(quest: string): Promise<Track | null>
  queue(): Promise<readonly Track[]>
  current(): Promise<Track | null>
  skip(): Promise<boolean>
}

type Options = {
  broadcasterId?: string
  botId: string
  player: MusicPlayer
}

const describe = (track: Track) => `${track.title} by ${track.artist}`

export async function handleCommand(
  event: EventPayload<"chatMessage">,
  { broadcasterId, botId, player }: Options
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
        if (command.query.length > 180) {
          return "That request is a little too long."
        }
        if ((await player.queue()).length >= 20) {
          return "The queue is full. Give it a few songs!"
        }

        const track = await player.request(command.query)
        return track
          ? `Added ${describe(track)} to the queue!`
          : "I couldn't find that song."
      }

      case "queue": {
        const tracks = await player.queue()
        return tracks.length
          ? `Up next: ${tracks.slice(0, 3).map(describe).join(" | ")}`
          : "The queue is empty. Any requests?"
      }

      case "current": {
        const track = await player.current()
        return track
          ? `Now playing: ${describe(track)}`
          : "Nothing is playing right now."
      }

      case "skip": {
        const authorised =
          event.chatter_user_id === broadcasterId ||
          event.badges?.some((b) => b.set_id === "moderator")

        if (!authorised) return "Nice try. Mods and the streamer only. 😉"

        return (await player.skip())
          ? "Next song coming up!"
          : "There's nothing to skip."
      }

      case "help":
        return "Try 'Cleo play <song', 'Cleo what's next?' or 'Cleo what's playing?'"
    }
  } catch {
    return "Music controls are unavailable right now."
  }
}

export function createMusicCommandHandler(options: Options) {
  const seen = new Map<string, number>()
  const cooldowns = new Map<string, number>()
  let busy = false
  let nextCommandAt = 0

  return async (
    event: EventPayload<"chatMessage">,
    now = Date.now()
  ): Promise<string | null> => {
    if (
      !options.broadcasterId ||
      event.broadcaster_user_id !== options.broadcasterId ||
      event.chatter_user_id === options.botId
    )
      return null

    const command = parseCommand(event.message.text)
    if (!command) return null

    for (const [id, expires] of seen) {
      if (expires <= now) seen.delete(id)
    }
    if (seen.has(event.message_id) || seen.size >= 2048) return null
    seen.set(event.message_id, now + 120_000)

    if (busy || now < nextCommandAt) return null

    if (command.type === "request") {
      for (const [id, expires] of cooldowns) {
        if (expires <= now) cooldowns.delete(id)
      }
      if (cooldowns.has(event.chatter_user_id) || cooldowns.size >= 1024) {
        return null
      }
      cooldowns.set(event.chatter_user_id, now + 60_000)
    }

    busy = true
    nextCommandAt = now + 2_000
    try {
      return await handleCommand(event, options)
    } finally {
      busy = false
    }
  }
}
