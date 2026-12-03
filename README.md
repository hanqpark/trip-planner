# Trip Planner (v0.3)

Mobile-friendly shared travel planner on GitHub Pages. No build step; use HTTPS.

## Deploy
Settings → Pages → Deploy from a branch → main → / (root).
Enable Google authentication and authorize hanqpark.github.io in Firebase Console.

## Shared trips
- Authorized accounts can create, select, edit, delete and import separate trips.
- Each trip has a Firestore document under trips/{tripId} with a title, JSON payload, revision and update metadata.
- The UI is revealed only after a server-confirmed Firestore collection read.
- Explicit Save uses a transaction to compare the revision before updating. Clean drafts receive remote snapshots. Dirty drafts are not overwritten; conflicts require backing up and reloading. Offline saves are not supported.
- Existing local trips remain on the original device until the user explicitly chooses to import them. JSON backups may contain private data; never commit them.
- Map markers use Leaflet/OpenStreetMap and optional coordinates. Google Maps links provide actual directions.

## Security
The actual UID allowlist is maintained in Firebase Console. Grant only the two intended authenticated UIDs access to /trips/{document=**}, deny everything else. Do not publish actual UIDs or trip data in the repository. The checked-in firestore.rules is the original deny-all bootstrap rule, not the active cloud configuration; do NOT redeploy it over the published allowlist unless intentionally disabling access.

The browser Firebase API key is public configuration. Restrict it to required Firebase APIs and do not use it for unrelated paid APIs. No Admin SDK keys are required.

## Acceptance checks
1. Approved account can log in and create a test trip, then add and save a stop.
2. Second approved account can see the saved trip and changes.
3. Unapproved account receives permission-denied and cannot open planner.
4. Concurrent edits: second stale save fails rather than overwriting the first.
5. Delete the test trip, then import real travel data only after access checks pass.

## Limitations
No offline edits persistence, automatic geocoding, collaborative merge, or offline map cache. A trip payload is capped at 700 KB. The repository is public; the Firestore rules, not the frontend, protect shared data. Firebase Console and live authenticated behavior must be tested by project owners.
