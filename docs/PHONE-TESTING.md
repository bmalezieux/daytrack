# Test Daytrack on Android

Open [https://bmalezieux.github.io/daytrack/](https://bmalezieux.github.io/daytrack/) in a normal Chrome tab on your Pixel. Localhost is only for the computer running the development server.

## Install

1. With an internet connection, open the live link and leave it open for a few seconds so the app can cache its assets.
2. Open Chrome’s three-dot menu → **Install and create shortcut → Install**. Some Chrome versions call this **Add to Home screen → Install app**. Follow the prompts. [Chrome installation instructions](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=en).
3. Launch **Daytrack** from its new icon. It should open as a standalone app.

No developer mode, APK download, Play Store account or payment is needed.

## Check the main workflow

1. Use **Change date** to select a future date for synthetic test entries, so you can remove them afterwards without affecting your actual records.
2. Increase A, K or L, edit a quantity directly, and decrease it again. The save indicator should return to **Saved on this device**.
3. Close the app, remove it from Recents, and open it again. Select the same date and verify the quantities.
4. Check Calendar and Year. Tapping the test date should return to its daily entry.

## Check offline use

1. After the initial online visit, enable airplane mode and turn Wi-Fi off as well.
2. Close and reopen Daytrack from its icon. The interface and previous entries should appear.
3. Change a test quantity, close and reopen again, and verify that it remains saved.
4. Check Calendar and Year. CSV and Excel generation should also work offline. Sharing to a cloud destination can need connectivity even though generating the file does not.
5. Re-enable connectivity when finished.

## Check a CSV backup

1. Open **Backup → Back up data**. Save the CSV to Downloads, or use the sharing destination if Chrome offers it. Check that the file actually exists or reaches the receiving app.
2. Choose **Import backup** and select that CSV. The preview should show the date range. Identical records need no conflict choices; confirming the default merge keeps your other records.
3. To transfer data from the development app on your computer, export its CSV, transfer it to your phone through a location you manage, and import it in the live app. Localhost, different devices and different browsers have separate stores. No automatic synchronization occurs.
4. When finished testing, return to your synthetic future date and use **Clear entry**. Make another CSV copy if you want your newest backup to exclude those test entries. Avoid Delete all records or clearing browser/site data when you have real records you want to keep.

Automatic updates to a chosen file are optional under Advanced and depend on the actual Chrome version, permissions and storage provider. Start by testing the normal CSV-copy workflow. A browser-generated download or sharing handoff does not verify a cloud backup.

## If something fails

If offline opening fails, reconnect, reopen the live site in Chrome, allow it to finish loading, then retry. If installation is missing, verify you opened the HTTPS link directly in Chrome rather than a messaging app’s embedded browser or an Incognito tab. Note your Android/Chrome versions and the exact step that fails.

Automated Chromium Pixel emulation and Firefox tests do not replace these checks on your physical phone.
