import type { ReactNode } from "react";

export function EventHero({ title, children, calendar = false }: { title: string; children?: ReactNode; calendar?: boolean }) {
  return <section className={calendar ? "ita-events-hero ita-events-calendar-hero" : "ita-events-hero"}>
    <div className="ita-event-container">
      {children}
      <h1>{title}</h1>
    </div>
  </section>;
}
