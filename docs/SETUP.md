# Registration and QuickBooks testing

## Three distinct environments

- **Local practice** is available through `npm run demo`. See the [practice walkthrough](../README.md). No real data, sign-in, API credentials, charges or email. The practice staff identity can only access disposable data. The demo fails closed in development if Neon is configured. The production build ignores the practice switch.
- **Neon development** uses verified staff accounts and a dedicated database. Supply DATABASE_URL, NEON_AUTH_BASE_URL, NEON_AUTH_COOKIE_SECRET and ITA_STAFF_EMAILS via private settings. Run `npm run db:migrate` on an isolated database before testing. Migrations 001–005 run in one transaction. The Vercel prebuild hook also applies them when configured. Verify separate branches and backups before deploying. Never run the practice fixtures against Neon.
- **Intuit sandbox** is the only API environment implemented. No public or staff action sends an invoice, payment, customer, credit or refund to Intuit. Live payment and settlement remain disconnected. An existing external registration URL still takes priority.

## Access to arrange

An Intuit developer app with QuickBooks Online Accounting access, a US sandbox company and its realm ID are the starting point. Obtain development OAuth credentials and grant the app access to the sandbox company. QuickBooks Payments access is a separate scope for a direct charge experiment. Verify availability and onboarding with Intuit before assuming that a sandbox invoice will provide a payable hosted link.

Keep the client secret, refresh token and access token out of chat, the repository, browser code and logs. The current one-shot catalog check uses a short-lived sandbox access token obtained through an authorized Intuit development flow. Automatic OAuth sign-in and renewal are pending.

## Check the catalog

Use Node 24. Set QBO_SANDBOX_REALM_ID and QBO_SANDBOX_ACCESS_TOKEN through a private environment or ignored .env.local. Run `npm run qbo:catalog` for a read-only count. It sends GET queries to the sandbox host for active customers, accounts and items. Only company customers with a company name and display name are included. Jobs and individual-only rows are excluded. Items require an active income account. Check the counts against the sandbox before saving.

To populate staff dropdowns, point ITA_SANDBOX_DATABASE_URL at the same **isolated development database** used by the staff app, then run `npm run qbo:catalog -- --apply`. This replaces the local snapshot atomically, disables missing records and refuses a different realm. It never edits QuickBooks. Catalog records stay separate from public directory listings. Open Orders to check potential duplicate customer names. The CRM company page lets staff search and link one existing sandbox customer. Map each event offer to an existing item under Registrations. Production customer imports, class and tax policy are still outstanding.

## Accounting checks before any live sales

1. The public form records one order with an immutable price per item. The server checks revision, availability, event mode and capacity inside a transaction. Directory selection is a hint. All guest orders require staff company review in this build. Staff can link a prospect, save an alias or approve a new company. No public name is authority to post an invoice.
2. The local order preview uses the saved order rates, a verified company link and the checked item and income-account references. Practice payments are simulated inside the local database. They do not exercise the payment processor. The review CSV should never be imported into QBO.
3. Validate the sandbox invoice creation adapter against Intuit with one approved mixed order. Add a durable, unique posting record per realm and order, retry verification, expiring holds, abandoned invoice handling and the hosted payment step before connecting it to guest checkout. Confirm fees, tax, class, dates and product mappings with finance. Test declines, refunds and a lost response with the same operation ID.
4. For an unknown company, prove that a separately authorized Payments transaction can later be applied to a verified customer without generating a duplicate sale. If unavailable, keep using the established external checkout until finance approves another workflow. Never use a shared placeholder customer or silently create new customers.
5. Verify status on the server against the invoice, customer, amount, currency and actual linked payments. A zero balance alone cannot establish collection. Track pending ACH, returns, reversals, refunds, fees and settlement separately. Test confirmation delivery, reconciliation and a rollback before turning on paid sales.

Run `npm run check` for type checking, local database and accounting tests, and a production build. Fixture tests do not contact Intuit.
