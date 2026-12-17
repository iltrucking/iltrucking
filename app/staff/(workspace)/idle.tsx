"use client";

import { useEffect } from "react";

// Send activity at most once every 30 seconds. Idle tabs do not poll or
// keep the server session alive. The server decides whether a touch is valid.
export function IdleSignOut({ minutes }: { minutes: number }) {
  useEffect(() => {
    const limit = minutes * 60000;
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("ita-staff-activity") : null;
    let last = Date.now(),
      sent = 0,
      timer: number,
      next: number | undefined,
      stopped = false;
    function lock() {
      if (stopped) return;
      stopped = true;
      document.querySelectorAll("dialog[open]").forEach((d) => (d as HTMLDialogElement).close());
      document.documentElement.style.visibility = "hidden";
      window.location.replace("/staff?notice=idle");
    }
    function check() {
      window.clearTimeout(timer);
      const remaining = last + limit - Date.now();
      if (remaining <= 0) lock();
      else timer = window.setTimeout(check, remaining);
    }
    async function touch() {
      next = undefined;
      if (stopped || Date.now() - last >= limit) return check();
      sent = Date.now();
      try {
        const res = await fetch("/staff/session", {
          method: "POST",
          headers: { "x-ita-activity": "1" },
          cache: "no-store",
        });
        if (stopped) return;
        if (res.status === 401) lock();
        if (res.ok) {
          last = Date.now();
          channel?.postMessage("active");
        }
      } catch {
        // A later interaction retries. The server never extends an expired session.
      }
    }
    function activity() {
      if (stopped) return;
      if (Date.now() - last >= limit) return lock();
      if (next === undefined) next = window.setTimeout(touch, Math.max(0, sent + 30000 - Date.now()));
    }
    const events = ["keydown", "pointerdown", "pointermove", "scroll", "input"] as const;
    if (channel)
      channel.onmessage = (event) => {
        if (event.data === "active") last = Date.now();
      };
    for (const event of events) window.addEventListener(event, activity, { passive: true });
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    check();
    activity();
    return () => {
      stopped = true;
      window.clearTimeout(next);
      window.clearTimeout(timer);
      for (const event of events) window.removeEventListener(event, activity);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
      channel?.close();
    };
  }, [minutes]);
  return null;
}
