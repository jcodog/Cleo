import assert from "node:assert/strict"
import { appendFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

const shaPattern = /^[a-f0-9]{40}$/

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

function summary(text) {
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`)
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
  assert.equal(command, "backend-health", "Unknown command")
  await backendHealth(process.env.CONVEX_PRODUCTION_URL, sha)
  summary(`Convex health verified at ${sha}`)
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
