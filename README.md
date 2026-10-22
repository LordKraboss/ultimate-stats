# Ultimate Stats

Offline web app to track ultimate frisbee matches on a phone or computer.
All data stays on the device (IndexedDB). Export CSV stats and JSON backups from the app.

## Develop

    npm install
    npm run dev      # local dev server
    npm test         # engine and stats tests
    npm run build    # production build in dist/

## Structure

- `src/engine.ts`: match events and the replay that computes score, phase and points
- `src/stats.ts`: player and team stats computed from events
- `src/db.ts`: local storage (Dexie / IndexedDB), backup export and import
- `src/screens/`: Home, Players, Tournament form and page, Live match, Stats
- `src/locales/en.json`: all UI text; add another file in `src/i18n.ts` for a new language

## Install on a phone

Host `dist/` on any static host (for example GitHub Pages), open the link once,
then "Add to Home Screen". After that the app works without network.

## Sharing matches

On the Stats screen, pick matches or tournaments and tap "Selected matches (JSON)".
The file holds those matches, their tournament and the players involved.
"Import data" on the home screen merges such a file (or a full backup) into the local data:
players and tournaments are matched by id, then by name, and nothing local is erased.
A match imported again replaces the previous copy of that match.
