import { describe, it, expect } from "vitest";
import {
  dateKey,
  daysInMonth,
  localDate,
  moveDate,
  validDate,
  quantity,
  summary,
  mergeEntries,
  emptyEntry,
} from "./model";
import { parseCSV, toCSV } from "./csv";
describe("local calendar and quantities", () => {
  it("handles leap years and century boundaries", () => {
    expect(daysInMonth(2024, 1)).toBe(29);
    expect(daysInMonth(2100, 1)).toBe(28);
    expect(daysInMonth(2000, 1)).toBe(29);
    expect(validDate("2026-02-29")).toBe(false);
    expect(validDate("0001-01-01")).toBe(true);
  });
  it("moves over month and year boundaries", () => {
    expect(moveDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(moveDate("2024-03-01", -1)).toBe("2024-02-29");
    expect(moveDate("0001-01-01", -1)).toBe("0001-01-01");
  });
  it("uses local calendar components", () => {
    expect(localDate(new Date(2026, 0, 1, 0, 15))).toBe("2026-01-01");
    expect(dateKey(7, 0, 1)).toBe("0007-01-01");
  });
  it("accepts safe nonnegative integers only", () => {
    for (const bad of [
      "-1",
      "1.1",
      "1e2",
      "=1",
      "Infinity",
      "9007199254740992",
      "",
    ])
      expect(quantity(bad)).toBeUndefined();
    expect(quantity("0")).toBe(0);
    expect(quantity("10000")).toBe(10000);
  });
  it("omits zeros in summaries", () => {
    expect(summary({ ...emptyEntry("2026-01-01"), A: 2, L: 3 })).toBe("A2 L3");
    expect(summary(emptyEntry("2026-01-01"))).toBe("");
  });
});
describe("portable CSV", () => {
  const entries = [
    { date: "2026-12-19", A: 2, K: 1, L: 3 },
    emptyEntry("2024-02-29"),
  ];
  it("round trips every year, including explicit zeros", () => {
    expect(parseCSV(toCSV(entries)).entries).toEqual([...entries].reverse());
    expect(toCSV(entries).startsWith("date,A,K,L\r\n2024")).toBe(true);
  });
  it("accepts BOM, semicolons and quoted fields", () => {
    expect(
      parseCSV('\uFEFFdate;A;K;L\r\n"2026-01-01";2;0;1').entries[0].A,
    ).toBe(2);
  });
  it.each([
    "date,A,K,L\n2026-02-29,1,0,0",
    "date,A,K,L\n2026-01-01,-1,0,0",
    "date,A,K,L\n2026-01-01,=1+1,0,0",
    "wrong,A,K,L",
    'date,A,K,L\n"unclosed',
    "date,A,K,L\n2026-01-01,1,0",
  ])("rejects malformed or unsafe CSV: %s", (text) =>
    expect(() => parseCSV(text)).toThrow(),
  );
  it("detects duplicates and resolves conflicts explicitly", () => {
    const a = emptyEntry("2026-01-01"),
      b = { ...a, A: 3 };
    const parsed = parseCSV(toCSV([a, b]));
    expect(parsed.duplicates).toEqual([a.date]);
    expect(mergeEntries([a], [b], "existing")).toEqual([a]);
    expect(mergeEntries([a], [b], "incoming")).toEqual([b]);
  });
});
