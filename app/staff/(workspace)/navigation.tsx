"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const routes = [
  { href: "/staff/dashboard", name: "Overview", icon: "overview" },
  { href: "/staff/crm", name: "CRM", icon: "crm" },
  { href: "/staff/events", name: "Events", icon: "events" },
  { href: "/staff/content", name: "Website", icon: "website" },
];

function activeRoute(pathname: string) {
  return routes.find(({ href }) => pathname === href || pathname.startsWith(href + "/"));
}

export function WorkspaceSection() {
  const route = activeRoute(usePathname());
  return <span>{route?.name ?? "Workspace"}</span>;
}

export function WorkspaceNavigation() {
  const active = activeRoute(usePathname());
  return <nav aria-label="Staff workspace">
    {routes.map((route) => {
      return <Link key={route.href} aria-current={route === active ? "page" : undefined} href={route.href}>
        <span aria-hidden="true" className={"workspace-nav-icon workspace-icon-" + route.icon} />{route.name}
      </Link>;
    })}
  </nav>;
}
