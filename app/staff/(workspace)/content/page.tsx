import { requireStaff } from "../../../../src/staff/guard";
import { announcementPath, bannerFromSnapshot, storedBanner } from "../../../../src/staff/banner";
import { pageContent } from "../../../../src/staff/content";
import { editableBlocks, imageAssets, snapshotHtml, snapshotPages } from "../../../../src/staff/snapshot";
import { Empty, Notice, PageHeader } from "../components";
import { PageBuilder } from "./builder";
import "./builder.css";

export const dynamic = "force-dynamic";
const dateLabel = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Chicago" });

export default async function SiteContent({ searchParams }: { searchParams: Promise<{ page?: string; section?: string; notice?: string }> }) {
  await requireStaff();
  const params = await searchParams;
  const page = snapshotPages.find((entry) => entry.id === params.page) ?? snapshotPages.find((entry) => entry.path === "/");
  if (!page) return <Empty>No mirrored pages are available.</Empty>;
  const { id, path } = page;
  const [html, copy, banner] = await Promise.all([snapshotHtml(path), pageContent(path), pageContent(announcementPath)]);
  const originalBanner = bannerFromSnapshot(html);
  if (!originalBanner) return <Empty>The shared announcement banner couldn’t be located on this page.</Empty>;
  const historyLabels = (history: typeof copy.history) => history.map((item) => ({
    revision: item.revision, label: "Revision " + item.revision + " · " + dateLabel.format(new Date(item.published_at)) + " CT",
  }));
  return <>
    <PageHeader title="Visual builder" actions={<>
      <a href={path} target="_blank" rel="noreferrer" className="workspace-button workspace-secondary">View published page</a>
      <a href={"/staff/content/preview/" + id} target="_blank" rel="noreferrer" className="workspace-button workspace-secondary">Open saved preview</a>
    </>} />
    <Notice code={params.notice} />
    <form className="workspace-form workspace-filter builder-page-filter" method="get" action="/staff/content">
      <label>Page<select name="page" defaultValue={id}>
        {snapshotPages.map((entry) => <option value={entry.id} key={entry.id}>{entry.path === "/" ? "Home" : entry.path}</option>)}
      </select></label>
      <button className="workspace-button workspace-secondary">Open page</button>
    </form>
    <PageBuilder
      key={id}
      pageId={id}
      pageRevision={copy.page.revision}
      bannerRevision={banner.page.revision}
      initialSection={params.section === "page" ? "page" : "banner"}
      blocks={editableBlocks(html)}
      assets={imageAssets}
      savedEdits={copy.page.draft}
      savedBanner={storedBanner(banner.page.draft) ?? originalBanner}
      originalBanner={originalBanner}
      pageHistory={historyLabels(copy.history)}
      bannerHistory={historyLabels(banner.history)}
    />
  </>;
}
