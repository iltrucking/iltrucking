import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { supportsMagicLinks } from "../src/staff/email-access.ts";

const databaseUrl = process.env.DATABASE_URL;
const authUrl = process.env.NEON_AUTH_BASE_URL;
const hostname = process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL;
if (!databaseUrl || !authUrl || !hostname || process.env.VERCEL_ENV !== "preview") {
  throw new Error("A Vercel preview connected to Neon is required for this verification.");
}

const sql = neon(databaseUrl);
const id = randomUUID();
const slug = "ita-verification-" + id;
const results = await sql.transaction([
  sql.query(
    "insert into public.ita_events (id, slug, title, start_date, end_date) " +
    "values ($1, $2, 'Deployment verification', current_date, current_date)", [id, slug],
  ),
  sql.query("select count(*)::int as count from public.ita_events where id=$1 and status='published'", [id]),
  sql.query("update public.ita_events set status='published', revision=revision+1 where id=$1 and revision=1", [id]),
  sql.query("select count(*)::int as count from public.ita_events where id=$1 and status='published' and revision=2", [id]),
  sql.query("delete from public.ita_events where id=$1", [id]),
  sql.query("select count(*)::int as count from public.ita_events where id=$1", [id]),
]);
if (results[1][0].count !== 0 || results[3][0].count !== 1 || results[5][0].count !== 0) {
  throw new Error("The event database did not enforce the expected draft and publish states.");
}
console.log("Neon verification: draft private, update to published confirmed, verification row removed.");

await sql.query(`
  do $$
  declare
    fixture text := 'ita-staff-verification-' || gen_random_uuid();
    company_key uuid;
    contact_key uuid;
    event_key uuid;
    offer_key uuid;
    booking_key uuid;
    attendee_key uuid;
    page_path text := '/' || fixture;
  begin
    insert into public.ita_companies (name,member_status,updated_by)
    values (fixture,'active','verification') returning id into company_key;
    insert into public.ita_contacts (company_id,first_name,last_name,is_primary,updated_by)
    values (company_key,'Preview','Verification',true,'verification') returning id into contact_key;
    insert into public.ita_events (slug,title,start_date,end_date,seat_limit)
    values (fixture,fixture,current_date,current_date,2) returning id into event_key;
    insert into public.ita_event_offers (event_id,name,kind,seats_per_unit,unit_limit,updated_by)
    values (event_key,'Team entry','table or team',2,1,'verification') returning id into offer_key;
    booking_key := public.ita_save_registration(event_key,null,null,gen_random_uuid(),
      jsonb_build_object('offer_id',offer_key,'company_id',company_key,'contact_id',contact_key,
        'purchaser_name','Preview Verification','purchaser_email','','units',1,'status','confirmed','notes',''),'verification');
    attendee_key := public.ita_save_attendee(event_key,booking_key,null,null,gen_random_uuid(),
      'Preview Verification','',true,'verification');
    if not exists (select 1 from public.ita_attendees where id=attendee_key and checked_in_at is not null) then
      raise exception 'Expected an attendee check-in';
    end if;
    insert into public.ita_content_pages (path,draft,updated_by) values (page_path,'{"test":"draft"}','verification');
    if exists (select 1 from public.ita_content_pages where path=page_path and published<>'{}'::jsonb) then
      raise exception 'Draft became public';
    end if;
    with changed as (
      update public.ita_content_pages set published=draft,revision=1,last_published_at=now()
      where path=page_path returning path,revision,published
    )
    insert into public.ita_content_history (path,revision,content,published_by)
    select path,revision,published,'verification' from changed;
    if not exists (select 1 from public.ita_content_history where path=page_path and revision=1 and content='{"test":"draft"}') then
      raise exception 'Expected a published website revision';
    end if;
    delete from public.ita_content_history where path=page_path;
    delete from public.ita_content_pages where path=page_path;
    delete from public.ita_attendees where id=attendee_key;
    delete from public.ita_registrations where id=booking_key;
    delete from public.ita_event_offers where id=offer_key;
    delete from public.ita_events where id=event_key;
    delete from public.ita_contacts where id=contact_key;
    delete from public.ita_companies where id=company_key;
  end;
  $$;
`);
console.log("Neon staff verification: CRM association, reservation, check-in, and website publish history confirmed. Verification rows removed.");

// Check the same capabilities as the staff page, without attempting sign-in or sending email.
const endpoint = new URL("open-api/generate-schema", authUrl.replace(/\/?$/, "/"));
const response = await fetch(endpoint, {
  headers: { Origin: "https://" + hostname },
  redirect: "error",
  signal: AbortSignal.timeout(8000),
});
if (!response.ok) throw new Error("Unable to verify the Neon Auth email sign-in methods.");
const schema = await response.json();
const paths = Object.entries(schema.paths ?? {});
const hasPost = suffix => paths.some(([path, methods]) => path.endsWith(suffix) && methods?.post);
const codes = hasPost("/email-otp/send-verification-otp") && hasPost("/sign-in/email-otp");
console.log("Neon Auth preview email methods", { magicLinks: supportsMagicLinks(schema), codes });
if (!codes) throw new Error("Check that email sign-in codes are enabled for this preview.");
