import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const workflow = readFileSync(
  new URL("../workflows/production-release.yml", import.meta.url),
  "utf8"
)
const activate = workflow.slice(
  workflow.indexOf("\n  twitch-activate:"),
  workflow.indexOf("\n  discord-rollback:")
)
const rollback = workflow.slice(workflow.indexOf("\n  twitch-rollback:"))
assert.match(activate, /^ {4}environment: twitch-production$/m)
assert.match(activate, /^ {4}runs-on: cleo-prod$/m)
assert.match(activate, /deploy-twitch-release deploy/)
assert.match(rollback, /^ {4}environment: twitch-production$/m)
assert.match(rollback, /deploy-twitch-release rollback/)
assert.doesNotMatch(workflow, /CLEO_TWITCH_DEPLOY_ENABLED/)
assert.match(workflow, /secrets\.CONVEX_DEPLOY_KEY/)
console.log("Twitch production workflow contract checks passed.")
