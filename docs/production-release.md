# Production release

Production Release deploys Convex, the Discord bot, the Twitch bot, and the Vercel dashboard and landing apps. Approval is a required reviewer on the GitHub environment for the job. The workflow does not check a workflow id, run attempt, or repository name before it deploys.

## Environments

Configure these before the workflow can deploy. Do not rename the secrets or variables the jobs already read.

| Environment          | Used by                                                                 | Required setting                                                                                                                                                          |
| -------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `discord-production` | Convex deploy, Discord activate, Discord rollback, Discord runner smoke | Required reviewers. Deployment branches limited to `main`. Secret `CONVEX_DEPLOY_KEY`. Variable `CONVEX_PRODUCTION_URL` if it is not set on the repository.               |
| `twitch-production`  | Twitch activate, Twitch rollback                                        | Required reviewers. Deployment branches limited to `main`.                                                                                                                |
| `vercel-production`  | Stage web, then promote web                                             | Required reviewers. Deployment branches limited to `main`. Secret `VERCEL_TOKEN`. Variables `VERCEL_TEAM_ID`, `VERCEL_DASHBOARD_PROJECT_ID`, `VERCEL_LANDING_PROJECT_ID`. |

Each protected job waits for that environment's reviewers. Vercel projects must keep automatic custom-domain assignment off, production branch `main`, and roots `apps/dashboard` and `apps/landing`. The self-hosted runner label remains `cleo-prod`.

These variables are no longer read: `CLEO_PRODUCTION_AUTO_PROMOTION_ENABLED`, `CLEO_COORDINATED_RELEASE_ENABLED`, `CLEO_DISCORD_DEPLOY_ENABLED`, `CLEO_TWITCH_DEPLOY_ENABLED`, `CLEO_VERCEL_DEPLOY_ENABLED`, `CLEO_BACKEND_BOOTSTRAP_SHA`.

## What a deploy does

A successful push to `main` of Regression Tests and Coverage starts a deploy of both bots, Convex, and both web apps. A pull request run does not. Before each production write, a deploy must be a commit on `main` with a successful push regression. An automatic deploy must still be the tip of `main`, so an older regression cannot replace a newer release. A manual deploy may name an older SHA only when that commit is still on `main`. That SHA is the application source. The deploy script stays the copy from the workflow revision, so an older commit can be deployed after this script exists. Production Release can also be dispatched on `main`:

- `validate` tests and packages the selected bot. It does not deploy.
- `deploy` packages the selected bots, stages both web apps without serving them, deploys Convex, activates the selected bots on the VPS, then promotes the staged web apps.
- `rollback` restores one recorded bot release. Choose `discord` or `twitch`. Convex and the web apps are left as they are.

Discord Production Operations and Twitch Production Operations dispatch `validate` or `rollback` for one bot.

Web builds stay staged until the bots and Convex succeed. Promotion turns automatic domain assignment back off, because Vercel can reset it. The Convex deploy stamps `packages/backend/convex/releaseVersion.ts` in the runner workspace, then checks `releaseHealth:read` for that SHA. The stamp is not committed.
