import { staffUser } from "../../../../../../src/events/auth";
import { getPageCopy } from "../../../../../../src/staff/content";
import { disableStaffCache } from "../../../../../../src/staff/guard";
import { renderSnapshot, snapshotHtml, snapshotPath } from "../../../../../../src/staff/snapshot";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!await staffUser()) return new Response("Staff access required", { status: 401, headers: disableStaffCache });
  const path = snapshotPath((await params).id);
  if (!path) return new Response("Page not found", { status: 404, headers: disableStaffCache });
  const [html, draft] = await Promise.all([snapshotHtml(path), getPageCopy(path, true)]);
  return new Response(renderSnapshot(html, draft), {
    headers: { ...disableStaffCache, "Content-Type": "text/html; charset=utf-8" },
  });
}
