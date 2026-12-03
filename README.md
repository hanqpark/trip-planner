# Trip Planner (v0.8.6)

Mobile-friendly shared travel planner on GitHub Pages. No build step; use HTTPS.

## Deploy
Settings → Pages → Deploy from a branch → main → / (root).
Enable Google authentication and authorize hanqpark.github.io in Firebase Console.

## v0.8.6 place search recovery
- Primary Places UI Kit search shows progress, errors, and a 12-second widget response deadline. A general search button is visible while the widget loads and after failure. It uses IDs-only Text Search and does not save Google content other than place IDs. If usage metering is unavailable, the main search uses IDs-only search directly; address requests are disabled in that fallback. When metering is ready, the first address lookup is reserved as Essentials; other addresses are explicit. Unverified candidates require confirmation after viewing Google Maps. No new paid SKU or Firestore rule. Live Google API/UI Kit rendering still requires device testing.

## v0.8.5 public photo recovery
- A provider-specific throttle or outage no longer disables the other photo sources. Openverse is followed by an exact Wikipedia article's freely licensed representative file for non-business places, then Commons image search with alternate name queries. Commons independently verifies the selected article photo's license and attribution. Older HTTP Creative Commons license links are normalized to HTTPS.
- Visible cards show a useful reason and a retry action when automatic search or image loading fails. A failed thumbnail can fall back to the verified original image. Existing manually entered photo URLs retain priority.
- Search metadata and outcomes stay in memory; requests are still bounded per provider and at most two jobs run at once. No Google Photos requests, storage, or Firestore changes. Exact-title article fallback uses MediaWiki PageImages and Imageinfo. Actual API connectivity and device rendering require live verification.

## v0.8.4 map focus and public image lookup (historical)
- Automatic focus centers the active place at zoom 16 after the existing 200 ms debounce. Manual zoom persists until the next focus change; follow OFF and fit-all behavior remain. No new Google Maps requests.
- The viewport allows native pan/scroll while the interactive map handles pinch. A non-passive iOS multi-touch fallback only blocks viewport pinch outside the map while the planner is open; the viewport meta tag remains scalable. Actual iOS behavior requires testing.
- Manual HTTPS photo URLs take priority. Missing photos trigger visible-card-only Openverse search and Wikimedia Commons fallback, with no Google Places Photos, API keys, Firebase Storage, Cloud Functions, or saved photo metadata. The query sends the public place name (Japanese preferred) and region; matching checks Japanese and Korean aliases. For businesses, region evidence is required. Unknown or unsuitable results leave the category icon.
- Only CC0, PDM, CC BY and CC BY-SA results with supported license links and required author/source data are accepted. Images are limited to known Wikimedia/Flickr hosts and Openverse thumbnails. Visible source and license links are separate from the Google Maps card link. Search metadata is not proof of ownership; check the original source.
- Session promises deduplicate positive, negative and in-flight results. At most two search jobs run concurrently, 12 requests per provider per rolling minute and 80 per provider per page session. A 429 stops new automatic requests for the session; repeated connection errors disable the failing provider. Rate counters are not persistent and not a shared user quota. Logout clears the search result cache. No saved draft schema or Firestore rules change.
- Openverse and Wikimedia requests are best-effort: CORS, upstream availability, title matching and licensing can leave some cards without pictures. API references: https://api.openverse.org/v1/ and https://www.mediawiki.org/wiki/API:Imageinfo. No live mobile or browser API smoke test was available.

## v0.8.3 map label, gestures and default height
- The active place name uses a non-interactive DOM OverlayView with a fixed 29 CSS-pixel separation from the pin center. It appears above the numbered marker, flips below when the top edge lacks space, and is clamped horizontally to the visible map. If neither vertical side fits, the label is hidden rather than overlapping the number. It updates on map projection changes and explicit resize, without new API requests.
- Map gestureHandling is greedy: one-finger drag pans the map, two-finger pinch zooms, and page scrolling starts outside the map. Existing manual-gesture follow suppression remains.
- Initial map height is the existing large preset; the height button cycles large → small → normal → large.
- Unqueried or failed route geometry keeps its existing gray dashed fallback and legend, but never shows a map popup. Successful incoming-leg labels and schedule error states remain.
- No changes to Routes requests, Place requests, Firestore rules, quota settings or saved itinerary schema. The overlay and gesture implementation follows [OverlayView](https://developers.google.com/maps/documentation/javascript/reference/overlay-view) and [gesture handling](https://developers.google.com/maps/documentation/javascript/interaction) documentation. Actual mobile rendering remains to be verified.

## v0.8.2 native sticky scrolling and focused route
- Phone layout uses the native document scroller, not a separately scrolling schedule or a collapsed header. App title, trip selector and date row keep their normal height and scroll out naturally. The map panel sticks to the safe-area top while the itinerary scrolls underneath it. The bottom navigation remains fixed. Scroll to the top or tap "맨 위" to restore the header. No resize event or map redraw is needed for scrolling. This supersedes the v0.8/v0.8.1 mobile layout and compact-header behavior below.
- Focus is selected from itinerary cards actually visible below the sticky map and above the bottom tabs. Pin clicks scroll the selected card beneath the map, with a short focus lock to avoid selecting intermediate cards during programmatic scrolling. Selecting the first displayed stop returns to the top. Reduced-motion preference disables smooth page scrolling.
- Only the incoming leg of the focused stop displays route-duration, station, line, transfer and unqueried/failed labels. The first stop has no incoming leg, so all route labels are hidden. All route strokes remain visible with the high-contrast styling from v0.8.1.
- When Auto follow is enabled, a changed focus requests a center pan after 200 ms, even if the pin is already within the viewport. Later selections cancel earlier scheduled pans; zoom is not changed. User drag/gesture input cancels pending automatic movement and suppresses new automatic pans for 1.2 seconds after interaction. Explicit pin selection can recenter after the gesture. Fit all, tab/date/trip changes, and disabling auto follow cancel pending movements. Google Maps determines actual pan animation for large distances.
- Scroll, label visibility and focus pans do not call route/place APIs or recreate the map. Existing quota rules and persisted trip schema remain unchanged. Local module URLs are versioned v0.8.2. Mock validation covers debounce, cancellation, focused labels, sticky-aware selection, and DOM/module compatibility; actual iPhone Safari/Chrome rendering still needs device verification.

## v0.8.1 map readability and compact header (historical)
- All routes have a white halo and dark outline. Walking uses thick green dashes; unknown/failed legs use shorter gray dashes and an explicit label. Official transit line colors remain intact, with stronger fallback colors. Nonfocused routes remain high contrast. All leg totals remain visible; detailed stations and individual mode labels show on the focused leg. Consecutive walking steps share a label.
- External Maps searches and directions now prefer Japanese name + region, Korean name + region, or user-authored textual search query, with Place ID when available. Coordinates are only a fallback for unnamed places. Existing embedded map coordinates and saved data are unchanged. A previously saved Google Maps URL is not used in place of the named query.
- On phones (up to 700px wide and at least 480px high), scrolling sufficiently down the independent itinerary hides the app header, trip selection, and date row. Returning to the top restores them. Short lists keep the header visible to avoid scroll-height oscillation. The compact header has a manual Travel/date restore button to access date selection and Save. Switching tabs/trips/dates resets the header.
- The map overlay contains fit-all, auto-follow and three-state height buttons. Route refresh is under the map's ellipsis menu with a usage warning; the Schedule tab replaces the redundant Hide map button. Toolbar resize and scroll-driven collapse use only the existing map resize event, never the API query or route scheduler.
- Existing Firestore rules, monthly caps and saved drafts are unchanged. Actual phone layout and Google Maps rendering need live verification. Release scripts and CSS use v0.8.1 versioned local URLs.

## v0.8 mobile map and travel routes
- On phone-sized portrait screens, the map and trip/date selector stay above an independently scrollable itinerary. Map height has three sizes; use Hide map to switch to the schedule-only tab. Larger screens retain the responsive layout.
- Green numbered pins, gray completed pins, an enlarged selected pin, and a name label replace default red markers. Scrolling highlights the active stop and optionally pans only when it is outside the map bounds. Pin clicks scroll to the corresponding schedule row. Fit map restores the full day's extent.
- Place names/photos open Google Maps, with Place ID when available, or coordinates/name/region fallback. Separate Edit buttons open the existing sheet. Directions omit origin so Google Maps can use the device's current location, and pass the chosen travel mode. No app geolocation permission or Routes call is required for external navigation. The first uncompleted stop has a shortcut.
- The selected day's actual routes are requested automatically only when shared usage metering is connected. Before the v0.7 usage rules are published, manual legacy route calculation remains available but is unmetered. One sequential request per distinct nonzero leg, at most 20 legs per batch. Explicit refresh retries failed legs, or refreshes all when all are successful. Failed/unqueried legs use gray dashed lines.
- Route steps use walking dashed lines, transit line colors where provided, and distinct fallback bus/rail/driving colors. The selected incoming leg is emphasized; station labels, line names and durations are shown for that leg. Expand each movement card for stops, direction, distance, transfer count, estimated wait and fare when present. Route totals use the API's duration; estimated transfer waiting time uses returned arrival/departure timestamps minus known walking time. Missing information is not invented. Transit departure defaults to the time of the request; optionally enter a timezone-qualified planned departure (e.g. 2026-12-05T10:30+09:00) in the destination stop editor. Google only supports transit dates from 7 days ago to 100 days ahead. Live navigation in Google Maps can differ.
- Route response fields are path, durationMillis, distanceMeters, legs, warnings and (transit only) localizedValues. Driving explicitly uses TRAFFIC_UNAWARE. No toll/traffic/route optimization extras. The existing conservative aggregate Routes limit of 4,500/month is unchanged; verify actual billing SKUs and quotas in Google Cloud.
- No persistence of Google-derived routes or transit data. Reuse only displayed day's existing route summaries and geometry in memory; preserve unchanged legs across itinerary edits. Scrolling, completion checks, label/photo edits do not initiate fresh route calculations. Switching trips clears this view data.
- The itinerary management mode includes drag handles (mouse or touch) and up/down controls, and completed stops can be collapsed without changing their order. The new optional departureAt field is backward-compatible; save still requires the top Save button. Existing UI Kit search, user-authored place fields, authorization and usage rules remain intact.
- Local JavaScript/CSS imports have a version suffix to prevent mixed-version browser caches. This does not itself trigger GitHub Pages deployment. Check Pages Actions and compare the actual deployed header with V0.8; the main branch alone is not deployment confirmation.
- Google references: [Routes JS API](https://developers.google.com/maps/documentation/javascript/reference/route), [transit routes](https://developers.google.com/maps/documentation/javascript/routes/route-transit), [billing](https://developers.google.com/maps/documentation/javascript/usage-and-billing), [Maps URLs](https://developers.google.com/maps/documentation/urls/get-started).

## Mobile UI
- Compact header and shared trip selector; the login card is hidden only after server-confirmed authorization. Account controls move to More and return to login on access loss.
- Four bottom tabs: Map (selected date map above read-first itinerary), Itinerary (list only), Places (categorized library), More (trip management, backups, account, map settings).
- Date selection and unsaved edits survive tab switches. The itinerary Edit button reveals date and stop editing controls; completion checkboxes and map links remain available in read mode. Save remains explicit in the top trip bar.
- Places are grouped and searchable, with eight category filters: hotel/lodging, restaurant, café, shopping, sightseeing, bar/izakaya, transport, other. Existing aliases are grouped for display without modifying stored categories; users can reclassify places explicitly.
- Maps are initialized only in the visible map tab. Route calculation remains opt-in.

## Shared trips
- Authorized accounts can create, select, edit, delete and import separate trips.
- Each trip has a Firestore document under trips/{tripId} with a title, JSON payload, revision and update metadata.
- The UI is revealed only after a server-confirmed Firestore collection read.
- Explicit Save uses a transaction to compare the revision before updating. Clean drafts receive remote snapshots. Dirty drafts are not overwritten; conflicts require backing up and reloading. Offline saves are not supported.
- Existing local trips remain on the original device until the user explicitly chooses to import them. JSON backups may contain private data; never commit them.
- Maps use Google Maps JavaScript API, numbered markers, optional user-supplied coordinates and Google Place IDs. Place Search is explicit; route calculation is explicit and limited to 20 legs per request. Google route geometry and place details are not persisted in Firestore. Transit routes use current departure time.

## v0.7 setup (required for Google search and metering)
1. Enable [Places UI Kit API](https://console.cloud.google.com/apis/library/places-ui-kit.googleapis.com?project=trip-planner-e06e1) in the existing project, and add it to the **Maps browser key** API restrictions. Keep existing restrictions and UID allowlist.
2. In Firebase Console → Firestore → Rules, insert the following block **inside the existing match /databases/{database}/documents scope**, alongside existing trip and config rules. Keep the existing isAllowedUser() definition. Publish. No document needs manual creation.
```
match /mapUsage/{month} {
  function validCounts(d) {
    return d.keys().hasAll(['uiKit','pro','essentials','maps','routes'])
      && d.keys().hasOnly(['uiKit','pro','essentials','maps','routes'])
      && d.uiKit is int && d.uiKit >= 0 && d.uiKit <= 9000
      && d.pro is int && d.pro >= 0 && d.pro <= 4500
      && d.essentials is int && d.essentials >= 0 && d.essentials <= 9000
      && d.maps is int && d.maps >= 0 && d.maps <= 9000
      && d.routes is int && d.routes >= 0 && d.routes <= 4500;
  }
  function total(d) {
    return d.uiKit + d.pro + d.essentials + d.maps + d.routes;
  }
  allow get: if isAllowedUser() && month.matches('^[0-9]{4}-(0[1-9]|1[0-2]) and image links (v0.6)
- Places retain the existing Korean `name` field and may include optional `nameJa` and `photoUrl`. Older backups remain compatible; Japanese text is searchable and is preferred for explicit location search when present.
- Place names and thumbnails in the itinerary and library open a native modal bottom sheet, as do map markers. The selected stop's time, transport mode and note can be edited together with the shared place. Other visits keep their own stop-specific fields.
- Editing/translating a name or adding a photo preserves the linked location; to move a place, search and choose a new candidate or enter coordinates. Editing the region invalidates the old location.
- Photos are user-supplied HTTPS image URLs only, with optional explicit preview, lazy thumbnails, no-referrer requests, and category fallback if missing or broken. Use images you have permission to display. External hosts receive image requests and may block hotlinking, change or remove their images. No Firebase Storage, Google Places Photos API, image proxy or image binary storage is used. API-key-bearing URLs and common Google Maps API image endpoints are rejected. URL values are not proof of image ownership or availability.
- "Apply" in the sheet updates the in-memory trip draft; the top Save button still commits it to Firestore with revision checks. A remote reload can close an unsubmitted sheet, so apply changes before switching devices.

## Place registration
Enter a user-supplied Korean name, optional Japanese name and optional area/address. Search prefers the Japanese name if present and combines it with the area and requests only `id` from Text Search (Essentials IDs Only, no-charge SKU). At most five unique candidates are shown; the first candidate's address is retrieved automatically via Place Details Essentials (`formattedAddress`), and other candidate addresses are fetched only on explicit inspection. Confirm the exact listing via the Google Maps link if addresses alone are ambiguous. Select a candidate, then save; only the user-entered name/area and Place ID are saved, not the returned address or coordinates. Location lookup for displaying pins uses `location` (Place Details Essentials). The form also permits explicitly confirmed unlinked registration and optional manual coordinates under Advanced settings.
Existing places can be edited by name, area or location while keeping their itinerary references and notes. Changing name/area invalidates the old location; changing coordinates clears the old Place ID. Legacy backups without an area field remain supported. No Geocoding API or Text Search Pro fields are required. See [Google's Place Class Data Fields](https://developers.google.com/maps/documentation/javascript/place-class-data-fields) and [Text Search](https://developers.google.com/maps/documentation/javascript/place-search) for SKU definitions. Actual billing depends on the project and Google's pricing.

## Maps request optimization
- User-provided/imported coordinates take precedence over Place Details requests. Missing coordinates are fetched only when needed by the visible map, with duplicate Place IDs sharing in-flight requests. Reuse locations already displayed during a redraw; no persistent Google location cache.
- Identical in-flight map draws share work; identical completed itineraries reuse the existing map. A map hidden during a request is fitted when shown again.
- Place Text Search is single-flight; an identical query with results still displayed is not sent again. Editing/resetting the query enables a new request.
- Route calculation is opt-in, single-flight, and limited to 20 distinct non-zero-length legs. Repeated legs in the same calculation share a request. Successful displayed legs are not requested again for the unchanged itinerary; retry only failed or unprocessed legs. Changing the itinerary clears the displayed route state.
- No Google-derived coordinates, search results or route geometry are persisted to Firestore or localStorage. These client optimizations reduce routine API calls, not malicious usage; Google Cloud key restrictions, quotas and billing monitoring remain necessary.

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
6. Verify that authorized login hides the login card; trip selection opens Map, with itinerary below it. Switch tabs and dates, filter places, reclassify a place, edit a stop and save. Verify More contains account, backup and map controls. Test on phone and tablet, including map redraw after tab switches.
7. Confirm an unapproved account cannot reveal the planner or read map config.

## Limitations
No offline edits persistence, bulk geocoding of legacy places, collaborative merge, or offline map cache. A trip payload is capped at 700 KB. The repository is public; the Firestore rules, not the frontend, protect shared data. Firebase Console and live authenticated behavior must be tested by project owners.
);
  allow create: if isAllowedUser() && month.matches('^[0-9]{4}-(0[1-9]|1[0-2]) and image links (v0.6)
- Places retain the existing Korean `name` field and may include optional `nameJa` and `photoUrl`. Older backups remain compatible; Japanese text is searchable and is preferred for explicit location search when present.
- Place names and thumbnails in the itinerary and library open a native modal bottom sheet, as do map markers. The selected stop's time, transport mode and note can be edited together with the shared place. Other visits keep their own stop-specific fields.
- Editing/translating a name or adding a photo preserves the linked location; to move a place, search and choose a new candidate or enter coordinates. Editing the region invalidates the old location.
- Photos are user-supplied HTTPS image URLs only, with optional explicit preview, lazy thumbnails, no-referrer requests, and category fallback if missing or broken. Use images you have permission to display. External hosts receive image requests and may block hotlinking, change or remove their images. No Firebase Storage, Google Places Photos API, image proxy or image binary storage is used. API-key-bearing URLs and common Google Maps API image endpoints are rejected. URL values are not proof of image ownership or availability.
- "Apply" in the sheet updates the in-memory trip draft; the top Save button still commits it to Firestore with revision checks. A remote reload can close an unsubmitted sheet, so apply changes before switching devices.

## Place registration
Enter a user-supplied Korean name, optional Japanese name and optional area/address. Search prefers the Japanese name if present and combines it with the area and requests only `id` from Text Search (Essentials IDs Only, no-charge SKU). At most five unique candidates are shown; the first candidate's address is retrieved automatically via Place Details Essentials (`formattedAddress`), and other candidate addresses are fetched only on explicit inspection. Confirm the exact listing via the Google Maps link if addresses alone are ambiguous. Select a candidate, then save; only the user-entered name/area and Place ID are saved, not the returned address or coordinates. Location lookup for displaying pins uses `location` (Place Details Essentials). The form also permits explicitly confirmed unlinked registration and optional manual coordinates under Advanced settings.
Existing places can be edited by name, area or location while keeping their itinerary references and notes. Changing name/area invalidates the old location; changing coordinates clears the old Place ID. Legacy backups without an area field remain supported. No Geocoding API or Text Search Pro fields are required. See [Google's Place Class Data Fields](https://developers.google.com/maps/documentation/javascript/place-class-data-fields) and [Text Search](https://developers.google.com/maps/documentation/javascript/place-search) for SKU definitions. Actual billing depends on the project and Google's pricing.

## Maps request optimization
- User-provided/imported coordinates take precedence over Place Details requests. Missing coordinates are fetched only when needed by the visible map, with duplicate Place IDs sharing in-flight requests. Reuse locations already displayed during a redraw; no persistent Google location cache.
- Identical in-flight map draws share work; identical completed itineraries reuse the existing map. A map hidden during a request is fitted when shown again.
- Place Text Search is single-flight; an identical query with results still displayed is not sent again. Editing/resetting the query enables a new request.
- Route calculation is opt-in, single-flight, and limited to 20 distinct non-zero-length legs. Repeated legs in the same calculation share a request. Successful displayed legs are not requested again for the unchanged itinerary; retry only failed or unprocessed legs. Changing the itinerary clears the displayed route state.
- No Google-derived coordinates, search results or route geometry are persisted to Firestore or localStorage. These client optimizations reduce routine API calls, not malicious usage; Google Cloud key restrictions, quotas and billing monitoring remain necessary.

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
6. Verify that authorized login hides the login card; trip selection opens Map, with itinerary below it. Switch tabs and dates, filter places, reclassify a place, edit a stop and save. Verify More contains account, backup and map controls. Test on phone and tablet, including map redraw after tab switches.
7. Confirm an unapproved account cannot reveal the planner or read map config.

## Limitations
No offline edits persistence, bulk geocoding of legacy places, collaborative merge, or offline map cache. A trip payload is capped at 700 KB. The repository is public; the Firestore rules, not the frontend, protect shared data. Firebase Console and live authenticated behavior must be tested by project owners.
)
    && validCounts(request.resource.data) && total(request.resource.data) == 1;
  allow update: if isAllowedUser() && month.matches('^[0-9]{4}-(0[1-9]|1[0-2]) and image links (v0.6)
- Places retain the existing Korean `name` field and may include optional `nameJa` and `photoUrl`. Older backups remain compatible; Japanese text is searchable and is preferred for explicit location search when present.
- Place names and thumbnails in the itinerary and library open a native modal bottom sheet, as do map markers. The selected stop's time, transport mode and note can be edited together with the shared place. Other visits keep their own stop-specific fields.
- Editing/translating a name or adding a photo preserves the linked location; to move a place, search and choose a new candidate or enter coordinates. Editing the region invalidates the old location.
- Photos are user-supplied HTTPS image URLs only, with optional explicit preview, lazy thumbnails, no-referrer requests, and category fallback if missing or broken. Use images you have permission to display. External hosts receive image requests and may block hotlinking, change or remove their images. No Firebase Storage, Google Places Photos API, image proxy or image binary storage is used. API-key-bearing URLs and common Google Maps API image endpoints are rejected. URL values are not proof of image ownership or availability.
- "Apply" in the sheet updates the in-memory trip draft; the top Save button still commits it to Firestore with revision checks. A remote reload can close an unsubmitted sheet, so apply changes before switching devices.

## Place registration
Enter a user-supplied Korean name, optional Japanese name and optional area/address. Search prefers the Japanese name if present and combines it with the area and requests only `id` from Text Search (Essentials IDs Only, no-charge SKU). At most five unique candidates are shown; the first candidate's address is retrieved automatically via Place Details Essentials (`formattedAddress`), and other candidate addresses are fetched only on explicit inspection. Confirm the exact listing via the Google Maps link if addresses alone are ambiguous. Select a candidate, then save; only the user-entered name/area and Place ID are saved, not the returned address or coordinates. Location lookup for displaying pins uses `location` (Place Details Essentials). The form also permits explicitly confirmed unlinked registration and optional manual coordinates under Advanced settings.
Existing places can be edited by name, area or location while keeping their itinerary references and notes. Changing name/area invalidates the old location; changing coordinates clears the old Place ID. Legacy backups without an area field remain supported. No Geocoding API or Text Search Pro fields are required. See [Google's Place Class Data Fields](https://developers.google.com/maps/documentation/javascript/place-class-data-fields) and [Text Search](https://developers.google.com/maps/documentation/javascript/place-search) for SKU definitions. Actual billing depends on the project and Google's pricing.

## Maps request optimization
- User-provided/imported coordinates take precedence over Place Details requests. Missing coordinates are fetched only when needed by the visible map, with duplicate Place IDs sharing in-flight requests. Reuse locations already displayed during a redraw; no persistent Google location cache.
- Identical in-flight map draws share work; identical completed itineraries reuse the existing map. A map hidden during a request is fitted when shown again.
- Place Text Search is single-flight; an identical query with results still displayed is not sent again. Editing/resetting the query enables a new request.
- Route calculation is opt-in, single-flight, and limited to 20 distinct non-zero-length legs. Repeated legs in the same calculation share a request. Successful displayed legs are not requested again for the unchanged itinerary; retry only failed or unprocessed legs. Changing the itinerary clears the displayed route state.
- No Google-derived coordinates, search results or route geometry are persisted to Firestore or localStorage. These client optimizations reduce routine API calls, not malicious usage; Google Cloud key restrictions, quotas and billing monitoring remain necessary.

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
6. Verify that authorized login hides the login card; trip selection opens Map, with itinerary below it. Switch tabs and dates, filter places, reclassify a place, edit a stop and save. Verify More contains account, backup and map controls. Test on phone and tablet, including map redraw after tab switches.
7. Confirm an unapproved account cannot reveal the planner or read map config.

## Limitations
No offline edits persistence, bulk geocoding of legacy places, collaborative merge, or offline map cache. A trip payload is capped at 700 KB. The repository is public; the Firestore rules, not the frontend, protect shared data. Firebase Console and live authenticated behavior must be tested by project owners.
)
    && validCounts(request.resource.data) && validCounts(resource.data)
    && request.resource.data.uiKit >= resource.data.uiKit
    && request.resource.data.pro >= resource.data.pro
    && request.resource.data.essentials >= resource.data.essentials
    && request.resource.data.maps >= resource.data.maps
    && request.resource.data.routes >= resource.data.routes
    && total(request.resource.data) == total(resource.data) + 1;
  allow list, delete: if false;
}
```
3. Reload the app or use More → API usage → Refresh. The first reserved request creates the month's document. Before permission is granted, the new search is disabled; legacy maps/IDs-only search remain available with a visible unmetered warning. After metering is connected, reservations fail closed when the transaction fails or the cap is reached. Keep Cloud API quotas as an independent backstop.

### Google place search and usage model
- Explicit search creates an Essentials `gmp-place-search` element, up to 5 selectable results, with Google's own attribution and media. Selecting a result saves the user's search term as an editable alias and the Place ID, and opens an Essentials compact details card plus two live localized Place Details Pro name requests. Manual fields remain available. Existing saved places can display live details on demand. Google-provided business names, address, media, and category are not copied into the Firestore payload. The app's own category remains user-selected; no automatic persistent category classification. No scraping, Photos API, Storage, Advanced UI Kit or Text Search Pro.
- Every app-initiated billable request is conservatively reserved before submission (including failed or canceled requests). UI Kit search and detail share one bucket; Pro name calls share another. Map constructor, Essentials lookups and route attempts are counted separately. Route modes share a conservative 4,500 app cap rather than a claimed precise billing SKU. IDs-only search is free and not counted.
- Monthly partition uses America/Los_Angeles via the device clock. Free caps and the 90% app caps are displayed separately. Firestore transaction prevents two legitimate clients from losing increments, and rules prevent counter resets/decreases. Snapshot updates from the other device are displayed. Counters exclude earlier versions, direct API key use, other applications/projects and Google widget-internal extra requests, and are not official billable event counts. Client-side metering and rules cannot enforce a global Google billing hard cap. Budget alerts and service quotas are still required. Rule deployment and live usage must be verified in your project. The Google account's billing usage resets on the first of the month at midnight Pacific time.
- Share-link resolution, automatic background enrichment and official Cloud Billing reconciliation are deferred. No Cloud Functions or server key required for this version.

## Bilingual place cards and image links (v0.6)
- Places retain the existing Korean `name` field and may include optional `nameJa` and `photoUrl`. Older backups remain compatible; Japanese text is searchable and is preferred for explicit location search when present.
- Place names and thumbnails in the itinerary and library open a native modal bottom sheet, as do map markers. The selected stop's time, transport mode and note can be edited together with the shared place. Other visits keep their own stop-specific fields.
- Editing/translating a name or adding a photo preserves the linked location; to move a place, search and choose a new candidate or enter coordinates. Editing the region invalidates the old location.
- Photos are user-supplied HTTPS image URLs only, with optional explicit preview, lazy thumbnails, no-referrer requests, and category fallback if missing or broken. Use images you have permission to display. External hosts receive image requests and may block hotlinking, change or remove their images. No Firebase Storage, Google Places Photos API, image proxy or image binary storage is used. API-key-bearing URLs and common Google Maps API image endpoints are rejected. URL values are not proof of image ownership or availability.
- "Apply" in the sheet updates the in-memory trip draft; the top Save button still commits it to Firestore with revision checks. A remote reload can close an unsubmitted sheet, so apply changes before switching devices.

## Place registration
Enter a user-supplied Korean name, optional Japanese name and optional area/address. Search prefers the Japanese name if present and combines it with the area and requests only `id` from Text Search (Essentials IDs Only, no-charge SKU). At most five unique candidates are shown; the first candidate's address is retrieved automatically via Place Details Essentials (`formattedAddress`), and other candidate addresses are fetched only on explicit inspection. Confirm the exact listing via the Google Maps link if addresses alone are ambiguous. Select a candidate, then save; only the user-entered name/area and Place ID are saved, not the returned address or coordinates. Location lookup for displaying pins uses `location` (Place Details Essentials). The form also permits explicitly confirmed unlinked registration and optional manual coordinates under Advanced settings.
Existing places can be edited by name, area or location while keeping their itinerary references and notes. Changing name/area invalidates the old location; changing coordinates clears the old Place ID. Legacy backups without an area field remain supported. No Geocoding API or Text Search Pro fields are required. See [Google's Place Class Data Fields](https://developers.google.com/maps/documentation/javascript/place-class-data-fields) and [Text Search](https://developers.google.com/maps/documentation/javascript/place-search) for SKU definitions. Actual billing depends on the project and Google's pricing.

## Maps request optimization
- User-provided/imported coordinates take precedence over Place Details requests. Missing coordinates are fetched only when needed by the visible map, with duplicate Place IDs sharing in-flight requests. Reuse locations already displayed during a redraw; no persistent Google location cache.
- Identical in-flight map draws share work; identical completed itineraries reuse the existing map. A map hidden during a request is fitted when shown again.
- Place Text Search is single-flight; an identical query with results still displayed is not sent again. Editing/resetting the query enables a new request.
- Route calculation is opt-in, single-flight, and limited to 20 distinct non-zero-length legs. Repeated legs in the same calculation share a request. Successful displayed legs are not requested again for the unchanged itinerary; retry only failed or unprocessed legs. Changing the itinerary clears the displayed route state.
- No Google-derived coordinates, search results or route geometry are persisted to Firestore or localStorage. These client optimizations reduce routine API calls, not malicious usage; Google Cloud key restrictions, quotas and billing monitoring remain necessary.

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
6. Verify that authorized login hides the login card; trip selection opens Map, with itinerary below it. Switch tabs and dates, filter places, reclassify a place, edit a stop and save. Verify More contains account, backup and map controls. Test on phone and tablet, including map redraw after tab switches.
7. Confirm an unapproved account cannot reveal the planner or read map config.

## Limitations
No offline edits persistence, bulk geocoding of legacy places, collaborative merge, or offline map cache. A trip payload is capped at 700 KB. The repository is public; the Firestore rules, not the frontend, protect shared data. Firebase Console and live authenticated behavior must be tested by project owners.
