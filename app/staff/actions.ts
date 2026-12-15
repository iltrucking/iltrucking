"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { database } from "../../src/database";
import {
  claimEmailSql,
  emailAccess,
  mailboxKey,
  staffOrigin,
  type EmailState,
} from "../../src/staff/email-access";
import { authConfigured, emailAllowed, eventAuth, staffUser } from "../../src/events/auth";
import { readEventFields } from "../../src/events/model";
import { storeEvent } from "../../src/events/storage";
import { integer, isUuid } from "../../src/staff/fields";

export async function signInByEmail(_previous: EmailState, form: FormData): Promise<EmailState> {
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
  if (state === "authenticated") redirect("/staff/dashboard");
  return state;
}

function identity(form: FormData) {
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase();
  if (!emailAllowed(email)) redirect("/staff?notice=account");
  return email;
}

export async function signIn(form: FormData) {
  const email = identity(form);
  const password = String(form.get("password") ?? "");
  if (!password || password.length > 128) redirect("/staff?notice=account");
  let result;
  try {
    result = await eventAuth().signIn.email({ email, password });
  } catch {
    redirect("/staff?notice=unavailable");
  }
  if (result.error) redirect("/staff?notice=account");
  redirect("/staff/dashboard");
}

export async function enroll(form: FormData) {
  const email = identity(form);
  const name = String(form.get("name") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!name || name.length > 120 || password.length < 12 || password.length > 128)
    redirect("/staff?notice=account");
  try {
    const auth = eventAuth();
    const { error } = await auth.signUp.email({ email, name, password });
    if (!error) await auth.emailOtp.sendVerificationOtp({ email, type: "email-verification" });
  } catch {
    redirect("/staff?notice=unavailable");
  }
  redirect("/staff?notice=verify");
}

export async function sendCode(form: FormData) {
  const email = identity(form);
  try {
    await eventAuth().emailOtp.sendVerificationOtp({ email, type: "email-verification" });
  } catch {
    redirect("/staff?notice=unavailable");
  }
  redirect("/staff?notice=verify");
}

export async function verify(form: FormData) {
  const email = identity(form);
  const otp = String(form.get("otp") ?? "").trim();
  if (!/^\d{6,8}$/.test(otp)) redirect("/staff?notice=code");
  let result;
  try {
    result = await eventAuth().emailOtp.verifyEmail({ email, otp });
  } catch {
    redirect("/staff?notice=unavailable");
  }
  if (result.error) redirect("/staff?notice=code");
  redirect("/staff?notice=verified");
}

export async function signOut() {
  await eventAuth().signOut();
  redirect("/staff");
}

export async function saveEvent(form: FormData) {
  const user = await staffUser();
  if (!user) redirect("/staff?notice=verify");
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
  const publish = form.get("intent") === "publish";
  let savedId;
  try {
    savedId = await storeEvent(fields, user.id, id ? { id, revision } : null, publish, seatLimit);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "23505") redirect(route + "?notice=duplicate");
    redirect(route + "?notice=unavailable");
  }
  if (!savedId) redirect(route + "?notice=conflict");
  revalidatePath("/staff", "layout");
  redirect("/staff/events/" + savedId + "?notice=" + (id ? "saved" : "created"));
}
