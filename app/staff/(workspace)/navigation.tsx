"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const routes = [
  { href: "/staff/dashboard", name: "Overview" },
  { href: "/staff/crm", name: "CRM" },
  { href: "/staff/events", name: "Events" },
  { href: "/staff/registrations", name: "Registrations" },
  { href: "/staff/content", name: "Website" },
];

export function WorkspaceNavigation() {
  const pathname = usePathname();
  return <nav aria-label="Staff workspace">
    {routes.map((route) => {
      const current = pathname === route.href || pathname.startsWith(route.href + "/");
      return <Link key={route.href} aria-current={current ? "page" : undefined} href={route.href}>{route.name}</Link>;
    })}
  </nav>;
}
