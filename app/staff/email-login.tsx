"use client";

import { useActionState, useEffect, useState } from "react";
import { Mail, MailCheck } from "lucide-react";
import type { EmailState } from "../../src/staff/email-access";
import { signInByEmail } from "./actions";

function Resend({
  email,
  method,
  action,
  disabled,
}: {
  email: string;
  method: EmailState["method"];
  action: (form: FormData) => void;
  disabled: boolean;
}) {
  const [remaining, setRemaining] = useState(60);
  useEffect(() => {
    if (!remaining) return;
    const timer = window.setTimeout(() => setRemaining(remaining - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);
  return (
    <form className="access-links" action={action} onSubmit={() => setRemaining(60)}>
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="method" value={method} />
      <input type="hidden" name="intent" value="send" />
      <button disabled={disabled || remaining > 0}>
        {remaining ? "Send again in " + remaining + "s" : "Send again"}
      </button>
      <a href="/staff">Use another email</a>
    </form>
  );
}

export function EmailLogin({ links }: { links: boolean }) {
  const initial: EmailState = { step: "request", email: "", method: links ? "link" : "code" };
  const [state, submit, pending] = useActionState(signInByEmail, initial);
  const [useCode, selectCode] = useState(!links);
  if (state.step === "sent") {
    const link = state.method === "link";
    return (
      <>
        <div className="access-sent" role="status">
          <MailCheck size={24} aria-hidden="true" />
          <h2>Check your inbox</h2>
          <p>
            If <strong>{state.email}</strong> is approved for staff access, you’ll receive{" "}
            {link
              ? "a one-time sign-in link. Open it to go straight to your dashboard."
              : "a one-time sign-in code. Enter it below."}
          </p>
        </div>
        {!link && (
          <form className="event-form" action={submit}>
            <input type="hidden" name="email" value={state.email} />
            <input type="hidden" name="method" value="code" />
            <input type="hidden" name="intent" value="verify" />
            <label>
              Sign-in code
              <input
                name="otp"
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6,8}"
                autoComplete="one-time-code"
                maxLength={8}
                required
              />
            </label>
            {state.error === "verify" && (
              <p role="alert">That code didn’t work. Use your most recent code or request a new one.</p>
            )}
            <button className="event-button" disabled={pending}>
              {pending ? "Please wait…" : "Sign in"}
            </button>
          </form>
        )}
        <Resend email={state.email} method={state.method} action={submit} disabled={pending} />
      </>
    );
  }
  return (
    <>
      <p className="access-hint">
        {useCode
          ? "We’ll email you a one-time code to enter here."
          : "Open a one-time link in your email to go straight to the staff dashboard."}
      </p>
      <form action={submit} className="event-form" aria-busy={pending}>
        <input type="hidden" name="intent" value="send" />
        <input type="hidden" name="method" value={useCode ? "code" : "link"} />
        <label>
          Staff email
          <input
            name="email"
            type="email"
            maxLength={254}
            defaultValue={state.email}
            autoComplete="email"
            placeholder="you@iltrucking.org"
            required
          />
        </label>
        {state.error === "address" && <p role="alert">Enter a valid staff email address.</p>}
        {state.error === "send" && state.method === (useCode ? "code" : "link") && (
          <p role="alert">We couldn’t send that email. Try again in a minute.</p>
        )}
        <button className="event-button staff-email-button" disabled={pending}>
          <Mail size={18} aria-hidden="true" />
          {pending ? "Requesting email…" : useCode ? "Email me a code" : "Email me a sign-in link"}
        </button>
      </form>
      {links && (
        <button type="button" disabled={pending} className="access-alternate" onClick={() => selectCode(!useCode)}>
          {useCode ? "Use an email link instead" : "Use a one-time code instead"}
        </button>
      )}
      <p className="access-note">Only approved staff email addresses can access this workspace.</p>
    </>
  );
}
