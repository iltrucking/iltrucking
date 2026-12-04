import { staffUser } from "../../../../../../src/events/auth";
import { getSnapshotCopy } from "../../../../../../src/staff/content";
import { disableStaffCache } from "../../../../../../src/staff/guard";
import { renderSnapshot, snapshotHtml, snapshotPath } from "../../../../../../src/staff/snapshot";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!await staffUser()) return new Response("Staff access required", { status: 401, headers: disableStaffCache });
  const path = snapshotPath((await params).id);
  if (!path) return new Response("Page not found", { status: 404, headers: disableStaffCache });
  const authoring = new URL(request.url).searchParams.get("editor") === "1";
  const [html, { edits, banner }] = await Promise.all([snapshotHtml(path), getSnapshotCopy(path, true)]);
  return new Response(renderSnapshot(html, edits, banner, authoring), {
    headers: { ...disableStaffCache, "Content-Type": "text/html; charset=utf-8" },
  });
}
