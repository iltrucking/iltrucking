"use client";

import { useEffect, useRef } from "react";

export function SiteHeader({ className, html }: { className?: string; html: string }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const header = ref.current;
    const toggle = header?.querySelector<HTMLButtonElement>(".fl-menu-mobile-toggle");
    if (!header || !toggle) return;
    const submenus = [...header.querySelectorAll<HTMLAnchorElement>('nav a[role="button"][aria-controls]')];
    const mobile = window.matchMedia("(max-width: 768px)");
    const expanded = (trigger: HTMLElement) => trigger.getAttribute("aria-expanded") === "true";
    const setExpanded = (trigger: HTMLElement, open: boolean) => {
      trigger.setAttribute("aria-expanded", String(open));
      const item = trigger.closest(".fl-has-submenu");
      if (item) item.classList.toggle("fl-active", open);
      else trigger.classList.toggle("fl-active", open);
    };
    const closeSubmenus = () => submenus.forEach((trigger) => setExpanded(trigger, false));
    const close = () => {
      closeSubmenus();
      setExpanded(toggle, false);
    };

    const click = (event: MouseEvent) => {
      const trigger = (event.target as Element).closest<HTMLElement>("[aria-controls]");
      if (!trigger || (trigger !== toggle && !submenus.includes(trigger as HTMLAnchorElement))) return;
      event.preventDefault();
      const open = !expanded(trigger);
      closeSubmenus();
      setExpanded(trigger, open);
    };
    const keydown = (event: KeyboardEvent) => {
      const trigger = (event.target as Element).closest<HTMLAnchorElement>('a[role="button"]');
      if (event.key === " " && trigger && submenus.includes(trigger)) {
        event.preventDefault();
        trigger.click();
      }
      if (event.key !== "Escape") return;
      const open = submenus.find(expanded);
      if (open) {
        setExpanded(open, false);
        open.focus();
      } else if (expanded(toggle)) {
        close();
        toggle.focus();
      }
    };
    const outside = (event: PointerEvent) => {
      if (!header.contains(event.target as Node)) close();
    };
    const stop = new AbortController();
    const listening = { signal: stop.signal };
    for (const trigger of submenus) {
      const item = trigger.closest(".fl-has-submenu")!;
      item.addEventListener("pointerenter", () => {
        if (mobile.matches) return;
        closeSubmenus();
        setExpanded(trigger, true);
      }, listening);
      item.addEventListener("pointerleave", () => {
        if (!mobile.matches && !item.contains(document.activeElement)) setExpanded(trigger, false);
      }, listening);
      item.addEventListener("focusout", (event) => {
        if (!mobile.matches && !item.contains((event as FocusEvent).relatedTarget as Node)) setExpanded(trigger, false);
      }, listening);
    }

    header.addEventListener("click", click, listening);
    header.addEventListener("keydown", keydown, listening);
    document.addEventListener("pointerdown", outside, listening);
    mobile.addEventListener("change", close, listening);
    return () => stop.abort();
  }, [html]);

  return <header ref={ref} className={className} data-type="header" dangerouslySetInnerHTML={{ __html: html }} />;
}
