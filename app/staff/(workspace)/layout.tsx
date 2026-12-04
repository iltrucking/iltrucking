import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { requireStaff } from "../../../src/staff/guard";
import { signOut } from "../actions";
import { WorkspaceNavigation } from "./navigation";
import "./workspace.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "ITA Staff Workspace", robots: { index: false, follow: false } };

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const user = await requireStaff();
  return <div className="workspace">
    <a className="workspace-skip" href="#workspace-main">Skip to workspace</a>
    <aside className="workspace-sidebar">
      <Link href="/staff/dashboard" className="workspace-brand">Illinois Trucking<span>Staff workspace</span></Link>
      <WorkspaceNavigation />
      <div className="workspace-sidebar-footer">
        <Link href="/">View website</Link>
        <span className="workspace-email">{user.email}</span>
        <form action={signOut}><button className="workspace-quiet">Sign out</button></form>
      </div>
    </aside>
    <main className="workspace-main" id="workspace-main">{children}</main>
  </div>;
}
