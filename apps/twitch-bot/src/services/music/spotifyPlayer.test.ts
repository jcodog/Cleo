import assert from "node:assert/strict"
import { test } from "node:test"
import { httpFake, json } from "../../../tests/fixtures"
import { createSpotifyPlayer } from "./spotifyPlayer"

const track = {
  type: "track",
  name: "Test Song",
  uri: "spotify:track:AAAAAAAAAAAAAAAAAAAAAA",
  artists: [{ name: "Test Artist" }],
}
const episode = {
  type: "episode",
  uri: "spotify:episode:BBBBBBBBBBBBBBBBBBBBBB",
  name: "Test Episode",
  show: { publisher: "Test Publisher" },
}
const expected = {
  url: "https://open.spotify.com/track/AAAAAAAAAAAAAAAAAAAAAA",
  title: "Test Song",
  artist: "Test Artist",
}
const expectedEpisode = {
  url: "https://open.spotify.com/episode/BBBBBBBBBBBBBBBBBBBBBB",
  title: "Test Episode",
  artist: "Test Publisher",
}

const noContent = () => new Response(null, { status: 204 })

test("searches and queues the first playable remote track", async () => {
  const calls: string[] = []
  const player = createSpotifyPlayer(
    "test-token",
    httpFake((url, init) => {
      calls.push(url.pathname)
      assert.equal(url.origin, "https://api.spotify.com")
      assert.equal(
        new Headers(init.headers).get("Authorization"),
        "Bearer test-token"
      )
      assert.equal(init.redirect, "error")
      assert.ok(init.signal)

      if (url.pathname === "/v1/search") {
        assert.equal(init.method, "GET")
        assert.equal(url.searchParams.get("q"), "Song & artist")
        assert.equal(url.searchParams.get("type"), "track")
        assert.equal(url.searchParams.get("limit"), "5")
        return json({
          tracks: {
            items: [
              { ...track, is_playable: false },
              { ...track, is_local: true },
              { ...track, uri: "invalid" },
              track,
            ],
          },
        })
      }

      assert.equal(url.pathname, "/v1/me/player/queue")
      assert.equal(init.method, "POST")
      assert.equal(url.searchParams.get("uri"), track.uri)
      return noContent()
    })
  )

  assert.deepEqual(await player.request("Song & artist"), expected)
  assert.deepEqual(calls, ["/v1/search", "/v1/me/player/queue"])
})

test("does not queue a missing or unplayable track", async () => {
  for (const items of [[], [{ ...track, is_playable: false }]]) {
    let calls = 0
    const player = createSpotifyPlayer(
      "test-token",
      httpFake((url) => {
        calls++
        assert.equal(url.pathname, "/v1/search")
        return json({ tracks: { items } })
      })
    )
    assert.equal(await player.request("Missing"), null)
    assert.equal(calls, 1)
  }
})

test("returns queue entries in order", async () => {
  const player = createSpotifyPlayer(
    "test-token",
    httpFake((url, init) => {
      assert.equal(url.pathname, "/v1/me/player/queue")
      assert.equal(init.method, "GET")
      return json({ queue: [track, episode] })
    })
  )
  assert.deepEqual(await player.queue(), [expected, expectedEpisode])
})

test("reports an empty queue", async () => {
  const player = createSpotifyPlayer(
    "test-token",
    httpFake(() => json({ queue: [] }))
  )
  assert.deepEqual(await player.queue(), [])
})

test("returns playing track or episode and handles inactive playback", async () => {
  const cases = [
    { response: json({ is_playing: true, item: track }), result: expected },
    {
      response: json({ is_playing: true, item: episode }),
      result: expectedEpisode,
    },
    { response: json({ is_playing: false, item: track }), result: null },
    { response: json({ is_playing: true, item: null }), result: null },
    { response: noContent(), result: null },
  ]

  for (const { response, result } of cases) {
    const player = createSpotifyPlayer(
      "test-token",
      httpFake((url, init) => {
        assert.equal(url.pathname, "/v1/me/player/currently-playing")
        assert.equal(url.searchParams.get("additional_types"), "track,episode")
        assert.equal(init.method, "GET")
        return response
      })
    )
    assert.deepEqual(await player.current(), result)
  }
})

test("skips with a single POST", async () => {
  let calls = 0
  const player = createSpotifyPlayer(
    "test-token",
    httpFake((url, init) => {
      calls++
      assert.equal(url.pathname, "/v1/me/player/next")
      assert.equal(init.method, "POST")
      return noContent()
    })
  )
  assert.equal(await player.skip(), true)
  assert.equal(calls, 1)
})

test("never retries a rejected playback command", async () => {
  for (const status of [401, 403, 404, 429, 500]) {
    let calls = 0
    const player = createSpotifyPlayer(
      "test-token",
      httpFake(() => {
        calls++
        return new Response(null, { status })
      })
    )
    await assert.rejects(player.skip(), new RegExp(`\\(${status}\\)`))
    assert.equal(calls, 1)
  }
})

test("propagates network failures and rejects malformed responses", async () => {
  const offline = createSpotifyPlayer(
    "test-token",
    httpFake(() => {
      throw new Error("Network unavailable")
    })
  )
  await assert.rejects(offline.skip(), /Network unavailable/)

  const invalid = createSpotifyPlayer(
    "test-token",
    httpFake(() => json({}))
  )
  await assert.rejects(invalid.queue())
})

test("keeps unavailable positions and never trusts external links", async () => {
  const queue = [
    null,
    { ...track, is_local: true },
    { ...track, uri: track.uri + "/bad" },
    { ...episode, show: {} },
    { ...episode, show: { name: "Show" } },
    {
      ...track,
      external_urls: { spotify: "https://example.org" },
      name: "Test\u202eSong",
    },
  ]
  const player = createSpotifyPlayer(
    "test",
    httpFake(() => json({ queue }))
  )
  assert.deepEqual(await player.queue(), [
    null,
    null,
    null,
    { ...expectedEpisode, artist: "Unknown show" },
    { ...expectedEpisode, artist: "Show" },
    expected,
  ])
})

test("reports bounded backoff without retrying a POST", async () => {
  for (const [header, expected] of [
    ["45", 45000],
    ["bad", 30000],
    ["999999", 86400000],
  ] as const) {
    const delays: number[] = []
    const player = createSpotifyPlayer(
      "test",
      httpFake(
        () =>
          new Response(null, {
            status: 429,
            headers: { "Retry-After": header },
          })
      ),
      undefined,
      (delay) => delays.push(delay)
    )
    await assert.rejects(player.skip(), /429/)
    assert.deepEqual(delays, [expected])
  }
})

test("shutdown during search cancels the signal and prevents enqueue", async () => {
  const stop = new AbortController()
  let calls = 0
  const player = createSpotifyPlayer(
    "test",
    httpFake((url, init) => {
      calls++
      stop.abort()
      assert.ok(init.signal?.aborted)
      return json({ tracks: { items: [track] } })
    }),
    stop.signal
  )
  await assert.rejects(player.request("song"), { name: "AbortError" })
  assert.equal(calls, 1)
})

test("discards invisible labels while preserving emoji and script joiners", async () => {
  const hidden = "\u200b\u2060\u00ad\ufeff"
  const title = "\u{1f469}\u200d\u{1f4bb} \u2764\ufe0f"
  const queue = [
    { ...track, name: hidden },
    { ...track, name: "\u200d\ufe0f" },
    { ...track, artists: [{ name: hidden }] },
    {
      ...track,
      name: hidden + title,
      artists: [{ name: "A" + hidden + "B\u200cC" }],
    },
  ]
  const player = createSpotifyPlayer(
    "test",
    httpFake(() => json({ queue }))
  )
  assert.deepEqual(await player.queue(), [
    null,
    null,
    null,
    { ...expected, title, artist: "AB\u200cC" },
  ])
})
