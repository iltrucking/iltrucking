import "server-only";
import { database, databaseConfigured } from "../database";
import type { PageEdits } from "./snapshot";
import { announcementPath, storedBanner } from "./banner";

export type ContentPage = {
  draft: PageEdits; published: PageEdits; revision: number; last_published_at: string | null;
};

export async function pageContent(path: string) {
  const sql = database();
  const [pages, history] = await Promise.all([
    sql.query("select draft,published,revision,last_published_at::text from public.ita_content_pages where path=$1", [path]).then((rows) => rows as ContentPage[]),
    sql.query("select revision,published_at::text from public.ita_content_history where path=$1 order by revision desc limit 20", [path]).then((rows) => rows as { revision: number; published_at: string }[]),
  ]);
  return { page: pages[0] ?? { draft: {}, published: {}, revision: 0, last_published_at: null }, history };
}

export async function getSnapshotCopy(path: string, draft = false) {
  if (!databaseConfigured()) return { edits: {}, banner: null };
  const sql = database();
  const rows = draft
    ? await sql.query("select path,draft as copy from public.ita_content_pages where path in ($1,$2)", [path, announcementPath])
    : await sql.query("select path,published as copy from public.ita_content_pages where path in ($1,$2)", [path, announcementPath]);
  return {
    edits: (rows.find((row) => row.path === path)?.copy ?? {}) as PageEdits,
    banner: storedBanner(rows.find((row) => row.path === announcementPath)?.copy ?? {}),
  };
}

export async function savePageCopy(path: string, revision: number, edits: PageEdits, actor: string, publish: boolean) {
  const sql = database();
  const [, rows] = await sql.transaction([
    sql.query("insert into public.ita_content_pages (path) values ($1) on conflict do nothing", [path]),
    publish ? sql.query(
      "with saved as (update public.ita_content_pages set draft=$3,published=$3,revision=revision+1,last_published_at=now()," +
      "updated_at=now(),updated_by=$4 where path=$1 and revision=$2 returning path,revision,published) " +
      "insert into public.ita_content_history (path,revision,content,published_by) " +
      "select path,revision,published,$4 from saved returning revision", [path, revision, JSON.stringify(edits), actor],
    ) : sql.query(
      "update public.ita_content_pages set draft=$3,revision=revision+1,updated_at=now(),updated_by=$4 " +
      "where path=$1 and revision=$2 returning revision", [path, revision, JSON.stringify(edits), actor],
    ),
  ]);
  return rows.length === 1;
}

export async function restorePageCopy(path: string, revision: number, sourceRevision: number, actor: string) {
  const sql = database();
  const rows = await sql.query(
    "update public.ita_content_pages p set draft=h.content,revision=p.revision+1,updated_at=now(),updated_by=$4 " +
    "from public.ita_content_history h where p.path=$1 and p.revision=$2 and h.path=p.path and h.revision=$3 returning p.revision",
    [path, revision, sourceRevision, actor],
  );
  return rows.length === 1;
}
