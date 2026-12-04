import { requireStaff } from "../../../../src/staff/guard";
import { pageContent } from "../../../../src/staff/content";
import { editableBlocks, imageAssets, snapshotHtml, snapshotPages } from "../../../../src/staff/snapshot";
import { Empty, Notice, PageHeader, Panel } from "../components";
import { saveContentAction } from "../mutations";

export const dynamic = "force-dynamic";

const dateLabel = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Chicago" });
const labels = { text: "Page copy", link: "Links", image: "Images" } as const;

export default async function SiteContent({ searchParams }: { searchParams: Promise<{ page?: string; notice?: string }> }) {
  await requireStaff();
  const params = await searchParams;
  const matched = snapshotPages.find((page) => page.id === params.page) ?? snapshotPages.find((page) => page.path === "/");
  if (!matched) return <Empty>No mirrored pages are available.</Empty>;
  const { id, path } = matched;
  const [html, { page, history }] = await Promise.all([snapshotHtml(path), pageContent(path)]);
  const blocks = editableBlocks(html);
  return <>
    <PageHeader title="Website content" description="Edit the public page copy, links and images while keeping the page’s layout."
      actions={<a href={path} target="_blank" rel="noreferrer" className="workspace-button workspace-secondary">View published page</a>} />
    <Notice code={params.notice} />
    <Panel>
      <form className="workspace-form workspace-filter" method="get" action="/staff/content">
        <label>Page<select name="page" defaultValue={id}>
          {snapshotPages.map((item) => <option value={item.id} key={item.id}>{item.path === "/" ? "Home (/)" : item.path}</option>)}
        </select></label>
        <button className="workspace-button">Open page</button>
      </form>
      <p className="workspace-note">{page.last_published_at ? "Last published " + dateLabel.format(new Date(page.last_published_at)) + " CT" : "Original site copy"} · Revision {page.revision}</p>
    </Panel>
    <Panel title="Edit page">
      {blocks.length ? <form action={saveContentAction} className="workspace-form">
        <input type="hidden" name="page_id" value={id} />
        <input type="hidden" name="revision" value={page.revision} />
        <datalist id="ita-images">
          {imageAssets.map((path) => <option value={path} key={path} label={path.slice("/legacy-assets/".length).replace(/^[\da-f]{12}-/, "")} />)}
        </datalist>
        {(["text", "link", "image"] as const).map((kind) => {
          const fields = blocks.filter((block) => block.kind === kind);
          if (!fields.length) return null;
          return <details key={kind} open={kind === "text"}>
            <summary>{labels[kind]} ({fields.length})</summary>
            <div className="workspace-form">
              {fields.map((block) => {
                const name = "block." + block.id;
                const value = page.draft[block.id] ?? block.original;
                return <label key={block.id}>{block.label}
                  {kind === "text" ? <textarea name={name} defaultValue={value} maxLength={6000} rows={value.length > 200 ? 4 : 2} />
                    : <input name={name} defaultValue={value} list={kind === "image" ? "ita-images" : undefined} maxLength={2000} />}
                </label>;
              })}
            </div>
          </details>;
        })}
        <div className="workspace-actions">
          <button name="intent" value="draft" className="workspace-button">Save draft</button>
          <a href={"/staff/content/preview/" + id} target="_blank" rel="noreferrer" className="workspace-button workspace-secondary">Preview saved draft</a>
          <button name="intent" value="publish" className="workspace-button workspace-secondary">Publish page</button>
        </div>
      </form> : <Empty>This page has no editable content blocks.</Empty>}
    </Panel>
    {history.length > 0 && <Panel title="Publication history">
      <form className="workspace-form workspace-filter" action={saveContentAction}>
        <input type="hidden" name="page_id" value={id} />
        <input type="hidden" name="revision" value={page.revision} />
        <label>Published revision<select name="source_revision">
          {history.map((item) => <option key={item.revision} value={item.revision}>
            Revision {item.revision} · {dateLabel.format(new Date(item.published_at))} CT
          </option>)}
        </select></label>
        <button name="intent" value="restore" className="workspace-button workspace-secondary">Restore as draft</button>
      </form>
    </Panel>}
  </>;
}
