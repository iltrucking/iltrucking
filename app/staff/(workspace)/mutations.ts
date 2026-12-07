"use server";

import { redirect } from "next/navigation";
import { requireStaff } from "../../../src/staff/guard";
import { companyFields, contactFields, saveCompany, saveContact } from "../../../src/staff/crm";
import { attendeeFields, offerFields, registrationFields, saveAttendee, saveOffer, saveRegistration } from "../../../src/staff/registrations";
import { editKey, integer, text, uuid } from "../../../src/staff/fields";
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
