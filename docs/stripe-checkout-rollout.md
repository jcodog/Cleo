# Stripe Elements checkout rollout

JCN-253 changes the test-only community checkout to Checkout Sessions with
`ui_mode=elements`, `CheckoutElementsProvider`, Payment Element and Express
Checkout Element. The server adapter pins `2026-09-30.endive`. Live keys and
live webhook events remain rejected. JCN-242 is the separate live release gate.

## Account evidence, 29 October 2026

Read-only inspection through the connected Stripe integration found:

| Environment | Product and recurring Price | Existing webhook |
| --- | --- | --- |
| Cleo live, `acct_1QsyFxE1O7ChWNwx` | `prod_SpXiCl2PJ8aHD7`, `price_1RtscmE1O7ChWNwxZGKD5Rn1`, GBP 4.99/month (499 minor units) | `we_1RtsPXE1O7ChWNwx4KfMTTjJ`, `https://cleoai.cloud/webhooks/stripe`, `2025-07-30.basil` |
| Cleo shared test mode | No Products or Prices | No endpoints |
| Cleo Dev Sandbox, `acct_1RGgwvE1e1YdqDQQ` | New `prod_VX3KxV0lTiLijQ`, `price_1UVzEKE1e1YdqDQQ2ET4LiZ4`, GBP 4.99/month (499 minor units) | Existing Svix `we_1RtrP6E1e1YdqDQQz7cAkRA5` preserved; new Convex `we_1UVzFRE1e1YdqDQQiKOxjur2`, `2026-09-30.endive` |

The connector initially reported a legacy GBP 999/month sandbox Price, but its
Product could not be retrieved using the configured sandbox key. Direct API
inspection verified that key's account identity and found no active Premium
Product. The new Product and Price above were created through that verified key
with stable idempotency keys and approved in the existing dev Convex registry.
An unused setup Product with a custom ID unsupported by the current registry,
and its Price, were archived before approving the final pair.

Neither existing destination has been deleted, repointed or upgraded. Their
consumers must be identified before any future change. Both have limited event
subscriptions and are not evidence that the Convex billing handler receives
invoice, refund, dispute or asynchronous payment events.

## Application configuration

Use one Cleo-owned test environment consistently. For the existing Dev Sandbox:

1. Verify the existing approved GBP 4.99/month (499 minor units) licensed recurring Price above.
   Create a new Price only when a new commercial offer is intended. Preserve
   legacy Prices and their subscribers.
2. Set `STRIPE_EXPECTED_ACCOUNT_ID=acct_1RGgwvE1e1YdqDQQ` and that sandbox's
   `sk_test_` key in the intended development Convex deployment. Never commit keys.
3. Follow the [Premium Guild publication steps](#premium-guild-publication).
   Keep historical Product and Price mappings enabled for renewals.
4. Set the matching `pk_test_` key as `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` in the
   dashboard. The `/account` identity check rejects a mismatched backend account;
   Stripe also requires the browser key to match the session's account.
5. Set the canonical HTTPS dashboard origin in `CLEO_DASHBOARD_ORIGIN` and add a
   dedicated development webhook at `/stripe-community-webhook` on that Convex
   deployment's `.convex.site` origin. Use `2026-09-30.endive` and the complete
   event list in [community integration setup](community-integrations.md#stripe-test-setup).
   Store its signing secret as `STRIPE_WEBHOOK_SECRET` in that deployment.
6. Configure Customer Portal invoice, payment-method and cancellation access.
   Confirm payment method settings and applicable wallet domains. Then enable
   `STRIPE_TEST_CHECKOUT_ENABLED=true` in development only.

The maintainer configured the matching test keys. The dev deployment
`compassionate-goose-199` now has the expected sandbox account, approved Price,
HTTPS localhost return origin and new dedicated endpoint signing secret. The
dashboard has a test publishable key. `STRIPE_TEST_CHECKOUT_ENABLED` remains
false. Default sandbox Portal configuration `bpc_1UVzOcE1e1YdqDQQVzDremJy` is
active with invoice history, payment-method updates and end-of-period cancellation.
After the approved local integration preview reached the existing development
watcher, the signed no-op HTTP probe returned **204**. The earlier deployed action
had rejected the probe; no signature checks were weakened. This proves the
configured handler accepts a correctly signed request, not that Stripe has
delivered a subscription lifecycle event. No real sandbox payment, wallet
authorisation, redirect or Stripe-originated billing delivery is verified yet.

## Consolidated implementation, 30 October 2026

PRs #277, #282 and #283 and the original hosted-account commit are preserved on
`feat/cleo-dashboard-account-billing`. Only that development branch and `main`
remain.

The official Cleo server may now purchase or receive Premium. Fresh purchaser
authority remains required; the official ID confers no Discord permissions.
Independent-community role qualification and notification destination checks
remain separate. Existing internal `guildEntitlementGrants` support scoped,
expiring `complimentary` coverage with a staff issuer, reason and idempotency
key. Tests prove this coverage grants Premium to the official server without
creating paid activations, announcements or Supporter recognition.

The intended existing free offer is **awaiting maintainer confirmation**. The
maintainer confirmed it may be an internal grant rather than a Stripe promotion.
No code, coupon, promotion or replacement offer has been created, and no new
redemption UI is enabled. Verified zero-cost Stripe subscriptions also remain
distinct from paid recognition. Actual payment acceptance stays under JCN-241.

## Staff sandbox catalogue

`/staff/billing/products` lists real sandbox Products, with paginated detail and
Price views. It supports product creation/editing/archival, new recurring or
one-time Prices, default changes, Price archival and explicit Premium mapping.
Changing the Stripe default does not publish a Price. Catalogue archival
withdraws affected offers and preserves the historical mappings.

All catalogue operations are pinned to Cleo Dev Sandbox
`acct_1RGgwvE1e1YdqDQQ` and require the same configured account ID and a test key.
Writes additionally require `STRIPE_CATALOGUE_WRITES_ENABLED=true`, an active
admin/superadmin explicitly listed in `STRIPE_CATALOGUE_MANAGER_IDS`, typed
confirmation and a separately verified signed Clerk session token. The token is
bound to the current Clerk user/session and recent factor verification. Convex
filters `fva` from its identity object, so it is not used as a freshness proxy.
The Clerk issuer must be configured, and the Convex identity must retain `sid`.
Missing evidence fails closed. Sign in again or use Clerk reverification when
the financial session is stale.

Operation records bind actor, account, idempotency key and normalized terms.
Leases fence concurrent requests. Ambiguous writes retain their request key;
after 23 hours they require Stripe investigation rather than repeating an
expired Stripe idempotency key. Session tokens and secrets are not stored in
these audit records. No catalogue gate or production configuration was changed.

References: [Clerk session claims](https://clerk.com/docs/guides/sessions/session-tokens),
[Convex and Clerk](https://docs.convex.dev/auth/clerk),
[Stripe catalogue rules](https://docs.stripe.com/products-prices/manage-prices),
[Stripe amount units](https://docs.stripe.com/currencies).

## Premium Guild publication

1. Roll out the backend schema and functions before the dashboard in a coordinated
   maintenance window. The old dashboard uses the retired single-offer action.
   Keep new checkout disabled during migration. No existing mapping or previous
   environment setting publishes a Price automatically.
2. As an authorised catalogue manager, open `/staff/billing/products` and select
   the sandbox Product. To retain the previous offer, verify Product
   `prod_VX3KxV0lTiLijQ` and Price `price_1UVzEKE1e1YdqDQQ2ET4LiZ4` against
   the intended GBP 4.99 monthly terms. Use **Map Premium** only if unmapped.
3. Choose **Publish to Premium Guild** and confirm the sandbox change. Repeat
   only for the active positive licensed recurring Prices intended for sale.
   Each grants the same guild capabilities. Verify the selected Prices in staff
   detail before enabling the development checkout gate. No Price ID environment
   variable or redeployment is needed for later changes.
4. **Remove from sale** stops new purchases. Existing Stripe sessions retain
   their original terms. Never disable the historical mapping to stop sales.
   The guild listing shows the verified publication snapshot. For changes
   made directly in Stripe, withdraw and republish to refresh the snapshot.
   Checkout verifies the account and displays current Stripe Product and Price terms.
   Each account supports 100 simultaneous published offers. Before rollout,
   withdraw excess offers if necessary. Historical mappings need no migration.
   Sync the backend before building Preview. Its read-only Premium view probe
   requires the includeOffers argument to reach the authentication guard.
5. Legacy reservations with a saved session use its single Stripe line item.
   Existing subscriptions retain their recorded pair. If an older pending
   reservation has neither a session nor a provable price, wait for recovery to close it
   after expiry before starting a new checkout. Never guess a replacement Price.

## Payment and entitlement boundaries

Session creation checks the authenticated Clerk purchaser, current Discord
identity and fresh Owner/Administrator authority. The approved recurring Price
is fetched from Stripe and checked against the configured account and Product.
The reservation and stable Stripe idempotency key prevent duplicate checkout
creation. A reload resumes the original consent choices; a verified Stripe
expiration releases the reservation. Ambiguous responses keep it fenced.

Payment details stay inside Stripe Elements. No payment-method allowlist is
submitted. Stripe decides transaction eligibility from its account settings,
currency, country, device and subscription support. A configured method is not
a promise it will appear for every customer.

The confirmation screen checks Stripe status for the authenticated purchaser
and community. It never grants access. Signed webhooks reconcile current Stripe
subscription, invoice, successful PaymentIntent and charge evidence under the
existing transactional lease. Delayed invoice events use the current latest
invoice. Replay receipts prevent duplicate application. Refunds, disputes and
early fraud warnings conservatively revoke coverage; revocation remains sticky
pending operator investigation. Existing expiry and bounded grace rules remain.
Purchasing never creates Discord ownership or management authority.

## Evidence required before the first real customer

Every row remains a launch gate until its evidence is recorded in JCN-241/JCN-242.

| Gate | Required evidence |
| --- | --- |
| Business settings | Cleo account identity, verification requirements, charge/payout readiness, bank destination, public business/support details, statement descriptor and customer-facing policies reviewed by the maintainer. |
| Tax | Business owner/accountant determines applicable VAT/sales-tax obligations, registrations, product classification, customer location collection and inclusive/exclusive pricing. Configure and test tax calculation only after those decisions; this PR does not enable automatic tax or establish tax compliance. |
| Customer billing | Correct authenticated purchaser/customer association; receipts and invoices; working Portal payment-method updates and cancellation, including after guild access loss; clear renewal and cancellation terms. |
| Price and currencies | Approved Cleo GBP 4.99/month (499 minor units) live Product/Price confirmed. Do not imply other currencies are supported without explicitly configured Prices and transaction tests. Preserve historical subscription mappings. |
| Payment methods | Cleo Dashboard settings, eligible recurring methods and wallet domains reviewed. Test actual card success, decline and authentication, eligible wallets, redirects, cancellation and delayed success/failure on supported devices. |
| Billing lifecycle | A real sandbox purchase, signed Convex webhook, matching payment evidence and guild entitlement; replay/reordering; renewal; failed collection and grace expiry; scheduled/immediate cancellation; entitlement expiry; refund, dispute and early fraud warning. Record Stripe IDs and resulting Convex state without secrets. |
| Operations | Confirm current consumers of both legacy webhook destinations. Verify new endpoint signatures, retries, monitoring, secret rotation and reconciliation recovery. Assign refund/dispute response ownership and document manual review of sticky revocation. |
| Release | Required checks and maintainer review complete; JCN-241 acceptance recorded; explicit JCN-242 approval for a separately reviewed live-capable adapter and production configuration. This test-only PR cannot accept a real charge. |

Official references: [Checkout Elements](https://docs.stripe.com/payments/accept-a-payment?payment-ui=elements&api-integration=checkout),
[dynamic payment methods](https://docs.stripe.com/payments/payment-methods/dynamic-payment-methods),
[Customer Portal](https://docs.stripe.com/customer-management),
[payment method domains](https://docs.stripe.com/payments/payment-methods/pmd-registration),
[Stripe Tax setup](https://docs.stripe.com/tax/set-up),
[tax registrations](https://docs.stripe.com/tax/registering),
[webhook handling](https://docs.stripe.com/webhooks), and
[dispute handling](https://docs.stripe.com/disputes/how-disputes-work).
