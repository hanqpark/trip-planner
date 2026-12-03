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

## Future Firebase
The storage adapter in app.js currently uses LocalStorage. Add authentication, per-trip access rules, remote persistence and conflict handling before enabling collaborative editing. No Firebase credentials or backend are configured.

## Limitations
No cross-device sync, automatic geocoding or offline map caching. Mixed transport itineraries use individual Google Maps links. External map assets require internet access. Browser storage can be cleared.
