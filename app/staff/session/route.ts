import { cookies } from "next/headers";
import { staffUser } from "../../../src/events/auth";
import { database } from "../../../src/database";
import { disableStaffCache } from "../../../src/staff/guard";
import { staffProofName } from "../../../src/staff/email-access";
import { sessionKey, touchSessionSql } from "../../../src/staff/access";

export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const reply = (status: number) => new Response(null, { status, headers: disableStaffCache });
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (
    request.headers.get("x-ita-activity") !== "1" ||
    !origin ||
    !URL.canParse(origin) ||
    new URL(origin).host !== request.headers.get("host") ||
    (site && site !== "same-origin")
  )
    return reply(403);
  const user = await staffUser();
  const proof = (await cookies()).get(staffProofName)?.value;
  if (!user || !proof) return reply(401);
  const rows = await database().query(touchSessionSql, [sessionKey(proof), user.id]);
  return reply(rows.length === 1 ? 204 : 401);
}
