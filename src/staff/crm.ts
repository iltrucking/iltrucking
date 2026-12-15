import "server-only";
import { database } from "../database";
import { type EditKey, email, text, type companyFields } from "./fields";

export function contactFields(form: FormData) {
  return {
    first_name: text(form, "first_name", 100, true), last_name: text(form, "last_name", 100, true),
    job_title: text(form, "job_title", 100), email: email(form, "email"), phone: text(form, "phone", 50),
    is_primary: form.get("is_primary") === "on", active: form.get("active") === "on",
  };
}

type CompanyFields = ReturnType<typeof companyFields>;
type ContactFields = ReturnType<typeof contactFields>;
export type Company = CompanyFields & EditKey & { customer_id: string | null };
export type Contact = ContactFields & EditKey & { company_id: string };
export type CompanyListItem = Pick<Company, "id" | "revision" | "name" | "city" | "region" | "member_status" | "member_type" | "member_number"> & { contact_count: number };

export async function findCompanies(search: string, status: string, page: number) {
  const sql = database();
  const term = search ? "%" + search + "%" : "";
  const rows = await sql.query(
    "select c.id,c.revision,c.name,c.city,c.region,c.member_status,c.member_type,c.member_number, " +
    "(select count(*)::int from public.ita_contacts m where m.company_id=c.id and m.active) as contact_count " +
    "from public.ita_companies c where ($1='' or c.name ilike $1 or c.city ilike $1 or c.member_number ilike $1 or c.usdot ilike $1 or " +
    "exists (select from public.ita_company_aliases a where a.company_id=c.id and a.name ilike $1) or exists (" +
    "select 1 from public.ita_contacts m where m.company_id=c.id and (m.first_name || ' ' || m.last_name ilike $1 or m.email ilike $1))) " +
    "and ($2='' or c.member_status=$2) order by lower(c.name),c.id limit 26 offset $3",
    [term, status, (page - 1) * 25],
  ) as CompanyListItem[];
  return { rows: rows.slice(0, 25), next: rows.length > 25 };
}

export async function companyById(id: string) {
  const rows = await database().query("select *,renewal_date::text from public.ita_companies where id=$1", [id]) as Company[];
  return rows[0] ?? null;
}

export type Activity = {
  company_id: string; revision: number; kind: string; note: string; stage: string; next_date: string | null;
  happened: string;
};

export async function companyActivity(ids: string[], limit: number | null = null) {
  const byCompany = new Map<string, Activity[]>();
  if (!ids.length) return byCompany;
  const rows = await database().query(`
    select a.company_id,a.revision,a.kind,a.note,a.stage,a.next_date::text,
           to_char(a.occurred_at at time zone 'America/Chicago','Mon FMDD, YYYY · FMHH12:MI AM') as happened
    from unnest($1::uuid[]) x(id)
    cross join lateral (
      select * from public.ita_company_activity where company_id=x.id order by revision desc limit $2
    ) a
    order by a.company_id,a.revision desc`, [ids, limit]) as Activity[];
  for (const row of rows) {
    if (!byCompany.has(row.company_id)) byCompany.set(row.company_id, []);
    byCompany.get(row.company_id)!.push(row);
  }
  return byCompany;
}

export async function companyDetails(id: string) {
  const sql = database();
  const [company, activity, contacts, registrations] = await Promise.all([
    companyById(id),
    companyActivity([id]),
    sql.query("select * from public.ita_contacts where company_id=$1 order by active desc,is_primary desc,lower(last_name),lower(first_name)", [id]).then((rows) => rows as Contact[]),
    sql.query(
      "select r.id,e.id as event_id,e.title,r.purchaser_name,r.status,r.units from public.ita_registrations r join public.ita_events e on e.id=r.event_id " +
      "where r.company_id=$1 order by e.start_date desc,r.created_at desc limit 30", [id],
    ).then((rows) => rows as { id: string; event_id: string; title: string; purchaser_name: string; status: string; units: number }[]),
  ]);
  return { company, contacts, registrations, activity: activity.get(id) };
}

export async function saveCompany(fields: CompanyFields, actor: string, key: EditKey | null) {
  const sql = database();
  const values = [
    fields.name, fields.member_number, fields.member_type, fields.member_status, fields.renewal_date, fields.email,
    fields.phone, fields.website, fields.street, fields.city, fields.region, fields.postal_code, fields.notes, actor, fields.usdot, fields.listed,
  ];
  const rows = (key ? await sql.query(
    "update public.ita_companies set name=$1,member_number=$2,member_type=$3,member_status=$4,renewal_date=$5,email=$6,phone=$7," +
    "website=$8,street=$9,city=$10,region=$11,postal_code=$12,notes=$13,updated_by=$14,usdot=$15,listed=$16,updated_at=now(),revision=revision+1 " +
    "where id=$17 and revision=$18 returning id", [...values, key.id, key.revision],
  ) : await sql.query(
    "insert into public.ita_companies (name,member_number,member_type,member_status,renewal_date,email,phone,website,street,city,region,postal_code,notes,updated_by,usdot,listed) " +
    "values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning id", values,
  )) as { id: string }[];
  return rows[0]?.id ?? null;
}

export async function saveContact(company: string, fields: ContactFields, actor: string, key: EditKey | null) {
  const sql = database();
  const values = [company, fields.first_name, fields.last_name, fields.job_title, fields.email, fields.phone, fields.is_primary, fields.active, actor];
  const rows = key ? await sql.query(
    "update public.ita_contacts set first_name=$2,last_name=$3,job_title=$4,email=$5,phone=$6,is_primary=$7,active=$8," +
    "updated_by=$9,updated_at=now(),revision=revision+1 where company_id=$1 and id=$10 and revision=$11 returning id",
    [...values, key.id, key.revision],
  ) : await sql.query(
    "insert into public.ita_contacts (company_id,first_name,last_name,job_title,email,phone,is_primary,active,updated_by) " +
    "values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id", values,
  );
  return rows.length === 1;
}
