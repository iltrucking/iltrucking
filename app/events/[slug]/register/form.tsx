"use client";

import { useActionState, useState } from "react";
import type { PublicOffer } from "../../../../src/events/registration";
import type { RegistrationState } from "./actions";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function RegistrationForm({ action, offers }: {
  action: (previous: RegistrationState, form: FormData) => Promise<RegistrationState>;
  offers: PublicOffer[];
}) {
  const [state, submit, pending] = useActionState(action, {});
  const [offer, setOffer] = useState(offers[0].id);
  const [units, setUnits] = useState("1");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  if (state.confirmed) return <p role="status">Your registration is confirmed.</p>;
  return <form className="event-form" action={submit}>
    <div className="event-grid-form">
      <label>Registration type
        <select name="offer_id" value={offer} onChange={(event) => setOffer(event.target.value)} required>
          {offers.map(({ id, name, price_cents }) => <option key={id} value={id}>
            {name}{price_cents === null ? "" : " · " + (price_cents === 0 ? "Free" : dollars.format(price_cents / 100) + " each")}
          </option>)}
        </select>
      </label>
      <label>Quantity<input name="units" type="number" min={1} max={100} value={units}
        onChange={(event) => setUnits(event.target.value)} required /></label>
      <label>Name<input name="purchaser_name" autoComplete="name" maxLength={180} value={name}
        onChange={(event) => setName(event.target.value)} required /></label>
      <label>Email<input name="purchaser_email" type="email" autoComplete="email" maxLength={254} value={email}
        onChange={(event) => setEmail(event.target.value)} required /></label>
    </div>
    {offers.some(({ price_cents }) => price_cents !== null && price_cents > 0) && <p>Payment is handled separately.</p>}
    {state.error && <p role="alert">{state.error}</p>}
    <button className="ita-event-cta" disabled={pending}>{pending ? "Registering…" : "Confirm registration"}</button>
  </form>;
}
