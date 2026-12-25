import { z } from "zod"

const track = z.object({
  type: z.literal("track"),
  name: z.string(),
  uri: z.string(),
  artists: z.array(z.object({ name: z.string() })),
  is_playable: z.boolean().optional(),
  is_local: z.boolean().optional(),
})

const episode = z.object({
  type: z.literal("episode"),
  name: z.string(),
  show: z.object({ publisher: z.string() }),
})

const item = z.discriminatedUnion("type", [track, episode])

const toTrack = (value: z.infer<typeof item>) => ({
  title: value.name,
  artist:
    value.type === "track"
      ? value.artists.map((artist) => artist.name).join(", ")
      : value.show.publisher,
})

export function createSpotifyPlayer(
  accessToken: string,
  fetcher: typeof fetch = fetch
) {
  async function call(path: string, method: "GET" | "POST" = "GET") {
    const response = await fetcher(`https://api.spotify.com/v1${path}`, {
      method,
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(5_000),
      redirect: "error",
    })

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
          tracks: z.object({ items: z.array(track) }),
        })
        .parse(await response.json())

      const match = result.tracks.items.find(
        (entry) =>
          entry.is_playable !== false &&
          !entry.is_local &&
          /^spotify:track:[A-Za-z0-9]+$/.test(entry.uri)
      )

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
          item: item.nullable(),
        })
        .parse(await response.json())

      return result.is_playing && result.item ? toTrack(result.item) : null
    },

    async skip() {
      await call("/me/player/next", "POST")
      return true
    },
  }
}
