import ExcelJS from "exceljs";
import {
  dateKey,
  daysInMonth,
  months,
  summary,
  type MedicationEntry,
} from "./model";
export async function annualWorkbook(year: number, entries: MedicationEntry[]) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(String(year), {
    views: [{ state: "frozen", xSplit: 1, ySplit: 2 }],
    pageSetup: {
      orientation: "landscape",
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
    },
  });
  sheet.mergeCells("A1:M1");
  sheet.getCell("A1").value = `Headache medication — ${year}`;
  sheet.addRow(["Day", ...months.map((m) => m.slice(0, 3))]);
  const lookup = new Map(entries.map((e) => [e.date, e]));
  for (let day = 1; day <= 31; day++) {
    const row = sheet.addRow([
      day,
      ...months.map((_, m) =>
        day > daysInMonth(year, m)
          ? "—"
          : summary(lookup.get(dateKey(year, m, day))),
      ),
    ]);
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      if (col > 1 && day > daysInMonth(year, col - 2))
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFDDDDDD" },
        };
    });
  }
  sheet.columns.forEach((c, i) => {
    c.width = i === 0 ? 5 : 15;
  });
  sheet.eachRow((row) =>
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { name: "Calibri", size: 10 };
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.border = {
        top: { style: "thin" },
        bottom: { style: "thin" },
        left: { style: "thin" },
        right: { style: "thin" },
      };
    }),
  );
  sheet.getRow(1).font = { name: "Calibri", size: 16, bold: true };
  sheet.getRow(2).font = { name: "Calibri", size: 10, bold: true };
  sheet.pageSetup.printArea = "A1:M33";
  const raw = book.addWorksheet("Data");
  raw.addRow(["date", "A", "K", "L"]);
  entries
    .filter((e) => e.date.startsWith(`${year}-`))
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach((e) => raw.addRow([e.date, e.A, e.K, e.L]));
  return book;
}
