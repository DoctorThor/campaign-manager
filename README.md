# Campaign Manager

A Windows program for running and writing D&D campaigns. It works with no connection and records sessions on the computer. Download it from [Releases](https://github.com/DoctorThor/campaign-manager/releases/latest).

- **World**: Markdown pages with `[[links]]`, backlinks, a link graph, a timeline, templates per page type, and secrets hidden in player view
- **Party and encounters**: character sheets, dice, a monster and spell reference (SRD 5.2.1), difficulty, initiative and hit points
- **Sessions**: notes and audio recording with marked moments
- **Maps**: images with pins that open pages
- **Sync**: through a private GitHub repository. No campaign data is ever stored in this one

## How it is put together

The screens are plain HTML, CSS and JavaScript modules. `desktop/` wraps them in an Electron window with menus, a recording shortcut, encrypted token storage, daily backups and updates. `js/store.js` keeps everything in IndexedDB, `js/sync.js` talks to GitHub, `js/merge.js` combines edits made on two devices, `js/rec.js` records and plays audio, `js/views.js` draws screens and `js/app.js` handles actions. `sw.js` keeps the app available offline.

The same files also run as a web version on GitHub Pages, served from the root of `main`. **When you change any file, raise `VERSION` in `sw.js`**, or installed web copies will not pick the change up. New files also need adding to its list.

    npm install
    npm start             # run the desktop program
    npm test              # logic
    npm run test:desktop  # drives the desktop program
    npm run test:web      # drives the web version

## Characters from D&D Beyond

In the Windows app, Party > Add from D&D Beyond takes links to characters whose privacy is set to Public. Each time the app opens with a connection it reads them again; without one, the last copy stays. It only reads. D&D Beyond has no documented public API, so this uses the address its own character sheet uses and may stop working if they change it. `js/ddb.js` turns that data into a sheet.

## Releasing

Raise `version` in `package.json`, commit, then publish a GitHub release (or push a tag) with the matching name, such as `v1.0.1`. GitHub Actions tests it on Windows, builds the installer and adds it to the release about five minutes later. Installed copies update themselves.
