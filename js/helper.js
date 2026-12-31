// The helper that carries players' orders from the website to GitHub. It runs on Cloudflare Workers, not in this app: the app
// only offers this text to copy, and shares `fits`. It needs two settings: REPO, written as yourname/repository, and the secret
// GITHUB_KEY, a GitHub token that can open that one private repository and nothing else.
// A player is known by the key in their personal link. The repository holds only a fingerprint of each key.

// Whether an order is one this player was offered. `view` is what the player sees, from js/hold.js
function fits(view, move) {
  if (!view || !move || typeof move !== 'object') return false;
  const o = view.holds?.find(h => h.id === move.hold)?.orders?.find(x => x.id === move.order);
  return !!o && !o.off && (o.picks?.length ? o.picks.some(p => p.id === move.pick) : !move.pick);
}
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
const say = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json; charset=utf-8' } });
const hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const b64 = s => { let t = ''; for (const b of new TextEncoder().encode(s)) t += String.fromCharCode(b); return btoa(t); };
let kept = null; // the game, for two seconds, so that nobody can use up what GitHub allows in an hour by asking over and over

async function github(env, path, o = {}) {
  const { raw, ...rest } = o;
  return fetch(`https://api.github.com/repos/${env.REPO}${path}`, { ...rest, headers: { authorization: `Bearer ${env.GITHUB_KEY}`, accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'user-agent': 'campaign-helper', 'x-github-api-version': '2022-11-28' } });
}
async function game(env) {
  if (kept && Date.now() - kept.at < 2000) return kept.game;
  const r = await github(env, '/contents/game.json', { raw: true }); if (r.status !== 404 && !r.ok) throw new Error('GitHub ' + r.status);
  kept = { at: Date.now(), game: r.ok ? await r.json() : null }; return kept.game;
}
async function saved(env, path) {
  const r = await github(env, '/contents/' + path); if (r.status === 404) return null; if (!r.ok) throw new Error('GitHub ' + r.status);
  const f = await r.json(); return { sha: f.sha, move: JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(f.content), c => c.charCodeAt(0)))) };
}

async function answer(req, env) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (!['GET', 'POST'].includes(req.method)) return say({ why: 'method' }, 405);
  if (!env.GITHUB_KEY || !/^[\w.-]+\/[\w.-]+$/.test(env.REPO || '')) return say({ why: 'setup' }, 500);
  const key = (req.headers.get('authorization') || '').replace(/^Bearer /, ''); if (!key) return say({ helper: true });
  if (!/^[a-z0-9]{20,64}$/.test(key)) return say({ why: 'key' }, 403);
  const post = req.method === 'POST', print = await hex(key), g = await game(env), view = g?.players?.[print]; if (!view) return say({ why: 'key' }, 403);
  const dir = view.check ? 'check' : `moves/${+g.turn}`, path = `${dir}/${view.me.id}.json`; if (!/^[\w/.-]+$/.test(path)) return say({ why: 'key' }, 403);
  if (!post) {
    const [mine, all] = await Promise.all([saved(env, path), github(env, '/contents/' + dir)]), sent = all.ok ? (await all.json()).map(f => f.name.replace(/\.json$/, '')) : [];
    return say({ view, move: mine?.move || null, sent });
  }
  const text = await req.text(); if (text.length > 4000) return say({ why: 'long' }, 413);
  let m; try { m = JSON.parse(text); } catch { return say({ why: 'order' }, 400); }
  if (m?.turn !== g.turn) return say({ why: 'turn' }, 409); if (!fits(view, m)) return say({ why: 'order' }, 400);
  const move = { turn: g.turn, player: view.me.id, hold: m.hold, order: m.order, pick: m.pick || '', note: String(m.note || '').slice(0, 300), at: Date.now() };
  for (let n = 0; n < 5; n++) { // two players can send at the same moment
    const was = await saved(env, path); if (was && Date.now() - was.move.at < 2000 && !view.check) return say({ why: 'fast' }, 429);
    const r = await github(env, '/contents/' + path, { method: 'PUT', body: JSON.stringify({ message: view.check ? 'Check the helper' : `Orders for turn ${+g.turn}`, content: b64(JSON.stringify(move, null, 1)), ...(was ? { sha: was.sha } : {}) }) });
    if (r.ok) return say({ move }); if (![409, 422].includes(r.status)) throw new Error('GitHub ' + r.status);
    await new Promise(ok => setTimeout(ok, 150 * (n + 1) + Math.random() * 200));
  }
  return say({ why: 'busy' }, 503);
}
export default { fits, async fetch(req, env) { try { return await answer(req, env); } catch (e) { console.log(e.message); return say({ why: 'github', status: +e.message.replace('GitHub ', '') || 0 }, 502); } } };
