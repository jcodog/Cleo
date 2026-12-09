import assert from "node:assert/strict"
import {
  assertCurrentMain,
  assertDeployable,
  backendHealth,
} from "./production-deploy.mjs"

const sha = "a".repeat(40)
const other = "b".repeat(40)
const url = "https://release-test.convex.cloud"

const health = async (_url, options) => {
  assert.equal(options.redirect, "error")
  assert.equal(options.headers.authorization, undefined)
  assert.equal(JSON.parse(options.body).path, "releaseHealth:read")
  return Response.json({ status: "success", value: { healthy: true, sha } })
}
await backendHealth(url, sha, health)
for (const value of [
  { status: "error" },
  { status: "success", value: { healthy: false, sha } },
  { status: "success", value: { healthy: true, sha: other } },
  { status: "success", value: { healthy: true, sha: null } },
])
  await assert.rejects(
    backendHealth(url, sha, async () => Response.json(value))
  )
for (const bad of [
  "http://release-test.convex.cloud",
  "https://example.com",
  `${url}/other`,
  `${url}?token=secret`,
])
  await assert.rejects(backendHealth(bad, sha, health))

const calls = []
await assertCurrentMain({
  repository: "jcodog/Cleo",
  sha,
  token: "fixture-token",
  fetcher: async (requestUrl, options) => {
    calls.push({ requestUrl, options })
    return Response.json({ sha })
  },
})
assert.equal(calls[0].options.headers.authorization, "Bearer fixture-token")
assert.equal(calls[0].options.redirect, "error")
assert.equal(calls[0].requestUrl.includes("fixture-token"), false)
await assert.rejects(
  assertCurrentMain({
    repository: "jcodog/Cleo",
    sha,
    token: "fixture-token",
    fetcher: async () => Response.json({ sha: other }),
  }),
  /superseded/
)
await assert.rejects(
  assertCurrentMain({
    repository: "jcodog/Cleo",
    sha,
    token: "fixture-token",
    fetcher: async () => new Response("no", { status: 403 }),
  }),
  /GitHub request failed/
)

const regression = {
  head_sha: sha,
  event: "push",
  head_branch: "main",
  conclusion: "success",
  path: ".github/workflows/regression.yml",
}
const deployable = (pages) => async (requestUrl) => {
  assert.equal(requestUrl.includes("fixture-token"), false)
  if (requestUrl.includes("/compare/")) return Response.json(pages.compare)
  if (requestUrl.includes("/actions/workflows/regression.yml/runs"))
    return Response.json({ workflow_runs: pages.runs })
  return new Response("unexpected", { status: 500 })
}
await assertDeployable({
  repository: "jcodog/Cleo",
  sha,
  token: "fixture-token",
  fetcher: deployable({ compare: { status: "identical" }, runs: [regression] }),
})
await assertDeployable({
  repository: "jcodog/Cleo",
  sha,
  token: "fixture-token",
  automatic: false,
  fetcher: deployable({ compare: { status: "ahead" }, runs: [regression] }),
})
await assert.rejects(
  assertDeployable({
    repository: "jcodog/Cleo",
    sha,
    token: "fixture-token",
    automatic: true,
    fetcher: deployable({ compare: { status: "ahead" }, runs: [regression] }),
  }),
  /superseded/
)
await assert.rejects(
  assertDeployable({
    repository: "jcodog/Cleo",
    sha,
    token: "fixture-token",
    fetcher: deployable({
      compare: { status: "diverged" },
      runs: [regression],
    }),
  }),
  /not on main/
)
await assert.rejects(
  assertDeployable({
    repository: "jcodog/Cleo",
    sha,
    token: "fixture-token",
    fetcher: deployable({
      compare: { status: "identical" },
      runs: [{ ...regression, event: "pull_request" }],
    }),
  }),
  /regression/
)

console.log("Production deploy behavior checks passed.")
