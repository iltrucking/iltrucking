import { authConfigured, emailAllowed, eventAuth, openStaffSession } from "../../../src/events/auth";
import { completeMagicLink, staffOrigin } from "../../../src/staff/email-access";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return completeMagicLink(request, {
    origin: () => staffOrigin(process.env),
    openSession: openStaffSession,
    secret: process.env.NEON_AUTH_COOKIE_SECRET ?? "",
    approved: (email) => authConfigured() && emailAllowed(email),
    exchange: (request) =>
      eventAuth()
        .handler()
        .GET(request, { params: Promise.resolve({ path: ["get-session"] }) }),
  });
}
