import "server-only";
import { cache } from "react";
import { database } from "../database";
import {
  checkSessionSql,
  sessionKey,
  roleFor,
  openSessionSql,
  sessionParams,
  type StaffIdentity,
} from "../staff/access";
import { cookies } from "next/headers";
import {
  allowsStaffSession,
  approvedEmail,
  neonTokenName,
  staffProofName,
  supportsMagicLinks,
  type EmailProvider,
} from "../staff/email-access";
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
  // Neon provides these email plugins at runtime.
  return auth as typeof auth & EmailProvider;
}

export async function openStaffSession(proof: string, email: string) {
  await database().query(openSessionSql, sessionParams(proof, email, process.env.NEON_AUTH_COOKIE_SECRET!));
}

export const staffUser = cache(async (): Promise<StaffIdentity | null> => {
  if (localDemo()) return { id: "practice-only", email: "practice@example.org", role: "finance" };
  if (!authConfigured()) return null;
  const jar = await cookies();
  const proof = jar.get(staffProofName)?.value;
  const token = jar.get(neonTokenName)?.value;
  if (!proof || !token) return null;
  const { data } = await eventAuth().getSession();
  if (!data?.user?.id || data.session?.userId !== data.user.id) return null;
  if (!allowsStaffSession(data.user, token, proof, process.env.NEON_AUTH_COOKIE_SECRET!, emailAllowed))
    return null;
  const { id, email } = data.user;
  const role = roleFor(email, process.env);
  if (!role) return null;
  const live = await database().query(checkSessionSql, [sessionKey(proof), id]);
  return live.length === 1 ? { id, email, role } : null;
});
