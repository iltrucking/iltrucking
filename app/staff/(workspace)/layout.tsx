import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireStaff } from "../../../src/staff/guard";
import { localDemo } from "../../../src/demo";
import { attention } from "../../../src/staff/overview";
import { idleMinutes } from "../../../src/staff/access";
import { IdleSignOut } from "./idle";
import { Workspace } from "./navigation";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./workspace.css";
import "./shell.css";
import "./editors.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "ITA Staff Workspace", robots: { index: false, follow: false } };

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const user = await requireStaff();
  const counts = await attention();
  return (
    <Workspace
      role={user.role}
      email={user.email}
      practice={localDemo()}
      count={Object.values(counts).reduce((a, b) => a + b, 0)}
    >
      {!localDemo() && <IdleSignOut minutes={idleMinutes} />}
      {children}
    </Workspace>
  );
}
