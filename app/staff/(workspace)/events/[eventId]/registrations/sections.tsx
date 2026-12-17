import Link from "next/link";
import { ArrowUpRight, Info } from "lucide-react";
import { requireStaff } from "../../../../../../src/staff/guard";
import { permits } from "../../../../../../src/staff/access";
import { database } from "../../../../../../src/database";
import type { Offer, Registration } from "../../../../../../src/staff/registrations";
import { usd } from "../../../../../../src/staff/orders";
import { localDemo } from "../../../../../../src/demo";
import { Empty, Panel } from "../../../components";
import { BoothMap, type Space } from "./booths";
import { Catalog } from "./catalog";

type Data = { eventId: string; offers: Offer[]; registrations: Registration[] };
export async function Products({
  eventId,
  offers,
  registrations,
  external,
  type,
  kind,
  sponsors,
}: Data & {
  external: boolean;
  type?: string;
  kind?: string;
  sponsors: boolean;
}) {
  const user = await requireStaff();
  const finance = permits(user.role, "accounting");
  const canPrice = permits(user.role, "pricing");
  const items = (
    finance
      ? await database().query(
          "select id,name,income_name from public.ita_qbo_items where active order by name",
          [],
        )
      : []
  ) as { id: string; name: string; income_name: string }[];
  const products = sponsors ? offers.filter((o) => o.kind === "sponsorship") : offers;
  const rows = registrations
    .filter((r) => r.kind === "sponsorship" && r.status !== "cancelled")
    .sort((a, b) => a.offer_name.localeCompare(b.offer_name));
  const href = "/staff/events/" + eventId + "/registrations";
  return (
    <>
      <Catalog
        key={sponsors ? "sponsors" : "types"}
        eventId={eventId}
        sponsors={sponsors}
        offers={products}
        canPrice={canPrice}
        finance={finance}
        items={items}
        type={type}
        kind={kind}
      >
        {external ? (
          <p className="catalog-note">
            <Info size={17} />
            <span>Registration uses an external website. Quantities reflect ITA bookings only.</span>
          </p>
        ) : (
          !localDemo() && (
            <p className="catalog-note">
              <Info size={17} />
              <span>
                Free items can be booked here. For paid items,{" "}
                {finance ? (
                  <Link href={"/staff/events/" + eventId + "?edit=1"}>add an external registration link</Link>
                ) : (
                  "ask a Financial Admin to set up an external link"
                )}{" "}
                until QuickBooks payments are connected.
              </span>
            </p>
          )
        )}
      </Catalog>
      {sponsors && (
        <Panel title="Sponsor bookings">
          {!rows.length ? (
            <Empty>No sponsor bookings yet.</Empty>
          ) : (
            rows.map((r) => (
              <Link
                className="roster-row"
                href={r.order_id ? "/staff/orders/" + r.order_id : href + "?booking=" + r.id}
                key={r.id}
              >
                <span className="pair">
                  <strong>{r.company_name || r.purchaser_name}</strong>
                  <small>
                    {r.offer_name} · {r.units} ×{" "}
                    {r.unit_price_cents == null ? "Not priced" : usd(r.unit_price_cents)}
                  </small>
                  {r.company_name && (
                    <small>{[r.purchaser_name, r.purchaser_email].filter(Boolean).join(" · ")}</small>
                  )}
                </span>
                <span className={"tag " + (r.status === "confirmed" ? "teal" : "amber")}>{r.status}</span>
                <ArrowUpRight size={16} />
              </Link>
            ))
          )}
        </Panel>
      )}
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
  const canPrice = permits((await requireStaff()).role, "pricing");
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
        {canPrice && (
          <Link href={href + "?area=types&kind=exhibitor"} className="workspace-button workspace-subsection">
            Set up booths
          </Link>
        )}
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
            {canPrice ? "Edit inventory" : "View inventory"} <ArrowUpRight size={15} />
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
