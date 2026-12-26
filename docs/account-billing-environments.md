# Account and billing environment setup

## Verified failure, 30 October 2026

Vercel Preview and local Next.js both target
`https://compassionate-goose-199.convex.cloud`. An actual HTTP query returned
`Could not find public function for accountBilling:overview` (request
`4b41c3f44f02eeff`). Convex logs also record an authenticated request for missing
`billingCatalogue:access` (`a016eaf48fab16d6`). These are missing deployed functions,
not empty subscription history or a missing frontend Stripe key.

Read-only checks confirmed Clerk instance `ins_2jxwxZGK2pYcC2Mm7vfWykmGuER` is
reachable and uses the development issuer `usable-oarfish-98.clerk.accounts.dev`.
The deployed Stripe secret successfully reads Cleo Dev Sandbox
`acct_1RGgwvE1e1YdqDQQ` and matches `STRIPE_EXPECTED_ACCOUNT_ID`. Both the plugin and
that account's API report approved Product `prod_VX3KxV0lTiLijQ`, Price
`price_1UVzEKE1e1YdqDQQ2ET4LiZ4`, GBP 4.99 per month (499 minor units). An active default Customer Portal
configuration exists (`bpc_1UVzOcE1e1YdqDQQVzDremJy`). This does not prove a Portal
session or payment has been accepted for an authenticated purchaser.

The actual development `guildBillingPrices` table also contains the enabled
approved Product/Price pair. Clerk MCP tools are not exposed in this Codex
session; the Clerk connectivity result above came from an authenticated,
read-only official Backend API call using the existing local credential.

Additional configuration differences: new test checkout is explicitly disabled;
catalogue writes and manager IDs are absent, so writes remain denied. The deployed
return origin is `https://localhost:3000`, whereas Preview's application URL is
`https://dev-app.cleoai.cloud`. Preview redirects would therefore return to the
wrong host. Correct the selected deployment's return origin for the acceptance
frontend, or use separate development deployments for local and Preview testing.
No configuration was changed by these diagnostic reads.

## Runtime repair verified after maintainer approval

The maintainer authorised a one-shot sync to `dev:compassionate-goose-199`.
`convex dev --once --typecheck enable --tail-logs disable` completed successfully.
The backend preflight now reaches the expected authentication guards for all
three original required functions. The standalone billing portal adds a fourth
preflight probe, `billingPortalActions:profile`. Production and Stripe configuration
remain unchanged.

Using the maintainer's real authenticated local session, verified:

- Native Clerk Profile and Security, plus custom Connections and Billing pages.
- Direct `/account/billing`, actual empty purchaser ledger, and mobile native menu.
- Actual Discord/Twitch identities and application scope status; Linked Roles FAQ
  opens and closes without navigating. No identities or consent were changed.
- Actual staff product listing and active Product detail, GBP 4.99 per month,
  enabled Guild Premium mapping and read-only controls with the write gate off.
- Billing and staff detail at desktop/mobile widths without document overflow.
- Saved test guild opens after successful fresh Discord verification; its Premium
  page shows the real GBP 4.99/month offer and correctly disables new checkout.

Live testing found a Base UI warning because the empty-ledger navigation link
was rendered as a button without `nativeButton={false}`. Corrected the link and
added a console-error regression. A fresh authenticated billing load has no
runtime errors, only Clerk's expected development-key warning. The original
Next.js theme/script warning was not reproduced in this session.

A temporary Discord verification failure recovered on explicit retry. Its initial
cause remains undetermined; safe reason/status logging was added without changing
authority. Clerk keys in the frontend and deployed backend were confirmed equal,
and read-only provider calls confirmed Discord identity and the test guild.

This account has no subscriptions, so a purchaser Portal session and Elements
payment were not exercised. No test payments or catalogue mutations were made.
Checkout remains deliberately disabled, and the Preview return-origin mismatch
above still needs configuration for hosted acceptance under JCN-241.

## Frontend settings

Set local values in `apps/dashboard/.env.local`. Set hosted values in the Vercel
**Cleo** project's appropriate environment, then rebuild. Do not copy production
Clerk credentials into Preview. Public values are embedded during Next.js build;
changing Vercel settings does not repair a previously built deployment.

| Variable | Purpose and format | Secret? | Local | Vercel Preview | Vercel Production |
| --- | --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_CONVEX_URL` | HTTPS `.convex.cloud` client URL | No | Selected development URL | `https://compassionate-goose-199.convex.cloud` | Protected production deployment only |
| `NEXT_PUBLIC_CONVEX_SITE_URL` | HTTPS Convex HTTP actions origin | No | Matching development site URL | `https://compassionate-goose-199.convex.site` | Matching protected production site URL |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk frontend identity, `pk_test_` or `pk_live_` | No | Development instance | Same development instance as Preview Convex issuer | Production instance |
| `CLERK_SECRET_KEY` | Next.js Clerk server authentication, `sk_test_` or `sk_live_` | Yes | Matching development instance | Matching development instance | Matching production instance |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe Elements identity, `pk_test_` | No | Cleo Dev Sandbox | Same sandbox as Preview Convex Stripe secret | Leave checkout disabled under JCN-242; live keys are rejected |
| `NEXT_PUBLIC_APP_URL` | Canonical dashboard HTTPS origin | No | `https://localhost:3000` | `https://dev-app.cleoai.cloud` | `https://app.cleoai.cloud` |
| `NEXT_PUBLIC_SITE_URL` | Public landing origin required by the sign-in shell | No | `https://localhost:3001` | `https://cleoai.cloud` | Public production landing origin |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | Hosted sign-in path | No | `/sign-in` | `/sign-in` | `/sign-in` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | Hosted sign-up path | No | `/sign-up` | `/sign-up` | `/sign-up` |
| `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` | Post-login fallback | No | `/dashboard` | `/dashboard` | `/dashboard` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` | Onboarding fallback | No | `/onboarding` | `/onboarding` | `/onboarding` |

If you already have `apps/dashboard/.env.local`, update `NEXT_PUBLIC_SITE_URL=https://localhost:3001` for the HTTPS landing dev server.

Set these Preview values for `feat/cleo-dashboard-account-billing` in the Cleo
Vercel project, including the required landing origin in `NEXT_PUBLIC_SITE_URL`.
The dashboard Preview builds only the frontend against shared
development. It uses no Convex deploy key and never updates the backend. Remove
the obsolete branch-scoped Preview deploy key from Vercel. Keep Stripe secrets in
Convex.

Preview builds run an unauthenticated preflight for account billing, catalogue
access, the billing profile and the checkout offer. A passing build and a
signed-in smoke test at the development origin establish frontend compatibility
with the deployed shared backend. Record the deployed backend revision
separately before claiming revision acceptance. Stripe acceptance requires
separate authorisation and testing. Run the function check locally with
`bun run --filter @workspace/dashboard check:backend`.

## Convex settings

`packages/backend/.env.local` selects the CLI deployment using
`CONVEX_DEPLOYMENT=dev:<deployment-name>`. Local file values do **not** automatically
configure hosted Convex functions. Configure the following in the selected
Convex deployment's Environment Variables settings. Never use `--prod` for this
work. Use `bunx --no-install convex env list --names-only` for safe inventory.

| Variable | Purpose and required format | Secret? |
| --- | --- | --- |
| `CLERK_JWT_ISSUER_DOMAIN` | Exact HTTPS issuer of the frontend's Clerk instance; Convex auth provider uses audience `convex` | No |
| `CLERK_SECRET_KEY` | Matching Clerk instance credential for identity/OAuth server operations | Yes |
| `CLERK_WEBHOOK_SECRET` | Clerk webhook destination signing secret | Yes |
| `STRIPE_SECRET_KEY` | `sk_test_` from Cleo Dev Sandbox; financial actions reject live keys | Yes |
| `STRIPE_EXPECTED_ACCOUNT_ID` | `acct_1RGgwvE1e1YdqDQQ`; actual Stripe `/account` must match | No |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` for that sandbox's dedicated Convex `/stripe-community-webhook` endpoint | Yes |
| `STRIPE_TEST_CHECKOUT_ENABLED` | Exact `true` only after sandbox prerequisites and acceptance authorisation; otherwise `false` | No |
| `STRIPE_CATALOGUE_WRITES_ENABLED` | Independent sandbox write gate; default off | No |
| `STRIPE_CATALOGUE_MANAGER_IDS` | Comma-separated Clerk user IDs; active admin/superadmin role and a fresh signed session are additionally required | No, access-controlled administration setting |
| `CLEO_DASHBOARD_ORIGIN` | Exact approved HTTPS dashboard origin, no path/query/fragment; used for Stripe return URLs | No |
| `CLEO_DASHBOARD_ALLOWED_ORIGINS` | Optional comma-separated **exact HTTPS origins** for additional development frontends sharing this backend, for example `https://dev-app.cleoai.cloud`. No wildcards or paths. Configure only origins controlled by Cleo. | No |

Select checkout Prices through [Premium Guild publication](stripe-checkout-rollout.md#premium-guild-publication).
An approved mapping alone does not put a Price on sale.

If a shared-development backend update is required, report which revision is
needed and obtain maintainer approval before syncing functions and schema to
`dev:compassionate-goose-199`. Preserve the existing development data and webhook
configuration. The coordinated production release remains separate.

## Financial prerequisites are separate capabilities

The authenticated purchaser ledger reads Convex and works without a Stripe
publishable key, new-checkout flag or existing subscription. No customer means
an honest empty history. Purchaser access survives losing guild permissions.

API credentials alone do not approve a Product/Price. The existing
`guildBillingPrices` mapping must enable the exact recurring Product/Price pair.
Sandbox catalogue writes require separate financial authority and fresh Clerk
reverification. Read-only staff do not need production keys. Changing a default
Price does not migrate existing subscribers or automatically approve checkout.

Portal management additionally needs a purchaser-associated Stripe Customer,
the matching account, an active Portal configuration and a correct return origin.
New-checkout being disabled must not block purchaser management or existing
checkout status/cancellation recovery. A Stripe SDK initialisation success does
not prove that the public key and server session match; verify with the same
sandbox's Elements session under JCN-241.

Check the dedicated webhook URL, enabled event set, signing secret and actual
delivery. Keep Checkout, async payments, invoices, subscription changes, refunds,
disputes and fraud-warning reconciliation covered. Entitlements activate only
from verified backend evidence. A signed webhook probe is not payment acceptance.

The application reports safe configuration names, mode and return origin without
exposing keys or tokens. Missing deployed functions and rejected Convex identity
have distinct messages and leave Clerk navigation usable. Ledger configuration
presence is never presented as proof of Stripe connectivity.

## Standalone purchaser portal

`/billing` lists subscriptions. `/billing/payment-details` owns saved methods
and invoice identity; `/billing/invoices` lists invoices. The shared application
sidebar links these pages. The user menu opens billing and supplies dashboard
return navigation. The legacy `/account/billing` route redirects to `/billing`.
Customer-facing pages do not display environment diagnostics.

The read-only purchaser ledger does not need Stripe keys to display an empty
history. Existing Stripe customers additionally load their actual masked saved
methods, billing name/address, invoices and subscription prices. A failed Stripe
read preserves the verified Convex ledger and offers retry rather than claiming
the customer has no saved methods.

Adding a method is an explicit customer action. The authenticated backend creates
a test-mode SetupIntent with automatic payment methods. Stripe Payment Element
collects the payment details; Stripe Address Element collects invoice addresses.
The backend checks the actual SetupIntent status, customer ownership and Cleo
metadata before setting the account default. This does not grant Premium.
Existing subscription-specific payment methods retain precedence over the
customer default. Customer Portal remains available for subscription changes,
invoices and legacy payment sources. The default method and methods used by an
active subscription cannot be removed without first choosing a replacement.

Setup/Portal returns use the requesting frontend origin only when it exactly
matches the canonical origin or the optional allowlist above. For this shared
development deployment, retain localhost as canonical and explicitly allow
`https://dev-app.cleoai.cloud` before testing hosted returns. These are Convex
settings, not browser or Vercel secret-key variables. This optional allowlist does
not enable checkout, catalogue writes or live billing.

Publish `billingPortalActions` to the approved development deployment before
building the frontend. Rebuild Next.js after changing its matching `pk_test_`
publishable key. Saving a test method is separate from JCN-241's actual subscription
acceptance; no new payment or subscription has been accepted by this change alone.

## Acceptance and launch gates

JCN-241 still requires an authenticated sandbox checkout, wallet/redirect return,
verified webhook, renewal, failed invoice, cancellation, refund/dispute handling,
customer Portal and expiry checks. JCN-242 separately authorises live rollout.
Before any real customer: approve business/legal details, taxes, invoices,
refund/dispute operations, currencies, payment methods, live mappings, all existing
webhook consumers and full end-to-end subscription evidence. No live charging or
live catalogue writes are enabled by this PR. The intended free offer remains
unidentified; internal complimentary coverage is distinct from paid recognition.

## Official references

- [Clerk custom UserProfile pages](https://clerk.com/docs/nextjs/guides/customizing-clerk/adding-items/user-profile)
- [Clerk UserProfile](https://clerk.com/docs/nextjs/reference/components/user/user-profile)
- [Convex Clerk authentication](https://docs.convex.dev/auth/clerk)
- [Deployment-scoped Convex environment](https://docs.convex.dev/production/environment-variables)
- [Next.js build-time environment](https://nextjs.org/docs/app/guides/environment-variables)
- [Stripe API keys](https://docs.stripe.com/keys)
- [Checkout Sessions integration choices](https://docs.stripe.com/payments/checkout)
- [Stripe Customer Portal configuration](https://docs.stripe.com/customer-management/configure-portal)
- [Save payment methods with Elements](https://docs.stripe.com/payments/save-and-reuse?payment-ui=elements)
- [Confirm a SetupIntent](https://docs.stripe.com/js/setup_intents/confirm_setup)
- [Customer invoice defaults](https://docs.stripe.com/api/customers/update)
