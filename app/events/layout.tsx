import type { ReactNode } from "react";
import { siteChrome } from "../../src/legacy/chrome";
import { getSnapshotCopy } from "../../src/staff/content";
import { snapshotHtml } from "../../src/staff/snapshot";
import { SiteHeader } from "./site-header";
import "./public-events.css";

export default async function EventsLayout({ children }: { children: ReactNode }) {
  const [html, { banner }] = await Promise.all([
    snapshotHtml("/"), getSnapshotCopy("/").catch(() => ({ banner: null })),
  ]);
  const { header, footer, styles, stylesheets } = siteChrome(html, banner);
  return <div className="ita-event-site fl-page">
    {stylesheets.map((href) => <link key={href} rel="stylesheet" href={href} />)}
    <style dangerouslySetInnerHTML={{ __html: styles }} />
    <a className="fl-screen-reader-text" href="#fl-main-content">Skip to content</a>
    <SiteHeader {...header} />
    <main className="fl-page-content" id="fl-main-content" tabIndex={-1}>{children}</main>
    <footer className={footer.className} data-type="footer" dangerouslySetInnerHTML={{ __html: footer.html }} />
  </div>;
}
