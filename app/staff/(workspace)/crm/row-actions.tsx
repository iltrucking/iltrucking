"use client";

import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Ellipsis } from "lucide-react";
import { SidePanel } from "../editor";

type Action = { label: string; icon: ReactNode; href: string; danger?: boolean };

export function RowActions({ name, actions }: { name: string; actions: Action[] }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();
  const [start, setStart] = useState<"first" | "last" | null>(null);

  function dismiss() {
    setStart(null);
    trigger.current?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    if (!start) return;
    const button = trigger.current!;
    const popup = menu.current!;
    // The table scrolls independently on narrow screens. Keep the last row's menu in view.
    const position = () => {
      const anchor = button.getBoundingClientRect();
      const gap = 6;
      const below = anchor.bottom + gap;
      const above = anchor.top - popup.offsetHeight - gap;
      const top = below + popup.offsetHeight > window.innerHeight - gap ? above : below;
      popup.style.top = Math.max(gap, top) + "px";
      popup.style.left = Math.max(gap, anchor.right - popup.offsetWidth) + "px";
    };
    position();
    const item = start === "last" ? popup.lastElementChild : popup.firstElementChild;
    (item as HTMLElement)?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!popup.contains(target) && !button.contains(target)) setStart(null);
    };
    const close = () => setStart(null);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", close);
    document.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", close);
      document.removeEventListener("scroll", close, true);
    };
  }, [start]);

  return (
    <div
      className="row-actions"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setStart(null);
      }}
    >
      <button
        type="button"
        ref={trigger}
        className="ita-icon"
        aria-label={"Actions for " + name}
        aria-haspopup="menu"
        aria-expanded={!!start}
        aria-controls={start ? id : undefined}
        onClick={() => setStart(start ? null : "first")}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setStart(event.key === "ArrowUp" ? "last" : "first");
          }
        }}
      >
        <Ellipsis size={20} aria-hidden="true" />
      </button>
      {start && (
        <div
          className="row-menu"
          role="menu"
          aria-label={"Actions for " + name}
          ref={menu}
          id={id}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              dismiss();
              return;
            }
            const links = Array.from(menu.current!.querySelectorAll("a"));
            const current = links.indexOf(document.activeElement as HTMLAnchorElement);
            if (event.key === " ") {
              event.preventDefault();
              links[current]?.click();
              return;
            }
            const index = (
              {
                Home: 0,
                End: links.length - 1,
                ArrowDown: (current + 1) % links.length,
                ArrowUp: (current + links.length - 1) % links.length,
              } as Record<string, number>
            )[event.key];
            if (index !== undefined) {
              event.preventDefault();
              links[index].focus();
            }
          }}
        >
          {actions.map((action) => (
            <Link
              key={action.label}
              href={action.href}
              role="menuitem"
              tabIndex={-1}
              replace
              scroll={false}
              prefetch={false}
              className={action.danger ? "destructive" : undefined}
              onClick={dismiss}
            >
              {action.icon}
              {action.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function CompanyDialog({
  returnTo,
  title,
  name,
  confirm,
  children,
}: {
  returnTo: string;
  title: string;
  name: string;
  confirm?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  return (
    <SidePanel
      title={title}
      subtitle={name}
      compact={confirm}
      onDismiss={() => router.replace(returnTo, { scroll: false })}
    >
      {children}
    </SidePanel>
  );
}
