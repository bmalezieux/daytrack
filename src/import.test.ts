import { describe, expect, it } from "vitest";
import { emptyEntry } from "./model";
import { planImport, resolveImport } from "./import";
const zero = emptyEntry("2026-01-01");
const other = { ...zero, A: 2 };
describe("import preview and choices", () => {
  it("silently combines identical overlaps and duplicate CSV rows", () => {
    const plan = planImport([zero], [zero, zero, emptyEntry("2026-01-02")]);
    expect(plan.newDates).toBe(1);
    expect(plan.unchanged).toBe(1);
    expect(plan.duplicateRows).toBe(1);
    expect(plan.conflicts).toEqual([]);
    expect(resolveImport(plan, {})).toEqual([zero, emptyEntry("2026-01-02")]);
  });
  it("requires an explicit choice only where quantities differ", () => {
    const plan = planImport([zero], [other]);
    expect(plan.conflicts).toHaveLength(1);
    expect(() => resolveImport(plan, {})).toThrow("Choose which values");
    expect(resolveImport(plan, { [zero.date]: 0 })).toEqual([zero]);
    expect(resolveImport(plan, { [zero.date]: 1 })).toEqual([other]);
    expect(() => resolveImport(plan, { [zero.date]: 9 })).toThrow();
  });
  it("resolves conflicting duplicate dates inside a CSV without silently dropping values", () => {
    const plan = planImport([], [zero, other, zero]);
    expect(plan.conflicts[0].options.map((option) => option.source)).toEqual([
      "csv",
      "csv",
    ]);
    expect(plan.newDates).toBe(1);
    expect(plan.duplicateRows).toBe(2);
    expect(resolveImport(plan, { [zero.date]: 1 })).toEqual([other]);
  });
  it("replacement ignores local conflicts but still checks conflicts inside CSV", () => {
    expect(planImport([], [other]).conflicts).toEqual([]);
    expect(planImport([], [zero, other]).conflicts).toHaveLength(1);
  });
});
