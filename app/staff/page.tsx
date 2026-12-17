import Link from "next/link";
import { redirect } from "next/navigation";
import { EmailLogin } from "./email-login";
import { authConfigured, magicLinksEnabled, staffUser } from "../../src/events/auth";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./sign-in.css";

export const metadata = { title: "ITA Staff Sign-in", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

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
          {notice === "idle" && <p role="status">Your session timed out. Sign in again to continue.</p>}
          {notice === "link-expired" && (
            <p role="status">This link has expired or was already used. Request a new sign-in email below.</p>
          )}
          {authConfigured() ? (
            <EmailLogin links={links} />
          ) : (
            <p>Staff sign-in is waiting for the site’s authentication settings.</p>
          )}
        </section>
      </div>
    </main>
  );
}
