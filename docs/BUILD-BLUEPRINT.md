# ITA Website Rebuild Blueprint

Version: 1.1
Prepared: December 3, 2026
Status: Requirements captured; architecture recommended; live integrations not connected or tested.
Organization: Illinois Trucking Association (ITA), iltrucking.org
Target: Replace GrowthZone/WordPress before the confirmed GrowthZone termination date in February 2027. A January launch is a planning target, subject to access, migration scope, integration tests, and the exact cutoff date.

## 1. Outcome

Build one cloud application with a public website, staff administration, member CRM, event management, optional member portal, visual content editing, and a direct QuickBooks Online integration.

The business outcome is to remove the routine weekly process of exporting GrowthZone Accounting Transaction Reports to Excel, recreating invoices in QuickBooks, matching payments, and processing payments again when needed.

QuickBooks is the accounting authority. The application is the operational authority for memberships, contacts, events, attendees, sponsorship fulfillment, and public content. Routine completed transactions must not require re-entry. Genuine exceptions must be visible and recoverable.

This document is a build specification and decision record. It is not evidence that a payment integration or production website has been implemented.

## 2. Confirmed decisions from Chad

| Area | Confirmed requirement |
| --- | --- |
| Accounting | Direct QuickBooks Online API integration; company customers wherever possible. Existing individual accounting customers must be considered during matching. |
| Billing identity | Employer billed by default; personal billing is available. The purchaser, billing contact, payer, and attendees can be different people. |
| Payments | QuickBooks Payments is confirmed enabled for cards and ACH. Cards are preferred. Invoices must be actual QuickBooks invoices or correctly linked to them. |
| Fee items | Products/services and the chart of accounts are maintained in QuickBooks. The website does not create independent accounting fee items. |
| Event allocation | Separate QuickBooks item selectors for registrations, sponsorships, and exhibitors; selections must reflect current QuickBooks configuration. |
| Membership application | Payment at submission, then staff approval or denial. A denied paid application is refunded. This supersedes the earlier approve-then-invoice requirement. |
| Event scope | Create, duplicate, publish, and manage events, registration types, sponsors, exhibitors, tables, badges, early-bird and member/nonmember rates, substitutions, waitlists, check-in, complimentary tickets, and certificates. |
| Pricing access | Member/nonmember pricing is chosen without requiring membership proof during checkout; staff handle discrepancies later. |
| Representative events | Boxing Night and Annual Meeting are the highest-complexity and high-volume acceptance cases. |
| Member portal | Optional login for company contacts, users, invoices, receipts, and event registration; guest registration remains available. |
| Launch scope | Events, membership CRM, and the website. Storefront, advertising sales, other enrollment programs, and additional commerce follow later. |
| CRM migration | A master membership Excel workbook is the proposed company/membership source; individual contacts must also be imported under companies. The file has not yet been supplied or inspected. |
| Staff access | Approved staff have individual Staff, Manager or Financial Admin permissions. |
| Content editing | Visual page builder plus an MCP interface for Franklin to create and edit pages. |
| Marketing email | Constant Contact remains the marketing, newsletter, and alert platform. |
| Delivery | Fresh repository: https://github.com/iltrucking/iltrucking.git. Vercel is already connected to host this project. Codex and this account are the primary development and maintenance interface. |
| Branding | ITA logo, navy blue, red, and white. Event emphasis of current ITA site; contemporary visual direction informed by IMA; ATA as the association-content reference. |
| Deadline | GrowthZone ends by February 2027 at the latest; exact termination date remains unknown. |

## 3. Recommended architecture

These are recommended implementation choices, not existing infrastructure.

| Component | Recommendation and purpose |
| --- | --- |
| Application | TypeScript with Next.js, public site and custom staff admin in one repository and deployment. |
| Hosting | Vercel, connected to ITA GitHub, with isolated preview/staging and production settings. |
| Database | Managed PostgreSQL, with Supabase as the recommended starting provider. Live records belong in the database, not GitHub. |
| Identity | Neon Auth staff sign-in by email and server-side roles. Company-scoped member accounts and invitations remain a separate workflow. |
| Files | Managed object storage for logos, media, imports, exports, and generated badges/certificates. Database backups and uploaded-file backups require separate coverage. |
| Visual editor | Puck's open-source React editor with ITA-designed blocks, persisted as versioned page data in PostgreSQL. Core editor is the candidate; no Puck Cloud purchase is assumed. |
| Accounting | Server-side Intuit OAuth connection to the authorized ITA QuickBooks company. Read-only local mirrors of QuickBooks items/accounts; explicit mappings to customer and transaction IDs. |
| Background work | Durable work records, a transactional outbox, retriable queue processing, and scheduled reconciliation. Evaluate a supported Vercel queue/workflow or a managed alternative in the integration spike. |
| Marketing | Constant Contact contact/segment synchronization through its API, respecting existing subscriptions and unsubscribes. |
| Transactional email | QuickBooks for invoice email; a separate transactional delivery service for event confirmation, account invitations, and membership decisions. Provider remains to be selected. |
| Agent access | Authenticated MCP endpoint using the same validated content services as the visual editor. Franklin connection and client compatibility must be demonstrated before autonomous editing is considered delivered. |

Do not add a second headless CMS merely to store records already owned by this application. A single database and service layer should support both the staff interface and the MCP content interface.

## 4. Data ownership and accounting selections

| Data | Authority | Website behavior |
| --- | --- | --- |
| QuickBooks products/services (fee items), account references, activity state, and default rates | QuickBooks | Refresh and mirror; select existing IDs. |
| Chart of accounts and accounting classification | QuickBooks | Read and display; do not create or rewrite through event editing. |
| Customer financial identity, invoice numbering, balances, payments, credits, refunds, deposits, and fees | QuickBooks and QuickBooks Payments | Store references and synchronized status; prevent duplicate financial records. |
| Company CRM profile and contact relationships | Application, reconciled to QuickBooks billing identity | One stable company record mapped to its QuickBooks customer ID. |
| Membership application, review decision, status, category, term, and benefits | Application | Payment status remains separate from approval status. |
| Event capacity, dates, registration choices, attendee roster, sponsorship inventory, and fulfillment | Application | Financial line items reference QuickBooks items. |
| Public page layout, content, and revisions | Application | Shared versioned schema for visual editor and MCP. |
| Marketing permission and suppression | Constant Contact with recorded application consent | Never resubscribe suppressed contacts through an import. |

Event financial selectors should show: QuickBooks item name, income account, default rate, optional class/location when used, and last synchronization time. Include Refresh from QuickBooks. Inactive/missing items block new affected transactions until corrected. Historical orders retain their original item IDs and financial snapshots.

Important accounting distinction: normal invoice sales lines select a QuickBooks product/service item. That item points to the income account. The event editor should not offer an unrelated account choice that contradicts the selected item's account.

Price ownership needs one further decision: whether each early-bird/member/nonmember price is represented by an existing QuickBooks item, or whether an event stores a price rule while using a selected QuickBooks item. The latter is the initial recommendation, using the QuickBooks rate as the default and writing the actual charged price on the transaction. It requires Chad's confirmation because QuickBooks was explicitly designated the fee-item authority.

## 5. Company, contact, and payer model

Maintain distinct company, person/contact, company-contact relationship, purchaser, billing customer, billing contact, and attendee records.

- A staffer can purchase for several coworkers without becoming an attendee.
- Most purchases bill the company QuickBooks customer. Choosing personal billing uses an appropriate individual accounting customer while preserving employment links in the CRM.
- Individuals are nested visually under company profiles in the CRM; this does not imply creating a QuickBooks subcustomer for every employee.
- Retain employment history and support a contact linked to more than one company when legitimate.
- Imported QuickBooks IDs are stronger identifiers than names. Existing individual customers are not automatically merged or reparented.
- Use deterministic matches and aliases established during migration. Company names, addresses, domains, and DOT numbers can assist matching; email domain alone is insufficient.
- Guest company entry must be easy without exposing private customer lists, account balances, contact records, or billing history.
- Ambiguous matches enter a small staff exception workflow. Do not automatically bill an unrelated company based on fuzzy name similarity.
- Verify company-admin invitations before allowing access to company-wide financial history. Buying a registration as a guest does not grant company portal access.

## 6. Payment and invoice workflow

Preferred first approach: create the actual QuickBooks invoice through the Accounting API and use its QuickBooks-hosted online payment link. This places payment collection in QuickBooks and avoids duplicating the invoice. Verify this approach with ITA's account in the integration spike; eligible invoices require online payments and a valid billing email.

1. Save a durable order/application draft and reserve limited inventory when applicable.
2. Resolve the billing customer using the company mapping.
3. Snapshot selected QuickBooks item IDs, quantity, actual price, tax settings, and classification.
4. Create one QuickBooks invoice using a stable operation key and persist its ID and returned balance.
5. Present the invoice-specific QuickBooks payment link. An invoice-later event option is configurable if approved for that event.
6. Confirm financial status server-side through QuickBooks; a browser return or thank-you page is not payment proof.
7. Convert membership to paid/awaiting review or confirm the event registration according to the selected billing policy.
8. Receive and reconcile subsequent QuickBooks changes, including staff-entered payments, credits, refunds, and voids.
9. Release inventory when an unpaid reservation expires; revalidate availability before recovering an expired checkout.

If QuickBooks-hosted payment does not satisfy the required checkout/refund behavior, evaluate direct QuickBooks Payments API collection. This is a separate implementation path requiring Payments access, appropriate tokenization, and reconciliation tests. Do not label an Accounting API Payment record as proof that money was collected.

Financial invariants:

- One purchase has one canonical accounting sale. Do not post an invoice and a sales receipt for the same sale.
- Native QuickBooks invoice payments must not be recreated by the application.
- Direct payment API processing, if implemented, must link to the correct accounting transaction without charging twice.
- Payment accepted, settlement, refund requested, refund confirmed, and chargeback/return are distinct states.
- Preserve payment and refund identifiers for reconciliation and customer support.
- Deposits/fees generated by QuickBooks Payments are reconciled rather than duplicated by a custom fee/deposit writer.
- No raw card numbers or CVCs in the application database, logs, imports, or repository.
- Financial changes made directly in QuickBooks update the application; conflicting application edits must not overwrite them silently.

Refund acceptance must demonstrate both the return of money and the correct accounting effect for the chosen invoice/payment flow. Creating a refund receipt alone is not a customer refund.

## 7. Membership CRM and lifecycle

A membership application first exists as a saved draft/payment-pending record. Payment confirmation makes it ready for staff review. Payment alone does not activate approved-member benefits.

Track application review separately from membership entitlement and payment:

| Dimension | Example states |
| --- | --- |
| Review | Draft, submitted, awaiting review, approved, denied |
| Payment | Unpaid, pending, paid, partially refunded, refund pending, refunded, failed |
| Membership | Pending, active, grace period, expired, cancelled |

Approval activates membership according to the confirmed term rules. Denial of a paid application initiates the configured refund workflow; it must remain refund pending until confirmed. Preserve the application, decision, transaction, and audit history.

Admin features: company/contact search, membership categories/levels, membership-year dues mapping to QuickBooks, application queue, approval/denial, notes, status/term management, billing history, and import tools. Memberships renew January 1, prices change each year, and renewal processing remains manual outside this application for launch. Preserve historical annual dues and terms; do not build automated renewal invoicing or autopay.

January 1 renewal is confirmed. Annual dues must be versioned by membership year so price changes do not rewrite historical applications or transactions. Do not invent prorating, benefits during review, or motor-carrier dues calculations. Paid denied applications, duplicate applications, delayed ACH, and refunds after approval need explicit handling. Renewal billing remains outside launch scope.

## 8. Event management

Support event templates and duplication without carrying over attendees, paid transactions, check-ins, or sold inventory. Preserve reusable content and price-rule templates, and require revalidation of dates and QuickBooks item mappings.

Event configuration includes:

- Draft/published/closed/cancelled state, event dates in America/Chicago, location, descriptions, agenda, images, and contact.
- Separate registration, sponsorship, and exhibitor types, each with QuickBooks item mapping.
- Member/nonmember rates chosen without proof, early-bird windows, capacities, discounts, complimentary tickets, and staff overrides with audit history.
- Tables or group packages with included seats; attendees may be named later when permitted.
- Sponsorship/exhibitor inventory and included registrations, with no accidental double charge for included seats.
- Sessions or series, waitlists, attendee substitutions, cancellation/refund policy, check-in, badges, certificates, and exports.
- Logo/asset submission and fulfillment tracking where a sponsor or exhibitor package requires it.
- Single purchase containing multiple categories, with each line mapped to the right QuickBooks item.
- Atomic inventory reservations that remain correct under concurrent guest checkouts.

Per-event administration shows registrations, attendees, purchasers, billing companies, invoice/payment status, sponsorships, exhibitors, assets, capacity, and financial exceptions.

## 9. Public website and optional portal

Homepage direction: ITA branding, strong real trucking imagery, clear Join and Events actions, a prominent featured event, immediately visible upcoming events, sponsor recognition, advocacy/member value, useful resources, and recent news. Use IMA's confident scale and spacious typography as inspiration; ATA informs the association-content organization. Do not copy either site's content or design wholesale.

Preserve important existing informational content and URLs through migration or redirects. Deferred commerce modules may keep informational pages.

Launch public pages: home; event calendar and event details; registration/sponsor/exhibitor checkout; membership overview and application; company portal/login; about/contact; core resources/news; invoice-specific payment access.

Optional portal: verified company contacts, invitations, contact management, registrations, invoices, receipts, and membership status. Renewals remain a manual external process at launch. Guest registrations should not require portal adoption.

Visual editor blocks should include hero, featured event, live event list, event CTA, sponsor grid, image/text, article list, resource cards, statistics, testimonials, and contact section. Live blocks read current application data instead of copied event dates or rates.

Use draft/preview/publish, revision history, restore, and optimistic concurrency. Pages edited by staff and Franklin use the same content schema. Keep financial workflow logic in application services rather than editable page markup.

## 10. Franklin and ongoing maintenance

Implement MCP tools such as list_pages, get_page, create_page, update_page, preview_page, publish_page, restore_page_version, and list_media. Use schema validation, version checks, authenticated tool calls, and audit attribution. No arbitrary executable page content is required.

Franklin's actual client must successfully connect and perform a draft/edit/preview cycle. Do not promise compatibility merely because an MCP endpoint exists.

Codex development context should live in the repository: architecture decisions, schema/migrations, setup instructions, environment variable names without secret values, test commands, payment recovery runbooks, and deployment/rollback procedures.

Use individual staff accounts. Managers can edit prices. Only Financial Admins can manage accounting mappings, review billing details, export order data, edit checkout destinations or view the financial audit. Guest and member access remains limited to its intended records.

## 11. Reliability and operations

Use durable order/application state and outbox work committed together; stable operation IDs; deduplicated webhook inbox; safe retries; per-customer/payment concurrency controls; automatic OAuth refresh; scheduled QuickBooks change reconciliation; and an exception dashboard with retry and diagnostic details.

Use QuickBooks entity IDs for persistent mapping. Store invoice numbers as display data, not the sole duplicate-prevention mechanism.

Separate production and test credentials, databases, payment endpoints, and email settings. Preview deployments must not create production invoices or send live transactional messages.

Audit order creation, item selection, customer assignment, price override, membership decision, refund, financial synchronization, and content publication.

Test backup restoration and uploaded-file recovery. Alert on payment/accounting mismatches, disconnected QuickBooks authorization, repeated synchronization failures, and inventory inconsistencies. Alerts should direct staff to a resolvable record.

## 12. Migration and cutover

1. Inspect the master membership workbook and a contact export; produce field mappings and a preview before import.
2. Import company/contact/membership data with a repeatable batch ID and row-level exceptions.
3. Read existing QuickBooks customers and reconcile mappings. Report ambiguous companies without modifying historical accounting data.
4. Determine how to import active-event registrations, tables, sponsors, exhibitors, and open balances already created in GrowthZone, especially Boxing Night.
5. Preserve external IDs so a record can be recognized after repeated imports.
6. Dry-run migration and financial reconciliation, comparing counts and amounts.
7. Prepare public URLs, redirects, media migration, DNS, sender/domain setup, and staff training.
8. Agree a brief cutover window, freeze old registrations, import the final delta, and reconcile before opening the new checkout.
9. Keep GrowthZone exports and the final accounting report available for reference and refund/history handling.
10. Reconcile any old-system transaction already present in QuickBooks before enabling writes from its imported copy.

Historical card-payment tokens and payment-processing permissions are not presumed portable. Refund support for old GrowthZone payments must be identified before cancellation.

## 13. Build sequence and acceptance gates

| Milestone | Deliverable and acceptance |
| --- | --- |
| A. Accounting proof | Authorized sandbox connection; read existing items/accounts; match a company; create one invoice with mixed categories; obtain eligible payment link or validate an alternative; verify payment/refund path; demonstrate no duplicate sale on retries and recovery after partial failure. Begin Intuit production assessment early. |
| B. CRM foundation | Company/contact import, customer-ID mapping, paid application/review/refund states, role-based staff permissions, configurable dues/renewal rules. |
| C. Event engine | Boxing Night and Annual Meeting scenarios cover tables, attendees, member/nonmember and early-bird pricing, exhibitors, sponsorships, inventory, badges, check-in, refunds, and exports. |
| D. Website/content | Branded mobile-responsive public site, event-focused homepage, visual editor, MCP proof with Franklin, accessibility and essential URL migration. |
| E. Cutover rehearsal | Dry-run imports, active-event delta process, open balance reconciliation, backups/restore, failure recovery, staff walkthrough, and verified production configuration. |
| F. Launch | Correct accounting, staff acceptance, final migration, DNS/redirect cutover, monitored transactions, and a rollback plan before GrowthZone termination. |

A January 2027 launch is a proposed planning target with time reserved before February; it is not a committed estimate. Scope, actual access, imported data quality, and production payment eligibility determine the schedule.

Meaningful financial tests must cover successful/declined payments; abandoned checkout; duplicate requests; webhook repeats/out-of-order/missed events; a charge/payment succeeded before local persistence failed; partial/full refund; manual payment recorded in QuickBooks; item deactivation; company alias; personal billing; an assistant registering coworkers; sponsor-included seats; and simultaneous checkout for the last table.

Launch success means no routine invoice recreation or payment re-entry for supported new transactions, correct company attribution and fee-item mapping, accurate event rosters, paid applications awaiting review, and visible recoverable exceptions.

## 14. Outstanding inputs

- Current accounting company file(s). Payments is confirmed enabled for cards and ACH.
- GitHub write access and the Vercel project URL/settings. Repository confirmed: iltrucking/iltrucking; Vercel hosting is connected.
- Membership dues formula and next-year fee items by type/level; prorating/grace-period rules if required. Renewal date is January 1. Renewals are manual outside this application; automated renewal billing is excluded from launch.
- Whether event price variations are separate QuickBooks items or event-specific prices against a shared item.
- Master membership workbook, contact data source, representative event setup/registration exports, and the active-event migration scope.
- Exact GrowthZone termination date and preferred launch window.
- Transactional email sender/provider; current Constant Contact audience/list mapping.
- Existing QuickBooks class/location/tax settings and treatment of unpaid orders and refunds for this specific account.

## 15. Research references

Read on December 3, 2026. Account-specific eligibility and behavior remain to be tested. Integration proposals above are recommendations rather than vendor guarantees.

- ITA current public site: https://www.iltrucking.org/
- IMA reference: https://ima-net.org/
- ATA reference: https://www.trucking.org/
- Intuit Customer API: https://developer.intuit.com/app/developer/qbo/docs/api/accounting/most-commonly-used/customer
- Intuit Item API: https://developer.intuit.com/app/developer/qbo/docs/api/accounting/all-entities/Item
- Intuit Invoice API (InvoiceLink and online-payment settings): https://developer.intuit.com/app/developer/qbo/docs/api/accounting/all-entities/invoice
- Intuit Payment API: https://developer.intuit.com/app/developer/qbo/docs/api/accounting/all-entities/Payment
- Intuit processing/refund/reconciliation workflow: https://static.developer.intuit.com/output_html/qbpayments/docs/workflows/process-a-payment.html
- Intuit webhook reliability: https://static.developer.intuit.com/output_html/qbo/docs/develop/webhooks/best-practices.html
- Intuit request IDs: https://static.developer.intuit.com/output_html/qbo/docs/learn/learn-basic-field-definitions.html
- Intuit production access: https://static.developer.intuit.com/output_html/qbo/docs/go-live/publish-app.html
- Vercel storage: https://vercel.com/docs/storage
- Vercel queues: https://vercel.com/docs/queues
- Puck visual editor: https://puckeditor.com/docs/editor/overview
- Supabase database: https://supabase.com/docs/guides/database/overview
- Supabase backups: https://supabase.com/docs/guides/platform/backups
