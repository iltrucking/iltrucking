# Illinois Trucking Association

The ITA rebuild serves the mirrored public website and a Neon-backed staff workspace.

## Start developing

Use Node.js 24 and npm. From the repository root:

```sh
npm ci --cache /tmp/iltrucking-npm
npm run dev -- --hostname 0.0.0.0 --port 3000
```

The homepage is at `/`. Run `npm run check` for type checking, database and accounting fixture tests, and the production build. To check the production output locally, run `npm run start -- --hostname 0.0.0.0 --port 3000` after the build.

## Try registration with fictional data

Run `npm run demo` on Node 24 in a checkout with no DATABASE_URL or NEON_AUTH_BASE_URL. Visit [the practice event](http://127.0.0.1:3000/events/practice/register) and [the staff workspace](http://127.0.0.1:3000/staff/dashboard). This local development command uses an in-memory PGlite database with a practice staff identity. Restarting the process resets the data. Keep it on the loopback interface and use fictional details only.

1. Choose two admissions, a Gold sponsorship and an exhibit booth. The example totals $1,700 with four included seats. Type **Triple G** and select the Joliet company. Enter a fictional buyer, billing email and guest names. Simulate the payment.
2. From **Inbox**, open **Company matches** and verify the order. Compare guest selection, alternate names, location, contact, phone and USDOT. Link the Joliet company. The private aliases stay inside the CRM. Linking a company never sends a customer to QuickBooks.
3. Open **Orders**, find the order number, and inspect the three invoice lines and the local invoice preview. Export the CSV for review only. The report includes cancelled and simulated rows with their status, with one row per order item. It is not an import file.
4. Try an unlisted company on the [free workshop](http://127.0.0.1:3000/events/workshop/register). Approve a new prospect and save a contact. Set a follow-up date under **Opportunities**. Booked value is based on confirmed registrations. Attendance requires a guest check-in.
5. In **Companies**, open a company and choose **Manage matches** to manage private aliases and the sandbox customer link. Public listing is opt-in under **Edit company**. Only the name, city, region and an opaque directory reference are returned publicly.

## Staff workspace

At [staff sign-in](https://iltrucking.vercel.app/staff), enter an approved staff email and select **Email me a sign-in link**. Open the single-use link to go to the dashboard. Choose **Use a one-time code instead** if you prefer to enter a code. Staff access requires an approved email address. See [staff access setup](docs/SETUP.md#staff-access) for Neon Auth settings and staff changes.

Approved addresses start with Staff permissions. Managers can also edit pricing and inventory. Financial Admins can manage external checkout links, local QuickBooks mappings, invoice previews, order exports and [financial history](/docs/SETUP.md#permissions-and-inactivity). Staff sessions expire after 30 minutes of inactivity. The web app has no live QuickBooks connection.

- **Overview** shows confirmed activity by the date booked in Central time. Select seats, booked value or non-member seats and compare 7, 14 or 30 days. **Inbox** lists company matches, membership calls, waitlists and events that need registration setup. Search the workspace with Ctrl+K or Command+K.
- **Events** lists upcoming events and drafts. Choose **Add Event**, save a draft, set **Pricing & types**, then use **Edit event** to publish. **Roster** includes status and name filters, quick check-in, undo and CSV export.
- **Sponsors** and **Pricing & types** share one inventory. Select **Add sponsorship** to enter the title, customer-facing description, unit price and total quantity. Choose **Unlimited** for an uncapped item. New sponsorships start with zero seats. Set included seats when the package comes with admission. Confirmed bookings reduce availability and cancellations release units. The list shows ITA bookings only. Use **Edit** to change an item or uncheck **Available for new bookings** to retire it.
- **Booths** shows a separate grid for each exhibitor type with a unit limit. Use **List** to find a company. A hold takes one unit off sale in ITA checkout. Assign confirmed exhibitors to open or held spaces. The roster CSV includes assigned space numbers alongside each registration type. Removing an assignment keeps the booking. Cancelling a booking clears its assignments. The numbering is for staff use and does not map an actual venue or update an external booking site.
- **Companies** holds membership details, contacts, internal notes and event history. Use the three-dot menu to edit or drop an active or lapsed membership. Confirming a drop sets the status to Inactive. Edit the record to reactivate it.
- **Import companies** in Companies or Opportunities accepts Excel (.xlsx) up to 5 MB and CSV UTF-8 up to 900 KB. Download the [blank Excel template](public/ITA-company-contacts.xlsx). Keep the headers in row 1 and use up to 5,000 data rows. Excel imports read the first sheet only, with up to 5 MB of extracted data. Enter Company name and Membership status for each company. Member means active. Non-member, Prospect, Lapsed and Inactive are also supported. Keep member numbers and ZIP codes as text.
- **Include contacts** adds people to the same CRM. Use one row for each contact, repeating the exact company name. Enter first and last names. Email, phone, job title and primary designation are optional. Use Yes for at most one primary. Status and the other company fields can be blank on additional rows. A company with no contacts needs just one row. Keep all rows for each company in the same file.
- Review proposed changes by company. Existing company updates require selection, including when adding contacts. New companies start private. Matching contacts are skipped and existing primary contacts stay in place. Resolve conflicting details, ambiguous matches and rows marked Check before retrying. Blank optional fields, omitted companies, directory preferences and QuickBooks links stay unchanged.
- **Opportunities** opens the Prospect hub. The default list shows all CRM prospects, even without registrations. Use Event guests for confirmed non-member bookings or filter by check-ins, membership status or follow-up date. Record an activity or schedule the next conversation from either view. The company retains its history after joining. Saving activity does not send email.
- The visual builder supports click-to-edit copy, links, and images on mirrored pages. Select **Page content** to search the list of editable elements. The shared top banner has its own image upload, copy, call-to-action, draft, and publication history.

Vercel applies the Neon schema during its build. For local development, configure a development database in `.env.local` and run `npm run db:migrate`. An event's optional external registration URL overrides its public Register button. With an empty URL, only active options explicitly priced at $0 can be submitted publicly outside practice mode. Blank prices are unpublished. Keep current external registration links for paid events. A guest order holds its submitted company information for staff review. The CRM association is a separate decision and never blocks registration. See [sandbox setup](docs/SETUP.md) for the QuickBooks test path and remaining launch checks.

- [Build blueprint](docs/BUILD-BLUEPRINT.md)
- [Prior project handoff](docs/CODEX-HANDOFF.md)
- [Setup and accounting acceptance](docs/SETUP.md)
