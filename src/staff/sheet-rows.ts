export const maxCsvBytes = 900_000;
export const maxExcelBytes = 5 * 1024 * 1024;
// Leave room for multipart headers, selected row numbers and the review digest
// under the Vercel Functions request limit.
export const maxPackedBytes = 4_400_000;

export function uploadProblem(file: Pick<File, "name" | "size">) {
  if (!file.size || !/\.(xlsx|csv)$/i.test(file.name)) return "Choose an Excel (.xlsx) or CSV UTF-8 file.";
  if (/\.xlsx$/i.test(file.name)) {
    if (file.size > maxExcelBytes) return "Choose an Excel workbook up to 5 MB.";
  } else if (file.size > maxCsvBytes) return "Choose a CSV UTF-8 file up to 900 KB.";
}

// The browser reads only the first worksheet. The server accepts the same
// bounded, validated CSV for either format. No workbook is stored in the CRM.
export function worksheetCsv(rows: (string | number | boolean | Date | null)[][]) {
  return rows
    .map((row) =>
      row
        .map((value) => {
          const text = value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? "");
          return /[",\n\r]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
        })
        .join(","),
    )
    .join("\r\n");
}

// Send only the selected sheet. Keep small workbooks on the ordinary CSV path.
export async function worksheetFile(csv: string) {
  const plain = new File([csv], "companies.csv", { type: "text/csv" });
  if (plain.size <= maxCsvBytes) return plain;
  if (plain.size > maxExcelBytes)
    throw new Error("The first worksheet exceeds 5 MB of data. Split it by company.");
  const stream = plain.stream().pipeThrough(new CompressionStream("gzip"));
  const packed = await new Response(stream).blob();
  if (packed.size > maxPackedBytes) throw new Error("The worksheet is too large to send. Split it by company.");
  return new File([packed], "worksheet.csv.gz", { type: "application/gzip" });
}
