"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Download, CheckCircle2, FileSpreadsheet, Upload, RotateCcw } from "lucide-react";
import { importCompanies, type ImportResult } from "./actions";
import { worksheetCsv } from "../../../../../src/staff/sheet-rows";
import type { ReviewRow } from "../../../../../src/staff/company-import";

const colors = { New: "teal", Update: "blue", Check: "amber", Unchanged: "" };
const filters = ["All", "New", "Update", "Check", "Unchanged"] as const;
const labels = {
  All: "All companies",
  New: "New",
  Update: "Updates",
  Check: "Needs review",
  Unchanged: "Unchanged",
};
const eligible = (row: ReviewRow) => row.action === "New" || row.action === "Update";

function downloadIssues(issues: ReviewRow[]) {
  function cell(value: string) {
    return '"' + (/^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'" : "") + value.replaceAll('"', '""') + '"';
  }
  const rows = issues.map((r) =>
    [r.sourceLines?.join(", ") ?? String(r.line), r.name, r.status, r.detail].map(cell).join(","),
  );
  const file = new Blob(["\uFEFFRow,Company name,Status,Reason\r\n", rows.join("\r\n")], {
    type: "text/csv;charset=utf-8",
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = "ITA-rows-to-check.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function RosterImporter() {
  const input = useRef<HTMLInputElement>(null);
  const [contacts, setContacts] = useState(false);
  const [file, setFile] = useState<File>();
  const [result, setResult] = useState<ImportResult>();
  const [issues, setIssues] = useState<ReviewRow[]>([]);
  const [selected, setSelected] = useState(new Set<number>());
  const [filter, setFilter] = useState<(typeof filters)[number]>("All");
  const [page, setPage] = useState(1);
  const [busy, start] = useTransition();
  const preview = result && "rows" in result ? result : undefined;
  const rows = preview?.rows ?? [];
  const filtered = filter === "All" ? rows : rows.filter((r) => r.action === filter);
  const pageSize = 50;
  const pages = Math.ceil(filtered.length / pageSize);
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const updates = rows.filter((r) => r.action === "Update" && selected.has(r.line)).length;
  const newCount = selected.size - updates;
  const people = rows.reduce((n, r) => n + (selected.has(r.line) ? (r.contactCount ?? 0) : 0), 0);

  function reset() {
    setResult(undefined);
    setIssues([]);
    setFile(undefined);
    setFilter("All");
    setPage(1);
    setSelected(new Set());
    if (input.current) input.current.value = "";
  }
  function submit(upload: File, confirm = false, include = contacts) {
    setFile(upload);
    const excel = /\.xlsx$/i.test(upload.name);
    if ((!excel && !/\.csv$/i.test(upload.name)) || !upload.size || upload.size > 900000) {
      setResult({ error: "Choose an Excel (.xlsx) or CSV UTF-8 file up to 900 KB." });
      return;
    }
    const form = new FormData();
    form.set("contacts", include ? "yes" : "no");
    form.set("step", confirm ? "import" : "review");
    if (confirm && preview) {
      form.set("digest", preview.digest);
      form.set("lines", [...selected].join(","));
    }
    start(async () => {
      let csv = upload;
      if (excel) {
        try {
          const { readSheet } = await import("read-excel-file/browser");
          const data = await readSheet(upload);
          csv = new File([worksheetCsv(data)], "companies.csv", { type: "text/csv" });
        } catch {
          setResult({ error: "We couldn’t read the first worksheet. Save it as CSV UTF-8 and try again." });
          return;
        }
        if (csv.size > 900000) {
          setResult({
            error:
              "The worksheet exceeds 900 KB of data. Split it into smaller files and keep each company together.",
          });
          return;
        }
      }
      form.set("file", csv);
      try {
        const response = await importCompanies(form);
        if ("rows" in response) {
          setSelected(new Set(response.rows.filter((r) => r.action === "New").map((r) => r.line)));
          setIssues(response.rows.filter((r) => r.action === "Check"));
        }
        setResult(response);
      } catch {
        setResult({
          error: "The server didn’t confirm the result. Preview the file again to check the current records.",
        });
      }
      setPage(1);
      setFilter("All");
    });
  }
  function toggle(items: ReviewRow[], checked: boolean) {
    const next = new Set(selected);
    for (const item of items)
      if (eligible(item)) {
        if (checked) next.add(item.line);
        else next.delete(item.line);
      }
    setSelected(next);
  }
  const report = issues.length ? (
    <button className="workspace-button workspace-secondary" onClick={() => downloadIssues(issues)}>
      <Download size={15} /> Download issues ({issues.length})
    </button>
  ) : null;
  if (result && "created" in result)
    return (
      <section className="workspace-panel import-success" role="status">
        <CheckCircle2 size={36} />
        <h2>Import complete</h2>
        <p>
          {result.created} {result.created === 1 ? "company" : "companies"} created · {result.updated} updated ·{" "}
          {result.contacts} {result.contacts === 1 ? "contact" : "contacts"} added · {file?.name}
        </p>
        <div className="workspace-actions">
          <Link href="/staff/crm" className="workspace-button">
            View companies
          </Link>
          <Link href="/staff/opportunities" className="workspace-button workspace-secondary">
            View prospects
          </Link>
          {report}
          <button onClick={reset} className="workspace-button workspace-secondary">
            Import another file
          </button>
        </div>
      </section>
    );

  if (!preview)
    return (
      <div className="import-start">
        <section className="workspace-panel import-file" aria-busy={busy}>
          <span>
            <FileSpreadsheet size={29} />
          </span>
          <h2>{busy ? "Checking your file…" : "Choose a company list"}</h2>
          <p>Excel (.xlsx) or CSV UTF-8 · Up to 5,000 rows and 900 KB</p>
          <label className="import-contacts">
            <input
              type="checkbox"
              checked={contacts}
              disabled={busy}
              onChange={(e) => setContacts(e.target.checked)}
            />
            Include contacts
          </label>
          <input
            ref={input}
            aria-label="Company spreadsheet"
            type="file"
            hidden
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => {
              const choice = e.target.files?.[0];
              e.target.value = "";
              if (choice) submit(choice);
            }}
          />
          {result && "error" in result && (
            <p className="import-error" role="alert">
              {result.error}
            </p>
          )}
          <button
            disabled={busy}
            type="button"
            className="workspace-button"
            onClick={() => input.current?.click()}
          >
            <Upload size={16} />
            Choose file
          </button>
          {file && result && "error" in result && (
            <button
              type="button"
              disabled={busy}
              className="workspace-button workspace-secondary"
              onClick={() => submit(file)}
            >
              Preview again
            </button>
          )}
          <small>Review all changes before saving. This import only affects the CRM.</small>
        </section>
        <section className="workspace-panel import-guide">
          <h2>Prepare your file</h2>
          <p>Use the first worksheet. Keep the headers in row 1 and enter a company name on every row.</p>
          <h3>Company details</h3>
          <p>
            Choose Member, Non-member, Prospect, Lapsed or Inactive once per company. Enter renewal dates as
            YYYY-MM-DD or M/D/YYYY.
          </p>
          <h3>Multiple contacts</h3>
          <p>
            Check <strong>Include contacts</strong> and use one row per person. Repeat the exact company name. You
            can leave the other company fields blank on additional rows.
          </p>
          <p>
            Enter each person’s first and last name. Email, phone and job title are optional. Mark at most one
            primary contact per company with Yes.
          </p>
        </section>
      </div>
    );

  return (
    <section className="workspace-panel import-review" aria-busy={busy}>
      <div className="import-top">
        <h2>
          <FileSpreadsheet size={20} /> {file?.name}
        </h2>
        <div className="workspace-actions">
          {report}
          <button className="workspace-button workspace-secondary" disabled={busy} onClick={reset}>
            <RotateCcw size={15} /> Change file
          </button>
        </div>
      </div>
      <p>
        New companies start private. Select any existing records you want to update. Blank cells and companies
        missing from this file stay unchanged.
        {contacts && " Contacts are grouped by company. Existing contacts are never overwritten."}
      </p>
      {preview.hasContactData && (
        <div className="import-warning">
          <p>Your file contains contacts. This preview includes companies only.</p>
          <button
            className="workspace-button workspace-secondary"
            disabled={busy}
            onClick={() => {
              setContacts(true);
              submit(file!, false, true);
            }}
          >
            Preview with contacts
          </button>
        </div>
      )}
      {!!preview.ignored.length && (
        <p className="import-warning">
          Ignored columns include {preview.ignored.map((x) => x || "unnamed column").join(", ")}.
        </p>
      )}
      {issues.length > 0 && (
        <p className="import-warning">
          Companies marked Check and all their contacts will be skipped. Correct those rows and upload them again.
        </p>
      )}
      <div className="import-filters" role="group" aria-label="Review rows">
        {filters.map((f) => (
          <button
            key={f}
            aria-pressed={filter === f}
            onClick={() => {
              setFilter(f);
              setPage(1);
            }}
          >
            {labels[f]} <b>{f === "All" ? rows.length : rows.filter((r) => r.action === f).length}</b>
          </button>
        ))}
      </div>
      <div className="import-select">
        {(["New", "Update"] as const).map((key) => {
          const group = rows.filter((r) => r.action === key);
          return group.length ? (
            <label key={key}>
              <input
                type="checkbox"
                disabled={busy}
                checked={group.every((r) => selected.has(r.line))}
                onChange={(e) => toggle(group, e.target.checked)}
              />
              {key === "New" ? "All new companies" : "All updates"} ({group.length})
            </label>
          ) : null;
        })}
      </div>
      {visible.length ? (
        <div className="workspace-table-wrap">
          <table className="workspace-table staff-records import-table">
            <thead>
              <tr>
                <th>Row</th>
                <th>Company</th>
                <th>Status</th>
                <th>Action</th>
                <th>Review</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.line}>
                  <th scope="row">
                    <label>
                      <input
                        type="checkbox"
                        aria-label={"Import row " + r.line}
                        disabled={busy || !eligible(r)}
                        checked={selected.has(r.line)}
                        onChange={(e) => toggle([r], e.target.checked)}
                      />{" "}
                      {r.line}
                      {r.sourceLines && <small className="workspace-note"> (+{r.sourceLines.length - 1})</small>}
                    </label>
                  </th>
                  <td data-label="Company">
                    <strong>{r.name || "Missing name"}</strong>
                    {!!r.contactCount && (
                      <div className="workspace-note">
                        +{r.contactCount} {r.contactCount === 1 ? "contact" : "contacts"}
                      </div>
                    )}
                    {r.match && r.match !== r.name && <div className="workspace-note">Matches {r.match}</div>}
                  </td>
                  <td data-label="Status" className="workspace-status">
                    {r.status || "—"}
                  </td>
                  <td data-label="Action">
                    <span className={"tag " + colors[r.action]}>{r.action}</span>
                  </td>
                  <td data-label="Review">
                    <div className="import-details">{r.detail}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="workspace-empty">No rows in this group.</p>
      )}
      {pages > 1 && (
        <nav className="workspace-actions import-pages" aria-label="Preview pages">
          <button
            disabled={page <= 1}
            className="workspace-button workspace-secondary"
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          Page {page} of {pages}
          <button
            disabled={page >= pages}
            className="workspace-button workspace-secondary"
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </nav>
      )}
      <footer className="import-commit">
        <div role="status">
          <strong>
            {newCount} new · {updates} updates{contacts && " · " + people + " contacts"}
          </strong>
          <span>{rows.length - selected.size} skipped</span>
        </div>
        <div className="workspace-actions">
          <button disabled={busy} className="workspace-button workspace-secondary" onClick={reset}>
            Cancel
          </button>
          <button
            className="workspace-button"
            disabled={busy || !selected.size}
            onClick={() => submit(file!, true)}
          >
            {busy
              ? "Importing…"
              : !selected.size
                ? "Nothing selected"
                : "Import " + selected.size + (selected.size === 1 ? " company" : " companies")}
          </button>
        </div>
      </footer>
    </section>
  );
}
