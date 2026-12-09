import assert from "node:assert/strict"
import {
  assertCurrentMain,
  assertDeployable,
  backendHealth,
  poll,
  promoteProject,
  stageProject,
  verifyProject,
  verifyWebDeployment,
} from "./production-deploy.mjs"

const sha = "a".repeat(40)
const other = "b".repeat(40)
const projectId = "prj_test"
const deploymentId = "dpl_test"
const root = "apps/dashboard"
const url = "https://release-test.convex.cloud"
const project = {
  id: projectId,
  name: "cleo",
  autoAssignCustomDomains: false,
  rootDirectory: root,
  link: {
    type: "github",
    org: "jcodog",
    repo: "Cleo",
    productionBranch: "main",
  },
  targets: {
    production: { id: "dpl_previous", meta: { githubCommitSha: other } },
  },
}
const deployment = {
  id: deploymentId,
  projectId,
  target: "production",
  meta: { githubCommitSha: sha },
  readyState: "READY",
  readySubstate: "STAGED",
  aliasAssigned: false,
}
const noPause = async () => {}

/** Provider model applies writes before responding, including a lost promotion response. */
function provider({ failed = false, lost = false, current = false } = {}) {
  const p = structuredClone(project)
  const d = structuredClone(deployment)
  if (current) {
    p.targets.production = d
    d.aliasAssigned = true
    d.readySubstate = "PROMOTED"
  }
  const writes = []
  const api = async (path, method = "GET", body) => {
    if (method !== "GET") writes.push({ path, method, body })
    if (path === `/v9/projects/${projectId}`) {
      if (method === "PATCH") Object.assign(p, body)
      return structuredClone(p)
    }
    if (path.startsWith("/v6/deployments")) return { deployments: [] }
    if (path === "/v13/deployments") {
      assert.equal(body.gitSource.sha, sha)
      assert.equal(body.gitSource.ref, sha)
      assert.equal(body.target, "production")
      return structuredClone(d)
    }
    if (path === `/v13/deployments/${deploymentId}`) return structuredClone(d)
    if (path.includes("/promote/")) {
      if (failed) throw new Error("Promotion rejected")
      p.targets.production = structuredClone(d)
      p.autoAssignCustomDomains = true
      d.aliasAssigned = true
      d.readySubstate = "PROMOTED"
      if (lost) throw new Error("Lost response after alias assignment")
      return null
    }
    throw new Error(`Unexpected provider path ${path}`)
  }
  return { api, writes, p, d }
}

let fixture = provider()
const staged = await stageProject(fixture.api, projectId, sha, root, noPause)
assert.equal(staged.state, "staged")
assert.equal(staged.root, root)
assert.equal(fixture.writes.length, 1)
assert.notEqual(fixture.p.targets.production.id, deploymentId)

const reuse = provider()
const reuseApi = async (path, ...args) =>
  path.startsWith("/v6/deployments")
    ? { deployments: [{ ...deployment, id: undefined, uid: deploymentId }] }
    : reuse.api(path, ...args)
assert.equal(
  (await stageProject(reuseApi, projectId, sha, root, noPause)).id,
  deploymentId
)
assert.equal(reuse.writes.length, 0, "An existing staged build is reused")

assert.equal(await promoteProject(fixture.api, staged, noPause), "deployed")
assert.equal(fixture.p.targets.production.id, deploymentId)
assert.equal(fixture.p.autoAssignCustomDomains, false)
const before = fixture.writes.length
assert.equal(
  await promoteProject(fixture.api, staged, noPause),
  "already-current"
)
assert.equal(
  before,
  fixture.writes.length,
  "A current deployment is not promoted again"
)
assert.equal(
  (await stageProject(fixture.api, projectId, sha, root, noPause)).state,
  "already-current"
)

for (const options of [{ failed: true }, { lost: true }]) {
  fixture = provider(options)
  await assert.rejects(promoteProject(fixture.api, staged, noPause))
  assert.equal(fixture.p.autoAssignCustomDomains, false)
  if (options.lost) {
    assert.equal(
      await promoteProject(fixture.api, staged, noPause),
      "already-current"
    )
  } else assert.equal(fixture.p.targets.production.id, "dpl_previous")
}

assert.throws(() =>
  verifyProject(
    { ...project, rootDirectory: "apps/landing" },
    projectId,
    "apps/dashboard"
  )
)
for (const patch of [
  { autoAssignCustomDomains: true },
  { id: "prj_other" },
  { link: { ...project.link, repo: "other" } },
  { link: { ...project.link, productionBranch: "develop" } },
])
  assert.throws(() => verifyProject({ ...project, ...patch }, projectId, root))
for (const patch of [
  { projectId: "prj_other" },
  { target: "preview" },
  { meta: { githubCommitSha: other } },
  { readyState: "ERROR" },
  { checksConclusion: "failed" },
  { checksState: "running" },
  { aliasError: { code: "FAILED" } },
])
  assert.throws(() =>
    verifyWebDeployment({ ...deployment, ...patch }, projectId, sha)
  )
await assert.rejects(
  poll(
    async () => ({ readyState: "READY", checksConclusion: "failed" }),
    () => true,
    noPause
  ),
  /checks failed/
)
await assert.rejects(
  poll(
    async () => ({ readyState: "ERROR" }),
    () => true,
    noPause
  ),
  /failed/
)
await assert.rejects(
  poll(
    async () => ({ readyState: "BUILDING" }),
    () => false,
    noPause,
    2
  ),
  /not ready in time/
)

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

await assert.rejects(
  stageProject(
    async (path, method, ...args) => {
      if (path === "/v13/deployments" && method === "POST")
        throw new Error("Vercel create failed")
      return provider().api(path, method, ...args)
    },
    projectId,
    sha,
    root,
    noPause
  ),
  /Vercel create failed/
)

const masked = provider({ failed: true })
const maskedApi = async (path, method, body) => {
  if (method === "PATCH") throw new Error("Patch failed")
  return masked.api(path, method, body)
}
await assert.rejects(
  promoteProject(maskedApi, staged, noPause),
  /Promotion rejected/
)

console.log("Production deploy behavior checks passed.")
