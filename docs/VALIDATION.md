# Validation record

Local checks completed on 19 December 2026:

- ESLint: passed.
- TypeScript: passed.
- Vitest: 36 tests passed across calendar/quantity/CSV rules, transactional IndexedDB, external backup failure handling and XLSX round trip.
- Production Vite build: passed. ExcelJS produces an expected large-chunk advisory; it is loaded separately and precached for offline use.
- Playwright: 48 production tests passed across desktop Chromium, Firefox and Pixel 7 emulation, covering entry/history/zero days/reload, offline shell and entry, new-tab reopening, import preview cancellation, annual mapping/print media, offline import and Excel generation, and service-worker replacement preserving records. Elapsed-day tests cover automatic zeros after midnight and after reopening, preserving earlier unknown history. Production tests also check external-only CSP, CSS rendering, the Daytrack title and touch target sizes.
- Firefox development-mode regression: passed; reproduces the formerly blocked injected CSS and checks that styles apply without CSP violations. Development uses a Vite nonce; production retains its restrictive CSP.
- Visual inspection: Firefox desktop and phone-size layouts in light/dark mode. The repository, app identity, icons, hosting paths and export filenames are now Daytrack. The original database identifier remains unchanged for data continuity.
- Backup/import regression coverage: two main actions, download and share destinations, saved-file copies, cancellation and write failures, export history across reload, later-change detection, identical duplicates, differing-value choices, malformed-file preview clearing, and confirmed replacement. Stale import guards and independent export/linked-file revisions have unit coverage.
- Public repository and GitHub Pages publication authorized on 19 December 2026. Deployments are enabled using `ENABLE_PAGES=true`; successful main builds deploy through Actions.

These are simulated browser tests, not physical Android testing. A new tab in a browser context tests page reopening, not killing and restarting the Android OS/browser. File-handle permissions/writes and native sharing use deterministic test doubles. Physical Pixel installation, Android provider-backed writes and permission renewal, cross-device backup transfers, actual Excel/LibreOffice rendering and real printer/PDF fit remain manual acceptance tasks. Do not treat emulation or workbook parsing as proof of these.

Dependency audit reports 8 advisories in ExcelJS's older transitive dependency tree (including Node-only archive/glob paths). See README for scope. No clean-audit claim is made. Local checks used installed Node 20.18; GitHub Actions uses Node 22.
