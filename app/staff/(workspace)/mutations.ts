"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { database } from "../../../src/database";
import { stages, activityKinds, logActivitySql } from "../../../src/staff/opportunities";
import { companyListUrl, dropMemberUpdate } from "../../../src/staff/membership";
import { canSaveOffer, permits } from "../../../src/staff/access";
import { requireStaff } from "../../../src/staff/guard";
import { contactFields, saveCompany, saveContact } from "../../../src/staff/crm";
import {
  attendeeFields,
  registrationFields,
  saveAttendee,
  saveOffer,
  saveRegistration,
} from "../../../src/staff/registrations";
import {
  companyFields,
  editKey,
  offerFields,
  integer,
  text,
  uuid,
  isoDate,
  oneOf,
} from "../../../src/staff/fields";
import { allowedBannerImage, readPageEdits, snapshotHtml, snapshotPath } from "../../../src/staff/snapshot";
import { announcementPath, bannerFromSnapshot, readBanner } from "../../../src/staff/banner";
import { bannerImageAvailable } from "../../../src/staff/banner-media";
import { restorePageCopy, savePageCopy } from "../../../src/staff/content";

function databaseNotice(error: unknown) {
  const code = error instanceof Error && "code" in error ? error.code : "";
  if (code === "P0006") return "booth-conflict";
  if (code === "P0001") return "capacity";
  if (code === "P0002") return "not-available";
  if (code === "P0003") return "seats";
  if (code === "P0004") return "conflict";
  if (code === "23505") return "duplicate";
  if (code === "23503" || code === "23514" || code === "22P02") return "invalid";
  return error instanceof Error && /^(Invalid|Unknown snapshot)/.test(error.message) ? "invalid" : "unavailable";
}

function parsedId(form: FormData, field: string, fallback: string) {
  try {
    return uuid(form, field, true);
  } catch {
    redirect(fallback + "?notice=invalid");
  }
}

export async function saveCompanyAction(form: FormData) {
  const user = await requireStaff();
  let key;
  let result;
  try {
    key = editKey(form);
    result = await saveCompany(companyFields(form), user.id, key);
  } catch (error) {
    redirect((key ? "/staff/crm/" + key.id : "/staff/crm") + "?notice=" + databaseNotice(error));
  }
  revalidatePath("/staff", "layout");
  redirect(result ? "/staff/crm/" + result + "?notice=saved" : "/staff/crm/" + key?.id + "?notice=conflict");
}

export async function updateCompanyFromList(
  filters: Parameters<typeof companyListUrl>[0],
  change: "edit" | "drop",
  form: FormData,
) {
  const user = await requireStaff();
  let notice;
  try {
    if (change === "drop") {
      const { sql, params } = dropMemberUpdate(form, user.id);
      const rows = await database().query(sql, params);
      notice = rows.length === 1 ? "dropped" : "conflict";
    } else {
      const key = editKey(form);
      if (!key || change !== "edit") throw new Error("Invalid company");
      const saved = await saveCompany(companyFields(form), user.id, key);
      notice = saved ? "saved" : "conflict";
    }
  } catch (error) {
    notice = databaseNotice(error);
  }
  revalidatePath("/staff", "layout");
  redirect(companyListUrl(filters, { notice }));
}

export async function saveContactAction(form: FormData) {
  const user = await requireStaff();
  const company = parsedId(form, "company_id", "/staff/crm");
  let saved;
  try {
    saved = await saveContact(company, contactFields(form), user.id, editKey(form));
  } catch (error) {
    const notice = databaseNotice(error);
    redirect("/staff/crm/" + company + "?notice=" + (notice === "duplicate" ? "primary" : notice));
  }
  revalidatePath("/staff", "layout");
  redirect("/staff/crm/" + company + "?notice=" + (saved ? "saved" : "conflict"));
}

export async function saveOfferAction(form: FormData) {
  const user = await requireStaff();
  if (!canSaveOffer(user.role, form)) return "You don’t have permission to change this pricing or QuickBooks mapping.";
  const event = parsedId(form, "event_id", "/staff/events");
  try {
    const saved = await saveOffer(event, offerFields(form), user, editKey(form));
    if (!saved) return "This item was edited by someone else. Close the editor and refresh to see their changes.";
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : "";
    if (code === "P0007")
      return "Quantity cannot be lower than the number already booked. Refresh to see the latest bookings.";
    if (code === "P0008") return "A booked sponsorship cannot change categories. Create a separate item instead.";
    const notice = databaseNotice(error);
    if (notice === "duplicate")
      return "An item with this title already exists for this event. Choose another title.";
    if (notice === "booth-conflict")
      return "Check booth holds, bookings and assignments before changing the quantity or category.";
    if (notice === "invalid") return "Check the title, description, price and quantity. Use a price like 250.00.";
    return "This item couldn’t be saved. Please try again.";
  }
  revalidatePath("/staff", "layout");
  revalidatePath("/events/[slug]/register", "page");
  return null;
}

export async function saveRegistrationAction(form: FormData) {
  const user = await requireStaff();
  const event = parsedId(form, "event_id", "/staff/events");
  const route = "/staff/events/" + event + "/registrations";
  let registration;
  try {
    registration = await saveRegistration(
      event,
      registrationFields(form),
      user.id,
      editKey(form),
      uuid(form, "request_id", true),
    );
  } catch (error) {
    redirect(route + "?notice=" + databaseNotice(error));
  }
  revalidatePath("/staff", "layout");
  redirect(route + "?notice=saved&booking=" + registration + "#" + registration);
}

export async function saveAttendeeAction(form: FormData) {
  const user = await requireStaff();
  const event = parsedId(form, "event_id", "/staff/events");
  const route = "/staff/events/" + event + "/registrations";
  const registration = parsedId(form, "registration_id", route);
  try {
    await saveAttendee(
      event,
      registration,
      attendeeFields(form),
      user.id,
      editKey(form),
      uuid(form, "request_id", true),
    );
  } catch (error) {
    redirect(route + "?notice=" + databaseNotice(error) + "&booking=" + registration + "#" + registration);
  }
  revalidatePath("/staff", "layout");
  redirect(route + "?notice=saved&booking=" + registration + "#" + registration);
}

export async function saveContentAction(form: FormData) {
  const user = await requireStaff();
  const id = text(form, "page_id", 16);
  const pagePath = snapshotPath(id);
  if (!pagePath) redirect("/staff/content?notice=invalid");
  const isBanner = form.get("scope") === "banner";
  const path = isBanner ? announcementPath : pagePath;
  const route = "/staff/content?page=" + id + "&section=" + (isBanner ? "banner" : "page");
  const publish = form.get("intent") === "publish";
  let saved;
  try {
    const revision = integer(form, "revision", 0, 2_147_483_646, true);
    if (form.get("intent") === "restore") {
      saved = await restorePageCopy(
        path,
        revision,
        integer(form, "source_revision", 1, 2_147_483_646, true),
        user.id,
      );
    } else if (isBanner) {
      const original = bannerFromSnapshot(await snapshotHtml(pagePath));
      const banner = readBanner(form, allowedBannerImage);
      if (!original || !(await bannerImageAvailable(banner.imageSrc)))
        throw new Error("Invalid announcement image");
      saved = await savePageCopy(
        path,
        revision,
        JSON.stringify(original) === JSON.stringify(banner) ? {} : banner,
        user.id,
        publish,
      );
    } else {
      const edits = readPageEdits(await snapshotHtml(path), form);
      saved = await savePageCopy(path, revision, edits, user.id, publish);
    }
  } catch (error) {
    redirect(route + "&notice=" + databaseNotice(error));
  }
  redirect(route + "&notice=" + (saved ? (publish ? "published" : "draft-saved") : "conflict"));
}

export async function reviewOrderAction(form: FormData) {
  const user = await requireStaff();
  const order = parsedId(form, "order_id", "/staff/review");
  try {
    const action = oneOf(form, "decision", ["link", "alias", "create"] as const);
    if (action === "create" && form.get("verified") !== "on") throw new Error("Invalid review");
    const company = action === "create" ? null : uuid(form, "company_id", true);
    const result = await database().query(
      `
      select public.ita_review_order(o.id,$2,$3,$4,$5)
      from public.ita_orders o left join public.ita_companies c on c.id=$3
      where o.id=$1 and (o.usdot is null or c.usdot is null or o.usdot=c.usdot or ($6 and $2='link'))`,
      [order, action, company, user.id, form.get("contact") === "on", form.get("verified_usdot") === "on"],
    );
    if (!result.length) throw new Error("Invalid USDOT verification");
  } catch (error) {
    redirect("/staff/review?order=" + order + "&notice=" + databaseNotice(error));
  }
  revalidatePath("/staff", "layout");
  redirect("/staff/review?notice=linked");
}

export async function cancelOrderAction(form: FormData) {
  const user = await requireStaff();
  const order = parsedId(form, "order_id", "/staff/orders");
  try {
    if (form.get("verified") !== "on") throw new Error("Invalid cancellation");
    await database().query("select public.ita_cancel_order($1,$2)", [order, user.id]);
  } catch (error) {
    redirect("/staff/orders/" + order + "?notice=" + databaseNotice(error));
  }
  revalidatePath("/staff", "layout");
  redirect("/staff/orders/" + order + "?notice=cancelled");
}

export async function createProspectAction(form: FormData) {
  const user = await requireStaff();
  form.set("member_status", "prospect");
  form.delete("listed");
  try {
    await saveCompany(companyFields(form), user.id, null);
  } catch (error) {
    redirect("/staff/opportunities?notice=" + databaseNotice(error));
  }
  revalidatePath("/staff", "layout");
  redirect("/staff/opportunities?notice=created");
}

export async function followUpAction(form: FormData) {
  const user = await requireStaff();
  let changed;
  try {
    const key = editKey(form);
    if (!key) throw new Error("Invalid company");
    const stage = oneOf(form, "stage", stages);
    changed = await database().query(logActivitySql, [
      stage,
      stage === "Closed" ? null : isoDate(form, "follow_date"),
      text(form, "note", 2000),
      user.id,
      key.id,
      key.revision,
      oneOf(form, "kind", activityKinds),
      form.get("promote") === "on",
    ]);
  } catch (error) {
    redirect("/staff/opportunities?notice=" + databaseNotice(error));
  }
  revalidatePath("/staff", "layout");
  const submitted = new URLSearchParams(String(form.get("return_query") ?? "").slice(0, 1600));
  const params = new URLSearchParams({ notice: changed.length ? "saved" : "conflict" });
  for (const name of ["view", "page", "q", "stage"])
    if (submitted.get(name)) params.set(name, submitted.get(name)!);
  redirect("/staff/opportunities?" + params);
}

export async function companyLinkAction(form: FormData) {
  const user = await requireStaff();
  const company = parsedId(form, "id", "/staff/crm");
  const route = "/staff/crm/" + company + "?notice=";
  if (!permits(user.role, "accounting") && !["remove", "alias"].includes(String(form.get("intent")))) redirect(route + "denied");
  let saved;
  try {
    const sql = database();
    const action = oneOf(form, "intent", ["remove", "alias", "map", "unlink"] as const);
    if (action === "remove") {
      saved = await sql.query(
        "delete from public.ita_company_aliases where id=$1 and company_id=$2 returning id",
        [uuid(form, "alias_id", true), company],
      );
    } else if (action === "alias") {
      saved = await sql.query(
        "insert into public.ita_company_aliases(company_id,name,created_by) values($1,$2,$3) returning id",
        [company, text(form, "alias", 180, true), user.id],
      );
    } else {
      const customer = action === "map" ? text(form, "customer", 80, true) : null;
      if (form.get("verified") !== "on") throw new Error("Invalid mapping");
      saved = await sql.query(
        "update public.ita_companies set customer_id=$1,revision=revision+1,updated_by=$2,updated_at=now() where id=$3 and revision=$4 " +
          "and ($1::text is null or (customer_id is null and exists(select from public.ita_qbo_customers where id=$1 and active))) returning id",
        [customer, user.id, company, integer(form, "revision", 1, 2147483646, true)],
      );
    }
  } catch (error) {
    redirect(route + databaseNotice(error));
  }
  redirect(route + (saved.length ? "saved" : "conflict"));
}

export async function boothAction(form: FormData) {
  const user = await requireStaff();
  const event = parsedId(form, "event_id", "/staff/events");
  const offer = parsedId(form, "offer_id", "/staff/events/" + event + "/registrations");
  let route = "/staff/events/" + event + "/registrations?area=booths&type=" + offer;
  try {
    const action = oneOf(form, "intent", ["hold", "assign", "release"] as const);
    const position = integer(form, "position", 1, 100000, true);
    route += "&slot=" + position;
    await database().query("select public.ita_manage_booth($1,$2,$3,$4,$5,$6,$7)", [
      event,
      offer,
      position,
      uuid(form, "expected"),
      action,
      action === "assign" ? uuid(form, "booking", true) : null,
      user.id,
    ]);
  } catch (error) {
    redirect(route + "&notice=" + databaseNotice(error));
  }
  redirect(route + "&notice=saved");
}

export async function quickCheckIn(form: FormData) {
  const user = await requireStaff();
  const event = parsedId(form, "event_id", "/staff/events");
  const href = "/staff/events/" + event + "/registrations";
  const registration = parsedId(form, "registration_id", href);
  let url = href + "?";
  let saved = false;
  try {
    const key = editKey(form);
    if (!key) throw new Error("Invalid attendee");
    const check = oneOf(form, "intent", ["check", "undo"] as const) === "check";
    url +=
      new URLSearchParams({
        page: String(integer(form, "page", 1, 99999, true)),
        q: text(form, "q", 120),
        status: text(form, "status", 12),
      }) + "&";
    const rows = await database().query(
      `with booking as (
      select id from public.ita_registrations where event_id=$1 and id=$2 and status='confirmed' for update
    ) update public.ita_attendees a set checked_in_at=case when $5 then now() else null end,
       revision=revision+1,updated_by=$6 from booking
       where a.registration_id=booking.id and a.id=$3 and a.revision=$4 returning a.id`,
      [event, registration, key.id, key.revision, check, user.id],
    );
    saved = rows.length === 1;
  } catch (error) {
    redirect(url + "notice=" + databaseNotice(error));
  }
  redirect(url + "notice=" + (saved ? "saved" : "conflict") + "#" + registration);
}
