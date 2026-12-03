# Setup and accounting acceptance

The checkout and remote had no commits at the start of this cloud task. The prior project's source described in the handoff was unavailable. The current repository starts a new Next.js implementation from the supplied documents. If the earlier source becomes available, compare it with this work before extending the overlapping accounting modules.

## Local workflow

Follow the root README. The public homepage and fixture checks need no hosted database, OAuth client, or payment credentials. The homepage uses a temporary wordmark and generated hero photography. It sends visitors to the current ITA site for real schedules, registration, and membership.

## Accounting proof

- `src/accounting/invoice.ts` prepares a single invoice with distinct registration, sponsorship, and exhibitor items, using the fixture catalog's QuickBooks default rates. Confirm ITA's policy for price variations before adding overrides. The prepared operation retains the item and income-account snapshot, the request ID, the realm, and the exact request body.
- `src/accounting/sandbox.ts` contains a sandbox-only HTTP adapter. It accepts an already prepared invoice operation and a short-lived access token. It has no public route or application checkout caller. The test fixture simulates a lost response after the provider accepts the invoice and exercises resending the operation with the same request ID and body.
- `src/accounting/reconcile.ts` checks the invoice identity, billed customer, total, balance, and matching payment allocations. Its paid result describes the invoice balance based on the supplied accounting records. It does not indicate funds settlement or resolve refunds, ACH returns, credits, or voids.

## Next acceptance gate

Restore or implement staff auth and persistence, then provision an authorized ITA QuickBooks sandbox and a development database. Keep tokens in server-side secure storage. A live sandbox test needs access to `sandbox-quickbooks.api.intuit.com` and the OAuth flow needs the applicable Intuit developer and token endpoints. Configure them when authorized sandbox credentials are available.

Persist the exact prepared operation in a durable outbox before posting. Bind it to the order and realm with a uniqueness constraint. Verify that QuickBooks honors the saved request ID after a response is lost and document the provider's retry window and manual recovery procedure. Use the sandbox catalog to verify a confirmed company customer and one mixed-category invoice. Retrieve the invoice-specific hosted link and check card and ACH eligibility. Read the invoice and its linked transactions server-side to verify payment, then demonstrate funds return and accounting reconciliation for a refund. The local test suite uses fixtures for these preparations and does not exercise real QuickBooks or Supabase.
