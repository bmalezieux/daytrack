export const medications = ["A", "K", "L"] as const;
export type Medication = (typeof medications)[number];
export interface MedicationEntry {
  date: string;
  A: number;
  K: number;
  L: number;
}
export const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
export const pad = (n: number) => String(n).padStart(2, "0");
export const dateKey = (year: number, month: number, day: number) =>
  `${String(year).padStart(4, "0")}-${pad(month + 1)}-${pad(day)}`;
export function localDate(date = new Date()): string {
  return dateKey(date.getFullYear(), date.getMonth(), date.getDate());
}
export function daysInMonth(year: number, month: number): number {
  // setFullYear avoids JavaScript's special handling of years 00–99.
  const d = new Date(2000, month + 1, 0, 12);
  d.setFullYear(year); // February needs recalculation for target leap year
  d.setFullYear(year, month + 1, 0);
  return d.getDate();
}
export function validDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const [y, m, d] = date.split("-").map(Number);
  return (
    y >= 1 &&
    y <= 9999 &&
    m >= 1 &&
    m <= 12 &&
    d >= 1 &&
    d <= daysInMonth(y, m - 1)
  );
}
export function asLocalDate(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const result = new Date(2000, m - 1, d, 12);
  result.setFullYear(y);
  return result;
}
export function moveDate(date: string, delta: number): string {
  const d = asLocalDate(date);
  d.setDate(d.getDate() + delta);
  return d.getFullYear() >= 1 && d.getFullYear() <= 9999 ? localDate(d) : date;
}
export function quantity(value: string): number | undefined {
  if (!/^\d+$/.test(value)) return;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : undefined;
}
export function validateEntry(entry: MedicationEntry): void {
  if (
    !validDate(entry.date) ||
    medications.some((m) => !Number.isSafeInteger(entry[m]) || entry[m] < 0)
  )
    throw new Error(
      "Use a valid calendar date and non-negative whole numbers within the safe integer range.",
    );
}
export const emptyEntry = (date: string): MedicationEntry => ({
  date,
  A: 0,
  K: 0,
  L: 0,
});
export const summary = (e?: MedicationEntry): string =>
  e
    ? medications
        .filter((m) => e[m] > 0)
        .map((m) => `${m}${e[m]}`)
        .join(" ")
    : "";
export const recordedLabel = (e?: MedicationEntry): string =>
  e ? summary(e) || "Recorded zero" : "Not recorded";
export const sorted = (entries: MedicationEntry[]) =>
  [...entries].sort((a, b) => a.date.localeCompare(b.date));
export type ConflictPolicy = "existing" | "incoming";
export function mergeEntries(
  existing: MedicationEntry[],
  incoming: MedicationEntry[],
  policy: ConflictPolicy,
): MedicationEntry[] {
  const rows = new Map<string, MedicationEntry>();
  const uniqueIncoming =
    policy === "existing"
      ? [...new Map([...incoming].reverse().map((e) => [e.date, e])).values()]
      : incoming;
  const ordered =
    policy === "incoming"
      ? [...existing, ...uniqueIncoming]
      : [...uniqueIncoming, ...existing];
  ordered.forEach((e) => {
    validateEntry(e);
    rows.set(e.date, e);
  });
  return sorted([...rows.values()]);
}

export const sameEntry = (a?: MedicationEntry, b?: MedicationEntry): boolean =>
  a === b ||
  (!!a && !!b && a.date === b.date && medications.every((m) => a[m] === b[m]));
