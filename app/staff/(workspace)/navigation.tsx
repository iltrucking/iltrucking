"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const routes = [
  { href: "/staff/dashboard", name: "Overview", icon: "overview" },
  { href: "/staff/crm", name: "CRM", icon: "crm" },
  { href: "/staff/events", name: "Events", icon: "events" },
  { href: "/staff/review", name: "Company review", icon: "review" },
  { href: "/staff/opportunities", name: "Opportunities", icon: "opportunities" },
  { href: "/staff/orders", name: "Orders", icon: "orders" },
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
  const router = useRouter();
  return <nav aria-label="Staff workspace">
    <select aria-label="Switch workspace section" value={active?.href} onChange={event => router.push(event.target.value)}>
      {routes.map(route => <option key={route.href} value={route.href}>{route.name}</option>)}
    </select>
    {routes.map((route) => {
      return <Link key={route.href} aria-current={route === active ? "page" : undefined} href={route.href}>
        <span aria-hidden="true" className={"workspace-nav-icon workspace-icon-" + route.icon} />{route.name}
      </Link>;
    })}
  </nav>;
}
