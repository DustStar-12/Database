# Citizen Profile Database

## Start the offline app on Windows

Extract the entire ZIP into a writable folder. Open Start Database.cmd. Keep the console open while working and use Ctrl+C there to stop the database. The app serves only the local computer at http://127.0.0.1:5173/. If the server is already running, open that address directly.

The Windows package includes the runtime. It needs no network, cloud account or installed copy of Excel to run. Use a spreadsheet editor when editing the exported workbook.

## Excel exchange

1. Open Excel & Backup and choose Blank template or Export Excel. Start each editing round with a fresh export.
2. On Profiles, keep Profile ID with its row when editing. New rows need Full Name. For new profiles with friend links, choose unique IDs such as P001 and P002. The app generates IDs for new rows left without one.
3. On Friends, use the same Profile ID as the list owner. Enter the friend's name and account URL. Keep Link ID and Version with existing rows. A new link should have an empty Link ID. Use a platform and handle for familiar services, or a direct account URL. For unrecognized services use the website domain as the platform or leave Platform blank.
4. Choose Import Excel. Review New, Update, Unchanged and Skipped. Check Include updates to apply edits. Blank cells preserve values. Removing a spreadsheet row leaves the database unchanged. Clear values and remove records from inside the app.
5. Use the Friends sheet for full exchanges. A profile's separate friend-list importer expects a simple Name, Platform, URL sheet belonging to that one profile.

The app reads .xlsx and .xls files up to 30 MB and 100,000 rows of data per sheet. Use text for identifiers and phone numbers. Formulas in mapped cells are rejected. Excel excludes image files. All exports and backups contain unencrypted data. Store them in a protected location.

## Friend tree

Open Friend Tree to see all profiles together. Click people on the map or search by name or account. Select two to see a shortest path and their common contacts. Select more to see contacts shared by everyone selected. Use Focus to narrow the map, Show all to restore it, or filter by platform. Drag people or the background and use the zoom controls.

A connection counts in either direction, even if only one list records it. Inspect a path step or expand How they connect to check the source. Use List & edit to manage individual lists and open a single profile tree.

Account links are matched locally. A shared name or handle on two different sites never establishes identity. Put both accounts on the same saved profile to join them. For example, if A lists an Instagram account and B lists an X account, the two become a shared connection when C has those two accounts on its profile. Use Extra Platform and Extra Account for other sites. No links are fetched or verified online.

## Storage and recovery

SQLite stores the records, account index, friend links and local images in %LOCALAPPDATA%\CitizenProfileDB\profiles.sqlite. The full path appears under Excel & Backup. The application has no separate sign-in or encryption. Use a private Windows account. Local programs and users who can access the running service can access the records. The app is for a trusted single-user computer.

Use Create backup to create a dated, complete SQLite snapshot beside the database. Workbook imports create one automatically before writing. Keep protected copies on separate storage. Backups remain until you remove them, including records later deleted. To restore a trusted snapshot, stop the app and preserve the current data folder by renaming it. Recreate the folder and place a copy of the selected snapshot there as profiles.sqlite. Start the app and check counts and links. Never mix old WAL or SHM sidecar files with a restored snapshot.

If earlier browser preview records exist in the same browser at the same local address, Excel & Backup offers Copy browser records. The source copy is retained. External image links are omitted. Cloud records are not synced.

## Source checkout

Use Node 24 or later. Install dependencies once with npm install. Run npm test and npm run build, then npm start. Bundled releases already contain the built app. PROFILE_DATA_DIR and PROFILE_PORT can isolate development data. The historical Zite endpoints are outside this offline build.
