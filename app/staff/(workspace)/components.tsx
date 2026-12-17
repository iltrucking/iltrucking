import Link from "next/link";
import type { ReactNode } from "react";

const notices: Record<string, string> = {
  "booth-conflict": "Check confirmed booth quantities, holds and assignments before reducing capacity or changing the category.",
  saved: "Changes saved.",
  linked: "Company verified. The registration and all its items are linked in the CRM.",
  cancelled: "Order cancelled. Seats and inventory are available again.",
  mapped: "Sandbox customer linked locally. QuickBooks was not changed.",
  "draft-saved": "Draft saved.",
  published: "Page published.",
  denied: "Only a Financial Admin can make that change.",
  invalid: "Check the required fields, dates, and links.",
  duplicate: "That name or identifier is already in use.",
  primary: "This company already has an active primary contact.",
  capacity: "There’s no room for that confirmation. Reduce the quantity or place the registration on the waitlist.",
  seats: "The attendee count must fit the seats reserved by this registration.",
  "not-available": "That event, registration, or registration type is unavailable.",
  conflict: "Someone updated this record while you were editing. Review the latest version and try again.",
  unavailable: "Changes couldn’t be saved. Try again shortly.",
};

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return <header className="workspace-page-header">
    <div><h1>{title}</h1>{description && <p>{description}</p>}</div>
    {actions && <div className="workspace-actions">{actions}</div>}
  </header>;
}

export function Notice({ code, messages }: { code?: string; messages?: Record<string, string> }) {
  const message = code && (messages && Object.hasOwn(messages, code) ? messages[code] : Object.hasOwn(notices, code) ? notices[code] : undefined);
  return message ? <p className="workspace-notice" role="status">{message}</p> : null;
}

export function Panel({ title, children }: { title?: string; children: ReactNode }) {
  return <section className="workspace-panel">{title && <h2>{title}</h2>}{children}</section>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="workspace-empty">{children}</p>;
}

export function Back({ href, children }: { href: string; children: ReactNode }) {
  return <Link className="workspace-back" href={href}><span aria-hidden="true">← </span>{children}</Link>;
}

export function RecordKey({ record }: { record?: { id: string; revision: number } }) {
  return record ? <>
    <input type="hidden" name="id" value={record.id} />
    <input type="hidden" name="revision" value={record.revision} />
  </> : null;
}
