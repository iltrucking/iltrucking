import { staffUser } from "../../../../../../../src/events/auth";
import { isUuid } from "../../../../../../../src/staff/fields";
import { disableStaffCache } from "../../../../../../../src/staff/guard";
import { rosterExport } from "../../../../../../../src/staff/registrations";

export const dynamic = "force-dynamic";
const columns = ["event", "status", "registration_type", "units", "seats", "purchaser_name", "purchaser_email", "company", "attendee", "attendee_email", "checked_in_at", "booth_spaces"];

function cell(value: unknown) {
  const raw = value == null ? "" : String(value);
  const formatted = /^[\s]*[=+@-]|^[\t\r\n]/.test(raw) ? "'" + raw : raw;
  return '"' + formatted.replaceAll('"', '""') + '"';
}

export async function GET(_request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  if (!await staffUser()) return new Response("Staff access required", { status: 401, headers: disableStaffCache });
  const { eventId } = await params;
  if (!isUuid(eventId)) return new Response("Event not found", { status: 404, headers: disableStaffCache });
  const rows = await rosterExport(eventId);
  const csv = [columns.join(","), ...rows.map((row) => columns.map((key) => cell(row[key])).join(","))].join("\r\n");
  return new Response(csv + "\r\n", {
    headers: { ...disableStaffCache, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="ita-roster.csv"' },
  });
}
