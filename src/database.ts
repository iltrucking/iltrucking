import "server-only";
import { neon } from "@neondatabase/serverless";

export const databaseConfigured = () => Boolean(process.env.DATABASE_URL);

export function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("The database is not configured.");
  return neon(url);
}
