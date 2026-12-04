"use client";

import { type ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
import type { Banner } from "../../../../src/staff/banner";
import type { Block, PageEdits } from "../../../../src/staff/snapshot";
import { saveContentAction } from "../mutations";

type Scope = "banner" | "page";
type Props = {
  pageId: string;
  pageRevision: number;
  bannerRevision: number;
  initialSection: Scope;
  blocks: Block[];
  assets: string[];
  savedEdits: PageEdits;
  savedBanner: Banner;
  originalBanner: Banner;
  pageHistory: { revision: number; label: string }[];
  bannerHistory: { revision: number; label: string }[];
};

const labels: Record<Block["kind"], string> = { text: "Text", image: "Image", link: "Link" };
const assetName = (path: string) => path.split("/").at(-1)?.replace(/^[a-f0-9]{12}-/, "") ?? path;

export function PageBuilder(props: Props) {
  const { pageId, assets, blocks, initialSection } = props;
  const [section, setSection] = useState<Scope>(initialSection);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [blockId, setBlockId] = useState(blocks[0]?.id ?? "");
  const [edits, setEdits] = useState(props.savedEdits);
  const [banner, setBanner] = useState(props.savedBanner);
  const [upload, setUpload] = useState<{ pending: boolean; message: string }>({ pending: false, message: "" });
  const [availableWidth, setAvailableWidth] = useState(0);
  const [preview, setPreview] = useState<Document | null>(null);
  const savedPageVersion = useRef(props.pageRevision);
  const savedBannerVersion = useRef(props.bannerRevision);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const inspectorRef = useRef<HTMLElement>(null);
  const imageBaseline = useRef(new WeakMap<Element, { attributes: (string | null)[]; sources: (string | null)[] }>());
  const textBaseline = useRef(new WeakMap<Element, string>());
  const linkBaseline = useRef(new WeakMap<Element, string>());
  const active = blocks.find((block) => block.id === blockId);
  const revision = section === "banner" ? props.bannerRevision : props.pageRevision;
  const history = section === "banner" ? props.bannerHistory : props.pageHistory;
  const viewportWidth = device === "desktop" ? 1280 : 390;
  const scale = Math.min(1, (availableWidth || viewportWidth) / viewportWidth);
  const screenHeight = 630;

  useEffect(() => {
    if (savedPageVersion.current !== props.pageRevision) {
      savedPageVersion.current = props.pageRevision;
      setEdits(props.savedEdits);
    }
  }, [props.pageRevision, props.savedEdits]);

  useEffect(() => {
    if (savedBannerVersion.current !== props.bannerRevision) {
      savedBannerVersion.current = props.bannerRevision;
      setBanner(props.savedBanner);
    }
  }, [props.bannerRevision, props.savedBanner]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(Math.max(1, entry.contentRect.width)));
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const focusField = useCallback((name: string) => {
    requestAnimationFrame(() => inspectorRef.current?.querySelector<HTMLElement>('[name="' + name + '"]')?.focus({ preventScroll: true }));
  }, []);

  useEffect(() => {
    if (!preview) return;
    const select = (event: Event) => {
      const element = event.target as HTMLElement | null;
      if (!element?.closest) return;
      if (event.type === "keydown" && !["Enter", " "].includes((event as KeyboardEvent).key)) return;
      const bannerField = element.closest<HTMLElement>("[data-ita-banner-field]")?.dataset.itaBannerField;
      const pageBlock = element.closest<HTMLElement>("[data-ita-edit]")?.dataset.itaEdit;
      if (bannerField || pageBlock || element.closest("a,form,button,[data-ita-banner]")) event.preventDefault();
      if (bannerField) {
        setSection("banner");
        if (["imageSrc", "message", "buttonText"].includes(bannerField)) focusField(bannerField);
      } else if (pageBlock) {
        setSection("page");
        setBlockId(pageBlock);
        focusField("selected-block");
      } else if (element.closest("[data-ita-banner]")) {
        setSection("banner");
        focusField("message");
      }
    };
    preview.querySelectorAll<HTMLElement>("[data-ita-banner-field],[data-ita-edit]").forEach((element) => {
      if (!element.matches("a[href],button")) element.tabIndex = 0;
    });
    preview.addEventListener("click", select, true);
    preview.addEventListener("keydown", select, true);
    return () => {
      preview.removeEventListener("click", select, true);
      preview.removeEventListener("keydown", select, true);
    };
  }, [preview, focusField]);

  useEffect(() => {
    if (!preview) return;
    const imageKeys = ["src", "srcset", "data-src", "data-lazy-src", "data-srcset", "data-lazy-srcset", "width", "height"];
    const updateImage = (image: Element, value: string) => {
      const sources = [...(image.closest("picture")?.querySelectorAll("source") ?? [])];
      const baseline = imageBaseline.current.get(image) ?? {
        attributes: imageKeys.map((key) => image.getAttribute(key)),
        sources: sources.map((source) => source.getAttribute("srcset")),
      };
      imageBaseline.current.set(image, baseline);
      if (value === baseline.attributes[0] || value === baseline.attributes[2]) {
        imageKeys.forEach((key, i) => {
          const attribute = baseline.attributes[i];
          if (attribute === null) image.removeAttribute(key);
          else if (image.getAttribute(key) !== attribute) image.setAttribute(key, attribute);
        });
        sources.forEach((source, i) => {
          const attribute = baseline.sources[i];
          if (attribute !== null) source.setAttribute("srcset", attribute);
        });
      } else if (assets.includes(value) || /^\/banner-media\/[a-f0-9]{64}$/.test(value)) {
        if (image.getAttribute("src") !== value) image.setAttribute("src", value);
        for (const key of imageKeys.slice(1)) image.removeAttribute(key);
        for (const source of sources) source.removeAttribute("srcset");
      }
    };

    const message = preview.querySelector<HTMLElement>('[data-ita-banner-field="message"]');
    const label = preview.querySelector("[data-ita-banner-label]");
    const logo = preview.querySelector('[data-ita-banner-field="imageSrc"]');
    if (message) {
      message.textContent = banner.message;
      message.style.whiteSpace = banner.message.includes("\n") ? "pre-line" : "";
    }
    if (label) label.textContent = banner.buttonText;
    if (logo) {
      updateImage(logo, banner.imageSrc);
      logo.setAttribute("alt", banner.imageAlt);
    }

    for (const block of blocks) {
      const element = preview.querySelector<HTMLElement>('[data-ita-edit="' + block.id + '"]');
      if (!element) continue;
      const value = edits[block.id] ?? block.original;
      if (block.kind === "image") updateImage(element, value);
      if (block.kind === "text") {
        const original = textBaseline.current.get(element) ?? (element.textContent ?? "");
        textBaseline.current.set(element, original);
        const next = (original.match(/^\s*/)?.[0] ?? "") + value + (original.match(/\s*$/)?.[0] ?? "");
        if (element.textContent !== next) element.textContent = next;
      }
      if (block.kind === "link") {
        const original = linkBaseline.current.get(element) ?? (element.getAttribute("href") ?? "");
        linkBaseline.current.set(element, original);
        // Link navigation is disabled on the authoring canvas. The server validates submitted URLs.
        element.setAttribute("title", value || original);
      }
    }

    preview.querySelector("[data-ita-selected]")?.removeAttribute("data-ita-selected");
    preview.querySelector(section === "banner" ? "[data-ita-banner]" : '[data-ita-edit="' + blockId + '"]')
      ?.setAttribute("data-ita-selected", "");
  }, [preview, assets, blocks, edits, banner, section, blockId]);

  function chooseSection(next: Scope) {
    setSection(next);
    if (next === "banner") frameRef.current?.contentWindow?.scrollTo({ top: 0, behavior: "smooth" });
  }

  function selectBlock(id: string) {
    setBlockId(id);
    preview?.querySelector('[data-ita-edit="' + id + '"]')?.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  function field(key: keyof Banner, value: string) {
    setBanner((previous) => ({ ...previous, [key]: value }));
  }

  async function uploadImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUpload({ pending: true, message: "Uploading image…" });
    const data = new FormData();
    data.set("image", file);
    try {
      const response = await fetch("/staff/content/upload", { method: "POST", body: data });
      const result = await response.json();
      if (!response.ok || typeof result.src !== "string") {
        setUpload({ pending: false, message: result.error || "The image couldn’t be uploaded." });
        return;
      }
      setBanner((previous) => ({ ...previous, imageSrc: result.src, imageAlt: file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 160) }));
      setUpload({ pending: false, message: "Image uploaded. Save the draft to keep it." });
    } catch {
      setUpload({ pending: false, message: "The image couldn’t be uploaded. Try again." });
    }
  }

  return <>
    <datalist id="ita-builder-images">
      {assets.map((path) => <option value={path} key={path} label={assetName(path)} />)}
    </datalist>
    <div className="builder">
      <section className="builder-canvas" aria-label="Visual preview">
        <div className="builder-toolbar">
          <span>Click the banner or a page element to edit it.</span>
          <div className="builder-switch" role="group" aria-label="Preview size">
            <button type="button" aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}>Desktop</button>
            <button type="button" aria-pressed={device === "mobile"} onClick={() => setDevice("mobile")}>Mobile</button>
          </div>
        </div>
        <div className="builder-stage" ref={stageRef}>
          <div className="builder-viewport" style={{ width: viewportWidth * scale, height: screenHeight }}>
            <iframe
              ref={frameRef}
              title="Editable website preview"
              sandbox="allow-same-origin"
              src={"/staff/content/preview/" + pageId + "?editor=1"}
              width={viewportWidth}
              height={Math.ceil(screenHeight / scale)}
              style={{ transform: "scale(" + scale + ")" }}
              onLoad={() => setPreview(frameRef.current?.contentDocument ?? null)}
            />
          </div>
        </div>
      </section>
      <aside className="builder-inspector" ref={inspectorRef} aria-label="Content settings">
        <div className="builder-switch" role="group" aria-label="Edit scope">
          <button type="button" aria-pressed={section === "banner"} onClick={() => chooseSection("banner")}>Top banner</button>
          <button type="button" aria-pressed={section === "page"} onClick={() => chooseSection("page")}>Page content</button>
        </div>
        <form className="workspace-form" action={saveContentAction} key={section}>
          <input type="hidden" name="scope" value={section} />
          <input type="hidden" name="page_id" value={pageId} />
          <input type="hidden" name="revision" value={revision} />
          {section === "banner" ? <>
            <p className="workspace-help">The top banner is shared across the website.</p>
            <label>Announcement<textarea name="message" rows={3} required maxLength={180} value={banner.message} onChange={(event) => field("message", event.target.value)} /></label>
            <label>Image<input name="imageSrc" list="ita-builder-images" value={banner.imageSrc} onChange={(event) => field("imageSrc", event.target.value)} required /></label>
            <label>Upload a new image<input type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadImage} disabled={upload.pending} /></label>
            {upload.message && <p role="status" className="workspace-note">{upload.message}</p>}
            <label>Image description<input name="imageAlt" required maxLength={160} value={banner.imageAlt} onChange={(event) => field("imageAlt", event.target.value)} /></label>
            <label>Button text<input name="buttonText" required maxLength={50} value={banner.buttonText} onChange={(event) => field("buttonText", event.target.value)} /></label>
            <label>Button destination<input name="buttonHref" required maxLength={2000} value={banner.buttonHref} onChange={(event) => field("buttonHref", event.target.value)} /></label>
            <button type="button" className="workspace-quiet" onClick={() => setBanner(props.originalBanner)}>Reset fields to original</button>
          </> : <>
            {blocks.length ? <label>Page element<select value={blockId} onChange={(event) => selectBlock(event.target.value)}>
              {blocks.map((block) => <option key={block.id} value={block.id}>{labels[block.kind]} · {block.label}</option>)}
            </select></label> : <p className="workspace-help">This page has no editable body elements.</p>}
            {active && <label>{labels[active.kind]}
              {active.kind === "text"
                ? <textarea name="selected-block" rows={6} maxLength={6000} value={edits[active.id] ?? active.original} onChange={(event) => setEdits({ ...edits, [active.id]: event.target.value })} />
                : <input name="selected-block" list={active.kind === "image" ? "ita-builder-images" : undefined}
                    maxLength={2000} value={edits[active.id] ?? active.original} onChange={(event) => setEdits({ ...edits, [active.id]: event.target.value })} />}
            </label>}
            {Object.entries(edits).map(([id, value]) => <input key={id} type="hidden" name={"block." + id} value={value} />)}
          </>}
          <div className="workspace-actions">
            <button name="intent" value="draft" className="workspace-button workspace-secondary" disabled={upload.pending}>Save draft</button>
            <button name="intent" value="publish" className="workspace-button" disabled={upload.pending}>{section === "banner" ? "Publish site-wide" : "Publish page"}</button>
          </div>
        </form>
        {history.length > 0 && <details className="builder-history">
          <summary>Publication history</summary>
          <form className="workspace-form" action={saveContentAction} key={section}>
            <input type="hidden" name="scope" value={section} />
            <input type="hidden" name="page_id" value={pageId} />
            <input type="hidden" name="revision" value={revision} />
            <label>Published revision<select name="source_revision">{history.map((item) => <option key={item.revision} value={item.revision}>{item.label}</option>)}</select></label>
            <button name="intent" value="restore" className="workspace-button workspace-secondary">Restore as draft</button>
          </form>
        </details>}
      </aside>
    </div>
  </>;
}
