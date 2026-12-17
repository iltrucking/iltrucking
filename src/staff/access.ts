import { createHash } from "node:crypto";
import { approvedEmail, mailboxKey } from "./email-access.ts";

export type StaffRole = "staff" | "manager" | "finance";
export type StaffIdentity = { id: string; email: string; role: StaffRole };
export type Capability = "pricing" | "accounting" | "financialExport" | "audit" | "checkoutLink";

export function roleFor(email: string, env: Record<string, string | undefined>): StaffRole | null {
  // A role list cannot authorize a new mailbox on its own.
  if (!approvedEmail(email, env.ITA_STAFF_EMAILS)) return null;
  if (approvedEmail(email, env.ITA_FINANCIAL_ADMIN_EMAILS)) return "finance";
  if (approvedEmail(email, env.ITA_MANAGER_EMAILS)) return "manager";
  return "staff";
}

export function permits(role: StaffRole, capability: Capability) {
  switch (capability) {
    case "pricing":
      return role === "manager" || role === "finance";
    case "accounting":
    case "financialExport":
    case "audit":
    case "checkoutLink":
      return role === "finance";
    default:
      return false;
  }
}

export function canSaveOffer(role: StaffRole, form: FormData) {
  return permits(role, "pricing") && (!form.has("item_id") || permits(role, "accounting"));
}

export const idleMinutes = 30;
export const sessionKey = (proof: string) => createHash("sha256").update(proof).digest("hex");

// Create a row only after the provider validates a link or a one-time code.
// Use a digest of the app cookie, never a credential, as the database key.
export const openSessionSql = `
  with expired as (
    delete from public.ita_staff_sessions where last_active_at<=now()-interval '${idleMinutes} minutes'
  )
  insert into public.ita_staff_sessions(session_hash,mailbox_hash)
  values($1,$2) returning 1`;

export const sessionParams = (proof: string, email: string, secret: string) => [
  sessionKey(proof),
  mailboxKey(email.trim().toLowerCase(), secret),
];

// Ordinary reads and automatic prefetches must never extend the deadline.
// The first authorized request binds the staff ID used by database audit triggers.
export const checkSessionSql = `
  with active as (
    select session_hash from public.ita_staff_sessions
    where session_hash=$1 and (actor is null or actor=$2)
      and last_active_at>now()-interval '${idleMinutes} minutes'
  ), bind_actor as (
    update public.ita_staff_sessions s set actor=$2 from active
    where s.session_hash=active.session_hash and s.actor is null
  )
  select 1 from active`;

export const touchSessionSql = `
  update public.ita_staff_sessions set last_active_at=now()
  where session_hash=$1 and actor=$2 and last_active_at>now()-interval '${idleMinutes} minutes'
  returning 1`;

export const closeSessionSql = "delete from public.ita_staff_sessions where session_hash=$1";
