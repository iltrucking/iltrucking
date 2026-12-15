import Link from "next/link";
import { ArrowUpRight, Handshake } from "lucide-react";
import { database } from "../../../../../../src/database";
import type { Offer, Registration } from "../../../../../../src/staff/registrations";
import { usd } from "../../../../../../src/staff/orders";
import { localDemo } from "../../../../../../src/demo";
import { Empty, Panel } from "../../../components";
import { BoothMap, type Space } from "./booths";
import { OfferForm } from "./forms";

type Data = { eventId: string; offers: Offer[]; registrations: Registration[] };
export async function Types({
  eventId,
  offers,
  external,
  type,
  kind,
}: {
  eventId: string;
  offers: Offer[];
  external: boolean;
  type?: string;
  kind?: string;
}) {
  const items = (await database().query(
    "select id,name,income_name from public.ita_qbo_items where active order by name",
    [],
  )) as { id: string; name: string; income_name: string }[];
  return (
    <Panel title="Pricing & registration types">
      {!localDemo() && !external && (
        <p className="workspace-notice">
          Enter 0 to accept free registrations online. For paid sales,{" "}
          <Link href={"/staff/events/" + eventId + "?edit=1"}>add an external registration link</Link> until
          QuickBooks is connected.
        </p>
      )}
      <p className="workspace-help">
        Create a separate type for each ticket, team, sponsor level or booth category. Set a unit limit for booths
        to enable the assignment map.
      </p>
      <div className="workspace-subsection">
        <details open={!offers.length || !!kind} key={kind ?? "new"}>
          <summary>Add a registration type</summary>
          <OfferForm
            items={items}
            event={eventId}
            kind={kind === "exhibitor" || kind === "sponsorship" ? kind : undefined}
          />
        </details>
        {offers.map((o) => (
          <details key={o.id} open={o.id === type}>
            <summary>
              {o.name} · {o.price_cents == null ? "Price needed" : usd(o.price_cents)} · {o.reserved_units}
              {o.unit_limit ? " / " + o.unit_limit : ""} booked
              {!o.active
                ? " · Retired"
                : o.price_cents && o.price_cents > 0 && !items.some((i) => i.id === o.item_id)
                  ? " · Item needed"
                  : ""}
            </summary>
            <OfferForm items={items} event={eventId} offer={o} />
          </details>
        ))}
      </div>
    </Panel>
  );
}
export function Sponsors({ eventId, offers, registrations }: Data) {
  const levels = offers.filter((o) => o.kind === "sponsorship");
  const href = "/staff/events/" + eventId + "/registrations";
  return (
    <>
      <div className="section-heading-staff">
        <h2>Sponsorships</h2>
        <Link className="workspace-button workspace-secondary" href={href + "?area=types&kind=sponsorship"}>
          Add sponsor level
        </Link>
      </div>
      {!levels.length && (
        <Panel>
          <Empty>Create a sponsorship level to start tracking companies, packages and availability.</Empty>
        </Panel>
      )}
      {levels.map((o) => {
        const rows = registrations.filter((r) => r.offer_id === o.id && r.status !== "cancelled");
        return (
          <Panel key={o.id}>
            <div className="section-heading-staff">
              <h2>
                <Handshake size={20} /> {o.name}
              </h2>
              <Link href={href + "?area=types&type=" + o.id}>
                {o.reserved_units}
                {o.unit_limit ? " / " + o.unit_limit : ""} booked · Edit level
              </Link>
            </div>
            {!rows.length && <Empty>No bookings at this level yet.</Empty>}
            {rows.map((r) => (
              <Link
                className="roster-row"
                href={r.order_id ? "/staff/orders/" + r.order_id : href + "?booking=" + r.id + "#" + r.id}
                key={r.id}
              >
                <div className="pair">
                  <strong>{r.company_name || r.purchaser_name}</strong>
                  <small>{[r.purchaser_name, r.purchaser_email].filter(Boolean).join(" · ")}</small>
                </div>
                <span>
                  {r.units} × {r.unit_price_cents == null ? "Not priced" : usd(r.unit_price_cents)}
                </span>
                <span className={"tag " + (r.status === "confirmed" ? "teal" : "amber")}>{r.status}</span>
                <ArrowUpRight size={16} />
              </Link>
            ))}
          </Panel>
        );
      })}
    </>
  );
}
export async function Booths({
  eventId,
  offers,
  registrations,
  type,
  slot,
}: Data & { type?: string; slot?: string }) {
  const zones = offers.filter((o) => o.kind === "exhibitor");
  const zone = zones.find((o) => o.id === type) ?? zones[0];
  const href = "/staff/events/" + eventId + "/registrations";
  if (!zone)
    return (
      <Panel title="Exhibit booths">
        <p className="workspace-help">
          Create an exhibitor type with the number of booths you have available. Staff can then hold spaces and
          place confirmed exhibitors.
        </p>
        <Link href={href + "?area=types&kind=exhibitor"} className="workspace-button workspace-subsection">
          Set up booths
        </Link>
      </Panel>
    );
  const bookings = registrations
    .filter((r) => r.offer_id === zone.id && r.status === "confirmed")
    .map(
      ({ id, company_id, company_name, order_id, purchaser_name, purchaser_email, units, unit_price_cents }) => ({
        id,
        company_id,
        company_name,
        order_id,
        purchaser_name,
        purchaser_email,
        units,
        unit_price_cents,
      }),
    );
  const spaces = (await database().query(
    "select id,position,registration_id from public.ita_booth_spaces where event_id=$1 and offer_id=$2 order by position",
    [eventId, zone.id],
  )) as Space[];
  return (
    <>
      <div className="section-heading-staff">
        {zones.length > 1 ? (
          <form className="workspace-form workspace-filter">
            <input type="hidden" name="area" value="booths" />
            <label>
              Booth type
              <select key={zone.id} name="type" defaultValue={zone.id}>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name}
                  </option>
                ))}
              </select>
            </label>
            <button className="workspace-button workspace-secondary">Show</button>
          </form>
        ) : (
          <h2>Exhibit hall</h2>
        )}
        <div className="workspace-actions">
          <Link className="link" href={href + "?area=types&type=" + zone.id}>
            Edit inventory <ArrowUpRight size={15} />
          </Link>
          <a className="workspace-button workspace-secondary" href={href + "/export"}>
            Export roster CSV
          </a>
        </div>
      </div>
      {zone.unit_limit ? (
        <BoothMap
          key={zone.id + ":" + zone.unit_limit + ":" + slot}
          offer={{ name: zone.name, active: zone.active, id: zone.id, unit_limit: zone.unit_limit }}
          eventId={eventId}
          initial={Number(slot)}
          spaces={spaces}
          bookings={bookings}
        />
      ) : (
        <Panel>
          <p>Set a unit limit for {zone.name} to create its assignment map.</p>
        </Panel>
      )}
    </>
  );
}
