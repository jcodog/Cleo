import { z } from "zod"

const label = z
  .string()
  .transform((value) =>
    value
      .replace(/[\u00ad\u200b\u2060-\u2064\u206a-\u206f\ufeff]/gu, "")
      .replace(/[\p{Cs}\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/gu, " ")
      .trim()
  )
  .pipe(z.string().regex(/[^\s\p{Default_Ignorable_Code_Point}]/u))

const track = z.object({
  type: z.literal("track"),
  name: label,
  uri: z.string().regex(/^spotify:track:[a-zA-Z0-9]{22}$/),
  artists: z.array(z.object({ name: label })).min(1),
  is_playable: z.literal(true).optional(),
  is_local: z.literal(false).optional(),
})

const episode = z.object({
  type: z.literal("episode"),
  name: label,
  uri: z.string().regex(/^spotify:episode:[a-zA-Z0-9]{22}$/),
  is_playable: z.literal(true).optional(),
  show: z.object({ name: label.optional(), publisher: label.optional() }),
})

const item = z
  .discriminatedUnion("type", [track, episode])
  .nullable()
  .catch(null)

const toTrack = (value: z.infer<typeof item>) =>
  value && {
    url:
      "https://open.spotify.com/" + value.type + "/" + value.uri.split(":")[2],
    title: value.name,
    artist:
      value.type === "track"
        ? value.artists.map((artist) => artist.name).join(", ")
        : (value.show.name ?? value.show.publisher ?? "Unknown show"),
  }

export function createSpotifyPlayer(
  accessToken: string,
  fetcher: typeof fetch = fetch,
  shutdown?: AbortSignal,
  onRateLimit?: (delayMs: number) => void
) {
  async function call(path: string, method: "GET" | "POST" = "GET") {
    shutdown?.throwIfAborted()
    const timeout = AbortSignal.timeout(5_000)
    const response = await fetcher(`https://api.spotify.com/v1${path}`, {
      method,
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: shutdown ? AbortSignal.any([shutdown, timeout]) : timeout,
      redirect: "error",
    })

    if (response.status === 429 && onRateLimit) {
      const header = response.headers.get("retry-after")
      const seconds = header && /^\d+$/.test(header) ? Number(header) : 30
      onRateLimit(Math.max(1, Math.min(seconds, 86_400)) * 1000)
    }
    if (!response.ok) {
      throw new Error(`Spotify request failed (${response.status})`)
    }

    return response
  }

  return {
    async request(query: string) {
      const params = new URLSearchParams({
        q: query,
        type: "track",
        limit: "5",
      })

      const response = await call(`/search?${params}`)
      const result = z
        .object({
          tracks: z.object({ items: z.array(track.nullable().catch(null)) }),
        })
        .parse(await response.json())

      const match = result.tracks.items.find((entry) => entry !== null)

      if (!match) return null

      const queueParams = new URLSearchParams({ uri: match.uri })
      await call(`/me/player/queue?${queueParams}`, "POST")
      return toTrack(match)
    },

    async queue() {
      const response = await call("/me/player/queue")
      const result = z
        .object({ queue: z.array(item) })
        .parse(await response.json())
      return result.queue.map(toTrack)
    },

    async current() {
      const response = await call(
        "/me/player/currently-playing?additional_types=track,episode"
      )
      if (response.status === 204) return null

      const result = z
        .object({
          is_playing: z.boolean(),
          item,
        })
        .parse(await response.json())

      return result.is_playing ? toTrack(result.item) : null
    },

    async skip() {
      await call("/me/player/next", "POST")
      return true
    },
  }
}
