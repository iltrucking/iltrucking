# Illinois Trucking Association

The ITA rebuild serves the mirrored public website and a Neon-backed staff workspace.

## Start developing

Use Node.js 24 and npm. From the repository root:

```sh
npm ci --cache /tmp/iltrucking-npm
npm run dev -- --hostname 0.0.0.0 --port 3000
```

The homepage is at `/`. Run `npm run check` for type checking, database and accounting fixture tests, and the production build. To check the production output locally, run `npm run start -- --hostname 0.0.0.0 --port 3000` after the build.

## Staff workspace

Sign in at `/staff` using a verified Neon Auth email in `ITA_STAFF_EMAILS`. The linked Vercel project supplies `DATABASE_URL` and `NEON_AUTH_BASE_URL`. Configure `NEON_AUTH_COOKIE_SECRET` as a sensitive Vercel variable.

- CRM records company and membership details, contacts, internal notes, and linked event registrations.
- Events supports drafts, publication, and event seat limits. Registration types support attendees, tables or teams, sponsors, and exhibitors. Staff can record reservations, manage a waitlist, check in named attendees, and export a roster.
- The visual builder supports click-to-edit copy, links, and images on mirrored pages. The shared top banner has its own image upload, copy, call-to-action, draft, and publication history.

Vercel applies the Neon schema during its build. For local development, configure a development database in `.env.local` and run `npm run db:migrate`. An event's optional external registration URL overrides its public Register button. With an empty URL, visitors can register for active registration types through the site, and their reservations appear on the staff roster. Payment is handled separately. The QuickBooks integration is exercised with local accounting fixtures.

- [Build blueprint](docs/BUILD-BLUEPRINT.md)
- [Prior project handoff](docs/CODEX-HANDOFF.md)
- [Setup and accounting acceptance](docs/SETUP.md)
