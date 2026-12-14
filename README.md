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
2. Open **Company review** and verify the order. Compare guest selection, alternate names, location, contact, phone and USDOT. Link the Joliet company. The private aliases stay inside the CRM. Linking a company never sends a customer to QuickBooks.
3. Open **Orders**, find the order number, and inspect the three invoice lines and the local invoice preview. Export the CSV for review only. The report includes cancelled and simulated rows with their status, with one row per order item. It is not an import file.
4. Try an unlisted company on the [free workshop](http://127.0.0.1:3000/events/workshop/register). Approve a new prospect and save a contact. Set a follow-up date under **Opportunities**. Booked value is based on confirmed registrations. Attendance requires a guest check-in.
5. In **CRM**, open a company to manage its private aliases and sandbox customer link. Public listing is opt-in under **Company and membership details**. Only the name, city, region and an opaque directory reference are returned publicly.

## Staff workspace

Sign in at `/staff` using a verified Neon Auth email in `ITA_STAFF_EMAILS`. The linked Vercel project supplies `DATABASE_URL` and `NEON_AUTH_BASE_URL`. Configure `NEON_AUTH_COOKIE_SECRET` as a sensitive Vercel variable.

- CRM records company and membership details, contacts, internal notes, and linked event registrations.
- The Events dashboard lists upcoming events, drafts, and roster totals. Use **Add Event** to create a draft. Each event has a **Registrations** tab for registration types, reservations, waitlists, attendee check-in, and roster export.
- The visual builder supports click-to-edit copy, links, and images on mirrored pages. The shared top banner has its own image upload, copy, call-to-action, draft, and publication history.

Vercel applies the Neon schema during its build. For local development, configure a development database in `.env.local` and run `npm run db:migrate`. An event's optional external registration URL overrides its public Register button. With an empty URL, only active options explicitly priced at $0 can be submitted publicly outside practice mode. Blank prices are unpublished. Keep current external registration links for paid events. A guest order holds its submitted company information for staff review. The CRM association is a separate decision and never blocks registration. See [sandbox setup](docs/SETUP.md) for the QuickBooks test path and remaining launch checks.

- [Build blueprint](docs/BUILD-BLUEPRINT.md)
- [Prior project handoff](docs/CODEX-HANDOFF.md)
- [Setup and accounting acceptance](docs/SETUP.md)
