# Campaign Manager

A Windows program and an Android app for running and writing D&D campaigns. They work with no connection, record sessions on the device and sync with each other. Download them from [Releases](https://github.com/DoctorThor/campaign-manager/releases/latest).

- **World**: Markdown pages with `[[links]]`, a tab on each page listing where it is mentioned, a side bar of facts with lists filled in from other pages (who lives in a place, what lies in it, who belongs to a faction), a link graph, a timeline, templates per page type, new pages made by hand or by answering questions, secrets hidden in player view, colored boxes written the way Obsidian writes them, and a formatting guide in the editor. Names typed without a link can be found and linked, on one page or on all of them
- **Rolled details**: a name and facts for any kind of page, in the style of a culture, or of two blended together. There are 58: 20 from our world, 27 peoples of Faerûn and 11 from other worlds. It fills in how a place is governed and by whom, its peoples, faith and trade, or what a character wants. Roll a whole new page, the empty facts of one you have, or a single answer. Facts point to your own pages where they can
- **Calendar**: the world's own months, weekdays, festivals, leap years, seasons and moons, starting from a simple year, one like our own or the Calendar of Harptos. Events and sessions show on their days, and the campaign has a today
- **Plans**: what a villain, a faction or anyone else does while the party is elsewhere, written as steps that take a number of days. They happen by themselves as the calendar moves on, and the app says what happened and what the party may notice. A plan can be set back or stopped. Players never see them
- **Weather**: a place with a climate shows today's weather and temperatures, worked out from its climate, the season and the calendar's current day, with the rules for extreme cold, heat, wind and rain. Places inside another one follow it
- **Party and encounters**: character sheets, dice, a monster and spell reference (SRD 5.2.1), your own monsters, spells, magic items and conditions beside the built-in ones, all of them imported from [pasted text, notes and photos of book pages](STATBLOCKS.md) out of books, websites or Obsidian, each with the source it is from to filter by, difficulty, initiative, hit points and temporary hit points. Monsters with the Minion role act as a band on one initiative, attack together with one roll, fall to any hit, and pass the damage left over to the next one
- **Balance**: a fight is also checked by the encounter advice of *Flee, Mortals!*, by CR and by the mix of roles its monsters have
- **Cards in notes**: `![[name]]` alone on a line shows a fight that can be run right there, or a monster, spell, magic item or condition. Players never see these
- **Random tables**: your own lists of names, loot, rumors or encounters, rolled with one tap from World, from the dice or inside notes (`![[name]]`). Tables and lists pasted from books keep their numbers, dice in a result are rolled, a result can draw from another table, and one table can be rolled up to 20 times at once. Results go into text or a session's live notes. Players never see tables
- **Sessions**: a recap, opening scene, prep, and secrets and clues for before; live notes for during; a summary and loose ends for after, with open loose ends carried into later sessions. Also audio recording with marked moments, and transcripts made on the computer itself. Lines that are not about the game can be deleted, and a transcript can be shared with players, whole or with lines held back
- **Voice typing** (Windows): speak, and the words are typed where the cursor is, with punctuation, offline. Misheard names are offered for correction, and "new line", "new paragraph", "new bullet" and "scratch that" work as instructions
- **Android widgets**: the latest session on the home screen, with buttons to record it, to add to its notes and to add to the world. A second one shows the campaign's calendar month by month, and adds events to it
- **Maps**: images with pins that open pages, a scale, and tools that measure a straight line or a path. A pinned page lists how far it is from the other places on the same map. Ctrl + mouse wheel or two fingers zoom, further the larger the picture is, and dragging with the middle button moves the map. Large pictures keep their detail up to 12,000 pixels across
- **Images**: a gallery inside World for pictures that are not maps, each with a description and the pages it is shown on, next to the main pictures of pages
- **History and trash**: every page, session, character, encounter, image and map keeps its earlier versions for 60 days, and deleted items wait in a trash for as long. Opening a backup shows what it would change, and can put everything back as it was. When two devices change the same text, different lines of it are combined, and a real clash keeps the other version on the page to switch to
- **Two pages side by side**: on an unfolded phone, a tablet or a computer, a list beside a page, or a fight beside a stat block. Either side can be pinned. It then stays put, and what is tapped on it opens on the other side. Folding the phone shows one side at a time and keeps the place and anything being typed
- **Combining campaigns**: everything in one campaign moves into another. Pages, characters and maps that are in both become one, or stay separate, as chosen from a list, and it can be undone
- **Sync**: through a private GitHub repository. No campaign data is ever stored in this one
- **Recordings**: kept on GitHub with everything else, or in a folder on one Windows computer, which phones and tablets can send theirs to over Wi-Fi

## How it is put together

The screens are plain HTML, CSS and JavaScript modules. `desktop/` wraps them in an Electron window with menus, a recording shortcut, encrypted token storage, daily backups and updates. `js/store.js` keeps everything in IndexedDB, with earlier versions of each document (on that device only) and a sweep that removes pictures and recordings nothing uses any more, `js/sync.js` talks to GitHub, `js/merge.js` combines edits made on two devices, `js/rec.js` records and plays audio, `js/scribe.js` keeps transcripts, `js/speak.js` does voice typing, `js/lines.js` knows which of their lines are deleted or hidden from players, `js/plan.js` handles the written parts of a session, `js/calendar.js` does the sums of a campaign's calendar (kept on the campaign as `cal`; events are World pages dated by their Year and Date fields; `season()` and `phase()` answer for any day), `js/glance.js` works out the months the calendar widget shows, `js/weather.js` makes the weather of a place from its climate and a day (the same answer on every device, so only extra rolls are kept, as `wx` on the place), `js/measure.js` works out distances on maps, `js/mentions.js` finds page names in them, `js/gaps.js` finds names in notes that are not links yet, `js/web.js` lays out the link map, `js/combine.js` puts one campaign into another and takes them apart again (a combined campaign leaves a deletion marker with `into`, so that late changes from other devices follow it), `js/tables.js` reads and rolls random tables (kind `table`, one result on each line of `rows`), `js/foes.js` knows the rules for minions and roles (who is a minion is asked of the monster each time, so older fights know it too), `js/looks.js` lists the color schemes a campaign can have (their colors are in `style.css`), `js/brew.js` turns homebrew into the same shape as the built-in rules, `js/stat.js` reads and writes stat blocks as text (STATBLOCKS.md), `js/paste.js` does so for spells, magic items, conditions and tables, and sorts out a text that holds several kinds, `js/views.js` draws screens and `js/app.js` handles actions. `sw.js` keeps the app available offline.

`android/` wraps the same screens in an Android app. `js/host.js` tells the screens what they are running in.

The same files also run as a web version on GitHub Pages, served from the root of `main`. **When you change any file, raise `VERSION` in `sw.js`**, or installed web copies will not pick the change up. New files also need adding to its list.

    npm install
    npm start             # run the desktop program
    npm test              # logic
    npm run test:desktop  # drives the desktop program
    npm run test:web      # drives the web version
    npm run test:site     # publishes the players' website and opens it
    npm run test:android  # drives the test build of the Android app on a running emulator

## Sync, backups and space

`js/merge.js` combines what two devices did since they last agreed. Texts are combined line by line (`lines`). Where the same lines changed twice, the newer text stays and the other is kept on the document as a clash with the path to its place (`conflicts`, found again by `spot`), so "Use this version" can put it back wherever it sits, also inside side bar facts and list items.

A deleted document leaves a marker so that other devices delete it too. After 90 days the marker's file is removed from the data repository and its id is added to `data/gone.json`, which tells a device that was away that long that its copy was deleted, not new. A copy changed since then still wins and comes back. Typing is sent a minute after the last change, and at once when the app is closed or "Sync now" is pressed.

The automatic backup is two files: the notes every day (14 kept), and "Campaign pictures.zip", which is only written again when a picture was added or removed. Opening a notes backup on the same computer finds the pictures by itself; elsewhere, choose both files together. Recordings are only in "Export a backup". `js/zip.js` writes the zip64 form when a backup passes 4 GB or 65,535 files.

A recording that cannot be sent (more than 70 MB for GitHub, 290 MB for the folder over Wi-Fi, or sync not connected) is marked "Only on this device" on its session and listed in Options, and Options > Storage on this device can free the recordings that are safely on GitHub or in the folder. They download again when played.

## Android

`MainActivity.java` shows the screens in a WebView from files packed in the app, so nothing is loaded from the internet. `RecService.java` records: it is a foreground service, so it carries on with the screen off or the app swiped away, and its notification can mark a moment, pause and stop. `Ogg.java` writes Opus sound a second at a time, so a flat battery loses seconds. `Tape.java` holds finished parts until `js/rec.js` takes them in. `Widget.java` is the home screen widget. It shows the newest session, or the one being recorded, as `js/app.js` last described it, and its buttons record, add a note to that session's live notes or to a page of the world, mark a moment, pause and stop. There are no libraries. Android 10 is the oldest supported.

GitHub Actions builds it and tests it on an emulator (`.github/workflows/android.yml`). To build it yourself, run `gradle assembleDebug` in `android/` with the Android SDK installed. Released copies are signed with a key held in the repository's Actions secrets (`ANDROID_KEYSTORE`, a keystore file in base64). An update installs only over a copy signed with the same key.

## Transcription

`desktop/scribe.mjs` downloads the speech model once (NVIDIA Parakeet TDT 0.6B v2, English, pinned with checksums in `desktop/model.mjs`) and `desktop/scribe-worker.mjs` runs it in a separate process through sherpa-onnx. Audio never leaves the computer. To include it in `npm run test:desktop`, set `MODEL_DIR` to a folder holding the files that `desktop/model.mjs` lists. `test/speech.wav` is a LibriSpeech clip (CC BY 4.0) and `desktop/vad.onnx` is Silero VAD v5 (MIT).

Voice typing uses the same model. `js/mic.js` hands over the microphone's sound, the worker's `say` cuts it at pauses, and `js/speak.js` types the result. Because people pause in the middle of sentences, each stretch is also read again together with the ones just before it, and that reading replaces the earlier one if the cursor has not moved. `desktop/orders.mjs` lists the spoken instructions and `js/fit.js` handles spaces and capitals. Transcription waits while someone is dictating. `test/voice.mjs` scripts what is heard. With `MODEL_DIR` and `VOICE` (a 16 kHz recording) it dictates for real.

## Recordings in a folder

Sync, backup and campaigns > Where recordings are kept switches between GitHub and a folder on a Windows computer. The choice is a synced document (kind `conf`), so every device follows it. Notes, maps, pictures and transcripts sync through GitHub either way. Before the computer takes in a recording over Wi-Fi, the sender proves it has the key with a short sealed greeting (`x-hello`, checked by `greet` in `js/folder.js`); without it nothing is read. Both sides need version 1.42.0 or newer.

`js/folder.js` decides what goes where. A recording is always made inside the app first, and leaves it only after the file in the folder has been read back and matches, so an unplugged drive loses nothing. Recordings already on GitHub are copied down and not removed there. `desktop/shelf.mjs` reads and writes the files, which are named after the session and end with the recording's id in brackets. They can be moved to other subfolders, as long as the id stays. The app deletes one only through Delete recording, and then to the Recycle Bin.

When it is turned on, `desktop/post.mjs` listens on the home network (port 47615) while the app is open. Its addresses and a random key reach the other devices through the private data repository. Every recording and every answer is sealed with that key (AES-128-GCM). Only recordings of a session the computer already knows are accepted, and nothing can be read back out. The sending device keeps its own copy. The web version cannot send.

## Two pages side by side

Each side is the app's own screens in a frame (`side.html`), so a side lays itself out by its own width and has its own dialogs. The window around them keeps the sections, the top bar, recording, sync and the history that Back walks through (`js/duo.js`). Parts that hold something exist once: in a frame, the import map in `side.html` swaps `store.js`, `rec.js`, `sync.js`, `scribe.js`, `folder.js`, `rules.js` and `host.js` for `js/side-*.js`, which pass on the window's own. After adding an export to one of those, add it to its `side-` file too (`test/duo.mjs` checks). After changing the import map, renew its hash in the line above it. The gap between the sides is in the middle of the screen up to 959 pixels wide, where a phone folds.

## Folders in World

A campaign keeps its folders in one list (`folders` on the campaign) and each page names its own (`folder`). `js/tree.js` turns the list into a tree that stays whole whatever two devices did to it: a page whose folder is gone is in none, and a folder that would lie inside itself stands at the top. Moving a page is not an edit, so its date stays. Deleting a folder moves what is in it up a level. Folders are for the GM only: player view and the players' website never show them. The Markdown files in a backup are sorted the same way.

## Plans

A plan is kept on its World page (`plan`, explained at the top of `js/motion.js`): the date it began, and steps with the days each one takes. What has happened is never stored, because it follows from the calendar's today. So going back a day undoes a step, and two devices agree without syncing anything more. Setting a plan back adds days to the step it is on. Moving today forward (`calToday` in `js/app.js`) lists the steps that fell in between.

## Rolled details

`js/cultures.js`, and `js/faerun.js` for the peoples of Faerûn, hold the cultures as short lists, explained at the top: names, halves of place names, governments with the title of whoever is in charge, faiths, goods, offices, factions, symbols and made-up gods. To add one, copy an entry. `js/rollup.js` makes the facts from them in an order that lets one follow from another (a village gets a headman and not an emperor), and `AFTER` says what is rolled again with what. Two cultures become one in `blend`, which takes as much from either. A page remembers its culture (`culture`, “A + B” for a blend), and pages placed in it start from the same one. Hidden pages are never picked for a fact.

## The players' website

World > Player website publishes the pages marked with "Share with players" as a small website in a public GitHub repository of its own, served by GitHub Pages. `js/public.js` builds it, starting from nothing and adding only shared pages, allowed fields and text outside GM only blocks. `js/publish.js` sends it, as one commit with no history, and refuses a repository that holds anything else. `js/site.css` and `js/site.js` are the website's own style and script. It also gets `js/measure.js`, for measuring on maps that have a scale. Zoom, measuring and the full-screen map are made for fingers first, since most players read it on phones and tablets. The calendar is shared as a whole from the Calendar screen (`site.cal` on the campaign): months, festivals, seasons, moons and today, on a page of its own drawn by `js/almanac.js`, which the app's calendar uses too. An event is on it only if its own page is shared and players can see its date. A place's climate and weather are never published, and player view leaves them out. The share box and the last look before publishing name the pages that players will read about but do not have. Those can be looked at and shared from there, and nothing leaves the device until Publish. A session's transcript can be shared too: its title, number, date and open lines, never its notes, marked moments or audio. A part transcribed after sharing waits for another yes. Distances are written into the pages when they are built, and only between shared places on shared maps. These files sit directly in `js/` because the installed apps only serve files one folder deep. Anyone with the link can read it. `npm run test:site` publishes to a stand-in GitHub and opens the result.

## Characters from D&D Beyond

In the Windows and Android apps, Party > Add from D&D Beyond takes links to characters whose privacy is set to Public. Each time the app opens with a connection it reads them again; without one, the last copy stays. It only reads. D&D Beyond has no documented public API, so this uses the address its own character sheet uses and may stop working if they change it. `js/ddb.js` turns that data into a sheet.

## Releasing

Raise `version` in `package.json` (and `package-lock.json`), merge to `main`, then move the `desktop` branch to the same commit. GitHub Actions tests it on Windows and Android and publishes a release named after the version, with the installer and the APK. Nothing has to be published by hand, and a version that is already out is refused.

Installed copies look at the newest release when they open and every few hours. The Windows program downloads a new version in the background and installs it when it is closed. The Android app downloads it too, and installs it once it has been left for a minute (`Update.java`). Android asks once for permission to let the app install updates. Android 11 and older ask every time. Nothing installs during a recording. `test/update.mjs` and the last step of `test/android.mjs` try real updates to a made-up version 99.
