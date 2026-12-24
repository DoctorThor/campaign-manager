# Campaign Manager

An installable app for running and writing D&D campaigns. It works with no connection and records sessions on the device.

- **World**: Markdown pages with `[[links]]`, backlinks, a link graph, a timeline, templates per page type, and secrets hidden in player view
- **Party and encounters**: character sheets, dice, a monster and spell reference (SRD 5.2.1), difficulty, initiative and hit points
- **Sessions**: notes and audio recording with marked moments
- **Maps**: images with pins that open pages
- **Sync**: through a private GitHub repository. No campaign data is ever stored in this one

## How it is put together

Plain HTML, CSS and JavaScript modules with no build step. `js/store.js` keeps everything in IndexedDB, `js/sync.js` talks to GitHub, `js/merge.js` combines edits made on two devices, `js/rec.js` records and plays audio, `js/views.js` draws screens and `js/app.js` handles actions. `sw.js` keeps the app available offline.

**When you change any file, raise `VERSION` in `sw.js`**, or installed copies will not pick the change up. New files also need adding to its list.

    npm test
    PLAYWRIGHT=/path/to/playwright node test/e2e.mjs

It is served by GitHub Pages from the root of `main`.
