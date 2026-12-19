import { sorted, validateEntry, type MedicationEntry } from "./model";
export function toCSV(entries: MedicationEntry[]): string {
  entries.forEach(validateEntry);
  return (
    "date,A,K,L\r\n" +
    sorted(entries)
      .map((e) => `${e.date},${e.A},${e.K},${e.L}\r\n`)
      .join("")
  );
}
export interface ParsedCSV {
  entries: MedicationEntry[];
  duplicates: string[];
}
export function parseCSV(input: string): ParsedCSV {
  if (input.length > 10_000_000)
    throw new Error("CSV exceeds the 10 MB import limit.");
  const text = input.replace(/^\uFEFF/, "").trim();
  const firstLine = text.split(/\r?\n/, 1)[0];
  const separator = firstLine.includes(";") ? ";" : ",";
  // RFC 4180 quoted fields; no expressions or additional columns are accepted.
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false,
    closed = false;
  for (let i = 0; i <= text.length; i++) {
    const c = i === text.length ? "\n" : text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else if (i === text.length)
        throw new Error("Unclosed quoted CSV field.");
      else cell += c;
    } else if (c === '"' && !cell && !closed) quoted = true;
    else if (c === separator || c === "\n" || c === "\r") {
      row.push(cell);
      cell = "";
      closed = false;
      if (c !== separator) {
        if (c === "\r" && text[i + 1] === "\n") i++;
        rows.push(row);
        row = [];
      }
    } else if (closed || c === '"') throw new Error("Malformed CSV quoting.");
    else cell += c;
  }
  if (rows.shift()?.join(",") !== "date,A,K,L")
    throw new Error(
      "Expected exactly these column names: date,A,K,L (comma or semicolon separated).",
    );
  const entries: MedicationEntry[] = [],
    seen = new Set<string>(),
    duplicates = new Set<string>();
  rows.forEach((fields, i) => {
    if (fields.length !== 4 || fields.slice(1).some((f) => !/^\d+$/.test(f)))
      throw new Error(
        `Row ${i + 2}: expected a date and three non-negative whole numbers.`,
      );
    const e = {
      date: fields[0],
      A: Number(fields[1]),
      K: Number(fields[2]),
      L: Number(fields[3]),
    };
    try {
      validateEntry(e);
    } catch {
      throw new Error(`Row ${i + 2}: invalid date or quantity.`);
    }
    if (seen.has(e.date)) duplicates.add(e.date);
    seen.add(e.date);
    entries.push(e);
  });
  return { entries: sorted(entries), duplicates: [...duplicates].sort() };
}
