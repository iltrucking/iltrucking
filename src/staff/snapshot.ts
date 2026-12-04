import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { load } from "cheerio";
import manifest from "../legacy/manifest.json" with { type: "json" };

type Block = { id: string; kind: "text" | "link" | "image"; label: string; original: string };
export type PageEdits = Record<string, string>;
const snapshots = Object.entries(manifest.routes);
const assetExtensions = /\.(?:avif|gif|jpe?g|png|svg|webp)$/i;
export const imageAssets = [...new Set(Object.values(manifest.assets).filter((path) => assetExtensions.test(path)))];
const allowedImages = new Set(imageAssets);

export const snapshotPages = snapshots.map(([path, file]) => ({ path, id: file.split("/").at(-1)!.replace(/\.html$/, "") }));

export function snapshotPath(id: string) {
  return snapshotPages.find((page) => page.id === id)?.path ?? null;
}

export async function snapshotHtml(path: string) {
  const file = snapshots.find(([route]) => route === path)?.[1];
  if (!file) throw new Error("Unknown snapshot");
  return readFile(join(process.cwd(), "public", file), "utf8");
}

function shortLabel(value: string, fallback: string) {
  return value.trim().replace(/\s+/g, " ").slice(0, 90) || fallback;
}

function inspect(html: string) {
  const $ = load(html, { scriptingEnabled: false });
  const blocks: Block[] = [];
  const writers = new Map<string, (value: string) => void>();
  const seen = new Set<object>();
  const nextBlock = (kind: Block["kind"], label: string, original: string, write: (value: string) => void) => {
    const id = createHash("sha256").update(JSON.stringify([blocks.length, kind, original])).digest("hex").slice(0, 22);
    blocks.push({ id, kind, label, original });
    writers.set(id, write);
  };
  const region = $(".fl-page-content, main").first();

  region.find("h1,h2,h3,h4,p,.fl-button-text").each((_, element) => {
    const label = shortLabel($(element).text(), element.tagName);
    $(element).find("*").addBack().contents().each((_, node) => {
      if (node.type !== "text" || seen.has(node) || !node.data.trim() || node.data.trim().length > 6000) return;
      if ($(node).parent().closest("script,style,noscript,form,iframe,svg").length) return;
      const original = node.data.trim();
      const prefix = node.data.slice(0, node.data.indexOf(original));
      const suffix = node.data.slice(node.data.indexOf(original) + original.length);
      seen.add(node);
      nextBlock("text", label, original, (value) => { node.data = prefix + value + suffix; });
    });
  });

  region.find("a[href]").each((_, link) => {
    const current = $(link).attr("href") ?? "";
    const label = shortLabel($(link).text() || $(link).find("img").attr("alt") || "", "");
    if (!label || !/^(?:https?:\/\/|\/[^/])/.test(current)) return;
    nextBlock("link", label, current, (value) => $(link).attr("href", value));
  });

  region.find("img[src],img[data-src]").each((_, image) => {
    const current = $(image).attr("data-src") ?? $(image).attr("src") ?? "";
    if (!current.startsWith("/legacy-assets/") && !current.startsWith("https://")) return;
    nextBlock("image", shortLabel($(image).attr("alt") ?? "", "Page image"), current, (value) => {
      $(image).attr("src", value).removeAttr("srcset").removeAttr("data-srcset").removeAttr("data-lazy-srcset");
      if ($(image).attr("data-src")) $(image).attr("data-src", value);
      if ($(image).attr("data-lazy-src")) $(image).attr("data-lazy-src", value);
      $(image).closest("picture").find("source").remove();
    });
  });
  return { $, blocks, writers };
}

export function editableBlocks(html: string) {
  return inspect(html).blocks;
}

function validLink(value: string) {
  if (value.length > 2000 || /[\s\\\u0000-\u001f\u007f]/.test(value)) return false;
  if (value.startsWith("/") || value.startsWith("#")) return !value.startsWith("//");
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

function allowedValue(block: Block, value: string) {
  if (block.kind === "text") return value.length <= 6000;
  if (block.kind === "image") return allowedImages.has(value);
  return validLink(value);
}

export function readPageEdits(html: string, form: FormData): PageEdits {
  const edits: PageEdits = {};
  for (const block of editableBlocks(html)) {
    const value = form.get("block." + block.id);
    if (value === null) continue;
    if (typeof value !== "string") throw new Error("Invalid page edit");
    const next = value.trim();
    if (next === block.original || (!next && block.kind !== "text")) continue;
    if (!allowedValue(block, next)) throw new Error("Invalid page edit");
    edits[block.id] = next;
  }
  return edits;
}

export function renderSnapshot(html: string, edits: PageEdits) {
  if (!Object.keys(edits).length) return html;
  const { $, blocks, writers } = inspect(html);
  let changed = false;
  for (const block of blocks) {
    const value = edits[block.id];
    if (typeof value !== "string" || value === block.original || !allowedValue(block, value)) continue;
    writers.get(block.id)?.(value);
    changed = true;
  }
  return changed ? $.html() : html;
}
