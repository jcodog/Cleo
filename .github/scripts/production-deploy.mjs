import assert from "node:assert/strict"
import { appendFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

const shaPattern = /^[a-f0-9]{40}$/
const projects = [
  ["dashboard", "VERCEL_DASHBOARD_PROJECT_ID", "apps/dashboard"],
  ["landing", "VERCEL_LANDING_PROJECT_ID", "apps/landing"],
]

/** Reject a production URL that is not the Convex cloud deployment origin. */
export function convexOrigin(url) {
  const origin = new URL(url)
  assert.equal(origin.protocol, "https:")
  assert.match(origin.hostname, /^[a-z0-9-]+\.convex\.cloud$/)
  assert.equal(origin.pathname, "/")
  assert.equal(
    origin.search +
      origin.hash +
      origin.username +
      origin.password +
      origin.port,
    ""
  )
  return origin.origin
}

/**
 * Confirm the Vercel project is this repo's production app before creating a deployment.
 * Automatic domain assignment must stay off so a staged build does not serve traffic.
 */
export function verifyProject(project, id, root) {
  assert.match(id, /^prj_[a-zA-Z0-9]+$/)
  assert.equal(project.id, id)
  assert.equal(project.link?.type, "github")
  assert.equal(project.link?.org?.toLowerCase(), "jcodog")
  assert.equal(project.link?.repo, "Cleo")
  assert.equal(project.link?.productionBranch, "main")
  assert.equal(project.rootDirectory, root, "Wrong Vercel application root")
  assert.equal(
    project.autoAssignCustomDomains,
    false,
    "Vercel automatic domain assignment must be disabled"
  )
}

/** The deployment must be the production build of this commit, with checks finished. */
export function verifyWebDeployment(deployment, projectId, sha) {
  assert.match(deployment.id, /^dpl_[a-zA-Z0-9]+$/)
  assert.equal(deployment.projectId, projectId)
  assert.equal(deployment.target, "production")
  assert.equal(deployment.meta?.githubCommitSha, sha)
  assert.equal(deployment.readyState, "READY")
  assert.equal(deployment.aliasError ?? null, null)
  assert.ok(
    !deployment.checksState || deployment.checksState === "completed",
    "Deployment checks still pending"
  )
  assert.ok(
    deployment.checksState
      ? deployment.checksConclusion === "succeeded"
      : !deployment.checksConclusion ||
          deployment.checksConclusion === "succeeded",
    "Deployment checks did not succeed"
  )
}

/** Poll Vercel until the deployment is ready or a terminal failure is reported. */
export async function poll(
  read,
  ready,
  pause = () => new Promise((resolve) => setTimeout(resolve, 5000)),
  attempts = 120
) {
  for (let index = 0; index < attempts; index++) {
    const value = await read()
    assert.ok(
      !["ERROR", "CANCELED", "BLOCKED"].includes(value.readyState),
      "Vercel deployment failed"
    )
    assert.equal(
      value.aliasError ?? null,
      null,
      "Vercel alias assignment failed"
    )
    assert.ok(
      !["failed", "canceled", "skipped"].includes(value.checksConclusion),
      "Vercel deployment checks failed"
    )
    if (ready(value)) return value
    if (index + 1 < attempts) await pause()
  }
  throw new Error("Vercel deployment was not ready in time")
}

function githubGet(repository, token, fetcher) {
  assert.match(repository, /^[\w.-]+\/[\w.-]+$/, "Repository is missing")
  assert.ok(token, "GitHub token missing")
  return async (path) => {
    const response = await fetcher(
      `https://api.github.com/repos/${repository}/${path}`,
      {
        headers: {
          authorization: `Bearer ${token}`,
          accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      }
    )
    assert.ok(response.ok, `GitHub request failed (${response.status})`)
    return response.json()
  }
}

/**
 * Reject an automatic release after a newer commit has reached main.
 * Manual dispatch can still name an older SHA that remains on main.
 */
export async function assertCurrentMain({
  repository,
  sha,
  token,
  fetcher = fetch,
}) {
  assert.match(sha, shaPattern, "Release SHA is missing")
  const commit = await githubGet(repository, token, fetcher)("commits/main")
  assert.equal(commit.sha, sha, "Release superseded by current main")
}

/**
 * A deployable commit is on main and has a successful push regression.
 * Automatic deploys must still be the tip of main.
 */
export async function assertDeployable({
  repository,
  sha,
  token,
  automatic = false,
  fetcher = fetch,
}) {
  assert.match(sha, shaPattern, "Release SHA is missing")
  const get = githubGet(repository, token, fetcher)
  const compared = await get(`compare/${sha}...main`)
  assert.ok(
    compared.status === "identical" || compared.status === "ahead",
    "Release is not on main"
  )
  if (automatic)
    assert.equal(
      compared.status,
      "identical",
      "Release superseded by current main"
    )
  const runs = await get(
    `actions/workflows/regression.yml/runs?head_sha=${sha}&event=push&status=success&branch=main&per_page=20`
  )
  assert.ok(Array.isArray(runs.workflow_runs), "Invalid regression run list")
  assert.ok(
    runs.workflow_runs.some(
      (run) =>
        run.head_sha === sha &&
        run.event === "push" &&
        run.head_branch === "main" &&
        run.conclusion === "success" &&
        run.path === ".github/workflows/regression.yml"
    ),
    "No successful push-to-main regression for this SHA"
  )
}

/** Read the public Convex health query and require the stamped release SHA. */
export async function backendHealth(url, expectedSha, fetcher = fetch) {
  const origin = convexOrigin(url)
  assert.match(expectedSha, shaPattern, "Backend release SHA is missing")
  const response = await fetcher(`${origin}/api/query`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      path: "releaseHealth:read",
      args: {},
      format: "json",
    }),
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  })
  assert.ok(response.ok, "Backend health request failed")
  const result = await response.json()
  assert.equal(result.status, "success", "Backend health query failed")
  assert.equal(result.value?.healthy, true)
  assert.equal(result.value?.sha, expectedSha, "Running Convex SHA differs")
}

/** Stage one production deployment without assigning its domains. */
export async function stageProject(api, projectId, sha, root, pause) {
  const project = await api(`/v9/projects/${projectId}`)
  verifyProject(project, projectId, root)
  const current = project.targets?.production
  if (current?.meta?.githubCommitSha === sha) {
    const deployment = await api(`/v13/deployments/${current.id}`)
    verifyWebDeployment(deployment, projectId, sha)
    return {
      id: deployment.id,
      sha,
      project: projectId,
      state: "already-current",
      root,
    }
  }
  const list = await api(
    `/v6/deployments?projectId=${projectId}&sha=${sha}&target=production&limit=20`
  )
  assert.ok(Array.isArray(list.deployments), "Invalid Vercel deployment list")
  let deployment = list.deployments.find(
    (item) =>
      item.meta?.githubCommitSha === sha &&
      item.readyState === "READY" &&
      item.readySubstate === "STAGED"
  )
  if (deployment)
    deployment = await api(
      `/v13/deployments/${deployment.id || deployment.uid}`
    )
  else {
    deployment = await api("/v13/deployments", "POST", {
      name: project.name,
      project: projectId,
      target: "production",
      gitSource: { type: "github", org: "jcodog", repo: "Cleo", ref: sha, sha },
    })
  }
  assert.match(deployment.id, /^dpl_[a-zA-Z0-9]+$/)
  deployment = await poll(
    () => api(`/v13/deployments/${deployment.id}`),
    (value) =>
      value.readyState === "READY" &&
      (!value.checksState || value.checksState === "completed"),
    pause
  )
  verifyWebDeployment(deployment, projectId, sha)
  assert.equal(
    deployment.readySubstate,
    "STAGED",
    "Web deployment was not left staged"
  )
  assert.notEqual(
    (await api(`/v9/projects/${projectId}`)).targets?.production?.id,
    deployment.id,
    "Staged deployment is already serving traffic"
  )
  return { id: deployment.id, sha, project: projectId, state: "staged", root }
}

/** Assign the staged deployment's domains, then force domain auto-assignment back off. */
export async function promoteProject(api, staged, pause) {
  let project = await api(`/v9/projects/${staged.project}`)
  verifyProject(project, staged.project, staged.root)
  let deployment = await api(`/v13/deployments/${staged.id}`)
  verifyWebDeployment(deployment, staged.project, staged.sha)
  if (project.targets?.production?.id === staged.id && deployment.aliasAssigned)
    return "already-current"
  assert.equal(
    deployment.readySubstate,
    "STAGED",
    "Only a staged production deployment can be promoted"
  )
  let promotionError
  try {
    await api(
      `/v10/projects/${staged.project}/promote/${staged.id}`,
      "POST",
      {}
    )
  } catch (error) {
    promotionError = error
  }
  try {
    await api(`/v9/projects/${staged.project}`, "PATCH", {
      autoAssignCustomDomains: false,
    })
  } catch (error) {
    if (!promotionError) throw error
    console.error(`Could not restore Vercel domain setting: ${error.message}`)
  }
  if (promotionError) throw promotionError
  deployment = await poll(
    () => api(`/v13/deployments/${staged.id}`),
    (value) => Boolean(value.aliasAssigned),
    pause
  )
  verifyWebDeployment(deployment, staged.project, staged.sha)
  project = await api(`/v9/projects/${staged.project}`)
  verifyProject(project, staged.project, staged.root)
  assert.equal(
    project.targets?.production?.id,
    staged.id,
    "Promoted deployment is not current"
  )
  return "deployed"
}

function vercelClient(token, team, fetcher = fetch) {
  assert.ok(token, "VERCEL_TOKEN missing")
  assert.match(team, /^team_[a-zA-Z0-9]+$/)
  return async (path, method = "GET", body) => {
    assert.match(path, /^\/v[0-9]+\//)
    const url = new URL(`https://api.vercel.com${path}`)
    url.searchParams.set("teamId", team)
    const response = await fetcher(url, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    })
    assert.ok(
      response.ok,
      `Vercel ${method} ${url.pathname}: ${response.status}`
    )
    return response.status === 204 ||
      (method !== "GET" && path.includes("/promote/"))
      ? null
      : response.json()
  }
}

function summary(text) {
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`)
}

function output(key, value) {
  appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`)
}

async function main() {
  const command = process.argv[2]
  const sha = process.env.RELEASE_SHA
  assert.match(sha ?? "", shaPattern, "Release SHA is missing")
  if (command === "assert-deployable") {
    const automatic = process.env.GITHUB_EVENT_NAME === "workflow_run"
    await assertDeployable({
      repository: process.env.GITHUB_REPOSITORY,
      sha,
      token: process.env.GH_TOKEN,
      automatic,
    })
    summary(
      automatic
        ? `Automatic release ${sha} is still current main`
        : `Release ${sha} is on main and has a successful regression`
    )
    return
  }
  if (command === "backend-health") {
    await backendHealth(process.env.CONVEX_PRODUCTION_URL, sha)
    summary(`Convex health verified at ${sha}`)
    return
  }
  assert.ok(["web-stage", "web-promote"].includes(command), "Unknown command")
  const api = vercelClient(process.env.VERCEL_TOKEN, process.env.VERCEL_TEAM_ID)
  const ids = projects.map(([, envName]) => process.env[envName])
  assert.notEqual(ids[0], ids[1], "Web projects must be distinct")
  for (const [name, envName, root] of projects) {
    const projectId = process.env[envName]
    assert.match(projectId ?? "", /^prj_[a-zA-Z0-9]+$/)
    if (command === "web-stage") {
      const staged = await stageProject(api, projectId, sha, root)
      output(name, JSON.stringify(staged))
      summary(`${name}: ${staged.state} ${staged.id}`)
    } else {
      const staged = JSON.parse(process.env[`STAGED_${name.toUpperCase()}`])
      assert.equal(staged.project, projectId)
      assert.equal(staged.sha, sha)
      assert.equal(staged.root, root)
      const state = await promoteProject(api, staged)
      output(name, state)
      summary(`${name}: ${state} ${staged.id}`)
    }
  }
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  main().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
