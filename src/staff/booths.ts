// Each registration type has an independent sequence with ten spaces per row.
export function boothLabel(position: number) {
  let row = Math.ceil(position / 10),
    name = "";
  while (row) {
    row--;
    name = String.fromCharCode(65 + (row % 26)) + name;
    row = Math.floor(row / 26);
  }
  return name + String(((position - 1) % 10) + 1).padStart(2, "0");
}
