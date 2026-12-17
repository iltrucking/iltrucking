import { createHmac, timingSafeEqual } from "node:crypto";

export type EmailMethod = "link" | "code";
export type EmailState = {
  email: string;
  method: EmailMethod;
  step: "request" | "sent";
  error?: "address" | "send" | "verify";
};

export function staffAddress(value: unknown) {
  if (typeof value !== "string") return "";
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email) ? email : "";
}

export function approvedEmail(value: unknown, list: string | undefined) {
  const email = staffAddress(value);
  return Boolean(email && list?.split(",").some((entry) => staffAddress(entry) === email));
}

export const neonTokenName = "__Secure-neon-auth.session_token";
export const staffProofName = "__Host-ita-staff";

// An approved Neon identity may have an older password session. Bind the
// staff cookie to the exact session issued by one of our two email flows.
// The token and the address stay out of the proof itself.
export function emailSessionProof(email: string, token: string, secret: string) {
  const address = staffAddress(email);
  if (!address || !token || secret.length < 32) throw new Error("Invalid staff session");
  return createHmac("sha256", secret)
    .update("ita-staff-email-session-v1:")
    .update(JSON.stringify([address, token]))
    .digest("hex");
}

export function allowsStaffSession(
  user: { email: string; emailVerified: boolean } | null | undefined,
  token: string | undefined,
  proof: string | undefined,
  secret: string,
  approved: (email: string) => boolean,
) {
  if (!token || !proof || !/^[a-f0-9]{64}$/.test(proof) || user?.emailVerified !== true || !approved(user.email))
    return false;
  const expected = emailSessionProof(user.email, token, secret);
  return timingSafeEqual(Buffer.from(proof), Buffer.from(expected));
}

// Never use a caller-supplied return URL, Host or forwarded host to build an email.
export function staffOrigin(env: Record<string, string | undefined>) {
  const host =
    env.VERCEL_ENV === "production"
      ? env.VERCEL_PROJECT_PRODUCTION_URL || "iltrucking.vercel.app"
      : env.VERCEL_URL;
  const url = new URL(env.ITA_STAFF_ORIGIN || (host ? "https://" + host : "http://localhost:3000"));
  const loopback =
    !env.VERCEL && url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (!loopback && url.protocol !== "https:") ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("Invalid staff sign-in origin");
  }
  return url.origin;
}

export function supportsMagicLinks(schema: unknown) {
  if (!schema || typeof schema !== "object" || !("paths" in schema) || !schema.paths) return false;
  return Object.entries(schema.paths).some(
    ([path, methods]) => path.endsWith("/sign-in/magic-link") && !!methods?.post,
  );
}

// Only approved addresses reach this statement. Keep one row per mailbox and
// store neither the address nor any sign-in credential. Concurrent sends race
// on the same key, including across independent Vercel functions.
export const claimEmailSql = `insert into public.ita_staff_email_cooldowns as previous (mailbox, sent_at)
    values ($1, now())
    on conflict(mailbox) do update set sent_at = excluded.sent_at
    where previous.sent_at <= now() - interval '60 seconds'
    returning 1`;

export function mailboxKey(email: string, secret: string) {
  return createHmac("sha256", secret).update("ita-staff-mail:").update(email).digest("hex");
}

type Result = { error: unknown };
export type EmailProvider = {
  signIn: {
    magicLink: (input: {
      email: string;
      callbackURL: string;
      newUserCallbackURL: string;
      errorCallbackURL: string;
    }) => Promise<Result>;
    emailOtp: (input: { email: string; otp: string }) => Promise<Result>;
  };
  emailOtp: { sendVerificationOtp: (input: { email: string; type: "sign-in" }) => Promise<Result> };
};

type EmailOptions = {
  approved: (email: string) => boolean;
  claimSend: (email: string) => Promise<boolean>;
  provider: () => EmailProvider;
  origin: () => string;
};

export async function emailAccess(form: FormData, options: EmailOptions): Promise<EmailState | "authenticated"> {
  const email = staffAddress(form.get("email"));
  const method = form.get("method") === "code" ? "code" : "link";
  const sent: EmailState = { email, method, step: "sent" };
  if (!email) return { email: "", method, step: "request", error: "address" };
  if (form.get("intent") === "verify") {
    const invalid: EmailState = { email, method: "code", step: "sent", error: "verify" };
    const otp = String(form.get("otp") ?? "").trim();
    if (method !== "code" || !/^\d{6,8}$/.test(otp) || !options.approved(email)) return invalid;
    try {
      const result = await options.provider().signIn.emailOtp({ email, otp });
      return result.error ? invalid : "authenticated";
    } catch {
      return invalid;
    }
  }
  const unavailable: EmailState = { email, method, step: "request", error: "send" };
  if (form.get("intent") !== "send" || form.get("method") !== method) return unavailable;
  // A successful request must not reveal who has staff access.
  if (!options.approved(email)) return sent;
  try {
    if (!(await options.claimSend(email))) return sent;
    const auth = options.provider();
    if (method === "code") {
      const result = await auth.emailOtp.sendVerificationOtp({ email, type: "sign-in" });
      return result.error ? unavailable : sent;
    }
    const callbackURL = options.origin() + "/staff/magic-link";
    const result = await auth.signIn.magicLink({
      email,
      callbackURL,
      newUserCallbackURL: callbackURL,
      errorCallbackURL: callbackURL,
    });
    return result.error ? unavailable : sent;
  } catch {
    return unavailable;
  }
}

// Neon consumes the link and returns a short-lived session verifier. Only
// install the SDK cookies for a new, verified and currently authorized session.
export async function completeMagicLink(
  request: Request,
  options: {
    origin: () => string;
    secret: string;
    openSession:(proof:string,email:string)=>Promise<void>;
    approved: (email: string) => boolean;
    exchange: (request: Request) => Promise<Response>;
  },
) {
  const redirect = (location: string) =>
    new Response(null, {
      status: 303,
      headers: {
        location,
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  const invalid = () => redirect("/staff?notice=link-expired");
  const query = new URL(request.url).searchParams;
  const key = "neon_auth_session_verifier";
  const verifier = query.get(key);
  if (
    request.method !== "GET" ||
    query.has("error") ||
    query.getAll(key).length !== 1 ||
    !verifier ||
    verifier.length > 4096 ||
    /\s/.test(verifier)
  )
    return invalid();
  try {
    const origin = options.origin();
    const url = new URL("/staff/magic-link", origin);
    url.searchParams.set(key, verifier);
    url.searchParams.set("disableCookieCache", "true");
    // Do not let a pre-existing signed-in browser session satisfy this exchange.
    const challenge = (request.headers.get("cookie") ?? "")
      .split(";")
      .map((c) => c.trim())
      .filter((c) => /^__Secure-neon-auth\.session_(challenge|challange)=/.test(c))
      .join("; ");
    const headers = new Headers({ origin, "user-agent": request.headers.get("user-agent") ?? "" });
    if (challenge) headers.set("cookie", challenge);
    const response = await options.exchange(new Request(url, { headers }));
    if (!response.ok) return invalid();
    const data = await response.json();
    const user = data?.user;
    if (
      !data?.session?.id ||
      !user?.id ||
      data.session.userId !== user.id ||
      user.emailVerified !== true ||
      !options.approved(user.email)
    )
      return invalid();
    const cookies = response.headers.getSetCookie().filter((c) => c.startsWith("__Secure-neon-auth."));
    const prefix = neonTokenName + "=";
    const tokens = cookies.filter((c) => c.startsWith(prefix));
    if (tokens.length !== 1) return invalid();
    // Match the value Next.js reads from the next request's cookie jar.
    const token = decodeURIComponent(tokens[0].slice(prefix.length).split(";")[0]);
    const proof = emailSessionProof(user.email, token, options.secret);
    await options.openSession(proof,user.email);
    const success = redirect("/staff/dashboard");
    if (!cookies.some((c) => c.startsWith("__Secure-neon-auth.local.session_data="))) {
      success.headers.append(
        "Set-Cookie",
        "__Secure-neon-auth.local.session_data=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax",
      );
    }
    for (const cookie of cookies) success.headers.append("Set-Cookie", cookie);
    success.headers.append(
      "Set-Cookie",
      staffProofName + "=" + proof + "; Path=/; HttpOnly; Secure; SameSite=Lax",
    );
    return success;
  } catch {
    return invalid();
  }
}
