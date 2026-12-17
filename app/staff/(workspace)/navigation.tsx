"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  Bell,
  Building2,
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  Globe,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeft,
  Plus,
  ReceiptText,
  ScrollText,
  Search,
  TicketPlus,
  UserRoundPlus,
  X,
} from "lucide-react";
import { signOut } from "../actions";
import type { SearchResult } from "../../../src/staff/overview";

import type { StaffRole } from "../../../src/staff/access";
const baseGroups = [
  {
    title: "Workspace",
    items: [
      { href: "/staff/dashboard", name: "Overview", icon: LayoutDashboard },
      { href: "/staff/inbox", name: "Inbox", icon: Inbox },
      { href: "/staff/events", name: "Events", icon: CalendarDays },
      { href: "/staff/orders", name: "Orders", icon: ReceiptText },
    ],
  },
  {
    title: "Membership",
    items: [
      { href: "/staff/crm", name: "Companies", icon: Building2 },
      { href: "/staff/opportunities", name: "Opportunities", icon: UserRoundPlus },
    ],
  },
  { title: "Publishing", items: [{ href: "/staff/content", name: "Website", icon: Globe }] },
];

const create = [
  { href: "/staff/events/new", name: "New event", icon: CalendarPlus },
  { href: "/staff/crm?create=1", name: "New company", icon: Building2 },
  { href: "/staff/events?register=1", name: "Add a registration", icon: TicketPlus },
];

function Brand() {
  return (
    <Link className="ita-brand" href="/staff/dashboard">
      <span aria-hidden="true" className="ita-mark" />
      <span>
        Illinois Trucking<small>Association</small>
      </span>
    </Link>
  );
}

function Finder({ close, routes }: { close: () => void; routes: { href: string; name: string }[] }) {
  const [q, setQ] = useState("");
  const [data, setData] = useState<SearchResult[] | null>(null);
  const [error, setError] = useState(false);
  const term = q.trim();
  useEffect(() => {
    if (term.length < 2) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch("/staff/search?q=" + encodeURIComponent(term), {
          cache: "no-store",
          signal: abort.signal,
        });
        if (!r.ok) throw Error();
        const rows = await r.json();
        if (!abort.signal.aborted) setData(rows);
      } catch {
        if (!abort.signal.aborted) setError(true);
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [term]);
  const results =
    term.length < 2 ? routes.map((r) => ({ href: r.href, label: r.name, detail: "Workspace" })) : data;
  return (
    <div className="staff-finder">
      <input
        autoFocus
        type="search"
        maxLength={120}
        value={q}
        aria-label="Search workspace"
        placeholder="Company, contact, event, attendee or order"
        onChange={(e) => {
          if (term !== e.target.value.trim()) {
            setError(false);
            setData(null);
          }
          setQ(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.parentElement?.querySelector("a")?.click();
        }}
      />
      <div aria-live="polite">
        {error ? (
          <p>Search is unavailable. Try again or sign in again.</p>
        ) : !results ? (
          <p>Searching…</p>
        ) : !results.length ? (
          <p>No matches. Try another name or order number.</p>
        ) : (
          results.map((r, i) => (
            <Link key={r.href + i} href={r.href} onClick={close}>
              <span>
                <strong>{r.label}</strong>
                <small>{r.detail}</small>
              </span>
              <ChevronRight size={16} />
            </Link>
          ))
        )}
      </div>
    </div>
  );
}

export function Workspace({
  children,
  email,
  practice,
  role,
  count,
}: {
  children: ReactNode;
  email: string;
  practice: boolean;
  role: StaffRole;
  count: number;
}) {
  const groups =
    role === "finance"
      ? [
          ...baseGroups,
          { title: "Finance", items: [{ href: "/staff/audit", name: "Financial audit", icon: ScrollText }] },
        ]
      : baseGroups;
  const routes = groups.flatMap((g) => g.items);
  const pathname = usePathname();
  const active =
    pathname === "/staff/review"
      ? routes[1]
      : routes.find((r) => pathname === r.href || pathname.startsWith(r.href + "/"));
  const [collapsed, collapse] = useState(false);
  const [panel, setPanel] = useState<"Navigation" | "Search workspace" | "Create" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => {
    dialog.current?.close();
    setPanel(null);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        setPanel("Search workspace");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (panel) {
      dialog.current?.showModal();
      dialog.current?.querySelector("input")?.focus();
    }
  }, [panel]);
  const sidebar = (
    <>
      <Brand />
      <nav aria-label="Staff workspace">
        {groups.map((g) => (
          <div key={g.title}>
            <small>{g.title}</small>
            {g.items.map(({ icon: Icon, href, name }) => (
              <Link
                key={href}
                href={href}
                title={name}
                aria-label={name}
                aria-current={active?.href === href ? "page" : undefined}
                onClick={close}
              >
                <Icon size={18} />
                <span>{name}</span>
                {name === "Inbox" && count > 0 && <b>{count}</b>}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <div className="ita-profile">
        <span className="ita-avatar">{email.slice(0, 2).toUpperCase()}</span>
        <span title={email}>
          {email}
          <small>{role === "finance" ? "Financial Admin" : role === "manager" ? "Manager" : "Staff"}</small>
        </span>
        {practice ? (
          <Link href="/events/practice/register" aria-label="Try guest checkout">
            <ArrowUpRight size={17} />
          </Link>
        ) : (
          <form action={signOut}>
            <button title="Sign out" aria-label="Sign out">
              <LogOut size={17} />
            </button>
          </form>
        )}
      </div>
    </>
  );
  return (
    <div className={"workspace" + (collapsed ? " is-compact" : "")}>
      <a className="workspace-skip" href="#workspace-main">
        Skip to workspace
      </a>
      <aside className="ita-side">{sidebar}</aside>
      <div className="workspace-content">
        <header className="ita-top">
          <button
            className="ita-icon wide"
            aria-label="Toggle sidebar"
            aria-expanded={!collapsed}
            onClick={() => collapse(!collapsed)}
          >
            <PanelLeft size={19} />
          </button>
          <button className="ita-icon narrow" aria-label="Open navigation" onClick={() => setPanel("Navigation")}>
            <Menu size={21} />
          </button>
          <span className="ita-crumb">{pathname === "/staff/review" ? "Company review" : active?.name}</span>
          <Brand />
          {practice && <span className="practice-label">Practice</span>}
          <button className="ita-find" aria-label="Search workspace" onClick={() => setPanel("Search workspace")}>
            <Search size={17} />
            <span>Search companies, events, orders…</span>
            <kbd>⌘ K</kbd>
          </button>
          <Link
            href="/staff/inbox"
            className={"ita-icon" + (count ? " has-tasks" : "")}
            aria-label={"Inbox, " + count + " pending"}
          >
            <Bell size={19} />
          </Link>
          <button className="ita-new" aria-label="Create" onClick={() => setPanel("Create")}>
            <Plus size={17} />
            <span>Create</span>
            <ChevronDown size={14} />
          </button>
        </header>
        <main className="workspace-main" id="workspace-main">
          {children}
        </main>
      </div>
      <dialog
        ref={dialog}
        className={"ita-dialog" + (panel === "Navigation" ? " ita-drawer" : "")}
        aria-label={panel ?? undefined}
        onClose={() => setPanel(null)}
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        <div>
          <header>
            <strong>{panel}</strong>
            <button className="ita-icon" aria-label="Close" onClick={close}>
              <X size={19} />
            </button>
          </header>
          {panel === "Navigation" ? (
            <div
              className="ita-side"
              onClick={(e) => {
                if ((e.target as Element).closest("a")) close();
              }}
            >
              {sidebar}
            </div>
          ) : panel === "Create" ? (
            <div className="staff-finder">
              {create.map(({ href, name, icon: Icon }) => (
                <Link key={href} href={href} onClick={close}>
                  <Icon size={18} />
                  {name}
                  <ChevronRight size={16} />
                </Link>
              ))}
            </div>
          ) : panel === "Search workspace" ? (
            <Finder close={close} routes={routes} />
          ) : null}
        </div>
      </dialog>
    </div>
  );
}
