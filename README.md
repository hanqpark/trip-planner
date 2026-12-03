# Trip Planner

A mobile-friendly static itinerary editor for GitHub Pages.

## Deploy
Settings → Pages → Deploy from a branch → main → / (root).
No build step or API key required. Use HTTPS.

## Features
- Editable days and visit order, times, transport and notes
- Place library and visit checklist
- Leaflet/OpenStreetMap markers and straight-line visit order for places with coordinates
- Google Maps search and individual-leg directions
- Browser LocalStorage and JSON import/export (supports the earlier Tokyo planner's places/days format)

The repository contains no personal trip data. Backups may contain private information; do not commit them to a public repository.

## Firebase enrollment (v0.2)
The public Firebase web configuration is in auth.js. Google sign-in uses the modular CDN SDK; Analytics is not initialized. Enable Google as an authentication provider and add hanqpark.github.io to Authorized domains. Both intended users must sign in and obtain their UID. The itinerary editor is temporarily hidden and app.js is not loaded; existing LocalStorage data is retained. No Firestore reads or writes are implemented. Publish firestore.rules manually in Firebase Console to keep all client access denied until UID-based access rules are ready. A repository commit does not deploy Firebase rules.

Next: authorize both UIDs in Firestore rules, implement shared trip documents and conflict-safe synchronization, and explicitly migrate existing local trips. Never commit service account keys or personal trip data.

## Limitations
No cross-device sync, automatic geocoding or offline map caching. Mixed transport itineraries use individual Google Maps links. External map assets require internet access. Browser storage can be cleared.
