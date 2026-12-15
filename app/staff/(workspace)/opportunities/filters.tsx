"use client";

import { useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

export function OpportunityFilters({
  q,
  stage,
  view,
  stages,
}: {
  q: string;
  stage: string;
  view: string;
  stages: readonly string[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const timer = useRef<number | undefined>(undefined);
  const search = useRef<HTMLInputElement>(null);
  const select = useRef<HTMLSelectElement>(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (search.current && document.activeElement !== search.current) search.current.value = q;
    if (select.current) select.current.value = stage;
  }, [q, stage]);

  function update(delay = 0) {
    window.clearTimeout(timer.current);
    const navigate = () => {
      const params = new URLSearchParams();
      const term = search.current?.value.trim();
      const filter = select.current?.value;
      if (term) params.set("q", term);
      if (filter) params.set("stage", filter);
      if (view === "board") params.set("view", view);
      startTransition(() =>
        router.replace("/staff/opportunities" + (params.size ? "?" + params : ""), { scroll: false }),
      );
    };
    if (delay) timer.current = window.setTimeout(navigate, delay);
    else navigate();
  }

  return (
    <form
      className="workspace-form workspace-filter opportunity-filters"
      role="search"
      aria-busy={pending}
      onSubmit={(event) => {
        event.preventDefault();
        update();
      }}
    >
      <label>
        Search
        <span>
          <Search size={17} aria-hidden="true" />
          <input
            ref={search}
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Company, contact, city or event"
            maxLength={160}
            onChange={() => update(220)}
          />
        </span>
      </label>
      <label>
        Show
        <select ref={select} name="stage" defaultValue={stage} onChange={() => update()}>
          <option value="">All prospects</option>
          <optgroup label="Prospect stage">
            {stages.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </optgroup>
          <optgroup label="Other views">
            <option value="All">All opportunities</option>
            <option value="Guests">Event guests</option>
            <option value="Returning">Multiple events booked</option>
            <option value="Attended">Attended 2+ events</option>
            <option value="Non-members">Non-members</option>
            <option value="Lapsed">Lapsed members</option>
            <option value="Due">Follow-ups due</option>
          </optgroup>
        </select>
      </label>
      {(stage || q) && (
        <button
          type="button"
          className="workspace-button workspace-secondary"
          onClick={() => {
            search.current!.value = "";
            select.current!.value = "";
            update();
          }}
        >
          Clear
        </button>
      )}
    </form>
  );
}
