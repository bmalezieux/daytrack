# Validation record

Local checks completed on 19 December 2026:

- ESLint: passed.
- TypeScript: passed.
- Vitest: 24 tests passed across calendar/quantity/CSV rules, transactional IndexedDB, external backup failure handling and XLSX round trip.
- Production Vite build: passed. ExcelJS produces an expected large-chunk advisory; it is loaded separately and precached for offline use.
- Playwright: 12 tests passed across desktop Chromium and Pixel 7 emulation, covering entry/history/zero days/reload, offline shell and entry, new-tab reopening, import preview cancellation, annual mapping/print media, offline import and Excel generation, and service-worker replacement preserving records.
- Repository confirmed private; public Pages deployment explicitly gated by `ENABLE_PAGES=true`.

These are simulated browser tests, not physical Android testing. A new tab in a browser context tests page reopening, not killing and restarting the Android OS/browser. File-handle permissions/writes use deterministic test doubles. Physical Pixel installation, Android provider-backed writes and permission renewal, cross-device backup transfers, actual Excel/LibreOffice rendering and real printer/PDF fit remain manual acceptance tasks. Do not treat emulation or workbook parsing as proof of these.

Dependency audit reports 8 advisories in ExcelJS's older transitive dependency tree (including Node-only archive/glob paths). See README for scope. No clean-audit claim is made. Local checks used installed Node 20.18; GitHub Actions uses Node 22.
