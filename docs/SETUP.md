# Registration and QuickBooks testing

## Three distinct environments

- **Local practice** is available through `npm run demo`. See the [practice walkthrough](../README.md). No real data, sign-in, API credentials, charges or email. The practice staff identity can only access disposable data. The demo fails closed in development if Neon is configured. The production build ignores the practice switch.
- **Neon development** uses verified staff accounts and a dedicated database. Supply DATABASE_URL, NEON_AUTH_BASE_URL, NEON_AUTH_COOKIE_SECRET and ITA_STAFF_EMAILS via private settings. Run `npm run db:migrate` on an isolated database before testing. Migrations 001–010 run in one transaction. The Vercel prebuild hook also applies them when configured. Verify separate branches and backups before deploying. Never run the practice fixtures against Neon.
- **Intuit sandbox** is the only API environment implemented. No public or staff action sends an invoice, payment, customer, credit or refund to Intuit. Live payment and settlement remain disconnected. An existing external registration URL still takes priority.

## Staff access

1. The linked Vercel project supplies `DATABASE_URL` and `NEON_AUTH_BASE_URL`. Set a random `NEON_AUTH_COOKIE_SECRET` of at least 32 characters as a sensitive variable. Store `ITA_STAFF_EMAILS` as a Vercel Secret containing the comma-separated list of individual staff addresses. Manage Production and Preview separately. To add or remove staff, replace the complete list in the appropriate environment and redeploy. The app checks the list again when someone opens a link and on protected requests.
2. In the corresponding Neon branch, enable **Magic Link** under **Settings → Better Auth**. Add `https://iltrucking.vercel.app` as a trusted domain. For another deployment, use the exact HTTPS origin and set `ITA_STAFF_ORIGIN` if it differs from the Vercel project URL. If Magic Link registration is disabled for new users, provision their Neon accounts first.
3. Start at `/staff`. The app checks the branch's enabled sign-in methods. If it cannot confirm Magic Link support it offers an emailed code. Keep email OTP available for staff who have trouble with links. The staff site accepts one-time links and emailed sign-in codes only. It has no account setup or password form. Staff must use a fresh link or code when switching from a previous sign-in method.

Neon manages link expiration and single use. If a link has expired or was already opened, request a new one. The app limits sign-in emails to one request per minute per approved mailbox. The database stores a keyed hash and timestamp for that limit. Keep links and sign-in codes private.

### Permissions and inactivity

Every account must appear in `ITA_STAFF_EMAILS`. Add the two higher role lists as sensitive server environment variables in [Vercel project settings](https://vercel.com/il-trucking/iltrucking/settings/environment-variables). Use comma-separated individual email addresses. Redeploy the relevant environment after any change. A missing or empty role list grants no extra access. If an address is on both role lists, Financial Admin takes precedence.

| Access | Additional list | What the role can do |
| --- | --- | --- |
| Staff | None | Work with CRM, contacts, imports, membership, events, registrations, rosters, check-in and website content. View registration prices, order totals and status. |
| Manager | `ITA_MANAGER_EMAILS` | All Staff tasks plus editing prices, product availability and quantities. Existing accounting mappings are preserved. |
| Financial Admin | `ITA_FINANCIAL_ADMIN_EMAILS` | All Manager tasks plus external registration destinations, local sandbox customer and item mapping, billing details, invoice previews, financial CSV exports and the financial audit. |

A fresh sign-in is required when first deploying these controls. Every protected request checks the verified identity, staff list and server-side session. Sessions expire after 30 minutes of inactivity. Activity in an open staff tab refreshes the session, with updates limited to one per 30 seconds per tab. Background reads do not extend it. Sign-out revokes the ITA session. The isolated local demo has a Financial Admin practice identity.

The append-only history at `/staff/audit` records ITA pricing and item changes, customer links, checkout destinations (host only), order and registration changes, sandbox catalog refreshes and financial CSV export counts from installation onward. Changes and their audit entries commit together. The view resolves staff IDs to approved addresses using keyed hashes when available. A removed account or rotated cookie secret can leave just the user ID. Database owners remain trusted. The log does not cover independent activity inside QuickBooks.

No web route accepts an Intuit credential or calls the accounting provider. Sandbox requests are limited to catalog reads and a validated invoice adapter for isolated testing. Keep banking, reports, refunds, credits and adjustments in QuickBooks. Cancelling an ITA order only releases the registration. Before any live integration, require Financial Admin authorization and audit entries for connecting or disconnecting a company and explicitly authorized financial operations. Bind any automated checkout to a validated ITA order.

## Access to arrange

An Intuit developer app with QuickBooks Online Accounting access, a US sandbox company and its realm ID are the starting point. Obtain development OAuth credentials and grant the app access to the sandbox company. QuickBooks Payments access is a separate scope for a direct charge experiment. Verify availability and onboarding with Intuit before assuming that a sandbox invoice will provide a payable hosted link.

Keep the client secret, refresh token and access token out of chat, the repository, browser code and logs. The current one-shot catalog check uses a short-lived sandbox access token obtained through an authorized Intuit development flow. Automatic OAuth sign-in and renewal are pending.

## Check the catalog

Use Node 24. Set QBO_SANDBOX_REALM_ID and QBO_SANDBOX_ACCESS_TOKEN through a private environment or ignored .env.local. Run `npm run qbo:catalog` for a read-only count. It sends GET queries to the sandbox host for active customers, accounts and items. Only company customers with a company name and display name are included. Jobs and individual-only rows are excluded. Items require an active income account. Check the counts against the sandbox before saving.

To populate the Financial Admin sandbox catalog, point ITA_SANDBOX_DATABASE_URL at the same **isolated development database** used by the staff app, then run `npm run qbo:catalog -- --apply`. This replaces the local snapshot atomically, disables missing records and refuses a different realm. It never edits QuickBooks. Catalog records stay separate from public directory listings. Open Orders to check potential duplicate customer names. The CRM company page lets staff search and link one existing sandbox customer. Map each event offer to an existing item under Registrations. Production customer imports, class and tax policy are still outstanding.

## Accounting checks before any live sales

1. The public form records one order with an immutable price per item. The server checks revision, availability, event mode and capacity inside a transaction. Directory selection is a hint. All guest orders require staff company review in this build. Staff can link a prospect, save an alias or approve a new company. No public name is authority to post an invoice.
2. The local order preview uses the saved order rates, a verified company link and the checked item and income-account references. Practice payments are simulated inside the local database. They do not exercise the payment processor. The review CSV should never be imported into QBO.
3. Validate the sandbox invoice creation adapter against Intuit with one approved mixed order. Add a durable, unique posting record per realm and order, retry verification, expiring holds, abandoned invoice handling and the hosted payment step before connecting it to guest checkout. Confirm fees, tax, class, dates and product mappings with finance. Test declines, refunds and a lost response with the same operation ID.
4. For an unknown company, prove that a separately authorized Payments transaction can later be applied to a verified customer without generating a duplicate sale. If unavailable, keep using the established external checkout until finance approves another workflow. Never use a shared placeholder customer or silently create new customers.
5. Verify status on the server against the invoice, customer, amount, currency and actual linked payments. A zero balance alone cannot establish collection. Track pending ACH, returns, reversals, refunds, fees and settlement separately. Test confirmation delivery, reconciliation and a rollback before turning on paid sales.

Run `npm run check` for type checking, local database and accounting tests, and a production build. Fixture tests do not contact Intuit.
