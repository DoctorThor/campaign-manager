// Puts the players' website in its own public GitHub repository, which GitHub Pages serves. Each publish is a single
// commit with no history, so a page taken back does not stay readable in older versions of the branch.
import * as S from './store.js';
import * as Sync from './sync.js';
import { address, build, isShared, MARK, notice, titleOf } from './public.js';

const J = b => ({ method: 'POST', body: JSON.stringify(b) }), wait = ms => new Promise(r => setTimeout(r, ms));
export const EXTRA = [['site.css', 'js/site.css'], ['site.js', 'js/site.js'], ['measure.js', 'js/measure.js'], ['calendar.js', 'js/calendar.js'], ['almanac.js', 'js/almanac.js'], ['icon.svg', 'icons/icon.svg'], ['fonts/jost.woff2', 'fonts/jost-latin-wght-normal.woff2'], ['fonts/source-sans.woff2', 'fonts/source-sans-3-latin-wght-normal.woff2'], ['fonts/source-sans-italic.woff2', 'fonts/source-sans-3-latin-wght-italic.woff2']];
// The website's own files come out of the app. In the installed apps that can fail, and then nothing may be sent
export async function own(from) { const r = await fetch(from); if (!r.ok) throw new Error(`A part of the website is missing from this app (${from}), so nothing was published.`); return r.blob(); }
export const cleanRepo = s => s.trim().replace(/^https:\/\/github\.com\//i, '').replace(/(\.git)?\/*$/, '');
const words = e => new Error(e.status === 0 ? 'You need to be online to publish.' : e.status === 401 ? 'GitHub no longer accepts the token. Connect sync again with a new one.' : e.status === 403 ? 'GitHub refused. Check that your token includes the website repository with Contents set to Read and write.' : e.status === 404 ? 'That repository was not found, or your token cannot open it. Check the name, and that the token includes it.' : e.status ? 'GitHub answered: ' + e.message : e.message);
const call = async (repo, p, o) => { try { return await Sync.gh(repo, p, o); } catch (e) { throw Object.assign(words(e), { status: e.status }); } };

// The website may only ever replace a repository that is empty or already holds this campaign's website
export async function look(repo, campId) {
  if (!Sync.config()) throw new Error('Connect sync first, under Sync, backup and campaigns. The website uses the same GitHub token.');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('Write it as yourname/repository.');
  if (repo.toLowerCase() === Sync.config().repo.toLowerCase()) throw new Error('That is your private campaign data. The website needs a repository of its own.');
  const r = await call(repo, ''), at = { repo, branch: r.default_branch, on: !!r.has_pages, open: !r.private, head: null, tree: new Map() }; let ref = null;
  try { ref = await Sync.gh(repo, `/git/ref/heads/${r.default_branch}`); } catch (e) { if (e.status !== 409 && e.status !== 404) throw words(e); return at; }
  at.head = ref.object.sha; const c = await call(repo, `/git/commits/${at.head}`), t = await call(repo, `/git/trees/${c.tree.sha}?recursive=1`);
  if (t.truncated) throw new Error('That repository is too large to read.');
  at.tree = new Map(t.tree.filter(f => f.type === 'blob').map(f => [f.path, f.sha])); const m = at.tree.get(MARK);
  if (m) { const owner = (await (await call(repo, `/git/blobs/${m}`, { raw: true })).text()).trim(); if (owner !== campId) throw new Error('That repository already holds the website of another campaign. Use a different one.'); }
  else if ([...at.tree.keys()].some(p => !/^(readme(\.\w+)?|license(\.\w+)?|\.gitignore)$/i.test(p))) throw new Error('That repository already has other files in it, and publishing would replace them. Use an empty one.');
  return at;
}

// Works out exactly what would change, without sending anything
export async function prepare(campId) {
  await Sync.run(); await Sync.run(); if (Sync.sync.state !== 'ok') throw new Error(Sync.sync.state === 'offline' ? 'You need to be online to publish.' : 'Your devices need to be in step before publishing. ' + (Sync.sync.msg || 'Try again in a moment.'));
  return review(campId, await look(S.docs.get(campId).site.repo, campId));
}
export async function review(campId, at) { // `at` is what look() found on GitHub, so this can run again when more pages are shared
  const camp = S.docs.get(campId), docs = [...S.docs.values()].filter(d => d.camp === campId), b = build(docs, camp), missing = [];
  for (const [id, m] of b.media) if (!at.tree.has(`media/${id}.webp`)) { if (!await S.idbGet('blobs', id)) await Sync.fetchMedia(m.ref).catch(() => {}); if (!await S.idbGet('blobs', id)) missing.push(m.page); }
  const was = new Set([...at.tree.keys()].filter(p => p.startsWith('p/')).map(p => p.slice(2, -5))), now = new Set(b.pages.map(d => d.id)), changed = [];
  for (const d of b.pages) if (was.has(d.id) && await Sync.gitSha(b.files.get(`p/${d.id}.html`)) !== at.tree.get(`p/${d.id}.html`)) changed.push(d);
  const page = b.files.get('calendar.html'), had = at.tree.get('calendar.html'), cal = !page ? had ? 'gone' : '' : !had ? 'added' : await Sync.gitSha(page) !== had ? 'changed' : '';
  return { at, b, cal, missing, changed, added: b.pages.filter(d => !was.has(d.id)), gone: [...was].filter(i => !now.has(i)).map(i => { const d = S.docs.get(i), s = d?.kind === 'script' || !d ? S.docs.get(i.slice(1)) : null; return s?.kind === 'sess' ? `${s.title || 'A deleted session'}, transcript` : d?.title || 'A deleted page'; }), notes: b.pages.filter(d => d.kind !== 'script').map(d => [d, notice(d, docs)]).filter(x => x[1].length) };
}

async function picture(id, max) { // drawn afresh, which drops anything the camera wrote into the file, such as where it was taken
  const i = await createImageBitmap((await S.idbGet('blobs', id)).blob), k = Math.min(1, max / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.max(1, i.width * k); c.height = Math.max(1, i.height * k);
  c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); const out = await new Promise(ok => c.toBlob(ok, 'image/webp', .84)); if (!out) throw new Error('A picture could not be prepared.'); return out;
}
export async function publish(plan, tell = () => {}) {
  const { at, b, missing } = plan, { repo } = at, tree = [], put = (path, sha) => tree.push({ path, mode: '100644', type: 'blob', sha }), skip = new Set(missing.map(d => d.img.blob)); let sent = 0;
  if (b.stop.length) throw new Error('Some pages have a GM only marker that could not be read.');
  const send = async blob => { // GitHub limits how fast files can be added
    const body = J({ content: await Sync.b64(blob), encoding: 'base64' });
    for (let n = 0; ; n++) try { const r = await call(repo, '/git/blobs', body); sent++; return r.sha; } catch (e) { if (!sent || n > 3 || ![403, 429].includes(e.status)) throw e; tell('GitHub asked for a pause. Carrying on in a moment…'); await wait(30000); }
  };
  const extra = new Map(); for (const [path, from] of EXTRA) extra.set(path, await own(from));
  if (!at.head) { await call(repo, `/contents/${MARK}`, { ...J({ message: 'Set up the website', content: btoa(b.files.get(MARK)), branch: at.branch }), method: 'PUT' }); at.head = (await call(repo, `/git/ref/heads/${at.branch}`)).object.sha; }
  for (const [path] of EXTRA) { const f = extra.get(path), sha = await Sync.gitSha(f); put(path, at.tree.get(path) === sha ? sha : await send(f)); }
  const pics = [...b.media].filter(([id]) => !skip.has(id)); let n = 0;
  for (const [id, m] of pics) { const path = `media/${id}.webp`; tell(`Pictures: ${++n} of ${pics.length}`); put(path, at.tree.get(path) || await send(await picture(id, m.max))); }
  tell('Sending the pages…');
  for (const [path, content] of b.files) { const sha = at.tree.get(path); tree.push({ path, mode: '100644', type: 'blob', ...(sha && sha === await Sync.gitSha(content) ? { sha } : { content }) }); } // transcripts are long, so what is already there is not sent again
  if ((await call(repo, `/git/ref/heads/${at.branch}`)).object.sha !== at.head) throw new Error('The website was published from another device just now. Check again before publishing.');
  const t = await call(repo, '/git/trees', J({ tree })), c = await call(repo, '/git/commits', J({ message: 'Publish the encyclopedia', tree: t.sha, parents: [] }));
  await call(repo, `/git/refs/heads/${at.branch}`, { ...J({ sha: c.sha, force: true }), method: 'PATCH' });
  return address(repo);
}
export const shared = campId => [...S.docs.values()].filter(d => d.camp === campId && isShared(d)).sort((a, b) => titleOf(a).localeCompare(titleOf(b)));
