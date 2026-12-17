"use server";

import { revalidatePath } from "next/cache";
import { database } from "../../../../../src/database";
import { requireStaff } from "../../../../../src/staff/guard";
import {
  existingCompaniesQuery,
  existingContactsQuery,
  applyImportQuery,
  maxUploadBytes,
  planImport,
  selectedChanges,
  FileProblem,
  type ExistingCompany,
  type ReviewRow,
} from "../../../../../src/staff/company-import";

export type ImportResult =
  | { error: string }
  | { rows: ReviewRow[]; ignored: string[]; digest: string; hasContactData: boolean }
  | { created: number; updated: number; contacts: number };

export async function importCompanies(form: FormData): Promise<ImportResult> {
  const user = await requireStaff();
  const file = form.get("file");
  if (
    !(file instanceof File) ||
    !file.name.toLowerCase().endsWith(".csv") ||
    !file.size ||
    file.size > maxUploadBytes
  )
    return { error: "Choose a CSV UTF-8 file up to 900 KB." };
  try {
    const csv = await file.text();
    if (/[\x00\uFFFD]/.test(csv)) throw new FileProblem("Save the spreadsheet as CSV UTF-8 and try again.");
    const sql = database();
    const includeContacts = form.get("contacts") === "yes";
    const existing = (await sql.query(
      includeContacts ? existingContactsQuery : existingCompaniesQuery,
    )) as ExistingCompany[];
    const plan = planImport(csv, existing, includeContacts);
    if (form.get("step") === "review")
      return {
        rows: plan.batch.map((item) => item.review),
        ignored: plan.ignored,
        digest: plan.digest,
        hasContactData: plan.hasContactData,
      };
    if (form.get("step") !== "import") throw new FileProblem("Preview the file before importing.");
    const changes = selectedChanges(
      plan,
      String(form.get("digest")),
      String(form.get("lines")).split(",").map(Number),
    );
    const [result] = (await sql.query(applyImportQuery, [JSON.stringify(changes), user.id])) as {
      updated: number;
      created: number;
      contacts: number;
    }[];
    if (result.updated + result.created === 0)
      throw new FileProblem("A company or contact was just edited. Review a fresh preview and try again.");
    revalidatePath("/staff", "layout");
    return result;
  } catch (error) {
    if (error instanceof FileProblem) return { error: error.message };
    if (error instanceof Error && "code" in error && error.code === "23505")
      return {
        error:
          "An identifier or company name is already in use. Nothing was imported. Check the file and preview it again.",
      };
    return { error: "The import could not be verified. Preview the file again to check the current records." };
  }
}
