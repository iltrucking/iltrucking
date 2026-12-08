import { load } from "cheerio";
import { applyBanner, type Banner } from "../staff/banner.ts";

const chromeStyles = new Set([
  "fl-builder-layout-54924-inline-css",
  "fl-builder-layout-55991-inline-css",
  "fl-automator-skin-inline-css",
  "wp-custom-css",
]);

const chromeLinks = [
  "#bootstrap-css",
  "#font-awesome-5-css",
  "#font-awesome-css",
  "#foundation-icons-css",
  'link[id^="fl-builder-google-fonts-"]',
  'link[href$="-mono-social-icons.min.css"]',
].join(",");

export function siteChrome(html: string, banner: Banner | null) {
  const $ = load(html, { scriptingEnabled: false });
  if (banner) applyBanner($, banner);

  const header = $(".fl-page > header").first();
  const footer = $('.fl-page > footer[data-type="footer"]').first();
  if (!header.length || !footer.length) throw new Error("Shared website header or footer is missing");
  header.add(footer).find("script").remove();

  const nav = header.find("nav").first();
  nav.attr("id", "ita-main-menu");
  header.find(".fl-menu-mobile-toggle").attr({
    type: "button", "aria-controls": "ita-main-menu", "aria-expanded": "false",
  });
  nav.find('a[href="/events"]').attr("aria-current", "location").parent().addClass("current-menu-item");
  nav.find(".fl-has-submenu").each((index, item) => {
    const submenu = $(item).children(".sub-menu").first();
    const id = "ita-submenu-" + index;
    submenu.attr("id", id);
    $(item).find('.fl-has-submenu-container > a[href="#"]').first()
      .attr({ role: "button", "aria-expanded": "false", "aria-controls": id });
  });

  // Beaver Builder puts its common grid, buttons, and responsive rules before the homepage-specific rows.
  const pageId = $(".fl-page-content .fl-builder-content-primary").first().attr("data-post-id");
  const firstRow = $(".fl-page-content .fl-row").first().attr("data-node");
  const pageStyles = $("#fl-builder-layout-" + pageId + "-inline-css").text();
  const builderBase = firstRow ? pageStyles.split(".fl-node-" + firstRow, 1)[0] : pageStyles;

  return {
    header: { className: header.attr("class"), html: header.html() ?? "" },
    footer: { className: footer.attr("class"), html: footer.html() ?? "" },
    styles: [builderBase, ...$("head style").filter((_, node) => chromeStyles.has($(node).attr("id") ?? ""))
      .map((_, node) => $(node).text()).get()].join("\n"),
    stylesheets: $("head").find(chromeLinks).map((_, node) => $(node).attr("href") ?? "").get().filter(Boolean),
  };
}
