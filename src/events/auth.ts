import "server-only";
import { localDemo } from "../demo";
import { createNeonAuth } from "@neon/auth/next/server";

export const emailAllowed = (email: string) => process.env.ITA_STAFF_EMAILS?.split(",")
  .some((entry) => entry.trim().toLowerCase() === email.trim().toLowerCase()) ?? false;

export function authConfigured() {
  return Boolean(process.env.NEON_AUTH_BASE_URL && (process.env.NEON_AUTH_COOKIE_SECRET?.length ?? 0) >= 32 &&
    process.env.ITA_STAFF_EMAILS?.trim());
}

export function eventAuth() {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  const secret = process.env.NEON_AUTH_COOKIE_SECRET;
  if (!baseUrl || !secret) throw new Error("Staff sign-in is not configured.");
  const auth = createNeonAuth({ baseUrl, cookies: { secret, sessionDataTtl: 30 }, logLevel: "silent" });
  // The SDK's server endpoint table exposes these methods but its generated plugin type is unknown.
  type AuthError = { error: unknown };
  return auth as typeof auth & {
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
  return user?.emailVerified && emailAllowed(user.email) ? user : null;
}
