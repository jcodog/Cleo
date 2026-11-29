import { spawnSync } from "node:child_process"
import {
  lstatSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { isDeepStrictEqual, stripVTControlCharacters } from "node:util"

const root = fileURLToPath(new URL("../", import.meta.url))
const backend = join(root, "packages/backend")
const stampPath = join(backend, "convex/previewVersion.ts")

class PreviewConfigurationError extends Error {}
class PreviewError extends Error {}

function stageMessage(stage, message) {
  return `[dashboard-preview] ${stage}: ${message}`
}

async function stage(name, work) {
  console.log(stageMessage(name, "started"))
  try {
    const result = await work()
    console.log(stageMessage(name, "passed"))
    return result
  } catch (error) {
    const detail =
      error instanceof PreviewError ||
      error instanceof PreviewConfigurationError
        ? error.message
        : "unexpected failure"
    console.error(stageMessage(name, detail))
    throw new PreviewError("Stage failed. See the Preview diagnostics above.")
  }
}

function httpFailure(status) {
  if (!Number.isInteger(status) || status < 100 || status > 599)
    return "unexpected HTTP status"
  const classification =
    status === 401
      ? "authentication rejected"
      : status === 403
        ? "permission denied"
        : status === 429
          ? "rate limited"
          : status >= 500
            ? "provider unavailable"
            : "request rejected"
  return `HTTP ${status}, ${classification}`
}

async function providerJson(request, url, init) {
  let response
  const signal = AbortSignal.timeout(15000)
  try {
    response = await request(url, { ...init, signal, redirect: "manual" })
  } catch {
    throw new PreviewError(
      signal.aborted ? "request timed out" : "network request failed"
    )
  }
  if (!response.ok) throw new PreviewError(httpFailure(response.status))
  try {
    return { body: await response.json(), status: response.status }
  } catch {
    throw new PreviewError(
      signal.aborted ? "response timed out" : "invalid JSON response"
    )
  }
}

function configuredOrigin(env, name) {
  try {
    const url = new URL(env[name])
    if (
      url.protocol === "https:" &&
      url.origin === env[name] &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.hostname.includes("*")
    )
      return url
  } catch {
    /* Report the variable name, never its value. */
  }
  throw new PreviewConfigurationError(
    `${name} must be one exact controlled HTTPS origin.`
  )
}

export function previewConfig(env) {
  if (env.VERCEL_ENV !== "preview")
    throw new PreviewConfigurationError("Preview environment required.")
  if (
    env.VERCEL_GIT_REPO_OWNER !== "jcodog" ||
    env.VERCEL_GIT_REPO_SLUG !== "Cleo" ||
    env.VERCEL_GIT_COMMIT_REF !== "feat/cleo-dashboard-account-billing"
  )
    throw new PreviewConfigurationError(
      "Only the approved PR #284 branch may deploy an isolated Preview backend."
    )
  if (!/^preview:[^:|\s]+:[^:|\s]+\|[^\s]+$/.test(env.CONVEX_DEPLOY_KEY ?? ""))
    throw new PreviewConfigurationError(
      "A restricted Convex project Preview Deploy Key is required. See docs/isolated-review-preview.md."
    )
  if (!/^[a-f0-9]{40}$/.test(env.VERCEL_GIT_COMMIT_SHA ?? ""))
    throw new PreviewConfigurationError("Exact source SHA required.")
  const origin = configuredOrigin(env, "CLEO_PREVIEW_ORIGIN")
  const issuer = configuredOrigin(env, "CLEO_PREVIEW_CLERK_ISSUER")
  const key = env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? ""
  if (
    !key.startsWith("pk_test_") ||
    Buffer.from(key.slice(8), "base64").toString().replace(/\$$/, "") !==
      issuer.hostname ||
    !env.CLERK_SECRET_KEY?.startsWith("sk_test_")
  )
    throw new PreviewConfigurationError(
      "Preview frontend must use the matching development Clerk instance."
    )
  if (
    env.NEXT_PUBLIC_APP_URL !== origin.origin ||
    (env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY &&
      !env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY.startsWith("pk_test_"))
  )
    throw new PreviewConfigurationError(
      "Preview frontend origin or Stripe test mode mismatch."
    )
  return {
    sha: env.VERCEL_GIT_COMMIT_SHA,
    branch: env.VERCEL_GIT_COMMIT_REF,
    origin: origin.origin,
    issuer: issuer.origin,
  }
}

export function previewUrl(value) {
  const url = URL.parse(value)
  if (
    !url ||
    url.protocol !== "https:" ||
    !/^[a-z0-9-]+\.convex\.cloud$/.test(url.hostname) ||
    url.origin !== value ||
    url.hostname === "compassionate-goose-199.convex.cloud"
  )
    throw new PreviewError(
      "The claimed backend must be an isolated hosted Preview deployment."
    )
  return url.origin
}

export async function verifyClerkInstance(env, config, request = fetch) {
  const { body: result, status } = await providerJson(
    request,
    "https://api.clerk.com/v1/domains",
    {
      headers: { Authorization: `Bearer ${env.CLERK_SECRET_KEY}` },
    }
  )
  // The REST response uses snake_case. Clerk's SDK maps these fields to camelCase.
  if (
    !Array.isArray(result?.data) ||
    !result.data.every((domain) => typeof domain?.frontend_api_url === "string")
  )
    throw new PreviewError(`HTTP ${status}, unexpected Clerk domains response`)
  const hostname = new URL(config.issuer).hostname
  if (
    !result.data.some(
      ({ frontend_api_url }) =>
        frontend_api_url === config.issuer || frontend_api_url === hostname
    )
  )
    throw new PreviewError(
      `HTTP ${status}, Clerk secret does not match the configured issuer`
    )
}

const requiredPreviewVariables = [
  "CLERK_JWT_ISSUER_DOMAIN",
  "CLERK_SECRET_KEY",
  "CLEO_DASHBOARD_ORIGIN",
  "STRIPE_TEST_CHECKOUT_ENABLED",
  "STRIPE_CATALOGUE_WRITES_ENABLED",
]
const missingPreviewVariables = "Missing mandatory Preview variables"

export function verifyPreviewEnvironment(inventory) {
  const names = new Set(inventory.split(/\r?\n/).filter(Boolean))
  const allowed = new Set([
    ...requiredPreviewVariables,
    "CLEO_DASHBOARD_ALLOWED_ORIGINS",
    "CLEO_COMMUNITY_ROLES_ENABLED",
    "CLEO_RECOGNITION_ENABLED",
    "STRIPE_SECRET_KEY",
    "STRIPE_EXPECTED_ACCOUNT_ID",
  ])
  if ([...names].some((name) => !allowed.has(name)))
    throw new PreviewError(
      "Preview backend has unexpected environment variables."
    )
  const missing = requiredPreviewVariables.filter((name) => !names.has(name))
  if (missing.length)
    throw new PreviewError(`${missingPreviewVariables}: ${missing.join(", ")}.`)
}

function commandFailure(result) {
  if (result.error?.code === "ETIMEDOUT") return "command timed out"
  if (result.error?.code === "ENOBUFS")
    return "command output exceeded the capture limit"
  if (result.error) return "command could not start"
  if (result.signal) return "command terminated by a signal"
  return `command exited with status ${result.status}`
}

export function convexCommandFailure(result) {
  // The CLI can append the provider body to this line. Retain only its status.
  const status = result.stderr?.match(
    /Error fetching (?:GET|POST) https:\/\/[^\s]+ ([45]\d\d)\b/
  )?.[1]
  if (status) return httpFailure(Number(status))
  if (result.stderr?.includes("Authenticate with `npx convex dev`"))
    return "Convex authentication required"
  if (result.stderr?.includes("unknown option"))
    return "installed Convex CLI rejected a command option"
  return commandFailure(result)
}

export function convexDeploymentFailure(result) {
  const output = stripVTControlCharacters(
    `${result.stderr ?? ""}\n${result.stdout ?? ""}`
  )
  if (
    /Missing CLERK_JWT_ISSUER_DOMAIN|Environment variable CLERK_JWT_ISSUER_DOMAIN is used in auth config file/.test(
      output
    )
  )
    return "Convex auth config could not read CLERK_JWT_ISSUER_DOMAIN"
  if (output.includes("TypeScript typecheck via `tsc` failed")) {
    const diagnostics = [...new Set(output.match(/\berror TS\d{4,5}(?=:)/g))]
      .slice(0, 8)
      .map((code) => code.slice(6))
    return diagnostics.length
      ? `Convex TypeScript check failed (${diagnostics.join(", ")})`
      : "Convex TypeScript check failed"
  }
  if (output.includes("TypeScript typecheck timed out"))
    return "Convex TypeScript check timed out"
  if (output.includes("Schema validation failed"))
    return "Convex schema validation failed"
  if (output.includes("Schema was overwritten by another push"))
    return "Convex detected a concurrent schema push"
  if (output.includes("[ERROR]")) return "Convex function bundling failed"
  const pushStage = [
    ["Error: Unable to finish push", "finish push"],
    ["Error: Unable to wait for schema", "wait for schema"],
    ["Error: Unable to start push", "start push"],
  ].find(([message]) => output.includes(message))
  const failure = convexCommandFailure({ ...result, stderr: output })
  if (pushStage) return `Convex could not ${pushStage[1]} (${failure})`
  return failure
}

export function previewCommandArgs(args, branch, envFile) {
  return [
    "x",
    "--no-install",
    "convex",
    ...args,
    "--preview-name",
    branch,
    "--env-file",
    envFile,
  ]
}

function runConvex(args, env, branch, envFile, timeout) {
  // Convex 1.51 supports the explicit selector on deploy, env list and run.
  return spawnSync(
    process.execPath,
    previewCommandArgs(args, branch, envFile),
    {
      cwd: backend,
      env,
      encoding: "utf8",
      timeout,
      maxBuffer: 16 * 1024 * 1024,
    }
  )
}

function previewCommand(args, env, branch, envFile) {
  const result = runConvex(args, env, branch, envFile, 30000)
  if (result.status !== 0 || result.error)
    throw new PreviewError(convexCommandFailure(result))
  return result.stdout.trim()
}

/** Gate both sides of the frontend build on the exact deployed backend. */
export async function verifyAndBuildPreview(config, url, operations) {
  const verify = async () => {
    const value = await operations.receipt()
    if (
      value?.sha !== config.sha ||
      value.branch !== config.branch ||
      value.url !== url ||
      value.isolated !== true ||
      value.schemaReady !== true
    )
      throw new PreviewError("backend parity or isolation failed")
    if (!(await operations.providers()))
      throw new PreviewError(
        "backend parity failed provider ownership verification"
      )
    // Emit only the fields in the receipt contract.
    return {
      sha: config.sha,
      branch: config.branch,
      url,
      isolated: true,
      schemaReady: true,
    }
  }
  const check = operations.verify ?? ((_phase, work) => work())
  await check("before frontend build", verify)
  await operations.buildFrontend()
  return check("after frontend build", verify)
}

export function frontendFailure(result) {
  const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`
  if (output.includes("Sync the matching backend revision"))
    return "dashboard backend probe found a missing function"
  if (output.includes("did not return the expected authentication guard"))
    return "dashboard backend probe failed its authentication guard"
  if (output.includes("Failed to compile")) return "Next.js compilation failed"
  return commandFailure(result)
}

function buildFrontend(env, preview) {
  const result = spawnSync(
    process.execPath,
    ["run", "--filter", "@workspace/dashboard", "build"],
    {
      cwd: root,
      env,
      stdio: preview ? "pipe" : "inherit",
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    }
  )
  if (result.status !== 0 || result.error)
    throw new PreviewError(frontendFailure(result))
}

export function preparePreviewEnvironments(env, directory) {
  const childEnv = { ...env, CLEO_PREVIEW_URL_FILE: join(directory, "url") }
  delete childEnv.CONVEX_DEPLOYMENT
  delete childEnv.CONVEX_SELF_HOSTED_URL
  delete childEnv.CONVEX_SELF_HOSTED_ADMIN_KEY
  delete childEnv.CONVEX_DEPLOYMENT_TOKEN
  delete childEnv.CONVEX_OVERRIDE_ACCESS_TOKEN
  delete childEnv.CONVEX_PROVISION_HOST
  const envFile = join(directory, "preview.env")
  childEnv.CLEO_PREVIEW_ENV_FILE = envFile
  // With --env-file, the CLI reads deployment selection from the file only.
  writeFileSync(
    envFile,
    `CONVEX_DEPLOY_KEY=${JSON.stringify(env.CONVEX_DEPLOY_KEY)}\n`,
    { mode: 0o600 }
  )
  return {
    childEnv,
    envFile,
    frontendEnv: (url) => {
      const frontend = { ...childEnv, NEXT_PUBLIC_CONVEX_URL: url }
      delete frontend.CONVEX_DEPLOY_KEY
      delete frontend.CLEO_PREVIEW_ENV_FILE
      delete frontend.CLEO_PREVIEW_URL_FILE
      return frontend
    },
  }
}

export function verifySource(
  sha,
  { git = spawnSync, checkout = root, hosted = process.env.VERCEL === "1" } = {}
) {
  const options = { cwd: checkout, encoding: "utf8", timeout: 30000 }
  const head = git("git", ["rev-parse", "HEAD"], options)
  if (head.status !== 0 || head.error)
    throw new PreviewError(`Git HEAD lookup failed (${commandFailure(head)})`)
  if (head.stdout.trim() !== sha)
    throw new PreviewError("Git HEAD differs from the expected source SHA")
  const dirty = git(
    "git",
    ["status", "--porcelain=v1", "-z", "--no-renames", "--untracked-files=all"],
    options
  )
  if (dirty.status !== 0 || dirty.error)
    throw new PreviewError(`Git status failed (${commandFailure(dirty)})`)
  if (dirty.stdout) {
    const entries = dirty.stdout.split("\0").filter(Boolean)
    // Vercel materializes a root config for the dashboard project. Only accept
    // a regular file whose entire JSON configuration matches the verified SHA.
    if (hosted && entries.length === 1 && entries[0] === "?? vercel.json") {
      const expected = git(
        "git",
        ["show", `${sha}:apps/dashboard/vercel.json`],
        options
      )
      const path = join(checkout, "vercel.json")
      try {
        const info = lstatSync(path)
        if (
          expected.status === 0 &&
          !expected.error &&
          info.isFile() &&
          info.size <= 64 * 1024 &&
          isDeepStrictEqual(
            JSON.parse(readFileSync(path, "utf8")),
            JSON.parse(expected.stdout)
          )
        ) {
          console.log(
            stageMessage(
              "source verification",
              "verified the root Vercel config against the source SHA"
            )
          )
          return
        }
      } catch {
        // Keep filesystem and JSON errors, including file contents, out of logs.
      }
      throw new PreviewError(
        "untracked root Vercel config differs from the committed dashboard config"
      )
    }
    const untracked = entries.filter((entry) => entry.startsWith("?? ")).length
    const paths = new Set(entries.map((entry) => entry.slice(3)))
    // Only these fixed names may appear in logs. Never replay Git's filenames.
    const known = [
      ".gitignore",
      ".npmrc",
      ".vercelignore",
      "apps/dashboard/.npmrc",
      "apps/dashboard/package.json",
      "apps/dashboard/vercel.json",
      "bun.lock",
      "package.json",
      "turbo.json",
      "vercel.json",
    ].filter((path) => paths.has(path))
    const detail = known.length ? `; known paths ${known.join(", ")}` : ""
    throw new PreviewError(
      `checkout is dirty (${entries.length - untracked} tracked changes, ${untracked} untracked files${detail})`
    )
  }
}

export function captureDiagnostics(result) {
  // The nested wrapper shares the CLI's output pipes. Forward only its known messages.
  const details = [
    "started",
    "passed",
    "unexpected failure",
    "The claimed backend must be an isolated hosted Preview deployment.",
    "Preview backend has unexpected environment variables.",
    "Convex authentication required",
    "installed Convex CLI rejected a command option",
    "command timed out",
    "command output exceeded the capture limit",
    "command could not start",
    "command terminated by a signal",
    ...Array.from(
      { length: 256 },
      (_, status) => `command exited with status ${status}`
    ),
    ...Array.from({ length: 200 }, (_, status) => httpFailure(400 + status)),
  ]
  const allowed = new Set(
    ["Convex deployment selection", "environment inventory"].flatMap((name) =>
      details.map((detail) => stageMessage(name, detail))
    )
  )
  const inventoryPrefix = stageMessage(
    "environment inventory",
    `${missingPreviewVariables}: `
  )
  const deploymentPrefix = stageMessage("Convex deployment selection", "URL ")
  return `${result.stdout ?? ""}\n${result.stderr ?? ""}`
    .split(/\r?\n/)
    .filter((line) => {
      if (allowed.has(line)) return true
      if (line.startsWith(inventoryPrefix) && line.endsWith(".")) {
        const names = line.slice(inventoryPrefix.length, -1).split(", ")
        const known = requiredPreviewVariables.filter((name) =>
          names.includes(name)
        )
        return isDeepStrictEqual(names, known)
      }
      if (line.startsWith(deploymentPrefix)) {
        try {
          previewUrl(line.slice(deploymentPrefix.length))
          return true
        } catch {
          return false
        }
      }
      return false
    })
}

async function main() {
  const env = process.env
  if (env.VERCEL_ENV === "production") {
    // Preserve the existing manually gated production build behavior.
    buildFrontend(env, false)
    return
  }
  if (env.VERCEL_ENV !== "preview")
    throw new PreviewConfigurationError(
      "VERCEL_ENV must identify Preview or the manually gated Production build."
    )
  const config = await stage("Preview configuration", () => previewConfig(env))
  if (process.argv.includes("--capture")) {
    const url = await stage("Convex deployment selection", () =>
      previewUrl(env.NEXT_PUBLIC_CONVEX_URL)
    )
    console.log(stageMessage("Convex deployment selection", `URL ${url}`))
    await stage("environment inventory", () => {
      verifyPreviewEnvironment(
        previewCommand(
          ["env", "list", "--names-only"],
          env,
          config.branch,
          env.CLEO_PREVIEW_ENV_FILE
        )
      )
      writeFileSync(
        stampPath,
        `export const previewBuild = ${JSON.stringify({ ...config, url })}\n`
      )
      writeFileSync(env.CLEO_PREVIEW_URL_FILE, url, { mode: 0o600 })
    })
    return
  }
  await stage("source verification", () => verifySource(config.sha))
  await stage("Clerk provider verification", () =>
    verifyClerkInstance(env, config)
  )
  const original = readFileSync(stampPath)
  const directory = mkdtempSync(join(tmpdir(), "cleo-review-"))
  try {
    const { childEnv, envFile, frontendEnv } = await stage(
      "Convex credential preparation",
      () => preparePreviewEnvironments(env, directory)
    )
    // Convex runs --cmd BEFORE its push. Capture only, then await the full push.
    await stage("backend deployment", () => {
      const result = runConvex(
        [
          "deploy",
          "--cmd",
          "bun ../../scripts/build-dashboard-preview.mjs --capture",
          "--cmd-url-env-var-name",
          "NEXT_PUBLIC_CONVEX_URL",
        ],
        childEnv,
        config.branch,
        envFile
      )
      for (const line of captureDiagnostics(result)) console.log(line)
      if (result.status !== 0 || result.error)
        throw new PreviewError(convexDeploymentFailure(result))
    })
    const url = await stage("selected Convex URL", () =>
      previewUrl(readFileSync(childEnv.CLEO_PREVIEW_URL_FILE, "utf8"))
    )
    const receipt = async () => {
      const { body } = await providerJson(fetch, `${url}/api/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path: "previewHealth:read",
          args: {},
          format: "json",
        }),
      })
      if (body?.status !== "success")
        throw new PreviewError(
          "Convex query did not return a successful receipt"
        )
      return body.value
    }
    const value = await verifyAndBuildPreview(config, url, {
      receipt,
      verify: (phase, work) => stage(`parity receipt (${phase})`, work),
      providers: async () => {
        await stage("environment inventory", () =>
          verifyPreviewEnvironment(
            previewCommand(
              ["env", "list", "--names-only"],
              childEnv,
              config.branch,
              envFile
            )
          )
        )
        return (
          previewCommand(
            [
              "run",
              "previewHealth:verifyProviders",
              JSON.stringify({ sha: config.sha, url }),
            ],
            childEnv,
            config.branch,
            envFile
          ) === "true"
        )
      },
      buildFrontend: () =>
        stage("frontend compilation", () =>
          buildFrontend(frontendEnv(url), true)
        ),
    })
    console.log(JSON.stringify({ previewReceipt: value }))
  } finally {
    try {
      writeFileSync(stampPath, original)
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
)
  await main().catch((error) => {
    console.error(
      error instanceof PreviewConfigurationError ||
        error instanceof PreviewError
        ? error.message
        : "Dashboard preview build failed. Check the Preview key, trusted source, origin and isolation configuration. See docs/isolated-review-preview.md."
    )
    process.exitCode = 1
  })
