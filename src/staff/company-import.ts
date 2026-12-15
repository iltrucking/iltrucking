import { createHash } from "node:crypto";
import { parse } from "csv-parse/sync";
import { companyFields, type EditKey } from "./fields.ts";
import { companyKey, oneEdit } from "./matching.ts";

export const maxUploadBytes = 900_000;
export const maxCompanies = 5000;
export class FileProblem extends Error {}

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
type Company = Pick<ReturnType<typeof companyFields>, Field>;
export type ExistingCompany = Company & EditKey & { aliases: string[] };
export type ReviewRow = {
  line: number;
  name: string;
  status: string;
  action: "New" | "Update" | "Unchanged" | "Check";
  detail: string;
  match?: string;
};
type Change = Company & Partial<EditKey>;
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
const statuses = new Map<string, string>([
  ["member", "active"],
  ["active member", "active"],
  ["yes", "active"],
  ["no", "non-member"],
  ["non member", "non-member"],
  ["nonmember", "non-member"],
]);

function readRows(csv: string) {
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
  if (data.length > maxCompanies) throw new FileProblem("Upload up to 5,000 companies at a time.");
  const keys = header.map((s) => (/^member(ship)?\s*#$/i.test(s) ? "member_number" : headers.get(labelKey(s))));
  if (!keys.includes("name") || !keys.includes("member_status"))
    throw new FileProblem(
      "Include Company name and Membership status columns. Download the template for the full header row.",
    );
  const used = keys.filter(Boolean);
  if (new Set(used).size !== used.length)
    throw new FileProblem("Two columns match the same field. Keep only one column per field.");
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
  return { ignored, records };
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

export const existingCompaniesQuery =
  "select " +
  fields.map((k) => (k === "renewal_date" ? "c.renewal_date::text" : "c." + k)).join(",") +
  `,
  c.id,c.revision,
  array(select a.name from public.ita_company_aliases a where a.company_id=c.id) as aliases
  from public.ita_companies c order by c.id`;

const lower = (s?: string | null) => s?.trim().toLowerCase() ?? "";
const identity = (name: string, member?: string | null, dot?: string | null) => [
  "name:" + companyKey(name),
  ...(member ? ["member:" + lower(member)] : []),
  ...(dot ? ["dot:" + dot] : []),
];

export function planImport(csv: string, existing: ExistingCompany[]) {
  const { records, ignored } = readRows(csv);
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

  const batch: PlanRow[] = records.map(({ form, line, validWidth }) => {
    const name = String(form.get("name"));
    const status = String(form.get("member_status"));
    const row = { name, line, status };
    const issue = (detail: string): PlanRow => ({ review: { ...row, action: "Check", detail } });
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
          detail:
            [fieldsIn.city, fieldsIn.region, fieldsIn.email].filter(Boolean).join(" · ") || "Private company",
        },
        change: fieldsIn,
      };
    }
    const mismatch = (["member_number", "usdot", "city", "region"] as const).find(
      (k) => fieldsIn[k] && match[k] && lower(fieldsIn[k]) !== lower(match[k]),
    );
    if (mismatch || !owners.has("name:" + key))
      return issue(
        "Check " + (mismatch ? columns[mismatch].toLowerCase() : "company name") + " against " + match.name + ".",
      );
    const change: Change = { ...fieldsIn, id: match.id, revision: match.revision };
    const changes = fields
      .filter((k) => k !== "name" && fieldsIn[k] && fieldsIn[k] !== match[k])
      .map((k) => columns[k] + " · " + (match[k] || "empty") + " → " + fieldsIn[k]);
    if (!changes.length)
      return {
        review: { ...row, action: "Unchanged", detail: "Already up to date", match: match.name },
        target: match.id,
      };
    return {
      review: { ...row, action: "Update", detail: changes.join("\n"), match: match.name },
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
    }
  const digest = createHash("sha256").update(csv).update(JSON.stringify(batch)).digest("hex");
  return { batch, ignored, digest };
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
// Both operations share a single statement, including when a constraint fails.
export const applyImportQuery = `
  with batch as materialized (
    select * from jsonb_populate_recordset(null::public.ita_companies,$1::jsonb)
  ), locked as materialized (
    select c.id from public.ita_companies c join batch b on c.id=b.id and c.revision=b.revision
    order by c.id for update of c
  ), verified as materialized (
    select * from batch where (select count(*) from locked)=(select count(id) from batch)
  ), changed as (
    update public.ita_companies c set ${assignments.join(",")},
      revision=c.revision+1, updated_at=now(), updated_by=$2
    from verified b where c.id=b.id returning c.id
  ), added as (
    insert into public.ita_companies (${fields.join(",")},updated_by)
    select ${fields.join(",")},$2 from verified where id is null returning id
  )
  select (select count(*)::int from changed) as updated,(select count(*)::int from added) as created`;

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
