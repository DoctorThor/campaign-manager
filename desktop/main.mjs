// The desktop program: its own window, menus, shortcuts and update check around the same app files.
import { app, BrowserWindow, Menu, dialog, globalShortcut, ipcMain, nativeTheme, net, powerSaveBlocker, protocol, safeStorage, screen, session, shell } from 'electron';
import updater from 'electron-updater'; import fs from 'node:fs/promises'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { scribe } from './scribe.mjs'; import { shelf } from './shelf.mjs'; import { post, deliver } from './post.mjs'; import os from 'node:os';
const ROOT = path.resolve(import.meta.dirname, '..'), HOME = 'app://campaign/', data = f => path.join(app.getPath('userData'), f), TEST = !app.isPackaged && process.env.CM_TEST;
if (TEST) app.setPath('userData', TEST);
let win, recording = false, quitting = false, renew = false, ready = '', awake = null, dozing = null;

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.setAppUserModelId('io.github.doctorthor.campaignmanager');

const readJson = f => fs.readFile(data(f), 'utf8').then(JSON.parse).catch(() => null), send = (c, ...a) => win?.webContents.send('command', c, ...a);
const mine = e => { if (e.senderFrame?.origin !== 'app://campaign') throw new Error('refused'); };
const handle = (name, f) => ipcMain.handle(name, (e, ...a) => { mine(e); return f(...a); });
const outside = u => { if (/^https:\/\//.test(u)) shell.openExternal(u); };

let tint; const overlay = () => ({ color: tint || (nativeTheme.shouldUseDarkColors ? '#07151c' : '#0e6a94'), symbolColor: '#ffffff', height: 43 }); // matches --frame in style.css
const paint = () => { if (process.platform === 'win32') win?.setTitleBarOverlay(overlay()); };
nativeTheme.on('updated', () => { tint = null; paint(); }); // the page then sends its own
async function open() {
  const w = await readJson('window.json') || {};
  win = new BrowserWindow({ width: w.width || 1320, height: w.height || 860, x: w.x, y: w.y, minWidth: 720, minHeight: 520, show: false, title: 'Campaign Manager', backgroundColor: '#0b2029', icon: path.join(ROOT, 'icons/icon-512.png'),
    titleBarStyle: 'hidden', titleBarOverlay: overlay(),
    webPreferences: { additionalArguments: ['--app-version=' + app.getVersion()], preload: path.join(import.meta.dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: true } });
  if (w.max) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { outside(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(HOME)) { e.preventDefault(); outside(url); } });
  win.webContents.on('context-menu', (_, p) => {
    const t = p.dictionarySuggestions.slice(0, 5).map(s => ({ label: s, click: () => win.webContents.replaceMisspelling(s) }));
    if (p.misspelledWord) t.push({ label: 'Add to dictionary', click: () => win.webContents.session.addWordToSpellCheckerDictionary(p.misspelledWord) }, { type: 'separator' });
    if (p.isEditable) t.push({ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }); else if (p.selectionText) t.push({ role: 'copy' });
    if (t.length) Menu.buildFromTemplate(t).popup();
  });
  win.on('close', async e => {
    if (quitting) return; e.preventDefault();
    if (recording) { const { response } = await dialog.showMessageBox(win, { type: 'question', message: 'A session is still being recorded.', detail: 'Stop and save the recording, then close?', buttons: ['Stop, save and close', 'Keep recording'], defaultId: 1, cancelId: 1 }); if (response) return; }
    const b = win.getNormalBounds(); await fs.writeFile(data('window.json'), JSON.stringify({ ...b, max: win.isMaximized() })).catch(() => {});
    players?.destroy(); quitting = true; send('closing'); if (!recording) win.hide(); setTimeout(() => win?.destroy(), recording ? 22000 : 12000); // the app saves and syncs out of sight, then answers "closed"
  });
  win.on('closed', () => { win = null; players?.destroy(); if (renew) updater.autoUpdater.quitAndInstall(); else app.quit(); });
  win.loadURL(HOME + 'index.html');
}

let players = null, lit = null; // the player screen: a window without the bridge in preload.cjs, on the second display when there is one
handle('screen', op => {
  if (op === 'close') return players?.destroy(); if (op !== 'open') throw new Error('refused'); if (players) { if (players.isMinimized()) players.restore(); return players.moveTop(); }
  const own = screen.getDisplayMatching(win.getBounds()).id, tv = screen.getAllDisplays().find(d => d.id !== own), w = players = new BrowserWindow({ ...(tv ? tv.bounds : { width: 1120, height: 660 }), fullscreen: !!tv, title: 'Player screen', backgroundColor: '#000000', icon: path.join(ROOT, 'icons/icon-512.png'), webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false } });
  w.removeMenu(); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', e => e.preventDefault());
  w.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && (k.key === 'F11' || (k.key === 'Escape' && w.isFullScreen()))) { e.preventDefault(); w.setFullScreen(k.key === 'F11' && !w.isFullScreen()); } });
  w.on('closed', () => { players = null; if (lit !== null) powerSaveBlocker.stop(lit); lit = null; send('screen'); }); lit = powerSaveBlocker.start('prevent-display-sleep'); w.loadURL(HOME + 'js/screen.html'); win.focus();
});
handle('closed', () => win?.destroy());
handle('recording', on => {
  recording = !!on; if (on && awake === null) awake = powerSaveBlocker.start('prevent-app-suspension'); if (!on && awake !== null) { powerSaveBlocker.stop(awake); awake = null; }
  globalShortcut.unregisterAll(); const ok = on ? globalShortcut.register('CommandOrControl+Shift+M', () => send('mark')) : true; // works while another program is in front
  win?.setProgressBar(on ? 1 : -1, { mode: on ? 'error' : 'none' }); return ok;
});
handle('secret-set', async v => { if (v === null) return fs.rm(data('token.bin'), { force: true }); if (!safeStorage.isEncryptionAvailable()) throw new Error('This computer cannot store the token safely.'); await fs.writeFile(data('token.bin'), safeStorage.encryptString(String(v))); });
handle('secret-get', () => fs.readFile(data('token.bin')).then(b => safeStorage.decryptString(b)).catch(() => null));
const backups = () => path.join(TEST || app.getPath('documents'), 'Campaign Manager', 'Backups');
const tidy = async dir => { for (const f of (await fs.readdir(dir)).filter(f => /^Campaign backup \d{4}-\d\d-\d\d\.zip$/.test(f)).sort().slice(0, -14)) await fs.rm(path.join(dir, f)); };
handle('backup', async (bytes, also) => { // one a day, the last 14 kept
  const d = new Date(), name = `Campaign backup ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.zip`, dir = backups(); await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name + '.part'), Buffer.from(bytes)); await fs.rename(path.join(dir, name + '.part'), path.join(dir, name)); await tidy(dir);
  const { dir: own, ok } = also ? await box().state() : {}; if (ok) try { const to = path.join(own, 'Backups'); await fs.mkdir(to, { recursive: true }); await fs.copyFile(path.join(dir, name), path.join(to, name)); await tidy(to); } catch { /* the one in Documents is there */ }
  return path.join(dir, name);
});
handle('ddb', async id => { // one shared D&D Beyond character; reads only, and sends nothing about you
  if (!/^\d{1,12}$/.test(id)) throw new Error('refused');
  try {
    const r = await net.fetch((TEST && process.env.CM_DDB || 'https://character-service.dndbeyond.com/character/v5/character/') + id, { credentials: 'omit', headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
    const j = await r.json().catch(() => null); if (r.ok && j?.data?.classes && String(j.data.id) === id) return { data: j.data };
    return { why: r.status === 403 || r.status === 401 ? 'private' : r.status === 404 ? 'missing' : r.status === 429 ? 'busy' : 'changed' };
  } catch { return { why: 'offline' }; }
});
let ear; const busy = new Set(), ears = () => ear ??= scribe({ dir: data('models'), url: TEST && process.env.CM_MODEL || undefined, tell: p => send('scribe', p) });
handle('scribe', async (op, arg) => { // transcription; the computer stays awake until it is done
  if (!['status', 'get', 'stop', 'hear', 'say', 'close', 'remove'].includes(op)) throw new Error('refused');
  if (op === 'get' || op === 'hear') busy.add(op); if (op === 'close') busy.delete('hear'); if (busy.size && dozing === null) dozing = powerSaveBlocker.start('prevent-app-suspension');
  try { return await ears()[op](arg); } finally { if (op === 'get') busy.delete('get'); if (!busy.size && dozing !== null) { powerSaveBlocker.stop(dozing); dozing = null; } }
});
let boxed, asks = new Map(), asked = 0; const box = () => boxed ??= shelf(data('folder.json'), f => TEST ? fs.rm(f) : shell.trashItem(f));
const mail = post((id, bytes) => new Promise(ok => { const n = ++asked, t = setTimeout(() => done(null), 90e3), done = a => { clearTimeout(t); asks.delete(n); ok(a); }; if (!win) return done(null); asks.set(n, done); send('post', { n, id, bytes }); })); // the screens hold the key, so they open what arrives
handle('answer', (n, a) => { asks.get(n)?.(a); });
handle('shelf', async (op, arg) => { // the folder that keeps recordings. Only the person can choose it, in the system's own dialog
  if (op === 'state') return { ...await box().state(), name: os.hostname() }; if (op === 'put') return box().put(arg); if (op === 'drop') return box().drop(arg);
  if (op === 'choose') { const { filePaths: [d] } = await dialog.showOpenDialog(win, { title: 'Folder for recordings', defaultPath: await box().dir() || app.getPath('documents'), buttonLabel: 'Keep recordings here', properties: ['openDirectory', 'createDirectory', 'promptToCreate'] }); if (d) { await fs.mkdir(d, { recursive: true }); await box().use(d); } return !!d; }
  if (op === 'open') return shell.openPath(await box().dir()); if (op === 'listen') return mail.open(); if (op === 'deaf') return mail.close(); if (op === 'deliver') return deliver(arg.to, arg.id, arg.bytes); throw new Error('refused');
});
handle('show-backups', async () => { await fs.mkdir(backups(), { recursive: true }); return shell.openPath(backups()); });
handle('update', () => { if (!recording && ready) { renew = true; win.close(); } }); // closes the usual way first, so the last changes are saved and synced
const look = async () => { // new versions come from the repository's latest release. One that is downloaded installs when the app closes
  if (!app.isPackaged) return {}; try { const r = await updater.autoUpdater.checkForUpdates(); return ready ? { ready } : r?.isUpdateAvailable ? { getting: r.updateInfo.version } : {}; } catch { return { why: 'offline' }; }
};
handle('look', look);
handle('tint', c => { if (/^#[0-9a-f]{6}$/.test(c) && c !== tint) { tint = c; paint(); } }); // the open campaign's color, behind the window buttons

function menu() {
  const go = (label, x, accelerator) => ({ label, accelerator, click: () => send('go', x) }), act = (label, x, accelerator) => ({ label, accelerator, click: () => send('act', x) });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [act('New page', 'newMenu', 'Ctrl+N'), act('Start a session', 'newSess', 'Ctrl+Shift+N'), { type: 'separator' }, act('Save a backup…', 'backup'), act('Open a backup…', 'restore'), act('Import Markdown notes…', 'importMd'), { type: 'separator' }, go('Sync, backup and campaigns', 'options', 'Ctrl+,'), { type: 'separator' }, { role: 'quit', label: 'Exit' }] },
    { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }, { type: 'separator' }, act('Voice typing', 'talk', 'Ctrl+Shift+D'), act('Search everything', 'search', 'Ctrl+K')] },
    { label: 'Go', submenu: [act('Back', 'back', 'Alt+Left'), act('Forward', 'forward', 'Alt+Right'), { type: 'separator' }, ...['home', 'world', 'sessions', 'pcs', 'encs', 'maps', 'rules', 'calendar'].map((x, i) => go(['Home', 'World', 'Sessions', 'Party', 'Encounters', 'Maps', 'Rules', 'Calendar'][i], x, 'Ctrl+' + (i + 1)))] },
    { label: 'Table', submenu: [act('Dice', 'diceBox', 'Ctrl+D'), act('Player view', 'playerView', 'Ctrl+P'), act('Player screen', 'castBox', 'Ctrl+Shift+P'), act('Mark this moment', 'mark', 'Ctrl+M')] },
    { label: 'View', submenu: [{ role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomIn', accelerator: 'Ctrl+=', visible: false }, { role: 'zoomOut' }, { type: 'separator' }, { label: 'Theme', submenu: [['dark', 'Dark'], ['light', 'Light'], ['system', 'Same as Windows']].map(([k, label]) => ({ label, type: 'radio', checked: nativeTheme.themeSource === k, click: () => { nativeTheme.themeSource = k; fs.writeFile(data('theme.json'), JSON.stringify(k)).catch(() => {}); } })) }, { type: 'separator' }, { role: 'togglefullscreen' }] }
  ]));
}
handle('menu', (x, y) => Menu.getApplicationMenu()?.popup({ window: win, x: Math.round(x), y: Math.round(y) }));

app.whenReady().then(async () => {
  const t = await readJson('theme.json'); nativeTheme.themeSource = ['dark', 'light', 'system'].includes(t) ? t : 'dark';
  protocol.handle('app', async r => {
    const rec = new URL(r.url).pathname.match(/^\/rec\/([a-z0-9]{4,40})$/); if (rec) { const f = await box().file(rec[1]); return f ? net.fetch(pathToFileURL(f).href) : new Response('Not found', { status: 404 }); }
    const u = new URL(r.url), f = path.normalize(path.join(ROOT, decodeURIComponent(u.pathname))); if (u.host !== 'campaign' || !/^(index\.html|style\.css|manifest\.webmanifest|(js|data|fonts|icons)[\\/][\w.-]+)$/.test(path.relative(ROOT, f))) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(f).href);
  });
  const ok = (wc, p, o) => p === 'media' && (wc ? wc.getURL().startsWith(HOME) : o === 'app://campaign/');
  session.defaultSession.setPermissionRequestHandler((wc, p, cb, d) => cb((ok(wc, p) && !(d.mediaTypes || []).includes('video')) || p === 'clipboard-sanitized-write' || (p === 'fullscreen' && !!players && wc === players.webContents)));
  session.defaultSession.setPermissionCheckHandler((wc, p, o) => ok(wc, p, o));
  menu(); open();
  if (app.isPackaged) { const a = updater.autoUpdater; a.on('update-downloaded', i => { ready = i.version; send('update', ready); }); a.on('error', () => {}); setTimeout(look, 8000); setInterval(look, 4 * 3600e3); }
});
app.on('window-all-closed', () => app.quit());
