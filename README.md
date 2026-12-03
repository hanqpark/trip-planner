# Trip Planner (v0.4.1)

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
- Maps use Google Maps JavaScript API, numbered markers, optional user-supplied coordinates and Google Place IDs. Place Search is explicit; route calculation is explicit and limited to 20 legs per request. Google route geometry and place details are not persisted in Firestore. Transit routes use current departure time.

## Maps setup
Enable billing, Maps JavaScript API, Places API (New), and Routes API in Google Cloud. Create a separate browser API key restricted to `https://hanqpark.github.io/*` and the required APIs; set API quotas. In Firestore Console, create document `config/maps` with string field `browserApiKey`. Add the rule below to the existing UID allowlist rules (keep the existing function and trip rules):

```
match /config/maps {
  allow get: if isAllowedUser();
  allow list, write: if false;
}
```

After an authorized server-confirmed trip query, the browser uses getDocFromServer to read the config. The key is not committed, synced as itinerary data, or persisted in LocalStorage; the previous device-local key is removed. Both approved users can use the map automatically. A failed config read disables map calls without disabling the itinerary editor. The retry button rereads config; a changed key after SDK initialization requires page reload. Sign-out resets the page runtime. A browser key remains inspectable in client requests and must be restricted. Do not use this approach for server secrets.

## Security
The actual UID allowlist is maintained in Firebase Console. Grant only the two intended authenticated UIDs access to /trips/{document=**} and read-only document get access to /config/maps; deny everything else. Do not publish actual UIDs or trip data in the repository. The checked-in firestore.rules is the original deny-all bootstrap rule, not the active cloud configuration; do NOT redeploy it over the published allowlist unless intentionally disabling access.

The browser Firebase API key is public configuration. Restrict it to required Firebase APIs and do not use it for unrelated paid APIs. No Admin SDK keys are required.

## Acceptance checks
1. Approved account can log in and create a test trip, then add and save a stop.
2. Second approved account can see the saved trip and changes.
3. Unapproved account receives permission-denied and cannot open planner.
4. Concurrent edits: second stale save fails rather than overwriting the first.
5. Delete the test trip, then import real travel data only after access checks pass.

## Limitations
No offline edits persistence, bulk geocoding of legacy places, collaborative merge, or offline map cache. A trip payload is capped at 700 KB. The repository is public; the Firestore rules, not the frontend, protect shared data. Firebase Console and live authenticated behavior must be tested by project owners.
