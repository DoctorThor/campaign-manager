// Keeps the whole app on the device. Raise VERSION whenever any listed file changes.
const VERSION = 'cm-50';
const FILES = ['./', 'index.html', 'side.html', 'style.css', 'manifest.webmanifest', 'js/app.js', 'js/views.js', 'js/store.js', 'js/merge.js', 'js/md.js', 'js/dice.js', 'js/rec.js', 'js/sync.js', 'js/zip.js', 'js/rules.js', 'js/sample.js', 'js/ddb.js', 'js/brew.js', 'js/stat.js', 'js/paste.js', 'js/scribe.js', 'js/speak.js', 'js/fit.js', 'js/ask.js', 'js/cultures.js', 'js/faerun.js', 'js/rollup.js', 'js/mic.js', 'js/lines.js', 'js/mentions.js', 'js/gaps.js', 'js/combine.js', 'js/tree.js', 'js/tables.js', 'js/looks.js', 'js/foes.js', 'js/measure.js', 'js/web.js', 'js/plan.js', 'js/calendar.js', 'js/almanac.js', 'js/motion.js', 'js/glance.js', 'js/weather.js', 'js/host.js', 'js/duo.js', 'js/side-store.js', 'js/side-rec.js', 'js/side-sync.js', 'js/side-scribe.js', 'js/side-folder.js', 'js/side-rules.js', 'js/side-host.js', 'js/folder.js', 'js/public.js', 'js/publish.js', 'js/site.css', 'js/site.js',
  'data/monsters.json', 'data/spells.json', 'data/items.json', 'data/conditions.json', 'fonts/jost-latin-wght-normal.woff2', 'fonts/source-sans-3-latin-wght-normal.woff2', 'fonts/source-sans-3-latin-wght-italic.woff2', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('cm-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request.mode === 'navigate' && !/\/side\.html$/.test(new URL(e.request.url).pathname) ? 'index.html' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
