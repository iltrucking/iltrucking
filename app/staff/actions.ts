"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { closeSessionSql, sessionKey, permits } from "../../src/staff/access";
import { database } from "../../src/database";
import {
  claimEmailSql,
  emailAccess,
  emailSessionProof,
  mailboxKey,
  neonTokenName,
  staffAddress,
  staffOrigin,
  staffProofName,
  type EmailState,
} from "../../src/staff/email-access";
import { authConfigured, emailAllowed, eventAuth, openStaffSession, staffUser } from "../../src/events/auth";
import { readEventFields } from "../../src/events/model";
import { storeEvent } from "../../src/events/storage";
import { integer, isUuid } from "../../src/staff/fields";

export async function signInByEmail(_previous: EmailState, form: FormData): Promise<EmailState> {
  const jar = await cookies();
  const previous = jar.get(neonTokenName)?.value;
  const state = await emailAccess(form, {
    approved: (email) => authConfigured() && emailAllowed(email),
    provider: eventAuth,
    origin: () => staffOrigin(process.env),
    claimSend: async (email) => {
      const mailbox = mailboxKey(email, process.env.NEON_AUTH_COOKIE_SECRET!);
      const rows = await database().query(claimEmailSql, [mailbox]);
      return rows.length === 1;
    },
  });
  if (state !== "authenticated") return state;
  // Only an OTP verification can reach this branch. The SDK must have
  // installed a fresh session cookie during that verification.
  const email = staffAddress(form.get("email"));
  const token = jar.get(neonTokenName)?.value;
  if (!token || token === previous) return { email, method: "code", step: "sent", error: "verify" };
  const proof = emailSessionProof(email, token, process.env.NEON_AUTH_COOKIE_SECRET!);
  await openStaffSession(proof, email);
  jar.set(staffProofName, proof, {
    path: "/",
    secure: true,
    httpOnly: true,
    sameSite: "lax",
  });
  redirect("/staff/dashboard");
}

export async function signOut() {
  const jar = await cookies();
  const proof = jar.get(staffProofName)?.value;
  if (proof) await database().query(closeSessionSql, [sessionKey(proof)]);
  jar.set(staffProofName, "", {
    path: "/",
    secure: true,
    httpOnly: true,
    sameSite: "lax",
    maxAge: 0,
  });
  await eventAuth().signOut();
  redirect("/staff");
}

export async function saveEvent(form: FormData) {
  const user = await staffUser();
  if (!user) redirect("/staff");
  const id = String(form.get("id") ?? "");
  const revision = Number(form.get("revision"));
  if (id && !isUuid(id)) {
    redirect("/staff/events?notice=invalid");
  }
  const route = "/staff/events/" + (id || "new");
  if (id && (!Number.isSafeInteger(revision) || revision < 1)) redirect(route + "?notice=invalid");
  let fields;
  let seatLimit;
  try {
    fields = readEventFields(form);
    seatLimit = integer(form, "seat_limit", 1, 100000);
  } catch {
    redirect(route + "?notice=invalid");
  }
  if (!permits(user.role, "checkoutLink") && form.has("external_registration_url"))
    redirect(route + "?notice=denied");
  const publish = form.get("intent") === "publish";
  let savedId;
  try {
    savedId = await storeEvent(fields, user, id ? { id, revision } : null, publish, seatLimit);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "23505") redirect(route + "?notice=duplicate");
    redirect(route + "?notice=unavailable");
  }
  if (!savedId) redirect(route + "?notice=conflict");
  revalidatePath("/staff", "layout");
  redirect("/staff/events/" + savedId + "?notice=" + (id ? "saved" : "created"));
}
