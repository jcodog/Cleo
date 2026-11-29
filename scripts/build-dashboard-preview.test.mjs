import assert from "node:assert/strict"
import { test } from "node:test"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import {
  captureDiagnostics,
  convexCommandFailure,
  convexDeploymentFailure,
  frontendFailure,
  preparePreviewEnvironments,
  previewCommandArgs,
  previewConfig,
  previewUrl,
  verifyClerkInstance,
  verifyPreviewEnvironment,
  verifyAndBuildPreview,
  verifySource,
} from "./build-dashboard-preview.mjs"

const env = {
  VERCEL_ENV: "preview",
  VERCEL_GIT_REPO_OWNER: "jcodog",
  VERCEL_GIT_REPO_SLUG: "Cleo",
  VERCEL_GIT_COMMIT_REF: "feat/cleo-dashboard-account-billing",
  VERCEL_GIT_COMMIT_SHA: "a".repeat(40),
  CONVEX_DEPLOY_KEY: "preview:test-team:test-project|fixture",
  CLEO_PREVIEW_ORIGIN: "https://review.example.com",
  NEXT_PUBLIC_APP_URL: "https://review.example.com",
  CLEO_PREVIEW_CLERK_ISSUER: "https://clerk.example.com",
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: `pk_test_${Buffer.from("clerk.example.com$").toString("base64")}`,
  CLERK_SECRET_KEY: "sk_test_fixture",
}

test("unconfigured Git previews are skipped before entering the privileged build", () => {
  const config = JSON.parse(
    readFileSync(
      new URL("../apps/dashboard/vercel.json", import.meta.url),
      "utf8"
    )
  )
  assert.equal(
    config.ignoreCommand,
    "node ../../scripts/ignore-dashboard-preview.mjs"
  )
  const script = fileURLToPath(
    new URL("./ignore-dashboard-preview.mjs", import.meta.url)
  )
  const run = (overrides) =>
    spawnSync(process.execPath, [script], {
      env: {
        ...process.env,
        VERCEL: "1",
        VERCEL_ENV: "preview",
        VERCEL_GIT_REPO_OWNER: "jcodog",
        VERCEL_GIT_REPO_SLUG: "Cleo",
        VERCEL_GIT_COMMIT_REF: "feat/cleo-dashboard-account-billing",
        CONVEX_DEPLOY_KEY: "",
        ...overrides,
      },
      encoding: "utf8",
    })
  const absent = run({})
  assert.equal(absent.status, 0, absent.stderr)
  assert.match(absent.stdout, /not configured/)
  const configured = run({ CONVEX_DEPLOY_KEY: env.CONVEX_DEPLOY_KEY })
  assert.equal(configured.status, 1, configured.stderr)
  assert.ok(!configured.stdout.includes(env.CONVEX_DEPLOY_KEY))
  assert.equal(
    run({
      CONVEX_DEPLOY_KEY: env.CONVEX_DEPLOY_KEY,
      VERCEL_GIT_COMMIT_REF: "perf/convex-community-role-io",
    }).status,
    0
  )
  assert.equal(run({ VERCEL_ENV: "production" }).status, 1)
  assert.equal(run({ VERCEL_ENV: "" }).status, 0)
  const forced = spawnSync(
    process.execPath,
    [fileURLToPath(new URL("./build-dashboard-preview.mjs", import.meta.url))],
    {
      env: { ...process.env, ...env, CONVEX_DEPLOY_KEY: "" },
      encoding: "utf8",
    }
  )
  assert.equal(forced.status, 1)
  assert.match(forced.stderr, /Preview Deploy Key is required/)
})
test("only the trusted preview source, Preview project key and matching development identities can deploy", () => {
  assert.equal(previewConfig(env).sha, env.VERCEL_GIT_COMMIT_SHA)
  for (const change of [
    { VERCEL_ENV: "production" },
    { VERCEL_GIT_REPO_OWNER: "fork" },
    { VERCEL_GIT_COMMIT_REF: "untrusted" },
    { VERCEL_GIT_COMMIT_REF: "perf/convex-community-role-io" },
    { VERCEL_GIT_COMMIT_SHA: "short" },
    { CONVEX_DEPLOY_KEY: "" },
    { CONVEX_DEPLOY_KEY: "prod:deployment|fixture" },
    { CONVEX_DEPLOY_KEY: "preview:deployment|fixture" },
    { CONVEX_DEPLOY_KEY: "preview:team:project:extra|fixture" },
    { CLEO_PREVIEW_ORIGIN: "https://review.example.com/path" },
    { CLEO_PREVIEW_ORIGIN: "https://*.vercel.app" },
    { CLERK_SECRET_KEY: "sk_live_fixture" },
    { NEXT_PUBLIC_APP_URL: "https://wrong.example.com" },
    { CLEO_PREVIEW_CLERK_ISSUER: "https://other.example.com" },
    { NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_live_fixture" },
  ])
    assert.throws(() => previewConfig({ ...env, ...change }))
  assert.throws(
    () => previewConfig({ ...env, CLEO_PREVIEW_ORIGIN: undefined }),
    /CLEO_PREVIEW_ORIGIN/
  )
  assert.throws(
    () => previewConfig({ ...env, CLEO_PREVIEW_CLERK_ISSUER: undefined }),
    /CLEO_PREVIEW_CLERK_ISSUER/
  )
})
test("claimed preview URLs reject shared development, aliases and credentials", () => {
  assert.equal(
    previewUrl("https://isolated-review-123.convex.cloud"),
    "https://isolated-review-123.convex.cloud"
  )
  for (const url of [
    "https://compassionate-goose-199.convex.cloud",
    "https://evil.example.com",
    "http://preview.convex.cloud",
    "https://preview.convex.cloud/path",
    "https://user@preview.convex.cloud",
  ])
    assert.throws(() => previewUrl(url))
})

test("Clerk secret must belong to the configured development issuer", async () => {
  const config = previewConfig(env)
  for (const frontend_api_url of ["clerk.example.com", config.issuer])
    await verifyClerkInstance(env, config, async (url, init) => {
      assert.equal(url, "https://api.clerk.com/v1/domains")
      assert.equal(init.headers.Authorization, `Bearer ${env.CLERK_SECRET_KEY}`)
      assert.equal(init.redirect, "manual")
      return Response.json({ data: [{ frontend_api_url }], total_count: 1 })
    })
  for (const result of [
    { data: [{ frontend_api_url: "other.example.com" }] },
    { data: [] },
  ])
    await assert.rejects(
      verifyClerkInstance(env, config, async () => Response.json(result)),
      /does not match/
    )
  for (const result of [
    null,
    {},
    [{ frontend_api_url: config.issuer }],
    { data: [null] },
  ])
    await assert.rejects(
      verifyClerkInstance(env, config, async () => Response.json(result)),
      { message: "HTTP 200, unexpected Clerk domains response" }
    )
})

test("Clerk HTTP, parsing and network errors omit provider data", async () => {
  const config = previewConfig(env)
  const sensitive = "fixture-response-secret"
  for (const [status, classification] of [
    [401, "authentication rejected"],
    [403, "permission denied"],
    [429, "rate limited"],
    [503, "provider unavailable"],
  ]) {
    await assert.rejects(
      verifyClerkInstance(
        env,
        config,
        async () => new Response(sensitive, { status })
      ),
      { message: `HTTP ${status}, ${classification}` }
    )
  }
  await assert.rejects(
    verifyClerkInstance(env, config, async () => new Response(sensitive)),
    { message: "invalid JSON response" }
  )
  await assert.rejects(
    verifyClerkInstance(env, config, async () => {
      throw new Error(sensitive)
    }),
    { message: "network request failed" }
  )
})

test("source verification distinguishes SHA, lookup and dirty checkout failures", () => {
  const sha = env.VERCEL_GIT_COMMIT_SHA
  const head = { status: 0, stdout: sha }
  const run =
    (...results) =>
    (_command, args) => {
      if (args[0] === "status")
        assert.ok(args.includes("--untracked-files=all"))
      return results.shift()
    }
  const verify = (...results) => verifySource(sha, { git: run(...results) })
  assert.doesNotThrow(() => verify(head, { status: 0, stdout: "" }))
  assert.throws(
    () => verify({ status: 0, stdout: "different" }),
    /HEAD differs/
  )
  assert.throws(() => verify({ status: 128 }), /HEAD lookup failed/)
  assert.throws(() => verify(head, { status: 128 }), /Git status failed/)
  assert.throws(
    () =>
      verify(head, {
        status: 0,
        stdout: "?? apps/dashboard/.npmrc\0 M bun.lock\0?? fixture-secret\0",
      }),
    {
      message:
        "checkout is dirty (1 tracked changes, 2 untracked files; known paths apps/dashboard/.npmrc, bun.lock)",
    }
  )
})

test("a hosted root Vercel config must exactly match the committed dashboard config", (t) => {
  const checkout = mkdtempSync(join(tmpdir(), "cleo-preview-source-test-"))
  t.after(() => rmSync(checkout, { recursive: true, force: true }))
  const sha = env.VERCEL_GIT_COMMIT_SHA
  const path = join(checkout, "vercel.json")
  const approved = { framework: "nextjs", buildCommand: "approved" }
  const verify = (status, hosted = true) =>
    verifySource(sha, {
      checkout,
      hosted,
      git: (_command, args) => {
        if (args[0] === "rev-parse") return { status: 0, stdout: sha }
        if (args[0] === "status") return { status: 0, stdout: status }
        assert.deepEqual(args, ["show", `${sha}:apps/dashboard/vercel.json`])
        return { status: 0, stdout: JSON.stringify(approved) }
      },
    })
  const mirror = "?? vercel.json\0"
  writeFileSync(path, '{ "buildCommand":"approved", "framework":"nextjs" }')
  assert.doesNotThrow(() => verify(mirror))
  assert.throws(() => verify(mirror, false), /checkout is dirty/)
  assert.throws(() => verify(mirror + "?? other\0"), /checkout is dirty/)
  assert.throws(() => verify(mirror + " M package.json\0"), /checkout is dirty/)
  assert.throws(() => verify(" M vercel.json\0"), /checkout is dirty/)
  writeFileSync(
    path,
    JSON.stringify({ ...approved, ignored: "fixture-secret" })
  )
  assert.throws(() => verify(mirror), {
    message:
      "untracked root Vercel config differs from the committed dashboard config",
  })
  writeFileSync(path, "malformed fixture-secret")
  assert.throws(
    () => verify(mirror),
    /differs from the committed dashboard config/
  )
})

test("Convex output is classified without forwarding URLs, bodies or arbitrary lines", () => {
  const result = {
    status: 1,
    stdout: "[dashboard-preview] Convex deployment selection: passed",
    stderr: [
      "Error fetching POST https://example.com/fixture-secret 401 Unauthorized: fixture-secret",
      "[dashboard-preview] environment inventory: Preview backend has unexpected environment variables.",
      "[dashboard-preview] environment inventory: Missing mandatory Preview variables: CLERK_JWT_ISSUER_DOMAIN, STRIPE_TEST_CHECKOUT_ENABLED.",
      "[dashboard-preview] environment inventory: Missing mandatory Preview variables: CLERK_JWT_ISSUER_DOMAIN, fixture-secret.",
      "[dashboard-preview] environment inventory: fixture-secret",
      "[dashboard-preview] Convex deployment selection: URL https://review.convex.cloud",
      "[dashboard-preview] Convex deployment selection: URL https://review.convex.cloud/?token=fixture-secret",
    ].join("\n"),
  }
  assert.equal(
    convexCommandFailure(result),
    "HTTP 401, authentication rejected"
  )
  assert.deepEqual(captureDiagnostics(result), [
    "[dashboard-preview] Convex deployment selection: passed",
    "[dashboard-preview] environment inventory: Preview backend has unexpected environment variables.",
    "[dashboard-preview] environment inventory: Missing mandatory Preview variables: CLERK_JWT_ISSUER_DOMAIN, STRIPE_TEST_CHECKOUT_ENABLED.",
    "[dashboard-preview] Convex deployment selection: URL https://review.convex.cloud",
  ])
})

test("frontend failures expose only a fixed classification", () => {
  for (const [stderr, expected] of [
    [
      "fixture-secret. Sync the matching backend revision",
      "dashboard backend probe found a missing function",
    ],
    ["Failed to compile. fixture-secret", "Next.js compilation failed"],
    ["fixture-secret", "command exited with status 1"],
  ]) {
    assert.equal(frontendFailure({ status: 1, stderr }), expected)
  }
})

test("Convex push failures retain the stage, safe status and compiler codes", () => {
  for (const [stderr, message] of [
    [
      "TypeScript typecheck via `tsc` failed.\nsecret.ts(2,9): error TS2307: fixture-secret",
      "Convex TypeScript check failed (TS2307)",
    ],
    [
      "Error: Unable to start push to https://fixture.example\nError fetching POST https://fixture.example/path 400 Bad Request: fixture-secret",
      "Convex could not start push (HTTP 400, request rejected)",
    ],
    [
      "Schema validation failed. document contains fixture-secret",
      "Convex schema validation failed",
    ],
    [
      "Missing CLERK_JWT_ISSUER_DOMAIN fixture-secret",
      "Convex auth config could not read CLERK_JWT_ISSUER_DOMAIN",
    ],
  ]) {
    assert.equal(convexDeploymentFailure({ status: 1, stderr }), message)
  }
})

test("frontend cannot pass a missing, unsafe or changed backend receipt", async () => {
  const config = previewConfig(env)
  const url = "https://review.convex.cloud"
  const value = {
    ...config,
    url,
    isolated: true,
    schemaReady: true,
    extra: "fixture-secret",
  }
  const events = []
  const operations = {
    receipt: async () => {
      events.push("receipt")
      return value
    },
    providers: async () => {
      events.push("providers")
      return true
    },
    buildFrontend: async () => {
      events.push("build")
    },
  }
  assert.deepEqual(await verifyAndBuildPreview(config, url, operations), {
    sha: config.sha,
    branch: config.branch,
    url,
    isolated: true,
    schemaReady: true,
  })
  assert.deepEqual(events, [
    "receipt",
    "providers",
    "build",
    "receipt",
    "providers",
  ])
  for (const bad of [
    null,
    { ...value, sha: "b".repeat(40) },
    { ...value, isolated: false },
    { ...value, isolated: "true" },
    { ...value, schemaReady: false },
    { ...value, url: "https://other.convex.cloud" },
  ]) {
    events.length = 0
    await assert.rejects(
      verifyAndBuildPreview(config, url, {
        ...operations,
        receipt: async () => bad,
      }),
      /parity/
    )
    assert.ok(!events.includes("build"))
  }
  events.length = 0
  await assert.rejects(
    verifyAndBuildPreview(config, url, {
      ...operations,
      providers: async () => false,
    }),
    /parity/
  )
  assert.ok(!events.includes("build"))
  let reads = 0
  await assert.rejects(
    verifyAndBuildPreview(config, url, {
      ...operations,
      receipt: async () =>
        ++reads === 1 ? value : { ...value, sha: "b".repeat(40) },
    }),
    /parity/
  )
  assert.equal(reads, 2)
})

test("Preview inventory accepts only explicitly approved deployment variables", () => {
  const inventory = [
    "CLERK_JWT_ISSUER_DOMAIN",
    "CLERK_SECRET_KEY",
    "CLEO_DASHBOARD_ORIGIN",
    "STRIPE_TEST_CHECKOUT_ENABLED",
    "STRIPE_CATALOGUE_WRITES_ENABLED",
  ].join("\n")
  assert.doesNotThrow(() => verifyPreviewEnvironment(inventory))
  assert.throws(
    () => verifyPreviewEnvironment(inventory.replace(/CLERK_SECRET_KEY\n/, "")),
    { message: "Missing mandatory Preview variables: CLERK_SECRET_KEY." }
  )
  // Convex 1.51 prints the empty-inventory notice on stderr, leaving stdout empty.
  assert.throws(() => verifyPreviewEnvironment(""), {
    message: `Missing mandatory Preview variables: ${inventory.split("\n").join(", ")}.`,
  })
  for (const unexpected of ["SENTRY_AUTH_TOKEN", "PROVIDER_CREDENTIAL"]) {
    assert.throws(
      () => verifyPreviewEnvironment(inventory + "\n" + unexpected),
      /unexpected environment variables/
    )
  }
})

test("the installed CLI reads explicit Preview selection from a private env file", (t) => {
  const backend = new URL("../packages/backend/", import.meta.url)
  const cli = fileURLToPath(new URL("node_modules/convex/bin/main.js", backend))
  const directory = mkdtempSync(join(tmpdir(), "cleo-preview-cli-test-"))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const envFile = join(directory, "preview.env")
  const run = (args) =>
    spawnSync(
      process.execPath,
      [
        cli,
        ...previewCommandArgs(args, env.VERCEL_GIT_COMMIT_REF, envFile).slice(
          3
        ),
      ],
      { cwd: fileURLToPath(backend), encoding: "utf8", timeout: 10000 }
    )

  // An empty file must fail before authentication or any deployment request.
  writeFileSync(envFile, "")
  for (const args of [
    ["env", "list", "--names-only"],
    ["run", "previewHealth:verifyProviders", "{}"],
  ]) {
    const result = run(args)
    assert.equal(result.status, 1)
    assert.match(
      result.stderr,
      /did not contain environment variables for a Convex deployment/
    )
  }

  writeFileSync(envFile, `CONVEX_DEPLOY_KEY="${env.CONVEX_DEPLOY_KEY}"\n`, {
    mode: 0o600,
  })
  const deploy = run(["deploy", "--dry-run"])
  assert.equal(deploy.status, 0, deploy.stderr)
  assert.match(
    deploy.stderr + deploy.stdout,
    /Would have claimed preview deployment for "feat\/cleo-dashboard-account-billing"/
  )
})

test("Preview deployment replaces inherited selectors and keeps the key file out of the frontend environment", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "cleo-preview-env-test-"))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const inherited = {
    CONVEX_DEPLOYMENT: "prod:fixture",
    CONVEX_SELF_HOSTED_URL: "https://fixture.example",
    CONVEX_SELF_HOSTED_ADMIN_KEY: "fixture",
    CONVEX_DEPLOYMENT_TOKEN: "fixture",
    CONVEX_OVERRIDE_ACCESS_TOKEN: "fixture",
    CONVEX_PROVISION_HOST: "https://fixture.example",
  }
  const { childEnv, envFile, frontendEnv } = preparePreviewEnvironments(
    {
      ...env,
      ...inherited,
      CLEO_PREVIEW_ENV_FILE: "inherited.env",
    },
    directory
  )
  assert.equal(envFile, join(directory, "preview.env"))
  assert.equal(childEnv.CLEO_PREVIEW_ENV_FILE, envFile)
  assert.equal(childEnv.CONVEX_DEPLOY_KEY, env.CONVEX_DEPLOY_KEY)
  assert.equal(
    readFileSync(envFile, "utf8"),
    `CONVEX_DEPLOY_KEY=${JSON.stringify(env.CONVEX_DEPLOY_KEY)}\n`
  )

  const url = "https://review.convex.cloud"
  const frontend = frontendEnv(url)
  for (const name of Object.keys(inherited)) {
    assert.ok(!(name in childEnv))
    assert.ok(!(name in frontend))
  }
  assert.ok(!("CONVEX_DEPLOY_KEY" in frontend))
  assert.ok(!("CLEO_PREVIEW_ENV_FILE" in frontend))
  assert.ok(!("CLEO_PREVIEW_URL_FILE" in frontend))
  assert.equal(frontend.NEXT_PUBLIC_CONVEX_URL, url)
})
