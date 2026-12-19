import { sameEntry, sorted, type MedicationEntry } from "./model";

export interface ImportOption {
  source: "device" | "csv";
  entry: MedicationEntry;
}
export interface ImportDay {
  date: string;
  options: ImportOption[];
}
export interface ImportPlan {
  days: ImportDay[];
  conflicts: ImportDay[];
  newDates: number;
  unchanged: number;
  duplicateRows: number;
}

// Identical overlaps and repeated identical CSV rows never need a decision.
export function planImport(
  existing: MedicationEntry[],
  incoming: MedicationEntry[],
): ImportPlan {
  const local = new Map(existing.map((entry) => [entry.date, entry]));
  const groups = new Map<string, ImportOption[]>();
  let duplicateRows = 0;
  for (const entry of incoming) {
    let options = groups.get(entry.date);
    if (!options) {
      const current = local.get(entry.date);
      options = current ? [{ source: "device", entry: current }] : [];
      groups.set(entry.date, options);
    } else duplicateRows++;
    if (!options.some((option) => sameEntry(option.entry, entry)))
      options.push({ source: "csv", entry });
  }
  const days = [...groups]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, options]) => ({ date, options }));
  return {
    days,
    conflicts: days.filter((day) => day.options.length > 1),
    newDates: days.filter((day) => !local.has(day.date)).length,
    unchanged: days.filter(
      (day) => local.has(day.date) && day.options.length === 1,
    ).length,
    duplicateRows,
  };
}
export function resolveImport(
  plan: ImportPlan,
  choices: Record<string, number>,
): MedicationEntry[] {
  return sorted(
    plan.days.map((day) => {
      const index = day.options.length === 1 ? 0 : choices[day.date];
      if (!Number.isInteger(index) || !day.options[index])
        throw new Error(`Choose which values to keep for ${day.date}.`);
      return day.options[index].entry;
    }),
  );
}
