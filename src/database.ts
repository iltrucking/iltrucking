import "server-only";
import { localDemo, demoDatabase } from "./demo";
import { neon } from "@neondatabase/serverless";

export const databaseConfigured = () => localDemo() || Boolean(process.env.DATABASE_URL);

export function database() {
  if (localDemo()) return demoDatabase();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("The database is not configured.");
  return neon(url);
}
