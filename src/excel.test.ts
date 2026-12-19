import { expect, it } from "vitest";
import ExcelJS from "exceljs";
import { annualWorkbook } from "./excel";
it("creates a styled real XLSX with correct calendar mapping", async () => {
  const book = await annualWorkbook(2024, [
    { date: "2024-02-29", A: 2, K: 0, L: 1 },
  ]);
  const bytes = await book.xlsx.writeBuffer();
  const read = new ExcelJS.Workbook();
  await read.xlsx.load(bytes);
  const sheet = read.worksheets[0];
  expect(sheet.getCell("C31").value).toBe("A2 L1");
  expect(sheet.getCell("C32").value).toBe("—");
  expect(sheet.getCell("B3").value).toBe("");
  expect(sheet.pageSetup.orientation).toBe("landscape");
  expect(sheet.views[0].state).toBe("frozen");
  expect(sheet.getCell("C32").fill.type).toBe("pattern");
});
