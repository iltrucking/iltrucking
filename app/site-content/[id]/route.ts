import { getSnapshotCopy } from "../../../src/staff/content";
import { renderSnapshot, snapshotHtml, snapshotPath } from "../../../src/staff/snapshot";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const path = snapshotPath((await params).id);
  if (!path) return new Response("Page not found", { status: 404 });
  const [html, { edits, banner }] = await Promise.all([
    snapshotHtml(path), getSnapshotCopy(path).catch(() => ({ edits: {}, banner: null })),
  ]);
  return new Response(renderSnapshot(html, edits, banner), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
