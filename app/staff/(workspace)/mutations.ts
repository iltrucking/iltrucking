"use server";

import { redirect } from "next/navigation";
import { database } from "../../../src/database";
import { stages } from "../../../src/staff/orders";
import { requireStaff } from "../../../src/staff/guard";
import { companyFields, contactFields, saveCompany, saveContact } from "../../../src/staff/crm";
import { attendeeFields, offerFields, registrationFields, saveAttendee, saveOffer, saveRegistration } from "../../../src/staff/registrations";
import { editKey, integer, text, uuid, isoDate, oneOf } from "../../../src/staff/fields";
import { allowedBannerImage, readPageEdits, snapshotHtml, snapshotPath } from "../../../src/staff/snapshot";
import { announcementPath, bannerFromSnapshot, readBanner } from "../../../src/staff/banner";
import { bannerImageAvailable } from "../../../src/staff/banner-media";
import { restorePageCopy, savePageCopy } from "../../../src/staff/content";

function databaseNotice(error: unknown) {
  const code = error instanceof Error && "code" in error ? error.code : "";
  if (code === "P0001") return "capacity";
  if (code === "P0002") return "not-available";
  if (code === "P0003") return "seats";
  if (code === "P0004") return "conflict";
  if (code === "23505") return "duplicate";
  if (code === "23503" || code === "23514" || code === "22P02") return "invalid";
  return error instanceof Error && /^(Invalid|Unknown snapshot)/.test(error.message) ? "invalid" : "unavailable";
}

function parsedId(form: FormData, field: string, fallback: string) {
  try { return uuid(form, field, true); }
  catch { redirect(fallback + "?notice=invalid"); }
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
  redirect(result ? "/staff/crm/" + result + "?notice=saved" : "/staff/crm/" + key?.id + "?notice=conflict");
}

export async function saveContactAction(form: FormData) {
  const user = await requireStaff();
  const company = parsedId(form, "company_id", "/staff/crm");
  let saved;
  try { saved = await saveContact(company, contactFields(form), user.id, editKey(form)); }
  catch (error) {
    const notice = databaseNotice(error);
    redirect("/staff/crm/" + company + "?notice=" + (notice === "duplicate" ? "primary" : notice));
  }
  redirect("/staff/crm/" + company + "?notice=" + (saved ? "saved" : "conflict"));
}

export async function saveOfferAction(form: FormData) {
  const user = await requireStaff();
  const event = parsedId(form, "event_id", "/staff/events");
  const route = "/staff/events/" + event + "/registrations";
  let saved;
  try { saved = await saveOffer(event, offerFields(form), user.id, editKey(form)); }
  catch (error) { redirect(route + "?notice=" + databaseNotice(error)); }
  redirect(route + "?notice=" + (saved ? "saved" : "conflict"));
}

export async function saveRegistrationAction(form: FormData) {
  const user = await requireStaff();
  const event = parsedId(form, "event_id", "/staff/events");
  const route = "/staff/events/" + event + "/registrations";
  let registration;
  try {
    registration = await saveRegistration(event, registrationFields(form), user.id, editKey(form), uuid(form, "request_id", true));
  } catch (error) {
    redirect(route + "?notice=" + databaseNotice(error));
  }
  redirect(route + "?notice=saved&booking=" + registration + "#" + registration);
}

export async function saveAttendeeAction(form: FormData) {
  const user = await requireStaff();
  const event = parsedId(form, "event_id", "/staff/events");
  const route = "/staff/events/" + event + "/registrations";
  const registration = parsedId(form, "registration_id", route);
  try {
    await saveAttendee(event, registration, attendeeFields(form), user.id, editKey(form), uuid(form, "request_id", true));
  } catch (error) {
    redirect(route + "?notice=" + databaseNotice(error) + "&booking=" + registration + "#" + registration);
  }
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
      saved = await restorePageCopy(path, revision, integer(form, "source_revision", 1, 2_147_483_646, true), user.id);
    } else if (isBanner) {
      const original = bannerFromSnapshot(await snapshotHtml(pagePath));
      const banner = readBanner(form, allowedBannerImage);
      if (!original || !await bannerImageAvailable(banner.imageSrc)) throw new Error("Invalid announcement image");
      saved = await savePageCopy(path, revision, JSON.stringify(original) === JSON.stringify(banner) ? {} : banner, user.id, publish);
    } else {
      const edits = readPageEdits(await snapshotHtml(path), form);
      saved = await savePageCopy(path, revision, edits, user.id, publish);
    }
  } catch (error) { redirect(route + "&notice=" + databaseNotice(error)); }
  redirect(route + "&notice=" + (saved ? publish ? "published" : "draft-saved" : "conflict"));
}


export async function reviewOrderAction(form: FormData) {
  const user = await requireStaff();
  const order = parsedId(form, "order_id", "/staff/review");
  try {
    const action = oneOf(form, "decision", ["link","alias","create"] as const);
    if (action === "create" && form.get("verified") !== "on") throw new Error("Invalid review");
    await database().query("select public.ita_review_order($1,$2,$3,$4,$5)", [
      order,action,action === "create" ? null : uuid(form, "company_id", true), user.id, form.get("contact") === "on",
    ]);
  } catch (error) {
    redirect("/staff/review?order=" + order + "&notice=" + databaseNotice(error));
  }
  redirect("/staff/review?notice=linked");
}

export async function cancelOrderAction(form: FormData) {
  const user = await requireStaff();
  const order = parsedId(form, "order_id", "/staff/orders");
  try {
    if (form.get("verified") !== "on") throw new Error("Invalid cancellation");
    await database().query("select public.ita_cancel_order($1,$2)", [order,user.id]);
  } catch (error) {
    redirect("/staff/orders/" + order + "?notice=" + databaseNotice(error));
  }
  redirect("/staff/orders/" + order + "?notice=cancelled");
}

export async function followUpAction(form: FormData) {
  const user = await requireStaff();
  let changed;
  try {
    const key = editKey(form);
    if (!key) throw new Error("Invalid company");
    changed = await database().query(
      "update public.ita_companies set follow_up=$1,follow_date=$2,follow_note=$3,updated_by=$4,updated_at=now(),revision=revision+1 " +
      "where id=$5 and revision=$6 and member_status<>'active' returning id",
      [oneOf(form,"stage",stages),isoDate(form,"follow_date"),text(form,"note",2000),user.id,key.id,key.revision]);
  } catch (error) {
    redirect("/staff/opportunities?notice=" + databaseNotice(error));
  }
  redirect("/staff/opportunities?notice=" + (changed.length ? "saved" : "conflict"));
}

export async function companyLinkAction(form: FormData) {
  const user = await requireStaff();
  const company = parsedId(form,"id","/staff/crm");
  const route = "/staff/crm/" + company + "?notice=";
  let saved;
  try {
    const sql = database();
    const action = oneOf(form,"intent",["remove","alias","map","unlink"] as const);
    if (action === "remove") {
      saved = await sql.query("delete from public.ita_company_aliases where id=$1 and company_id=$2 returning id",[uuid(form,"alias_id",true),company]);
    } else if (action === "alias") {
      saved = await sql.query("insert into public.ita_company_aliases(company_id,name,created_by) values($1,$2,$3) returning id",
        [company,text(form,"alias",180,true),user.id]);
    } else {
      const customer = action === "map" ? text(form,"customer",80,true) : null;
      if (form.get("verified") !== "on") throw new Error("Invalid mapping");
      saved = await sql.query(
        "update public.ita_companies set customer_id=$1,revision=revision+1,updated_by=$2,updated_at=now() where id=$3 and revision=$4 " +
        "and ($1::text is null or (customer_id is null and exists(select from public.ita_qbo_customers where id=$1 and active))) returning id",
        [customer,user.id,company,integer(form,"revision",1,2147483646,true)]);
    }
  } catch (error) {
    redirect(route + databaseNotice(error));
  }
  redirect(route + (saved.length ? "saved" : "conflict"));
}
