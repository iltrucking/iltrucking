import "server-only";
import { approvedEmail, supportsMagicLinks, type EmailProvider } from "../staff/email-access";
import { localDemo } from "../demo";
import { createNeonAuth } from "@neon/auth/next/server";

export const emailAllowed = (email: string) => approvedEmail(email, process.env.ITA_STAFF_EMAILS);

// Neon publishes the enabled plugins for each branch. Only the capability bit
// reaches the client. A configuration change needs no rebuild or redeploy.
export async function magicLinksEnabled() {
  if (!authConfigured()) return false;
  try {
    const base = process.env.NEON_AUTH_BASE_URL!.replace(/\/+$/, "");
    const response = await fetch(base + "/open-api/generate-schema", {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(3000),
      redirect: "error",
    });
    return response.ok && supportsMagicLinks(await response.json());
  } catch {
    return false;
  }
}

export function authConfigured() {
  return Boolean(
    process.env.NEON_AUTH_BASE_URL &&
    (process.env.NEON_AUTH_COOKIE_SECRET?.length ?? 0) >= 32 &&
    process.env.ITA_STAFF_EMAILS?.trim(),
  );
}

export function eventAuth() {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  const secret = process.env.NEON_AUTH_COOKIE_SECRET;
  if (!baseUrl || !secret) throw new Error("Staff sign-in is not configured.");
  const auth = createNeonAuth({ baseUrl, cookies: { secret, sessionDataTtl: 30 }, logLevel: "silent" });
  // The SDK's server endpoint table exposes these methods but its generated plugin type is unknown.
  type AuthError = { error: unknown };
  return auth as typeof auth &
    EmailProvider & {
      emailOtp: {
        sendVerificationOtp: (input: { email: string; type: "email-verification" }) => Promise<AuthError>;
        verifyEmail: (input: { email: string; otp: string }) => Promise<AuthError>;
      };
    };
}

export async function staffUser() {
  if (localDemo()) return { id: "practice-only", email: "practice@example.org" };
  if (!authConfigured()) return null;
  const { data } = await eventAuth().getSession();
  const user = data?.user;
  return user?.emailVerified === true && emailAllowed(user.email) ? user : null;
}
