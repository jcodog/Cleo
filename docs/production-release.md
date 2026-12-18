# Production release

Production Release deploys Convex and the Discord and Twitch bots. Approval is a required reviewer on the GitHub environment for the job. The workflow does not check a workflow id, run attempt, or repository name before it deploys.

Vercel builds the dashboard and the landing app from Git. A pull request or other branch gets a preview. A push to `main` builds production and serves it. This workflow does not stage, poll, or promote those builds.

## Environments

Configure these before the workflow can deploy. Do not rename the secrets or variables the jobs already read.

| Environment          | Used by                                                                 | Required setting                                                                                                                                            |
| -------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `discord-production` | Convex deploy, Discord activate, Discord rollback, Discord runner smoke | Required reviewers. Deployment branches limited to `main`. Secret `CONVEX_DEPLOY_KEY`. Variable `CONVEX_PRODUCTION_URL` if it is not set on the repository. |
| `twitch-production`  | Twitch activate, Twitch rollback                                        | Required reviewers. Deployment branches limited to `main`.                                                                                                  |

Each protected job waits for that environment's reviewers. The self-hosted runner label remains `cleo-prod`.

`vercel-production` is unused. So are `VERCEL_TOKEN`, `VERCEL_TEAM_ID`, `VERCEL_DASHBOARD_PROJECT_ID`, and `VERCEL_LANDING_PROJECT_ID`.

These variables are no longer read: `CLEO_PRODUCTION_AUTO_PROMOTION_ENABLED`, `CLEO_COORDINATED_RELEASE_ENABLED`, `CLEO_DISCORD_DEPLOY_ENABLED`, `CLEO_TWITCH_DEPLOY_ENABLED`, `CLEO_VERCEL_DEPLOY_ENABLED`, `CLEO_BACKEND_BOOTSTRAP_SHA`.

## What a deploy does

A successful push to `main` of Regression Tests and Coverage starts a deploy of Convex and both bots. A pull request run does not. Before each production write, a deploy must be a commit on `main` with a successful push regression. An automatic deploy must still be the tip of `main`, so an older regression cannot replace a newer release. A manual deploy may name an older SHA only when that commit is still on `main`. That SHA is the application source. The deploy script stays the copy from the workflow revision, so an older commit can be deployed after this script exists. Production Release can also be dispatched on `main`:

- `validate` tests and packages the selected bot. It does not deploy.
- `deploy` packages the selected bots, deploys Convex, then activates the selected bots on the VPS.
- `rollback` restores one recorded bot release. Choose `discord` or `twitch`. Convex is left as it is.

Discord Production Operations and Twitch Production Operations dispatch `validate` or `rollback` for one bot.

### Rolling back Twitch chat changes

Roll back the dashboard first. Use the bot rollback operation if needed. Keep the current Convex schema when reverting backend logic. Once any `twitchChatConnections` row contains `verifiedAccountId` or `lastVerifiedAt`, the pre-rework schema rejects that row. Deploy a corrective commit that retains both optional fields instead of redeploying the old SHA. Only remove the fields from the schema after all writers have stopped setting them and every stored row has been verified free of both fields.

The Convex deploy stamps `packages/backend/convex/releaseVersion.ts` in the runner workspace, then checks `releaseHealth:read` for that SHA. The stamp is not committed. The bots activate only after that check. The dashboard uses the checked-in Convex client and reads `NEXT_PUBLIC_CONVEX_URL`. Landing has no Convex dependency. Running Convex deploy from the Vercel build as well would deploy production from every `main` push with no regression check, and the same command on a preview would deploy production from a pull request.

## Vercel projects

Both `vercel.json` files install the workspace with `bun ci` and build one app. They do not disable `main` or set an ignored build step.

On the `cleo` project (root `apps/dashboard`) and the `cleo-landing` project (root `apps/landing`):

- Keep the production branch as `main`, with Git production deployments enabled.
- Leave the ignored build step empty.
- Turn automatic custom-domain assignment on if it is still off. The old workflow forced it off so a staged build would not serve traffic.
- Dashboard Preview needs the shared development `NEXT_PUBLIC_CONVEX_URL` and `NEXT_PUBLIC_CONVEX_SITE_URL`, plus `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, and `CLERK_SECRET_KEY`. The dashboard build checks these before `next build`. `NEXT_PUBLIC_CONVEX_SITE_URL` must be set for every Preview branch.
