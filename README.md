# Citizen Profile Database

## Start the offline app on Windows

Use Citizen-Offline-Windows.zip for the ready-to-run app. GitHub Code > Download ZIP contains source files and requires the build steps below. Extract the entire Windows ZIP into a writable folder. Open Start Database.cmd. Keep the console open while working and use Ctrl+C there to stop the database. The app serves only the local computer at http://127.0.0.1:5173/. If the server is already running, open that address directly.

The Windows package includes the runtime. It needs no network, cloud account or installed copy of Excel to run. Use a spreadsheet editor when editing the exported workbook.

## Excel exchange

1. Open Excel & Backup and choose Blank template or Export Excel. Start each editing round with a fresh export.
2. On Profiles, keep Profile ID with its row when editing. New rows need Full Name. For new profiles with friend links, choose unique IDs such as P001 and P002. The app generates IDs for new rows left without one.
3. On Friends, use the same Profile ID as the list owner. Enter the friend's name and account URL. Keep Link ID and Version with existing rows. A new link should have an empty Link ID. Use a platform and handle for familiar services, or a direct account URL. For unrecognized services use the website domain as the platform or leave Platform blank.
4. Choose Import Excel. Review New, Update, Unchanged and Skipped. Check Include updates to apply edits. Blank cells preserve values. Removing a spreadsheet row leaves the database unchanged. Clear values and remove records from inside the app.
5. Use the Friends sheet for full exchanges. A profile's separate friend-list importer expects a simple Name, Platform, URL sheet belonging to that one profile.

The app reads .xlsx and .xls files up to 30 MB and 100,000 rows of data per sheet. Use text for identifiers and phone numbers. Formulas in mapped cells are rejected. Excel excludes image files. All exports and backups contain unencrypted data. Store them in a protected location.

## Friend tree

Open Friend Tree to use Network Analysis. All calculations use the saved database and current platform filter.

- Network shows all profiles on a single map. Above 60 people or 200 connected pairs, the map separates groups by connection density. Dots represent people and accounts. Gold lines join groups, with thicker lines for more connected pairs. Select a line or its sidebar entry to see those pairs and inspect their source lists. Click a section to zoom, drag to pan, or use Expand for more space. Positions reflect connections, not geographic locations.
- GPS map plots stored latitude and longitude with a local Natural Earth basemap. It provides regional context with additional major roads around Lebanon. It does not verify addresses, geocode names, or track current positions. Profiles with missing GPS remain searchable. Click a line to focus on a pair. Use Show all to zoom back out. Choose two people by search to see a numbered shortest path, including intermediaries. Selected profiles are orange. Colors indicate distance from the nearer selected profile, starting with cyan for one link and green for two. Numbers follow the path from start to end. The list retains steps where a pin is missing. Geographic distance never creates a connection.
- Compare in either view to see the shortest path, direct friends and shared contacts. All routes highlights every recorded link on at least one path between the two people without repeating anyone. It also shows their direct friends, with unrelated side branches dimmed. A single list entry counts in either direction. Only profiles with saved coordinates appear on the GPS map.
- Small comparisons open in All routes. For larger comparisons select All routes to expand beyond the paged Friends view. Shortest path shows one route with the fewest links. Numbered filters isolate routes with that exact number of links. Fourth through sixth degree shortcuts are omitted if computing exact counts would exceed the search budget. All routes has no depth limit.
- Colors measure distance from the nearer selected profile on the filtered network. For example, a four-link route can have a green L2 in the middle. A shorter alternative may place that person closer to one endpoint.
- Discover estimates groups from link density, lists bridge contacts whose absence would split a connected network, and ranks up to ten saved profile pairs by shared contacts. For very dense networks automatic pair ranking is skipped. Compare still works on the full network. Group labels can change as links or filters change.

A connection counts in either direction, even if only one list records it. Inspect a path step or expand How they connect to check the source. Use List & edit to manage individual lists and open a single profile tree.

Account links are matched locally. A shared name or handle on two different sites never establishes identity. Put both accounts on the same saved profile to join them. For example, if A lists an Instagram account and B lists an X account, the two become a shared connection when C has those two accounts on its profile. Use Extra Platform and Extra Account for other sites. No links are fetched or verified online.

The bundled basemap uses Natural Earth country outlines, populated places and roads (public domain, https://www.naturalearthdata.com/). Positions are illustrative at close zoom.

## Storage and recovery

SQLite stores the records, account index, friend links and local images in %LOCALAPPDATA%\CitizenProfileDB\profiles.sqlite. The full path appears under Excel & Backup. The application has no separate sign-in or encryption. Use a private Windows account. Local programs and users who can access the running service can access the records. The app is for a trusted single-user computer.

Use Create backup to create a dated, complete SQLite snapshot beside the database. Workbook imports create one automatically before writing. Keep protected copies on separate storage. Backups remain until you remove them, including records later deleted. To restore a trusted snapshot, stop the app and preserve the current data folder by renaming it. Recreate the folder and place a copy of the selected snapshot there as profiles.sqlite. Start the app and check counts and links. Never mix old WAL or SHM sidecar files with a restored snapshot.

If earlier browser preview records exist in the same browser at the same local address, Excel & Backup offers Copy browser records. The source copy is retained. External image links are omitted. Cloud records are not synced.

## Source checkout

Use Node 24 or later. Install dependencies with npm ci. Run npm test and npm run build, then npm start. Bundled releases already contain the built app. PROFILE_DATA_DIR and PROFILE_PORT can isolate development data. The historical Zite endpoints are outside this offline build.

## Build the portable Windows app

In GitHub Actions, run Windows portable or open a successful main branch build. Download Citizen-Offline-Windows from Artifacts. The build machine needs internet access. The extracted app runs offline with a local web browser.

To package locally, use the official Windows x64 Node 24 distribution with its LICENSE file. After npm ci, npm test and npm run build, run node scripts/package-windows.mjs and node scripts/check-portable.mjs. Zip the entire build/Citizen-Offline folder. Move any previous output aside before rebuilding. Database files remain in the Windows user data folder.
