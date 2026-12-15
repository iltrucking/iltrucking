// Names and similarity are evidence for a staff decision, never authorization to bill.
export function companyKey(value: string) {
  return value.normalize("NFKC").toLowerCase().replaceAll("&", " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim()
    .replace(/( (incorporated|inc|corporation|corp|limited|ltd|llc|l l c|co|company))+$/, "");
}

export function oneEdit(a: string, b: string) {
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.length === b.length ? a.slice(i + 1) === b.slice(i + 1) :
    a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

export type Submission = {
  submitted_name: string; city: string; region: string; usdot: string | null; phone: string;
  purchaser_email: string; selected_company: string | null;
};
export type Candidate = {
  id: string; name: string; aliases: string[]; city: string; region: string; usdot: string | null;
  phone: string; email: string; known_contact: boolean; customer_id: string | null; member_status: string;
};

export function matchCompany(input: Submission, row: Candidate, query = "") {
  const signals: string[] = [];
  const key = companyKey(input.submitted_name);
  const name = companyKey(row.name);
  const phone = input.phone.replace(/\D/g,"");
  const domain = input.purchaser_email.toLowerCase().split("@")[1];
  let score = 0;
  const add = (reason: string, points: number) => { signals.push(reason); score += points; };
  if (row.id === input.selected_company) add("Selected by guest", 60);
  if (row.usdot && input.usdot === row.usdot) add("Same USDOT", 100);
  if (row.aliases.some(a => companyKey(a) === key)) add("Approved alias", 60);
  else if (key === name) add("Same name", 55);
  else if (key && name && (name.startsWith(key + " ") || key.startsWith(name + " "))) add("Partial name", 25);
  else if (oneEdit(key, name)) add("Similar spelling", 25);
  if (row.known_contact || row.email.toLowerCase() === input.purchaser_email.toLowerCase()) add("Email on file", 45);
  else if (domain && !/^(gmail|yahoo|icloud|outlook|hotmail|aol)\.com$/.test(domain)
    && row.email.toLowerCase().split("@")[1] === domain) add("Same email domain", 12);
  if (phone.length >= 7 && row.phone.replace(/\D/g,"") === phone) add("Same phone", 45);
  if (score && row.city && input.city.toLowerCase() === row.city.toLowerCase() &&
    input.region.toLowerCase() === row.region.toLowerCase()) add("Same location", 10);
  const conflict = Boolean(row.usdot && input.usdot && row.usdot !== input.usdot);
  if (conflict) signals.push("Different USDOT");
  const include = query ? [row.name,row.city,row.usdot,row.customer_id,...row.aliases].some(
    field => field?.toLowerCase().includes(query.toLowerCase())) : score > 0;
  return { row, signals, score, conflict, include };
}
