// The stronghold game's own private GitHub repository. The app writes game.json, with what each player may see, and reads the
// orders that js/helper.js saves under moves/<turn>/. No key is ever written there, only its fingerprint.
import * as Sync from './sync.js';
import * as S from './store.js';
import { fits, ready, view } from './hold.js';

const hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const words = e => new Error(e.status === 0 ? 'You need to be online for this.' : e.status === 401 ? 'GitHub no longer accepts the token. Connect sync again with a new one.' : e.status === 403 ? 'GitHub refused. Check that your Campaign Manager token includes the orders repository, with Contents set to Read and write.' : e.status === 404 ? 'The orders repository was not found, or your token cannot open it. Check the name, and that the token includes it.' : e.status ? 'GitHub answered: ' + e.message : e.message);
const call = async (repo, p, o) => { try { return await Sync.gh(repo, p, o); } catch (e) { throw Object.assign(words(e), { status: e.status }); } };
const maybe = async (repo, p, o) => { try { return await Sync.gh(repo, p, o); } catch (e) { if (e.status === 404) return null; throw words(e); } };
export const newKey = () => S.uid() + S.uid();
const now = async repo => { const b = await maybe(repo, '/contents/game.json', { raw: true }); try { return b && JSON.parse(await b.text()); } catch { return {}; } };

export async function look(repo, camp) { // it must be private, and empty or already this game's
  if (!Sync.config()) throw new Error('Connect sync first, under Sync, backup and campaigns. The game uses the same GitHub token.');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('Write it as yourname/repository.');
  if ([Sync.config().repo, ...S.list('camp').map(c => c.site?.repo || '')].some(r => r.toLowerCase() === repo.toLowerCase())) throw new Error('That repository is already used for something else. The game needs one of its own.');
  const r = await call(repo, ''); if (!r.private) throw new Error('That repository is public, so anyone could read the players’ orders. Use a private one.');
  const was = await now(repo); if (was && was.camp !== camp) throw new Error('That repository already holds the game of another campaign. Use a different one.');
  if (!was) { const l = await maybe(repo, '/contents/'); if (l?.some(f => !/^(readme(\.\w+)?|license(\.\w+)?|\.gitignore)$/i.test(f.name))) throw new Error('That repository already has other files in it. Use an empty one.'); }
}
export const sheet = g => { const r = ready(g); return { turn: r.turn, players: r.players.filter(p => p.key).map(p => [p.key, view(g, p.id)]) }; };
export function stamp(g) { let h = 5381; for (const c of JSON.stringify([sheet(g), g.repo])) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36); } // tells whether players have the newest state
// The check player proves that the helper can read and write, without touching a real player's orders
const CHECK = { id: 'check', check: true, turn: 0, me: { id: 'check' }, holds: [{ id: 'check', orders: [{ id: 'check' }] }] };
export async function send(g, { force = false, check = '' } = {}) {
  const l = sheet(g), was = await now(g.repo); if (!force && was?.turn > l.turn) throw Object.assign(new Error(`Players are already on turn ${was.turn}, sent from another device. Let this one sync first.`), { ahead: true });
  const players = Object.fromEntries(await Promise.all([...l.players, ...(check ? [[check, CHECK]] : [])].map(async ([k, v]) => [await hex(k), v]))), text = JSON.stringify({ camp: g.camp, turn: l.turn, players }, null, 1);
  for (let n = 0; ; n++) {
    const f = await maybe(g.repo, '/contents/game.json');
    try { await Sync.gh(g.repo, '/contents/game.json', { method: 'PUT', body: JSON.stringify({ message: `Turn ${l.turn}`, content: await Sync.b64(new Blob([text])), ...(f ? { sha: f.sha } : {}) }) }); return; }
    catch (e) { if (![409, 422].includes(e.status) || n > 3) throw words(e); await new Promise(r => setTimeout(r, 300 * (n + 1))); } // a player's orders arrived at the same moment
  }
}
// The orders players have sent for this turn: { player id: order }. Anything they were not offered is left out
export async function pull(g) {
  const { turn, players } = ready(g), l = await maybe(g.repo, `/contents/moves/${turn}`) || [], out = {};
  await Promise.all(l.map(async f => {
    const id = f.name.replace(/\.json$/, ''); if (!players.some(p => p.id === id)) return; let m; try { m = JSON.parse(await (await call(g.repo, `/contents/moves/${turn}/${f.name}`, { raw: true })).text()); } catch (e) { if (e.status !== undefined) throw e; return; }
    if (m?.turn === turn && fits(g, id, m)) out[id] = { turn, hold: m.hold, order: m.order, pick: m.pick || '', note: String(m.note || '').slice(0, 300), at: +m.at || 0 };
  })); return out;
}
// An order chosen by the GM stands until the player sends a newer one
export function take(g, sent) { const orders = { ...ready(g).orders }; let n = 0; for (const [id, m] of Object.entries(sent)) if (m.at > (orders[id]?.at || 0)) { orders[id] = m; n++; } return { orders, n }; }
export const cleanUrl = s => { try { const u = new URL(/^https?:/i.test(s.trim()) ? s.trim() : 'https://' + s.trim()); return u.protocol === 'https:' && /^[a-z0-9-]+(\.[a-z0-9-]+)*\.workers\.dev$/.test(u.hostname) ? u.origin : ''; } catch { return ''; } };
export async function check(g) { // sends one pretend order all the way round
  const key = newKey(), helper = async o => { let r; try { r = await fetch(g.helper, { cache: 'no-store', signal: AbortSignal.timeout(20000), ...o }); } catch { throw new Error('The helper did not answer. Check its address, and that you pressed Deploy.'); } return { ok: r.ok, ...(await r.json().catch(() => ({ why: 'code' }))) }; };
  const hello = await helper(); if (hello.why === 'setup') throw new Error('The helper is running, but REPO or GITHUB_KEY is missing. Add both under Settings, Variables and Secrets, then press Deploy.'); if (!hello.helper) throw new Error('Something answered at that address, but it is not the helper. Paste its code into the Worker again and press Deploy.');
  await send(g, { check: key }); await new Promise(r => setTimeout(r, 2200)); // the helper may remember the game for two seconds
  const o = { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ turn: ready(g).turn, hold: 'check', order: 'check' }) }; const r = await helper(o);
  await send(g, { force: true });
  if (!r.ok) throw new Error(r.why === 'github' ? r.status === 403 ? 'The helper can read the repository but not save to it. Set Contents to Read and write on its GitHub key.' : r.status === 401 ? 'GitHub does not accept the helper’s key. Make a new one and put it in GITHUB_KEY.' : `GitHub refused the helper (${r.status || 'no answer'}).` : r.why === 'key' ? 'The helper cannot see your repository. Check that REPO is written exactly like the name above, and that its GitHub key includes that repository.' : 'The helper answered, but could not save a test order. Copy its code again.');
}
