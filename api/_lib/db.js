// Tiny Upstash Redis client (REST), no packages needed.
// Vercel → Storage → Upstash for Redis → Connect adds KV_REST_API_URL and KV_REST_API_TOKEN.
const URL_ = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const TOKEN = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';

function ready() { return !!(URL_() && TOKEN()); }

async function cmd(...args) {
  if (!ready()) throw new Error('db-not-configured');
  const r = await fetch(URL_(), { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN(), 'Content-Type': 'application/json' }, body: JSON.stringify(args.map(String)) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error('db: ' + (j.error || r.status));
  return j.result;
}
async function pipe(list) {
  if (!list.length) return [];
  if (!ready()) throw new Error('db-not-configured');
  const r = await fetch(URL_().replace(/\/$/, '') + '/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN(), 'Content-Type': 'application/json' }, body: JSON.stringify(list.map(a => a.map(String))) });
  const j = await r.json().catch(() => []);
  if (!r.ok || !Array.isArray(j)) throw new Error('db: pipeline ' + r.status);
  return j.map(x => (x && 'result' in x ? x.result : null));
}
async function getJSON(k) { const v = await cmd('GET', k); try { return v ? JSON.parse(v) : null; } catch (e) { return null; } }
async function setJSON(k, v, ex) { return ex ? cmd('SET', k, JSON.stringify(v), 'EX', ex) : cmd('SET', k, JSON.stringify(v)); }
async function mgetJSON(keys) { if (!keys.length) return []; const v = await cmd('MGET', ...keys); return (v || []).map(s => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } }); }

const day = (d = new Date()) => new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10); // India date
const DAYS = 120 * 86400;

async function log(by, action, detail) {
  if (!ready()) return;
  try { await pipe([['LPUSH', 'activity', JSON.stringify({ at: Date.now(), by: by || 'system', action, detail: String(detail || '').slice(0, 300) })], ['LTRIM', 'activity', 0, 1999]]); } catch (e) {}
}
async function count(hash, field, n = 1) {
  if (!ready()) return;
  const k = hash + ':' + day();
  try { await pipe([['HINCRBY', k, field, n], ['EXPIRE', k, DAYS]]); } catch (e) {}
}
async function limit(key, max, seconds) {
  if (!ready()) return false;
  try { const [n] = await pipe([['INCR', 'rl:' + key], ['EXPIRE', 'rl:' + key, seconds, 'NX']]); return n > max; } catch (e) { return false; }
}

module.exports = { ready, cmd, pipe, getJSON, setJSON, mgetJSON, day, DAYS, log, count, limit };
