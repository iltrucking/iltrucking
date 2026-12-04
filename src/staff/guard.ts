import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { staffUser } from "../events/auth";

export const requireStaff = cache(async () => {
  const user = await staffUser();
  if (!user) redirect("/staff");
  return user;
});

export const disableStaffCache = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
