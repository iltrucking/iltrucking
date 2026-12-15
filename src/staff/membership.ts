import { editKey, memberStatuses } from "./fields.ts";

type CompanySearch = { q?: string; status?: string; page?: string };

export function companyFilters(params: CompanySearch) {
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 160) : "";
  const status = memberStatuses.find((value) => value === params.status) ?? "";
  const page = /^\d{1,4}$/.test(params.page ?? "") ? Math.max(1, Number(params.page)) : 1;
  return { q, status, page };
}

// Rebuild list URLs from the supported filters so an action cannot redirect outside the CRM.
export function companyListUrl(filters: ReturnType<typeof companyFilters>, extra: Record<string, string> = {}) {
  const { q, status, page } = filters;
  const query = new URLSearchParams();
  if (q) query.set("q", q);
  if (status) query.set("status", status);
  if (page > 1) query.set("page", String(page));
  for (const [key, value] of Object.entries(extra)) query.set(key, value);
  return "/staff/crm" + (query.size ? "?" + query : "");
}

const droppable = ["active", "lapsed"];
export const canDropMember = (status: string) => droppable.includes(status);

export function dropMemberUpdate(form: FormData, actor: string) {
  const record = editKey(form);
  if (!record || form.get("confirm") !== "drop") throw new Error("Invalid membership confirmation");
  return {
    sql: `update public.ita_companies
      set member_status='inactive', updated_by=$3, updated_at=now(), revision=revision+1
      where id=$1 and revision=$2 and member_status=any($4::text[]) returning id`,
    params: [record.id, record.revision, actor, droppable],
  };
}
