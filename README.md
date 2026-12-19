# Daytrack

A small private React + TypeScript PWA for daily A, K and L quantities. IndexedDB (Dexie) is the source of truth. No accounts, backend, telemetry, runtime CDN or medication uploads. All example records in tests are synthetic.

## Run locally

Use Node 22.13 or newer (Node 24 LTS recommended) and npm.

```sh
npm ci
npm run dev
```

Open the URL Vite prints, including `/daytrack/`. For the complete offline application, use `npm run build` then `npm run preview`. Service workers are enabled only in production builds. Browser HTTPS is required in deployment; localhost is supported for development.

```sh
npm run lint
npm run typecheck
npm test
npx playwright install --with-deps chromium firefox
npm run test:dev
npm run test:e2e
npm run build
```

The app starts with today's entry. Edit quantities or use +/−; valid changes commit immediately. Elapsed days since first local use automatically become zero records when the app is open or next reopened. Today and future dates remain unrecorded until edited. Earlier history and existing nonzero entries are preserved. Clearing a past entry resets its quantities to zero; clearing today or a future entry makes it unrecorded. A new/replaced dataset resets the tracking start to today. Calendar and annual cells open that date for editing. Quantities are nonnegative safe integers; there is no medical dosage cap. Labels carry no treatment interpretation.

## Backups and privacy

Browser storage can be evicted or cleared. Use Files & backup regularly. CSV includes **all years**, sorted by local ISO date, with exactly `date,A,K,L` columns. Imports accept comma/semicolon, BOM and quoted fields. Invalid dates, fractions, negatives, formulas, extra columns and unsafe integers are rejected before mutation. The 10 MB import limit is a resource safeguard. Review record count, range and duplicate/conflict policy before importing. Replacement requires confirmation. Transactions preserve previous data on failure.

On supported browsers, Save as new file associates a user-selected file; future edits update it after 600 ms. Open CSV previews before associating. Handles persist in IndexedDB where the browser supports structured cloning. Permission may need renewal through Save / Grant permission. A write failure never rolls back the local dataset. The app compares current external content with its last known content and refuses to overwrite an externally changed file. This is best-effort conflict detection, not a filesystem atomic compare-and-swap. Avoid editing the same file concurrently in another application or browser. Web Locks serialize cooperating tabs' external saves.

[Chrome's documentation](https://developer.chrome.com/docs/capabilities/web-apis/file-system-access) and its [Chrome 132 announcement](https://developer.chrome.com/blog/new-in-chrome-video-q1-2025?hl=en) describe Android file picker support. The app feature-detects APIs and handles permission/provider failures rather than assuming every Pixel or cloud provider permits writable files. On unsupported platforms use system file input, download or native file sharing. OPFS is not used as a substitute for a user-visible backup. Cloud destinations are user-managed, with no OAuth or direct cloud APIs. Android writable access, provider behavior and persistent permissions still require physical-device acceptance testing.

A download request cannot prove a file was saved. The UI labels its timestamp as a request and keeps backup pending. Sharing completion records handoff, not cloud synchronization. Sharing/downloading never marks an associated file as updated. Save as new file always uses a new picker; automatic saving never triggers repeated downloads.

Local data and portable files are not encrypted by the app. Protect your device, browser profile and chosen cloud location. Medication records are never placed in URLs or sent in requests. Visiting GitHub Pages still makes ordinary hosting requests for static assets. Restrictive CSP permits same-origin assets and connections; scripts/fonts are bundled locally.

## Annual Excel and printing

Excel export generates an actual XLSX using ExcelJS: 12 months × 31 days, borders, centered text, grey invalid dates, frozen day/header rows, landscape A4 fit-to-page settings and a raw-data sheet for the selected year. CSV is the portable backup; XLSX is a report. Print uses an A4 landscape stylesheet and browser PDF saving. Very large quantities or different printer margins can require scaling. Workbook round-trip tests verify structure and settings; opening in actual Excel and LibreOffice remains a manual acceptance check.

ExcelJS is dynamically loaded but included in the offline precache. Its browser distribution is bundled by Vite. Its dependency tree currently reports advisories involving Node archive extraction/globbing and UUID operations; the app does not extract XLSX/ZIP archives, accept Excel uploads, use Node filesystem extraction or expose UUID operations. Do not blindly apply npm's proposed major downgrade. Review advisories and library updates before release; the audit is not clean.

## PWA installation and updates

Android Chrome: browser menu → Add to Home screen / Install app. No APK, developer mode, Play Store account or payment. Open online once and let the shell cache complete before going offline. Manifest includes standalone display, scoped relative paths, 192/512 PNG and maskable icons.

The build generates a content-versioned service worker precaching every runtime asset, including Excel's lazy chunk. Old app caches are removed on activation; IndexedDB is never deleted by updates. Updates wait until Apply update is selected. Reopen to load the new interface. Data stays in the same versioned database. Navigation uses local React state, requiring no server rewrite or route configuration. Changing hostname changes the browser storage origin; changing the repository path changes the PWA installation scope. Export CSV before moving the app.

## GitHub Pages deployment

Repository name: `daytrack`. The repository is private; public deployment requires approval. **Confirm publication before creating a public repository or publishing Pages.** Free GitHub Pages generally requires a public repository; confirm current account eligibility in GitHub settings.

GitHub authentication for `bmalezieux` was verified successfully with network access. No login step is currently needed. If credentials expire, authenticate interactively:

```sh
gh auth login -h github.com
gh auth status
```

After reviewing the app and confirming public publication, make the repository public if required by your GitHub plan. Enable Settings → Pages → Source: GitHub Actions, set repository Actions variable `ENABLE_PAGES` to `true`, and run the workflow. Deployment is gated off until this variable is explicitly enabled. The supplied workflow runs lint, type checking, unit and desktop/Pixel-emulated E2E tests, builds, and deploys only successful `main` builds. PRs test without deployment. A repository subpath is configured by default. Override `BASE_PATH` at build time for another hosting path, preserving leading and trailing slashes.

Never commit real backups, health data or credentials. CSV/XLSX/PDF and local credential folders are ignored. Test artifacts should contain synthetic data only.

## Verification limits and maintenance

Automated mobile tests emulate Pixel viewport and touch behavior in Chromium. They are **not physical Pixel tests**. Before personal adoption, verify install/relaunch offline on your actual Pixel, file/provider permissions after restart, import/export with a cloud file provider, native sharing, actual Excel and LibreOffice rendering, and printed/PDF page fit. Keep a known-good CSV backup during updates.

Source: `model.ts` local-date rules, `csv.ts` validated format, `db.ts` transactional persistence, `backup.ts` progressive external saving, `excel.ts` report, `main.tsx` interface, `style.css` responsive/dark/print styling. No sync protocol or medical calculations. Vite 6 is used for compatibility with the installed Node 20.18 build environment; use the documented newer Node version in CI and for ongoing development. Dependency lockfile makes CI reproducible; review dependency updates and rerun checks. Do not change database schema without additive migration tests.


## Design and development styles

Daytrack uses local system fonts, a warm neutral canvas, ink-colored controls and restrained colors for A/K/L. The daily page shows only the entry controls, summary and save status. Installation and privacy explanations are available in expandable sections in Files & backup. Dark mode follows the system setting; the annual view retains dedicated print styling.

Vite injects CSS during development. A development-only CSP nonce authorizes Vite’s style tags and refresh preamble, with loopback WebSockets for hot reload. Production builds retain the restrictive external-assets-only policy. If a browser previously showed plain HTML, stop and restart `npm run dev` and reload `/daytrack/`. Do not open `index.html` directly from the file manager.

The repository, installed app and exported filenames are named Daytrack. The original IndexedDB identifier remains unchanged deliberately to preserve existing local records on the same origin. The local workspace folder remains `migraine`.
