export const isUuid = (value: string) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

export function text(form: FormData, key: string, limit: number, required = false) {
  const value = form.get(key);
  if (value === null && !required) return "";
  if (typeof value !== "string") throw new Error("Invalid " + key);
  const trimmed = value.trim();
  if (trimmed.length > limit || (required && !trimmed)) throw new Error("Invalid " + key);
  return trimmed;
}

export function uuid(form: FormData, key: string, required: true): string;
export function uuid(form: FormData, key: string, required?: false): string | null;
export function uuid(form: FormData, key: string, required = false) {
  const value = text(form, key, 36, required);
  if (!value) return null;
  if (!isUuid(value)) throw new Error("Invalid identifier");
  return value;
}

export function integer(form: FormData, key: string, min: number, max: number, required: true): number;
export function integer(form: FormData, key: string, min: number, max: number, required?: false): number | null;
export function integer(form: FormData, key: string, min: number, max: number, required = false) {
  const raw = text(form, key, 12, required);
  if (!raw) return null;
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error("Invalid " + key);
  }
  return value;
}

export function editKey(form: FormData) {
  const id = uuid(form, "id");
  return id ? { id, revision: integer(form, "revision", 1, 2_147_483_646, true) } : null;
}
export type EditKey = NonNullable<ReturnType<typeof editKey>>;

export function oneOf<T extends string>(form: FormData, key: string, values: readonly T[]) {
  const value = text(form, key, 60, true) as T;
  if (!values.includes(value)) throw new Error("Invalid " + key);
  return value;
}

export function email(form: FormData, key: string) {
  const value = text(form, key, 254);
  if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Error("Invalid email");
  return value;
}

export function isoDate(form: FormData, key: string) {
  const value = text(form, key, 10);
  if (!value) return null;
  const timestamp = Date.parse(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(timestamp) ||
      new Date(timestamp).toISOString().slice(0, 10) !== value) throw new Error("Invalid date");
  return value;
}

export function website(form: FormData, key: string) {
  const value = text(form, key, 2000);
  if (!value) return "";
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("Invalid website");
  return url.href;
}

export function contactFields(form: FormData) {
  return {
    first_name: text(form, "first_name", 100, true), last_name: text(form, "last_name", 100, true),
    job_title: text(form, "job_title", 100), email: email(form, "email"), phone: text(form, "phone", 50),
    is_primary: form.get("is_primary") === "on", active: form.get("active") === "on",
  };
}

export const memberStatuses = ["prospect", "active", "lapsed", "inactive", "non-member"] as const;

export function companyFields(form: FormData) {
  const usdot = text(form,"usdot",10) || null;
  if (usdot && !/^[1-9]\d{0,9}$/.test(usdot)) throw new Error("Invalid USDOT");
  return {
    usdot, listed: form.get("listed") === "on",
    name: text(form, "name", 180, true), member_number: text(form, "member_number", 60) || null,
    member_type: text(form, "member_type", 80), member_status: oneOf(form, "member_status", memberStatuses),
    renewal_date: isoDate(form, "renewal_date"), email: email(form, "email"), phone: text(form, "phone", 50),
    website: website(form, "website"), street: text(form, "street", 240), city: text(form, "city", 120),
    region: text(form, "region", 80), postal_code: text(form, "postal_code", 30), notes: text(form, "notes", 6000),
  };
}

export const offerKinds = ["attendee", "table or team", "sponsorship", "exhibitor"] as const;
export const registrationStatuses = ["confirmed", "waitlisted", "cancelled"] as const;

export function offerFields(form: FormData) {
  const kind = oneOf(form, "kind", offerKinds);
  const active = form.get("active") === "on";
  const product = kind === "sponsorship" && active;
  const price_cents = offerPrice(form);
  if (product && price_cents === null) throw new Error("Invalid price");
  const unlimited = form.get("unlimited") === "on";
  const limit = unlimited ? null : integer(form, "unit_limit", 1, 100000);
  if (product && !unlimited && limit === null) throw new Error("Invalid unit_limit");
  return {
    item_id: text(form, "item_id", 80) || null,
    name: text(form, "name", 150, true),
    description: text(form, "description", 2000, product),
    kind,
    seats_per_unit: integer(form, "seats_per_unit", 0, 100, true),
    unit_limit: limit,
    price_cents,
    active,
  };
}

export function offerPrice(form: FormData) {
  const price = text(form, "price", 12);
  if (!price) return null;
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(price)) throw new Error("Invalid price");
  const [dollars, cents = ""] = price.split(".");
  return Number(dollars) * 100 + Number(cents.padEnd(2, "0"));
}
