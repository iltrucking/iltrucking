"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Download, CheckCircle2, FileSpreadsheet, Upload, RotateCcw } from "lucide-react";
import { importCompanies, type ImportResult } from "./actions";
import type { ReviewRow } from "../../../../../src/staff/company-import";

const colors = { New: "teal", Update: "blue", Check: "amber", Unchanged: "" };
const filters = ["All", "New", "Update", "Check", "Unchanged"] as const;
const labels = { All: "All rows", New: "New", Update: "Updates", Check: "Needs review", Unchanged: "Unchanged" };
const eligible = (row: ReviewRow) => row.action === "New" || row.action === "Update";

function downloadIssues(issues: ReviewRow[]) {
  function cell(value: string) {
    return '"' + (/^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'" : "") + value.replaceAll('"', '""') + '"';
  }
  const rows = issues.map((r) => [String(r.line), r.name, r.status, r.detail].map(cell).join(","));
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

  function reset() {
    setResult(undefined);
    setIssues([]);
    setFile(undefined);
    setFilter("All");
    setPage(1);
    setSelected(new Set());
    if (input.current) input.current.value = "";
  }
  function submit(upload: File, confirm = false) {
    setFile(upload);
    if (!upload.name.toLowerCase().endsWith(".csv") || !upload.size || upload.size > 900000) {
      setResult({ error: "Choose a CSV UTF-8 file up to 900 KB. In Excel, use Save As and select CSV UTF-8." });
      return;
    }
    const form = new FormData();
    form.set("file", upload);
    form.set("step", confirm ? "import" : "review");
    if (confirm && preview) {
      form.set("digest", preview.digest);
      form.set("lines", [...selected].join(","));
    }
    start(async () => {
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
          {result.created} created · {result.updated} updated · {file?.name}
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
          <p>CSV UTF-8 · Up to 5,000 rows and 900 KB</p>
          <input
            ref={input}
            aria-label="Company CSV"
            type="file"
            hidden
            accept=".csv,text/csv"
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
            Choose CSV file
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
          <p>
            Use one row per company. In Excel, choose <strong>Save As → CSV UTF-8</strong>.
          </p>
          <h3>Required columns</h3>
          <p>
            <strong>Company name</strong> and <strong>Membership status</strong>. Use Member (Active), Non-member,
            Prospect, Lapsed or Inactive.
          </p>
          <h3>Optional columns</h3>
          <p>
            Member number, membership type, USDOT, renewal date, company email, phone, website, street address,
            city, state and postal code.
          </p>
          <p>
            Use YYYY-MM-DD or M/D/YYYY for renewal dates. Format IDs and ZIP codes as text to keep leading zeros.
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
      </p>
      {!!preview.ignored.length && (
        <p className="import-warning">
          Ignored columns include {preview.ignored.map((x) => x || "unnamed column").join(", ")}.
        </p>
      )}
      {issues.length > 0 && (
        <p className="import-warning">
          Rows marked Check will be skipped. Correct those rows and upload them again.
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
                    </label>
                  </th>
                  <td data-label="Company">
                    <strong>{r.name || "Missing name"}</strong>
                    {r.match && r.match !== r.name && <div className="workspace-note">Matches {r.match}</div>}
                  </td>
                  <td data-label="Status" className="workspace-status">
                    {r.status || "—"}
                  </td>
                  <td data-label="Action">
                    <span className={"tag " + colors[r.action]}>{r.action}</span>
                  </td>
                  <td data-label="Review">{r.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="workspace-empty">No rows in this group.</p>
      )}
      {pages > 1 && (
        <nav className="workspace-actions import-pages" aria-label="CSV pages">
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
            {newCount} new · {updates} updates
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
            {busy ? "Importing…" : "Import " + selected.size + (selected.size === 1 ? " company" : " companies")}
          </button>
        </div>
      </footer>
    </section>
  );
}
