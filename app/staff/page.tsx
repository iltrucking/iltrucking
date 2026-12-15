import Link from "next/link";
import { redirect } from "next/navigation";
import { EmailLogin } from "./email-login";
import { authConfigured, magicLinksEnabled, staffUser } from "../../src/events/auth";
import { enroll, sendCode, signIn, verify } from "./actions";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./sign-in.css";

export const metadata = { title: "ITA Staff Sign-in", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const notices: Record<string, string> = {
  "link-expired": "This link has expired or was already used. Request a new sign-in email below.",
  account: "Sign-in failed. Check your email and password and verify your staff email if needed.",
  unavailable: "Staff sign-in is temporarily unavailable.",
  verify: "Check your staff email for the verification code. If it hasn’t arrived, request a code.",
  code: "The code could not be verified. Try the most recent code.",
  verified: "Your email is verified. Sign in to manage events.",
};

export default async function StaffSignIn({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const [user, links] = await Promise.all([staffUser(), magicLinksEnabled()]);
  if (user) redirect("/staff/dashboard");
  const { notice } = await searchParams;
  return (
    <main className="staff-login">
      <div className="staff-login-wrap">
        <div className="staff-login-image" aria-hidden="true" />
        <section className="event-shell staff-shell staff-login-card" aria-labelledby="staff-login-title">
          <Link href="/" className="staff-login-brand">
            <span aria-hidden="true" />
            <b>
              Illinois Trucking<small>Association</small>
            </b>
          </Link>
          <h1 id="staff-login-title">Staff sign-in</h1>
          {typeof notice === "string" && Object.hasOwn(notices, notice) && <p role="status">{notices[notice]}</p>}
          {authConfigured() ? (
            <>
              <EmailLogin links={links} />
              <details open={notice === "account" || notice === "verified"}>
                <summary>Sign in with a password</summary>
                <form className="event-form" action={signIn}>
                  <label>
                    Staff email
                    <input name="email" type="email" autoComplete="email" required />
                  </label>
                  <label>
                    Password
                    <input name="password" type="password" autoComplete="current-password" required />
                  </label>
                  <button className="event-button">Sign in</button>
                </form>
              </details>
              <details open={notice === "verify" || notice === "code"}>
                <summary>Set up or verify staff access</summary>
                <form className="event-form" action={enroll}>
                  <label>
                    Name
                    <input name="name" autoComplete="name" maxLength={120} required />
                  </label>
                  <label>
                    Staff email
                    <input name="email" type="email" autoComplete="email" required />
                  </label>
                  <label>
                    Password (at least 12 characters)
                    <input
                      name="password"
                      type="password"
                      autoComplete="new-password"
                      minLength={12}
                      maxLength={128}
                      required
                    />
                  </label>
                  <button className="event-button">Create staff sign-in</button>
                </form>
                <form className="event-form" action={verify}>
                  <label>
                    Staff email
                    <input name="email" type="email" autoComplete="email" required />
                  </label>
                  <label>
                    Email verification code
                    <input
                      name="otp"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      minLength={6}
                      maxLength={8}
                    />
                  </label>
                  <div className="event-actions">
                    <button className="event-button">Verify email</button>
                    <button className="event-button" formAction={sendCode}>
                      Send verification code
                    </button>
                  </div>
                </form>
              </details>
            </>
          ) : (
            <p>Staff sign-in is waiting for the site’s authentication settings.</p>
          )}
        </section>
      </div>
    </main>
  );
}
