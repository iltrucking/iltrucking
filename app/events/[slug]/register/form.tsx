"use client";

import { useActionState, useState } from "react";
import type { PublicOffer } from "../../../../src/events/checkout";
import type { RegistrationState } from "./actions";
import { CompanyPicker } from "./company-picker";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = (cents: number) => dollars.format(cents / 100);
const seats = (count: number) => count === 1 ? "1 seat" : count + " seats";

export function RegistrationForm({ action, offers, practice }: {
  action: (previous: RegistrationState, form: FormData) => Promise<RegistrationState>;
  offers: PublicOffer[];
  practice: boolean;
}) {
  const [state, submit, pending] = useActionState(action, {});
  const [qty, setQty] = useState<Record<string, number>>({});
  const [fields, setFields] = useState<Record<string, string>>({});
  const field = (name: string) => ({
    name, value: fields[name] ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setFields({ ...fields, [name]: e.target.value }),
  });
  const cart = offers.filter(o => qty[o.id] > 0);
  const total = cart.reduce((sum,o) => sum + qty[o.id] * o.price_cents, 0);
  const count = cart.reduce((sum,o) => sum + qty[o.id] * o.seats_per_unit, 0);
  const extraNames = (fields.attendees || "").split("\n").filter(s => s.trim()).length > count;
  if (state.receipt) return <section className="booking-card booking-receipt" role="status">
    <h2>{practice ? "Practice registration complete" : "Your registration is confirmed"}</h2>
    <p>Order <strong>#{state.receipt.reference}</strong> · {money(state.receipt.total)}</p>
    <p>{practice ? "This registration used sample data. No money was collected or sent to QuickBooks." :
      "This is a free registration. Keep your order number for check-in."}</p>
    {practice && <a href="/staff/review">Open company review →</a>}
  </section>;

  return <form action={submit} className="event-form ita-booking">
    <div className="booking-sections">
      <section className="booking-card">
        <h2><span>1</span>Choose your items</h2>
        {offers.map((o) => {
          const available = Math.max(0, Math.min(100, o.remaining ?? 100));
          const units = qty[o.id] ?? 0;
          const change = (amount: number) => setQty({ ...qty, [o.id]: Math.min(available,Math.max(0,Math.trunc(amount))) });
          return <div className="booking-offer" key={o.id}>
            <div className="booking-info"><label htmlFor={o.id}>{o.name}</label>
              {o.description && <p className="booking-description">{o.description}</p>}
              <small>{o.price_cents ? money(o.price_cents) : "Free"} · {o.seats_per_unit ? seats(o.seats_per_unit) + " included" : "No seats included"}
              {o.remaining !== null && o.remaining > 0 && (o.kind === "sponsorship" || o.remaining <= 10) ? " · " + o.remaining + " available" : ""}</small>
            </div>
            <input type="hidden" name={"rev-" + o.id} value={o.revision} />
            {available ? <div className="booking-stepper">
              <button type="button" aria-label={"Remove one " + o.name} disabled={!units} onClick={() => change(units-1)}>−</button>
              <input id={o.id} name={"qty-" + o.id} type="number" inputMode="numeric" min={0} max={available}
                value={units} onFocus={e => e.target.select()} onChange={e => change(Number(e.target.value))} />
              <button type="button" aria-label={"Add one " + o.name} disabled={units >= available} onClick={() => change(units+1)}>+</button>
            </div> : <small>Sold out</small>}
          </div>;
        })}
      </section>
      <section className="booking-card">
        <h2><span>2</span>Your company</h2>
        <p>Members and guests are welcome. Enter your company even if it isn’t listed.</p>
        <CompanyPicker />
      </section>
      <section className="booking-card">
        <h2><span>3</span>Contact &amp; guests</h2>
        <div className="event-grid-form">
          <label>Your full name<input {...field("purchaser_name")} autoComplete="name" maxLength={180} required /></label>
          <label>Your email<input {...field("purchaser_email")} autoComplete="email" type="email" maxLength={254} required /></label>
        </div>
        <label>Billing email (if different)<input {...field("billing_email")} type="email" maxLength={254} /></label>
        {(count > 0 || fields.attendees) && <label>Attendee names (optional)
          <small>One per line, including yourself if attending. You can provide names to ITA later.</small>
          <textarea {...field("attendees")} maxLength={12000} rows={3} /></label>}
      </section>
    </div>
    <aside className="booking-card booking-cart" aria-label="Order summary">
      <h2>Order summary</h2>
      <div aria-live="polite">
        {!cart.length && <p>Select an item to get started.</p>}
        {cart.map(o => <div key={o.id}><span>{qty[o.id]} × {o.name}</span><strong>{money(qty[o.id] * o.price_cents)}</strong></div>)}
        <div className="booking-total"><span>Total</span><strong>{money(total)}</strong></div>
        <small>{seats(count)} included</small>
      </div>
      {practice && <p className="booking-test">Practice only. Use fictional details. No charges, invoices or emails will be sent.</p>}
      {extraNames && <p role="alert">You entered more names than available seats.</p>}
      {state.error && <p role="alert">{state.error}</p>}
      <button className="ita-event-cta" disabled={pending || extraNames || !cart.length}>
        {pending ? "Saving…" : !cart.length ? "Choose an item" : total ? "Simulate payment · " + money(total) : "Confirm free registration"}
      </button>
    </aside>
  </form>;
}
