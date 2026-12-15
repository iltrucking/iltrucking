import { email, integer, isUuid, text, uuid } from "../staff/fields.ts";

export type PublicOffer = {
  id: string; name: string; description: string; revision: number; kind: string; seats_per_unit: number;
  price_cents: number; remaining: number | null;
};
export type DirectoryEntry = { directory_id: string; name: string; city: string; region: string };

export function checkoutFields(form: FormData) {
  const purchaser_email = email(form, "purchaser_email");
  const company_name = text(form, "company_name", 180, true);
  const usdot = text(form, "usdot", 10) || null;
  if (!purchaser_email || !/[\p{L}\p{N}]/u.test(company_name) || (usdot && !/^[1-9]\d{0,9}$/.test(usdot))) {
    throw new Error("Invalid company or email");
  }
  const lines = [];
  for (const key of form.keys()) {
    if (!key.startsWith("qty-")) continue;
    const id = key.slice(4);
    if (!isUuid(id) || form.getAll(key).length !== 1) throw new Error("Invalid offer");
    const units = integer(form, key, 0, 100);
    if (units) lines.push({ id, units, revision: integer(form, "rev-" + id, 1, 2147483647, true) });
  }
  if (!lines.length || lines.length > 40) throw new Error("Invalid selection");
  const attendees = text(form, "attendees", 12000).split(/\r?\n/).map((value) => value.trim()).filter(Boolean);
  if (attendees.length > 100 || attendees.some((name) => name.length > 180)) throw new Error("Invalid attendee");
  return {
    lines, attendees, company_name, usdot, purchaser_email,
    directory_id: uuid(form, "directory_id"),
    purchaser_name: text(form, "purchaser_name", 180, true),
    billing_email: email(form, "billing_email") || purchaser_email,
    city: text(form, "city", 120, true), region: text(form, "region", 80, true),
    phone: text(form, "phone", 50),
  };
}
