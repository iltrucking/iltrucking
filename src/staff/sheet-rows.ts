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
