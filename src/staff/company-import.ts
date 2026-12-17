import { createHash } from "node:crypto";
import { gunzip } from "node:zlib";
import { promisify } from "node:util";
import { parse } from "csv-parse/sync";
import { maxCsvBytes, maxExcelBytes, maxPackedBytes } from "./sheet-rows.ts";
import { companyFields, contactFields, type EditKey } from "./fields.ts";
import { companyKey, oneEdit } from "./matching.ts";

export const maxCompanies = 5000;
export class FileProblem extends Error {}

const decompress = promisify(gunzip);

export async function readCompanyUpload(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || !file.size) throw new FileProblem("Choose a spreadsheet with company data.");
  let csv: string;
  if (file.name === "worksheet.csv.gz") {
    if (file.size > maxPackedBytes)
      throw new FileProblem("The worksheet is too large to send. Split it by company.");
    try {
      const data = await decompress(await file.arrayBuffer(), { maxOutputLength: maxExcelBytes });
      csv = data.toString("utf8");
    } catch {
      throw new FileProblem(
        "Couldn’t read the worksheet. Check that the first sheet contains up to 5 MB of data.",
      );
    }
  } else {
    if (!/\.csv$/i.test(file.name) || file.size > maxCsvBytes)
      throw new FileProblem("Choose a CSV UTF-8 file up to 900 KB.");
    csv = await file.text();
  }
  if (/[\x00\uFFFD]/.test(csv)) throw new FileProblem("Save the spreadsheet as CSV UTF-8 and try again.");
  return csv;
}

const columns = {
  name: "Company name",
  member_status: "Membership status",
  member_number: "Member number",
  member_type: "Membership type",
  usdot: "USDOT",
  renewal_date: "Renewal date",
  email: "Company email",
  phone: "Phone",
  website: "Website",
  street: "Street address",
  city: "City",
  region: "State",
  postal_code: "Postal code",
} as const;

type Field = keyof typeof columns;
const fields = Object.keys(columns) as Field[];
export const csvHeader = fields.map((key) => columns[key]).join(",");
const contactColumns = {
  first_name: "Contact first name",
  last_name: "Contact last name",
  contact_email: "Contact email",
  contact_phone: "Contact phone",
  job_title: "Job title",
  is_primary: "Primary contact",
};
type ContactField = keyof typeof contactColumns;
const personFields = Object.keys(contactColumns) as ContactField[];
export const combinedHeader = [
  columns.name,
  columns.member_status,
  ...Object.values(contactColumns),
  ...fields.slice(2).map((key) => columns[key]),
].join(",");
type Contact = ReturnType<typeof contactFields>;
type Company = Pick<ReturnType<typeof companyFields>, Field>;
export type ExistingCompany = Company & EditKey & { aliases: string[]; contacts?: Contact[] };
export type ReviewRow = {
  line: number;
  name: string;
  status: string;
  action: "New" | "Update" | "Unchanged" | "Check";
  detail: string;
  match?: string;
  contactCount?: number;
  sourceLines?: number[];
};
type Change = Company & Partial<EditKey> & { contacts?: Contact[] };
type PlanRow = { review: ReviewRow; change?: Change; target?: string };

const labelKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const headers = new Map<string, Field>([
  ["company", "name"],
  ["organization", "name"],
  ["organizationname", "name"],
  ["status", "member_status"],
  ["membership", "member_status"],
  ["member", "member_status"],
  ["memberid", "member_number"],
  ["memberno", "member_number"],
  ["membershipnumber", "member_number"],
  ["usdotnumber", "usdot"],
  ["emailaddress", "email"],
  ["companyphone", "phone"],
  ["phonenumber", "phone"],
  ["address", "street"],
  ["stateorregion", "region"],
  ["zip", "postal_code"],
  ["zipcode", "postal_code"],
]);
for (const key of fields) {
  headers.set(labelKey(key), key);
  headers.set(labelKey(columns[key]), key);
}
const personHeaders = new Map<string, ContactField>([
  ["contacttitle", "job_title"],
  ["contactjobtitle", "job_title"],
  ["contactemailaddress", "contact_email"],
  ["contactphonenumber", "contact_phone"],
  ["primary", "is_primary"],
  ["primarycontactyesno", "is_primary"],
]);
for (const key of personFields) {
  personHeaders.set(labelKey(key), key);
  personHeaders.set(labelKey(contactColumns[key]), key);
}
const statuses = new Map<string, string>([
  ["member", "active"],
  ["active member", "active"],
  ["yes", "active"],
  ["no", "non-member"],
  ["non member", "non-member"],
  ["nonmember", "non-member"],
]);

function readRows(csv: string, includeContacts: boolean) {
  let data: string[][];
  const lines: number[] = [];
  try {
    data = parse(csv, {
      bom: true,
      trim: true,
      skip_empty_lines: true,
      // The record index can differ from the spreadsheet row after blank lines.
      on_record(row, info) {
        lines.push(info.lines);
        return row;
      },
      relax_column_count: true,
      max_record_size: 16_384,
      to: maxCompanies + 2,
    });
  } catch {
    throw new FileProblem("Check the quotes and row lengths, then save the file as CSV UTF-8.");
  }
  const header = data.shift() ?? [];
  if (!data.length || !data.some((row) => row.some((s) => s.trim())))
    throw new FileProblem("Add at least one company below the header row.");
  if (data.length > maxCompanies) throw new FileProblem("Upload up to 5,000 rows at a time.");
  const keys = header.map((s) =>
    /^member(ship)?\s*#$/i.test(s)
      ? "member_number"
      : (headers.get(labelKey(s)) ?? (includeContacts ? personHeaders.get(labelKey(s)) : undefined)),
  );
  if (!keys.includes("name") || !keys.includes("member_status"))
    throw new FileProblem(
      "Include Company name and Membership status columns. Download the template for the full header row.",
    );
  const used = keys.filter(Boolean);
  if (new Set(used).size !== used.length)
    throw new FileProblem("Two columns match the same field. Keep only one column per field.");
  if (includeContacts && (!keys.includes("first_name") || !keys.includes("last_name")))
    throw new FileProblem(
      "Include Contact first name and Contact last name columns or turn off Include contacts.",
    );
  const hasContactData =
    !includeContacts &&
    header.some((title, index) => personHeaders.has(labelKey(title)) && data.some((row) => row[index]?.trim()));
  const ignored = header.filter((_, i) => !keys[i]);
  const records = data
    .map((cells, index) => {
      const form = new FormData();
      keys.forEach((key, j) => {
        if (key) form.set(key, cells[j]?.trim() ?? "");
      });
      const status = String(form.get("member_status")).toLowerCase().replace(/\s+/g, " ");
      form.set("member_status", statuses.get(status) ?? status);
      const date = String(form.get("renewal_date") ?? "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (date)
        form.set("renewal_date", date[3] + "-" + date[1].padStart(2, "0") + "-" + date[2].padStart(2, "0"));
      return {
        line: lines[index + 1],
        form,
        validWidth: cells.length === keys.length,
        empty: cells.every((s) => !s.trim()),
      };
    })
    .filter((row) => !row.empty);
  return { ignored, records, hasContactData };
}

function validationIssue(e: unknown) {
  const key = e instanceof Error ? e.message.replace(/^Invalid /, "") : "";
  if (key === "member_status") return "Choose Member, Non-member, Prospect, Lapsed or Inactive.";
  if (key === "renewal_date") return "Use a valid date like 2027-04-30 or 4/30/2027.";
  if (key === "USDOT") return "USDOT must be 1–10 digits with no leading zero.";
  if (key === "URL" || key === "website") return "Use a full website URL starting with https:// or http://.";
  if (key === "name") return "Company name is required and can be up to 180 characters.";
  return (
    "Check the " + (Object.hasOwn(columns, key) ? columns[key as Field].toLowerCase() : "company details") + "."
  );
}

const companyQuery = (includeContacts: boolean) =>
  "select " +
  fields.map((k) => (k === "renewal_date" ? "c.renewal_date::text" : "c." + k)).join(",") +
  `,
  c.id,c.revision,
  ${
    includeContacts
      ? `coalesce((select jsonb_agg(jsonb_build_object('first_name',m.first_name,'last_name',m.last_name,
      'job_title',m.job_title,'email',m.email,'phone',m.phone,'is_primary',m.is_primary,'active',m.active) order by m.id)
      from public.ita_contacts m where m.company_id=c.id),'[]'::jsonb) as contacts,`
      : ""
  }
  array(select a.name from public.ita_company_aliases a where a.company_id=c.id) as aliases
  from public.ita_companies c order by c.id`;

export const existingCompaniesQuery = companyQuery(false);
export const existingContactsQuery = companyQuery(true);

const lower = (s?: string | null) => s?.trim().toLowerCase() ?? "";
const identity = (name: string, member?: string | null, dot?: string | null) => [
  "name:" + companyKey(name),
  ...(member ? ["member:" + lower(member)] : []),
  ...(dot ? ["dot:" + dot] : []),
];

type SourceRow = ReturnType<typeof readRows>["records"][number];
const cell = (form: FormData, key: string) => String(form.get(key) ?? "");
const hasContact = ({ form }: SourceRow) => personFields.some((k) => cell(form, k));

// Repeat the literal company name, not a shortened or fuzzy version. Merge
// blanks only. Keep the original line numbers and hold the whole group on error.
function groupCompanies(rows: SourceRow[], includeContacts: boolean) {
  const groups = new Map<string, SourceRow[]>();
  for (const row of rows) {
    const name = lower(cell(row.form, "name"));
    const key = includeContacts && name ? name : "\0" + row.line;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  return [...groups.values()].flatMap((group) => {
    const [first, ...rest] = group;
    const single = (row: SourceRow) => ({ ...row, sources: [row], problem: "" });
    if (!rest.length || !group.some(hasContact)) return group.map(single);
    let problem = "";
    for (const { form, line, validWidth } of rest) {
      if (!validWidth) problem = "Row " + line + " has a different column count from the header.";
      for (const key of fields) {
        const value = cell(form, key),
          prior = cell(first.form, key);
        if (value && !prior) first.form.set(key, value);
        else if (value && lower(value) !== lower(prior))
          problem =
            "Row " + line + " has a different " + columns[key].toLowerCase() + ". Use one value for this company.";
      }
    }
    return [{ ...first, sources: group, problem }];
  });
}

function planContacts(
  sources: SourceRow[],
  existing: Contact[],
): { problem: string } | { additions: Contact[]; notes: string[] } {
  const additions: Contact[] = [];
  const notes: string[] = [];
  const names = new Map<string, Contact | null>(),
    addresses = new Map<string, Contact | null>();
  const fullName = (person: Contact) => lower(person.first_name) + " " + lower(person.last_name);
  const index = (person: Contact) => {
    const key = fullName(person);
    const email = lower(person.email);
    names.set(key, names.has(key) ? null : person);
    if (email) addresses.set(email, addresses.has(email) ? null : person);
  };
  existing.forEach(index);
  let skipped = 0;
  let primary = existing.some((c) => c.active && c.is_primary);
  for (const row of sources) {
    if (!hasContact(row)) continue;
    const { form, line } = row;
    const fail = (message: string) => ({ problem: "Row " + line + " · " + message });
    const flag = lower(cell(form, "is_primary"));
    if (!["", "yes", "no", "y", "n", "true", "false", "1", "0"].includes(flag))
      return fail("Use Yes or No for Primary contact.");
    const info = new FormData();
    for (const key of personFields) info.set(key.replace(/^contact_/, ""), cell(form, key));
    info.set("active", "on");
    info.set("is_primary", ["yes", "y", "true", "1"].includes(flag) ? "on" : "");
    let person: Contact;
    try {
      person = contactFields(info);
    } catch (e) {
      const key = e instanceof Error ? e.message : "";
      return fail(
        key.includes("email")
          ? "Check the contact email."
          : key.includes("job_title")
            ? "Use up to 100 characters for job title."
            : key.includes("phone")
              ? "Use up to 50 characters for contact phone."
              : "Enter both contact names, up to 100 characters each.",
      );
    }
    const key = fullName(person),
      email = lower(person.email);
    const named = names.get(key),
      emailed = addresses.get(email);
    const label = person.first_name + " " + person.last_name;
    if (named !== undefined || emailed !== undefined) {
      if (
        !named ||
        !named.active ||
        (email && emailed !== named) ||
        (!email && named.email && named.phone && person.phone && named.phone !== person.phone)
      )
        return fail(
          "Check " +
            label +
            " against the other contacts for this company. The name or email may already be in use.",
        );
      if (person.is_primary && !named.is_primary)
        return fail("Change the primary contact on the company record first.");
      if (
        additions.includes(named) &&
        ((person.phone && person.phone !== named.phone) ||
          (person.job_title && person.job_title !== named.job_title))
      )
        return fail("Combine conflicting details for " + label + " in one contact row.");
      skipped++;
      continue;
    }
    if (person.is_primary && primary)
      return fail(
        "Only one primary contact is allowed. Keep the existing primary or change it in Companies first.",
      );
    if (person.is_primary) primary = true;
    additions.push(person);
    index(person);
    notes.push(
      "Add " + label + (person.is_primary ? " (primary)" : "") + (person.email ? " · " + person.email : ""),
    );
  }
  if (skipped) notes.push(skipped + (skipped === 1 ? " contact already listed" : " contacts already listed"));
  return { additions, notes };
}

export function planImport(csv: string, existing: ExistingCompany[], includeContacts = false) {
  const { records: source, ignored, hasContactData } = readRows(csv, includeContacts);
  const records = groupCompanies(source, includeContacts);
  const owners = new Map<string, Set<ExistingCompany>>();
  const names = new Map<string, string>();
  for (const company of existing) {
    const keys = identity(company.name, company.member_number, company.usdot);
    for (const alias of company.aliases) keys.push("name:" + companyKey(alias));
    for (const key of keys) {
      if (!owners.has(key)) owners.set(key, new Set());
      owners.get(key)!.add(company);
      if (key.startsWith("name:")) names.set(key.slice(5), company.name);
    }
  }
  const seen = new Map<string, number>();
  for (const { form } of records) {
    for (const key of identity(
      String(form.get("name")),
      String(form.get("member_number") ?? ""),
      String(form.get("usdot") ?? ""),
    )) {
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
  }

  // Catch a shortened name and a longer trading name even on the first import,
  // when the CRM has no alias records yet.
  const partialNames = new Set<string>();
  for (const key of seen.keys()) {
    if (!key.startsWith("name:")) continue;
    const name = key.slice(5);
    for (let end = name.indexOf(" ", 4); end >= 0; end = name.indexOf(" ", end + 1)) {
      const short = name.slice(0, end);
      if (seen.has("name:" + short)) {
        partialNames.add(short);
        partialNames.add(name);
      }
    }
  }

  const batch: PlanRow[] = records.map(({ form, line, validWidth, sources, problem }) => {
    const name = String(form.get("name"));
    const status = String(form.get("member_status"));
    const row = { name, line, status, ...(sources.length > 1 ? { sourceLines: sources.map((r) => r.line) } : {}) };
    const issue = (detail: string): PlanRow => ({ review: { ...row, action: "Check", detail } });
    if (problem) return issue(problem);
    if (!validWidth) return issue("The column count differs from the header. Check commas and quotes.");
    let fieldsIn: Company;
    try {
      const { listed, notes, ...values } = companyFields(form);
      fieldsIn = values;
    } catch (e) {
      return issue(validationIssue(e));
    }
    const key = companyKey(name);
    if (!key) return issue("Enter a company name with letters or numbers.");
    const keys = identity(name, fieldsIn.member_number, fieldsIn.usdot);
    if (keys.some((k) => seen.get(k)! > 1)) return issue("Repeated company, member number or USDOT in this file.");
    const matches = new Set(keys.flatMap((k) => [...(owners.get(k) ?? [])]));
    if (matches.size > 1) return issue("Multiple companies match. Check the name, member number and USDOT.");
    const [match] = matches;
    const people = planContacts(sources, match?.contacts ?? []);
    if ("problem" in people) return issue(people.problem);
    const { additions, notes } = people;
    const count = additions.length;
    const withContacts = count ? { contacts: additions } : {};
    const summary = count ? { contactCount: count } : {};
    if (!match) {
      if (partialNames.has(key)) return issue("A shorter or longer version of this name is also in the file.");
      for (const [other, label] of names) {
        if (
          (Math.min(key.length, other.length) >= 4 &&
            (other.startsWith(key + " ") || key.startsWith(other + " "))) ||
          oneEdit(key, other)
        ) {
          return issue("Possible match with " + label + " — review in Companies first.");
        }
      }
      return {
        review: {
          ...row,
          action: "New",
          ...summary,
          detail: [
            [fieldsIn.city, fieldsIn.region, fieldsIn.email].filter(Boolean).join(" · ") || "Private company",
            ...notes,
          ].join("\n"),
        },
        change: { ...fieldsIn, ...withContacts },
      };
    }
    const mismatch = (["member_number", "usdot", "city", "region"] as const).find(
      (k) => fieldsIn[k] && match[k] && lower(fieldsIn[k]) !== lower(match[k]),
    );
    if (mismatch || !owners.has("name:" + key))
      return issue(
        "Check " + (mismatch ? columns[mismatch].toLowerCase() : "company name") + " against " + match.name + ".",
      );
    const change: Change = { ...fieldsIn, ...withContacts, id: match.id, revision: match.revision };
    const changes = fields
      .filter((k) => k !== "name" && fieldsIn[k] && fieldsIn[k] !== match[k])
      .map((k) => columns[k] + " · " + (match[k] || "empty") + " → " + fieldsIn[k]);
    if (!changes.length && !count)
      return {
        review: {
          ...row,
          action: "Unchanged",
          detail: notes.join("\n") || "Already up to date",
          match: match.name,
        },
        target: match.id,
      };
    return {
      review: {
        ...row,
        action: "Update",
        ...summary,
        detail: [...changes, ...notes].join("\n"),
        match: match.name,
      },
      change,
      target: match.id,
    };
  });

  // A name and an alias on separate lines can still target the same CRM record.
  const targets = new Set<string>(),
    repeated = new Set<string>();
  for (const item of batch) {
    const id = item.target;
    if (!id) continue;
    if (targets.has(id)) repeated.add(id);
    targets.add(id);
  }
  for (const item of batch)
    if (item.target && repeated.has(item.target)) {
      item.review.action = "Check";
      item.review.detail = "Multiple rows match the same company. Combine them first.";
      delete item.change;
      delete item.review.contactCount;
    }
  const digest = createHash("sha256")
    .update(includeContacts ? "contacts" : "companies")
    .update(csv)
    .update(JSON.stringify(batch))
    .digest("hex");
  return { batch, ignored, digest, hasContactData };
}

// Derive SQL column names only from the fixed field list. Blank optional
// cells keep CRM values on update. Names, listing preferences, QuickBooks
// links and staff notes are never overwritten.
const assignments = fields
  .filter((k) => k !== "name")
  .map((k) => {
    if (k === "renewal_date" || k === "member_number" || k === "usdot")
      return k + "=coalesce(b." + k + ",c." + k + ")";
    return k + "=coalesce(nullif(b." + k + ",''),c." + k + ")";
  });

// Lock matched rows and verify all revisions before either write can run.
// Companies and contacts commit in one statement. Link new contacts by the
// saved company UUID, never by row position, display name or a global email.
export const applyImportQuery = `
  with batch as materialized (
    select c.*, coalesce(c.id,gen_random_uuid()) as target_id, coalesce(v->'contacts','[]'::jsonb) as contacts
    from jsonb_array_elements($1::jsonb) as entries(v)
    cross join lateral jsonb_populate_record(null::public.ita_companies,v) as c
  ), locked as materialized (
    select c.id from public.ita_companies c join batch b on c.id=b.id and c.revision=b.revision
    where not exists (
      select from public.ita_contacts m cross join lateral jsonb_array_elements(b.contacts) person
      where m.company_id=c.id and (
        (m.email<>'' and lower(m.email)=lower(person->>'email')) or
        (lower(m.first_name)=lower(person->>'first_name') and lower(m.last_name)=lower(person->>'last_name')) or
        (m.active and m.is_primary and (person->>'is_primary')::boolean)
      )
    )
    order by c.id for update of c
  ), verified as materialized (
    select * from batch where (select count(*) from locked)=(select count(id) from batch)
  ), changed as (
    update public.ita_companies c set ${assignments.join(",")},
      revision=c.revision+1, updated_at=now(), updated_by=$2
    from verified b where c.id=b.id returning c.id
  ), added as (
    insert into public.ita_companies (id,${fields.join(",")},updated_by)
    select target_id,${fields.join(",")},$2 from verified where id is null returning id
  ), saved as (
    select id from changed union all select id from added
  ), people as (
    insert into public.ita_contacts(company_id,first_name,last_name,email,phone,job_title,is_primary,updated_by)
    select saved.id,p.first_name,p.last_name,p.email,p.phone,p.job_title,p.is_primary,$2
    from verified b join saved on saved.id=b.target_id
    cross join lateral jsonb_to_recordset(b.contacts) as p(first_name text,last_name text,email text,phone text,job_title text,is_primary boolean)
    returning id
  )
  select (select count(*)::int from changed) as updated,(select count(*)::int from added) as created,
    (select count(*)::int from people) as contacts`;

export function selectedChanges(plan: ReturnType<typeof planImport>, digest: string, lines: number[]) {
  if (!digest || plan.digest !== digest)
    throw new FileProblem("The file or CRM has changed. Review a fresh preview before importing.");
  const selected = new Set(lines);
  const changes = plan.batch.flatMap(({ review, change }) =>
    change && selected.has(review.line) ? [change] : [],
  );
  if (!changes.length || changes.length !== lines.length)
    throw new FileProblem("Review the selected rows and try again.");
  return changes;
}
