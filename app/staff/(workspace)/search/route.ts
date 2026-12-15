import { staffUser } from "../../../../src/events/auth";
import { disableStaffCache } from "../../../../src/staff/guard";
import { searchStaff } from "../../../../src/staff/overview";

export async function GET(request: Request) {
  if (!(await staffUser()))
    return new Response("Staff access required", { status: 401, headers: disableStaffCache });
  const q = new URL(request.url).searchParams.get("q")?.trim().slice(0, 120) ?? "";
  return Response.json(q.length > 1 ? await searchStaff(q) : [], { headers: disableStaffCache });
}
