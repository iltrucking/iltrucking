"use client";

import { useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, CircleCheck, Handshake, Pencil, Plus, Store, Ticket, Users } from "lucide-react";
import { offerKinds } from "../../../../../../src/staff/fields";
import type { Offer } from "../../../../../../src/staff/registrations";
import { EditorActions, SidePanel } from "../../../editor";
import { saveOfferAction } from "../../../mutations";
import "./catalog.css";

type Kind = Offer["kind"];
type Item = { id: string; name: string; income_name: string };
type Edit = { offer?: Offer; kind: Kind };
const categories = {
  attendee: { label: "Ticket", icon: Ticket, tone: "blue" },
  "table or team": { label: "Table or team", icon: Users, tone: "green" },
  sponsorship: { label: "Sponsorship", icon: Handshake, tone: "purple" },
  exhibitor: { label: "Exhibit booth", icon: Store, tone: "orange" },
};
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

function Inventory({ offer: o }: { offer: Offer }) {
  const used = o.reserved_units + o.held_units;
  const left = o.unit_limit === null ? null : Math.max(0, o.unit_limit - used);
  return (
    <div className="item-inventory">
      <strong>
        {!o.active
          ? "Retired"
          : left === null
            ? "Unlimited"
            : left === 0
              ? "Sold out"
              : left + " of " + o.unit_limit}
      </strong>
      {o.unit_limit !== null && left !== null && (
        <span className="stock-meter" aria-hidden="true">
          <i style={{ width: (o.active ? (100 * left) / o.unit_limit : 0) + "%" }} />
        </span>
      )}
      <small>
        {o.reserved_units} booked{o.held_units > 0 ? " · " + o.held_units + " held" : ""}
      </small>
    </div>
  );
}

export function Catalog({
  eventId,
  offers,
  items,
  canPrice,
  finance,
  sponsors = false,
  type,
  kind,
  children,
}: {
  eventId: string;
  offers: Offer[];
  items: Item[];
  canPrice: boolean;
  finance: boolean;
  sponsors?: boolean;
  type?: string;
  kind?: string;
  children?: ReactNode;
}) {
  const router = useRouter();
  const [edit, setEdit] = useState<Edit | null>(() => {
    if (!canPrice) return null;
    const offer = offers.find((o) => o.id === type);
    if (offer) return { offer, kind: offer.kind };
    if (kind === "sponsorship" || kind === "exhibitor") return { kind };
    return null;
  });
  const [saved, setSaved] = useState("");
  const [busy, startSaving] = useTransition();
  const [error, setError] = useState("");
  const alert = useRef<HTMLParagraphElement>(null);
  const open = (next: Edit) => {
    setError("");
    setSaved("");
    setEdit(next);
  };
  const close = () => {
    setEdit(null);
    if (type || kind) router.replace("?area=" + (sponsors ? "sponsors" : "types"), { scroll: false });
  };
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setError("");
    startSaving(async () => {
      let failure;
      try {
        failure = await saveOfferAction(data);
      } catch {
        failure = "Couldn’t confirm the save. Check your connection and try again.";
      }
      if (failure) {
        setError(failure);
        requestAnimationFrame(() => alert.current?.focus());
        return;
      }
      setSaved(String(data.get("name")).trim() + " saved.");
      close();
    });
  }
  return (
    <>
      {saved && (
        <p role="status" className="catalog-saved">
          <CircleCheck size={17} />
          {saved}
        </p>
      )}
      <section className="catalog" aria-label={sponsors ? "Sponsorships" : "Pricing and registration types"}>
        <div className="catalog-header">
          <h2>
            {sponsors ? "Sponsorships" : "Pricing & registration types"}
            <span>{offers.length}</span>
          </h2>
          {canPrice ? (
            <div className="workspace-actions">
              <button
                className={sponsors ? "workspace-button" : "workspace-button workspace-secondary"}
                aria-haspopup="dialog"
                onClick={() => open({ kind: "sponsorship" })}
              >
                <Plus size={16} />
                Add sponsorship
              </button>
              {!sponsors && (
                <button
                  className="workspace-button"
                  aria-haspopup="dialog"
                  onClick={() => open({ kind: "attendee" })}
                >
                  <Plus size={16} />
                  Add registration type
                </button>
              )}
            </div>
          ) : (
            <span className="workspace-note">Managers can edit prices and inventory.</span>
          )}
        </div>
        {offers.length ? (
          <div
            className="catalog-lines"
            role="table"
            aria-label={sponsors ? "Sponsorship inventory" : "Registration inventory"}
          >
            <div role="row" className="catalog-labels">
              <span role="columnheader">{sponsors ? "Sponsorship" : "Registration type"}</span>
              <span role="columnheader">Unit price</span>
              <span role="columnheader">Qty available</span>
              <span role="columnheader">{finance ? "QuickBooks item" : "Status"}</span>
              <span role="columnheader" className="workspace-sr">
                Actions
              </span>
            </div>
            {offers.map((o) => {
              const category = categories[o.kind];
              const Icon = category.icon;
              const mapping = items.find((i) => i.id === o.item_id);
              return (
                <div className="catalog-line" role="row" key={o.id}>
                  <div className="item-identity" role="rowheader">
                    <span className={"item-icon " + category.tone}>
                      <Icon size={20} />
                    </span>
                    <div>
                      <strong>{o.name}</strong>
                      <small>
                        {!sponsors && category.label + " · "}
                        {o.seats_per_unit === 0
                          ? "No seats included"
                          : o.seats_per_unit + (o.seats_per_unit === 1 ? " seat" : " seats") + " included"}
                      </small>
                      {o.description ? (
                        <p>{o.description}</p>
                      ) : (
                        o.kind === "sponsorship" && <small className="missing-copy">No description yet</small>
                      )}
                    </div>
                  </div>
                  <div className="item-price" role="cell">
                    <small className="item-caption">Unit price</small>
                    <strong>
                      {o.price_cents == null
                        ? "Not set"
                        : o.price_cents === 0
                          ? "Free"
                          : dollars.format(o.price_cents / 100)}
                    </strong>
                  </div>
                  <div role="cell" className="item-count">
                    <small className="item-caption">Qty available</small>
                    <Inventory offer={o} />
                  </div>
                  <div className="item-mapping" role="cell">
                    <small className="item-caption">{finance ? "QuickBooks item" : "Status"}</small>
                    {!finance ? (
                      o.active ? (
                        "Active"
                      ) : (
                        "Inactive"
                      )
                    ) : mapping ? (
                      <>
                        <span>{mapping.name}</span>
                        <small>{mapping.income_name}</small>
                      </>
                    ) : o.price_cents && o.active ? (
                      <span className="tag amber">Item needed</span>
                    ) : (
                      <span>Unmapped</span>
                    )}
                  </div>
                  <div className="item-edit" role="cell">
                    {canPrice && (
                      <button
                        className="workspace-button workspace-secondary"
                        aria-haspopup="dialog"
                        aria-label={"Edit " + o.name}
                        onClick={() => open({ kind: o.kind, offer: o })}
                      >
                        <Pencil size={14} />
                        Edit
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="catalog-empty">
            {sponsors ? <Handshake size={26} /> : <Ticket size={26} />}
            <h3>{sponsors ? "No sponsorships yet" : "No registration types yet"}</h3>
            <p>
              {!canPrice
                ? "Ask a Manager to add items for this event."
                : sponsors
                  ? "Add a sponsorship with its benefits, price and available quantity."
                  : "Add a ticket, table, team, sponsorship or exhibit booth to get started."}
            </p>
          </div>
        )}
        {children}
      </section>
      {canPrice && edit && (
        <SidePanel
          title={
            (edit.offer ? "Edit " : "Add ") + (edit.kind === "sponsorship" ? "sponsorship" : "registration type")
          }
          subtitle={edit.offer?.name}
          busy={busy}
          onDismiss={close}
        >
          <form className="workspace-form product-form" onSubmit={submit} aria-busy={busy}>
            <input type="hidden" name="event_id" value={eventId} />
            {edit.offer && (
              <>
                <input type="hidden" name="id" value={edit.offer.id} />
                <input type="hidden" name="revision" value={edit.offer.revision} />
              </>
            )}
            <input type="hidden" name="kind" value={edit.kind} />
            {!sponsors && (
              <fieldset className="product-kind">
                <legend>Category</legend>
                <div>
                  {offerKinds.map((k) => {
                    const Icon = categories[k].icon;
                    return (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={edit.kind === k}
                        onClick={() => {
                          setEdit({ ...edit, kind: k });
                          setError("");
                        }}
                      >
                        <Icon size={17} />
                        {categories[k].label}
                        {edit.kind === k && <Check size={14} />}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}
            <ProductFields edit={edit} items={items} finance={finance} />
            {error && (
              <p className="product-error" role="alert" tabIndex={-1} ref={alert}>
                {error}
              </p>
            )}
            <EditorActions busy={busy}>
              {edit.kind === "sponsorship" ? "Save sponsorship" : "Save registration type"}
            </EditorActions>
          </form>
        </SidePanel>
      )}
    </>
  );
}

function ProductFields({
  edit: { kind, offer },
  items,
  finance,
}: {
  edit: Edit;
  items: Item[];
  finance: boolean;
}) {
  const sponsor = kind === "sponsorship";
  const [active, setActive] = useState(offer?.active ?? true);
  const [unlimited, setUnlimited] = useState(offer?.unit_limit === null);
  const [total, setTotal] = useState(String(offer?.unit_limit ?? ""));
  const required = sponsor && active;
  const used = (offer?.reserved_units ?? 0) + (offer?.held_units ?? 0);
  return (
    <>
      <label>
        Title
        <input
          name="name"
          required
          maxLength={150}
          defaultValue={offer?.name}
          pattern=".*\S.*"
          placeholder={sponsor ? "Presenting Sponsor" : categories[kind].label + " name"}
        />
      </label>
      <label>
        Description{!required && " (optional)"}
        <textarea
          name="description"
          maxLength={2000}
          required={required}
          rows={3}
          defaultValue={offer?.description}
          placeholder={
            sponsor ? "Describe the sponsor benefits, recognition and included tickets." : "What’s included?"
          }
        />
        <span className="workspace-help">Shown to customers on the ITA registration form.</span>
      </label>
      <div className="workspace-grid product-numbers">
        <label>
          Price per unit (USD)
          <span className="product-price">
            <span aria-hidden="true">$</span>
            <input
              name="price"
              required={required}
              inputMode="decimal"
              pattern="[0-9]{1,7}(\.[0-9]{1,2})?"
              maxLength={10}
              title="Enter a price like 250 or 250.00"
              placeholder="0.00"
              defaultValue={offer?.price_cents == null ? "" : (offer.price_cents / 100).toFixed(2)}
            />
          </span>
          <span className="workspace-help">
            {required ? "Enter 0 for a free item." : "Leave blank to keep off the public form."}
          </span>
        </label>
        <div>
          <label>
            Total quantity
            <input
              name="unit_limit"
              type="number"
              inputMode="numeric"
              min={Math.max(1, used)}
              max={100000}
              required={required && !unlimited}
              value={unlimited ? "" : total}
              disabled={unlimited}
              placeholder={unlimited || !required ? "Unlimited" : "Quantity"}
              onChange={(e) => setTotal(e.target.value)}
            />
          </label>
          <label className="workspace-check product-unlimited">
            <input
              type="checkbox"
              name="unlimited"
              checked={unlimited}
              onChange={(e) => setUnlimited(e.target.checked)}
            />
            Unlimited
          </label>
        </div>
      </div>
      {(offer || total || unlimited) && (
        <p className="stock-hint" aria-live="polite">
          {offer?.reserved_units ?? 0} booked{offer?.held_units ? " · " + offer.held_units + " held" : ""}
          {unlimited
            ? " · Unlimited quantity"
            : total && Number(total) < used
              ? " · Set a quantity of at least " + used
              : total
                ? " · " + (Number(total) - used) + " available"
                : ""}
        </p>
      )}
      <label>
        Seats included per unit
        <input
          key={kind}
          name="seats_per_unit"
          type="number"
          min={0}
          max={100}
          required
          defaultValue={offer?.seats_per_unit ?? (sponsor || kind === "exhibitor" ? 0 : 1)}
        />
        {kind === "exhibitor" && (
          <span className="workspace-help">Set a total quantity to enable the booth map.</span>
        )}
      </label>
      {finance && (
        <label>
          QuickBooks product or service
          <select name="item_id" defaultValue={offer?.item_id ?? ""}>
            <option value="">Unmapped</option>
            {offer?.item_id && !items.some((i) => i.id === offer.item_id) && (
              <option value={offer.item_id}>Inactive item #{offer.item_id}</option>
            )}
            {items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} → {i.income_name}
              </option>
            ))}
          </select>
          <span className="workspace-help">Sandbox mapping only. Live payments are off.</span>
        </label>
      )}
      <label className="workspace-check">
        <input type="checkbox" name="active" checked={active} onChange={(e) => setActive(e.target.checked)} />
        Available for new bookings
      </label>
    </>
  );
}
