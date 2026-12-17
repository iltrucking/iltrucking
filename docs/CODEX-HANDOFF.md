# ITA rebuild: continue in Codex

Updated December 3, 2026. Read `docs/BUILD-BLUEPRINT.md` for the full requirements and research. The user is Chad, ITA Marketing.

> Historical handoff. See [current setup](SETUP.md) for the deployed Neon application, roles, financial controls and QuickBooks boundaries. See the [workspace guide](../README.md) for the Excel and CSV contact importer.

## Project and actual progress

- Remote repository: https://github.com/iltrucking/iltrucking.git. It was verified empty on December 3, 2026, default branch `main`.
- Vercel is connected to host this repository according to Chad. No source has been pushed and no deployment has been triggered.
- The app's create-thread transfer tool failed. Continue here without asking the user to manually carry files between Work and Codex.
- An initial Next.js/TypeScript build now exists: event-focused public homepage, protected staff layout/sign-in, company/contact creation, membership type/year dues setup, event draft creation and separate QBO item mappings, accounting connection/catalog screen, Intuit OAuth and encrypted token storage/refresh, paginated read-only catalog synchronization, verified durable webhook inbox, invoice builder/client, and membership state logic.
- `supabase/migrations/202612030001_foundation.sql` defines the initial operational tables, row-level access, accounting catalog mirroring, token-refresh lease, atomic webhook inbox/outbox, and financial snapshot protection. It has NOT been applied to a database.
- TypeScript checks, all 19 automated tests, and a production build passed. A local server launch was blocked by the workspace (EPERM), so live browser/HTTP verification could not run. A self-contained homepage preview was exported from the actual production HTML with its compiled CSS. No live QuickBooks API, payment, refund, Supabase login/database, or financial reconciliation acceptance has run.
- The local Git repository has been initialized on main with the user-supplied GitHub origin. Source has not been pushed.
- Direct package registry networking was blocked. Dependencies were installed successfully from available cached packages and a lockfile exists. Current dependency/security verification online is a production release gate.
- The GitHub connector reported `pull: true`, `push: false`. Direct `git clone` failed because github.com could not resolve. Write authorization and Git connectivity still need resolving before publication.
- No Supabase project, Intuit developer app, actual credentials, or company authorization has been supplied or provisioned.
- See `docs/SETUP.md` for environment setup, exact current limitations, and the next acceptance milestone. The public homepage still routes event registrations and joining to the existing ITA/GrowthZone pages until replacement checkout is ready. A text wordmark is used pending the official logo asset.

## Confirmed latest decisions

1. QuickBooks Online is the accounting source of truth: company billing customers wherever possible; all products/services (fee items), chart of accounts, invoices, payments, balances, and refunds.
2. QuickBooks Payments is enabled for cards AND ACH. Cards should be the preferred method.
3. Company billing is the default; personal billing is optional. Purchaser, billing contact, payer, and attendees can be different people. Guest registration must remain easy.
4. Individuals belong under company CRM profiles. This does not mean every individual should be a QuickBooks subcustomer.
5. Membership application payment happens FIRST, then staff review. Approval activates membership; denial requires a real refund and accounting reconciliation. Payment and approval are separate states.
6. Membership terms renew January 1. Prices change annually. Preserve dues by membership year. Renewals remain MANUAL OUTSIDE this app at launch; do not build renewal automation or autopay now.
7. Events need attendee, table/team, sponsor, and exhibitor registration; included tickets; early-bird and member/nonmember rates; waitlists; substitutions; check-in; badges; certificates. Boxing Night and Annual Meeting are the hardest acceptance cases.
8. Do not require proof of membership to choose member pricing; ITA staff handle discrepancies afterward.
9. Each event's registration/sponsorship/exhibitor configuration selects existing QuickBooks items from refreshed dropdowns and displays their income accounts. Do not create a second accounting catalog.
10. All staff are equal admins, with individual accounts. Optional company portal; guest checkout still works.
11. Visual page builder plus authenticated MCP content tools for Franklin. The editor and agent must share a versioned content schema. Client compatibility must be demonstrated.
12. Constant Contact stays the marketing/newsletter/alert platform.
13. Launch includes events, membership CRM, and a well-designed website. Other program commerce/storefront modules come later.
14. CRM import should start from ITA's master membership Excel workbook, plus contacts. The workbook has not been provided or read. Historical/active-event migration still needs definition.
15. Branding: ITA logo, navy blue, red, white. Keep events prominent. References: https://ima-net.org/ (modern style), https://www.trucking.org/ (association direction), current https://www.iltrucking.org/ (event emphasis).
16. GrowthZone ends by February 2027 at the latest. Exact cutoff date is unconfirmed. Aim for a launch with migration/testing buffer.

## Next implementation step

Inspect this folder and the remote, preserve the implemented foundation, and run npm run check. Resolve database/account setup, Git write/connectivity, and supported dependency verification. Keep the requirements in this repository. Do not present the foundation as a finished platform or a connected payment integration.

Start with a tested accounting integration proof: company matching, current QuickBooks items/accounts, a mixed-category order, the correct invoice, invoice-specific hosted payment eligibility, server-verified payment, refund behavior, and retry/recovery without duplicate invoices or charges. Use a sandbox first. The preferred launch approach is an actual QBO invoice followed by its native hosted payment link; it is not yet tested for ITA's account.

Recommended starting architecture: Next.js/TypeScript, Vercel, managed PostgreSQL/Supabase, custom admin, Puck visual editor if suitable, durable outbox/queue, webhooks plus scheduled reconciliation, authenticated MCP content interface. These remain recommendations, not installed or completed integrations.

## Open inputs

- One ITA QuickBooks company file or multiple? No file ID is known.
- Supabase project setup and Intuit developer app/credentials; authorize through normal account flows, never paste credentials into source.
- Actual membership dues formula/types and annual pricing data.
- Price variation ownership: separate QBO items for member/nonmember/early-bird versus event-specific prices using a shared QBO item. Shared item plus event rules was recommended but NOT confirmed.
- Exact GrowthZone end date, active-event exports, master membership workbook, contact import, Vercel project URL, official logo asset.

Proceed with independent implementation work while collecting these inputs. Never claim a real financial integration passed until it has been exercised against the relevant authorized account or sandbox.
