import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { basename, extname } from "node:path";
import { load } from "cheerio";

const origin = "https://www.iltrucking.org";
const localHosts = new Set(["www.iltrucking.org", "iltrucking.org", "edge.growthzonecms.com"]);
const mediaExtension = /\.(?:avif|gif|jpe?g|png|svg|webp|ico|pdf|docx?|xlsx?|zip|mp4|webm|woff2?|ttf|otf|eot)$/i;
const maxAssetBytes = 24 * 1024 * 1024;
const assets = new Map();
const externalAssets = new Set();
const failures = new Map();

function resolve(value, base) {
  if (!value || /^(?:#|data:|blob:)/i.test(value.trim())) return null;
  try {
    const url = new URL(value, base);
    if (url.protocol === "https:" || url.protocol === "http:") return url;
  } catch {
    // Leave malformed legacy values unchanged.
  }
  return null;
}

function assetKey(url) {
  const copy = new URL(url);
  copy.hash = "";
  return copy.href;
}

function pathKey(url) {
  return url.pathname.replace(/\/+$/, "") || "/";
}

function assetPath(url, key) {
  const name = basename(url.pathname).replace(/[^A-Za-z0-9._-]/g, "-").slice(-100);
  const hash = createHash("sha256").update(key).digest("hex").slice(0, 12);
  return "/legacy-assets/" + hash + "-" + (name || "asset");
}

async function get(url, maxBytes) {
  let current = new URL(url);
  for (let hop = 0; hop < 5; hop++) {
    if (current.protocol !== "https:" || !localHosts.has(current.hostname)) {
      throw new Error("Redirect left the approved ITA source hosts");
    }
    const response = await fetch(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(25_000),
      headers: { "user-agent": "ITA site migration (public asset snapshot)" },
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const destination = response.headers.get("location");
      await response.body?.cancel();
      if (!destination) throw new Error("Redirect missing its destination");
      current = new URL(destination, current);
      continue;
    }
    if (!response.ok || Number(response.headers.get("content-length")) > maxBytes) {
      await response.body?.cancel();
      throw new Error("HTTP " + response.status + " or file exceeds size limit");
    }
    const chunks = [];
    let bytes = 0;
    for await (const chunk of response.body ?? []) {
      bytes += chunk.byteLength;
      if (bytes > maxBytes) throw new Error("File exceeds size limit");
      chunks.push(chunk);
    }
    return { data: Buffer.concat(chunks), url: current.href, type: response.headers.get("content-type") ?? "" };
  }
  throw new Error("Too many redirects");
}

async function mapLimited(items, limit, action) {
  const queue = items.values();
  await Promise.all(Array.from({ length: limit }, async () => {
    for (let next = queue.next(); !next.done; next = queue.next()) await action(next.value);
  }));
}

function noteAsset(value, base) {
  const url = resolve(value, base);
  if (!url) return value;
  if (!localHosts.has(url.hostname)) {
    externalAssets.add(url.hostname);
    return value;
  }
  if (url.protocol !== "https:") url.protocol = "https:";
  const key = assetKey(url);
  if (!assets.has(key)) assets.set(key, { key, path: assetPath(url, key), status: "pending" });
  return value;
}

function localAsset(value, base) {
  const url = resolve(value, base);
  if (!url) return value;
  const hash = url.hash;
  if (localHosts.has(url.hostname) && url.protocol === "http:") url.protocol = "https:";
  const asset = assets.get(assetKey(url));
  return asset?.status === "ready" ? asset.path + hash : url.href;
}

function cssUrls(css, apply) {
  const urls = css.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]+))\s*\)/gi, (match, dq, sq, raw) => {
    const value = dq ?? sq ?? raw;
    const newValue = apply(value);
    return value === newValue ? match : "url(" + JSON.stringify(newValue) + ")";
  });
  return urls.replace(/(@import\s+)(["'])([^"']+)\2/gi, (match, lead, quote, value) => {
    const newValue = apply(value);
    return value === newValue ? match : lead + JSON.stringify(newValue);
  });
}

function walkAssets($, base, apply) {
  const change = (el, name) => {
    const value = $(el).attr(name);
    if (value) $(el).attr(name, apply(value, base));
  };
  $("img, source, input[type=image], audio, video, track, script[src], embed").each((_, el) => {
    for (const name of ["src", "data-src", "data-lazy-src", "poster"]) change(el, name);
  });
  $("[srcset], [data-srcset], [data-lazy-srcset]").each((_, el) => {
    for (const name of ["srcset", "data-srcset", "data-lazy-srcset"]) {
      const value = $(el).attr(name);
      if (!value || value.trim().startsWith("data:")) continue;
      $(el).attr(name, value.split(",").map((candidate) => {
        const match = candidate.trim().match(/^(.*?)(?:\s+(\d+(?:\.\d+)?[wx]))?$/);
        if (!match || !match[1]) return candidate.trim();
        const [, url, descriptor] = match;
        return descriptor ? apply(url, base) + " " + descriptor : apply(url, base);
      }).join(", "));
    }
  });
  $("link[rel]").each((_, el) => {
    if (/^(?:stylesheet|icon|shortcut icon|apple-touch-icon|preload)$/i.test($(el).attr("rel") ?? "")) change(el, "href");
  });
  $("meta[property='og:image'], meta[property='og:image:secure_url'], meta[name='msapplication-TileImage']").each((_, el) => change(el, "content"));
  $("a[href]").each((_, el) => {
    const target = resolve($(el).attr("href"), base);
    if (target && mediaExtension.test(target.pathname)) change(el, "href");
  });
  $("[style]").each((_, el) => $(el).attr("style", cssUrls($(el).attr("style"), (value) => apply(value, base))));
  $("style").each((_, el) => $(el).text(cssUrls($(el).text(), (value) => apply(value, base))));
}

function clean($) {
  // Tracking, WordPress discovery, and speculative fetches belong to the live site.
  $("script[type=speculationrules], link[rel='https://api.w.org/'], link[rel=pingback], link[rel=EditURI]").remove();
  $("script").each((_, el) => {
    const src = $(el).attr("src");
    if ((src && /googletagmanager\.com|^https:\/\/growthzonecms\.com\/\?dm=/.test(src)) ||
        (!src && /\bgtag\(|\bGoogleAnalyticsObject\b/.test($(el).text()))) $(el).remove();
  });
}

const index = await get(origin + "/sitemap_index.xml", 512 * 1024);
const sitemap = load(index.data.toString(), { xml: true });
const sitemapUrls = sitemap("sitemap > loc").map((_, el) => sitemap(el).text()).get();
if (!sitemapUrls.length) throw new Error("No ITA sitemaps found");
const sources = new Set([origin + "/"]);
for (const sitemap of sitemapUrls) {
  const xml = await get(sitemap, 2 * 1024 * 1024);
  const $ = load(xml.data.toString(), { xml: true });
  $("url > loc").each((_, el) => sources.add($(el).text().trim()));
}

const pages = new Map();
const redirects = {};
await mapLimited(sources, 6, async (source) => {
  try {
    const response = await get(source, 4 * 1024 * 1024);
    if (!response.type.includes("text/html")) throw new Error("Expected a public HTML page");
    const sourcePath = pathKey(new URL(source));
    const targetPath = pathKey(new URL(response.url));
    if (sourcePath !== targetPath) redirects[sourcePath] = targetPath;
    const $ = load(response.data.toString(), { scriptingEnabled: false });
    clean($);
    walkAssets($, response.url, noteAsset);
    pages.set(targetPath, { $, url: response.url });
  } catch (error) {
    failures.set(source, error.message);
  }
});
if (!pages.has("/")) throw new Error("The current homepage could not be captured");

while (true) {
  const pending = [...assets.values()].filter(({ status }) => status === "pending");
  if (!pending.length) break;
  await mapLimited(pending, 8, async (asset) => {
    try {
      const response = await get(asset.key, maxAssetBytes);
      if (response.type.includes("text/html") && !/\.html?$/i.test(asset.path)) {
        throw new Error("Server returned an HTML page for an asset");
      }
      Object.assign(asset, response, { status: "ready" });
      const css = response.type.includes("text/css") || extname(asset.path) === ".css";
      if (css) {
        asset.css = true;
        cssUrls(response.data.toString(), (value) => noteAsset(value, response.url));
      }
    } catch (error) {
      asset.status = "failed";
      failures.set(asset.key, error.message);
    }
  });
}

await mkdir("public/legacy-assets", { recursive: true });
await mkdir("public/legacy-pages", { recursive: true });
await mkdir("src/legacy", { recursive: true });
for (const asset of assets.values()) {
  if (asset.status !== "ready") continue;
  const content = asset.css ? cssUrls(asset.data.toString(), (value) => localAsset(value, asset.url)) : asset.data;
  await writeFile("public" + asset.path, content);
}
const routes = {};
for (const [path, { $, url }] of [...pages].sort(([a], [b]) => a.localeCompare(b))) {
  walkAssets($, url, localAsset);
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (href?.startsWith("/legacy-assets/")) return;
    const target = resolve(href, url);
    if (!target) return;
    if (target.hostname === "members.iltrucking.org" && ["/event-calendar", "/events"].includes(pathKey(target)) && !target.search) {
      $(el).attr("href", "/events" + target.hash);
    } else if ([origin, "https://iltrucking.org"].includes(target.origin) && pages.has(pathKey(target))) {
      $(el).attr("href", target.pathname + target.search + target.hash);
    } else {
      $(el).attr("href", target.href);
    }
  });
  $("form").each((_, el) => {
    const action = resolve($(el).attr("action") || url, url);
    if (action) $(el).attr("action", action.href);
  });
  for (const name of ["src", "data-src"]) {
    $("iframe[" + name + "]").each((_, el) => {
      const target = resolve($(el).attr(name), url);
      if (target) $(el).attr(name, target.href);
    });
  }
  if (path === "/") {
    const widget = $(".simpleList[id^='mni-widgets-']").first();
    if (widget.length) {
      widget.before('<div data-ita-events hidden aria-live="polite"></div>');
      $("body").append('<script src="/legacy-events.js" defer></script>');
    }
  }
  const file = createHash("sha256").update(path).digest("hex").slice(0, 16) + ".html";
  await writeFile("public/legacy-pages/" + file, $.html());
  routes[path] = "/legacy-pages/" + file;
}
if (routes["/drug-alcohol-testing"]) redirects["/drug-alcohol-testing-program"] = "/drug-alcohol-testing";
const manifest = {
  routes,
  redirects,
  assets: Object.fromEntries([...assets.values()].filter(({ status }) => status === "ready").map(({ key, path }) => [key, path]).sort()),
  externalAssetHosts: [...externalAssets].sort(),
  failures: Object.fromEntries([...failures].sort()),
};
await writeFile("src/legacy/manifest.json", JSON.stringify(manifest, null, 2) + "\n");
console.log("Captured " + pages.size + " pages and " + Object.keys(manifest.assets).length + " assets from the ITA site.");
if (failures.size) console.warn(failures.size + " unavailable source files are recorded in the manifest.");
