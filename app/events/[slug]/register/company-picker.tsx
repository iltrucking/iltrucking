"use client";

import { useEffect, useState } from "react";
import type { DirectoryEntry } from "../../../../src/events/checkout";

export function CompanyPicker() {
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<DirectoryEntry>();
  const [dot, setDot] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [results, setResults] = useState<DirectoryEntry[]>([]);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const term = name.trim();

  useEffect(() => {
    if (!open || term.length < 3) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/companies?q=" + encodeURIComponent(term), { signal: abort.signal });
        if (!response.ok) throw new Error("Unavailable");
        const rows = await response.json();
        if (!abort.signal.aborted) setResults(rows);
      } catch {
        // Manual entry stays available even if the directory is offline.
      } finally {
        if (!abort.signal.aborted) setSearching(false);
      }
    }, 220);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [open, name, term]);

  function choose(row?: DirectoryEntry) {
    setSelected(row);
    if (row) { setName(row.name); setCity(row.city); setRegion(row.region); }
    setOpen(false);
    setActive(-1);
  }
  const expanded = open && term.length >= 3;
  return <>
    <div className="company-picker">
      <label htmlFor="register-company">Company name</label>
      <input id="register-company" name="company_name" value={name} maxLength={180} required
        role="combobox" autoComplete="off" aria-autocomplete="list" aria-controls="companies"
        aria-expanded={expanded} aria-activedescendant={expanded && active >= 0 ? "company-" + active : undefined}
        placeholder="Start typing or enter a new company"
        onFocus={() => { if (!selected && term.length >= 3) setOpen(true); }}
        onChange={(event) => {
          if (selected) { setCity(""); setRegion(""); }
          setSelected(undefined); setName(event.target.value); setOpen(true); setSearching(true); setResults([]); setActive(-1);
        }} onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === "Escape") { setOpen(false); setActive(-1); }
          if (term.length < 3) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault(); setOpen(true);
            setActive((n) => event.key === "ArrowDown" ? Math.min(n + 1, results.length) : n <= 0 ? results.length : n - 1);
          }
          if (expanded && event.key === "Enter" && active >= 0) { event.preventDefault(); choose(results[active]); }
        }} />
      <input type="hidden" name="directory_id" value={selected?.directory_id ?? ""} />
      <ul id="companies" role="listbox" aria-label="Company suggestions" hidden={!expanded}>
        {results.map((row, index) => <li key={row.directory_id} role="option" id={"company-" + index}
          aria-selected={active === index} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(row)}>
          <strong>{row.name}</strong><small>{[row.city,row.region].filter(Boolean).join(", ")}</small>
        </li>)}
        <li role="option" id={"company-" + results.length} aria-selected={active === results.length}
          onMouseDown={(e) => e.preventDefault()} onClick={() => choose()}>
          {searching ? "Searching… " : results.length ? "My company isn’t listed. " : "No suggestions. "}Use “{term}”
        </li>
      </ul>
    </div>
    <div className="event-grid-form">
      <label>City<input name="city" autoComplete="address-level2" value={city} onChange={e => setCity(e.target.value)} maxLength={120} required /></label>
      <label>State or region<input name="region" autoComplete="address-level1" value={region} onChange={e => setRegion(e.target.value)} maxLength={80} required /></label>
    </div>
    <div className="event-grid-form">
      <label>USDOT number (optional)<input name="usdot" value={dot} onChange={e => setDot(e.target.value)} inputMode="numeric" maxLength={10} pattern="[1-9][0-9]{0,9}" /></label>
      <label>Phone (optional)<input name="phone" value={phone} onChange={e => setPhone(e.target.value)} type="tel" autoComplete="tel" maxLength={50} /></label>
    </div>
  </>;
}
