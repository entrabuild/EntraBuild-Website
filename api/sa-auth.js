// Super Admin login / logout / "who am I". Settings live only in Vercel environment variables:
//   SUPERADMIN_USERS  = "salvin:StrongPass1,shalini:StrongPass2"   (owners, always Super admins)
//   SUPERADMIN_SECRET = any long random text (signs the login cookie)
// Extra team members are added from the console (Team & roles) and stored in Upstash Redis.
const A = require('./_lib/auth');
const db = require('./_lib/db');
const { body, ip, send } = require('./_lib/http');
const mem = new Map();

async function locked(key) {
  if (db.ready()) { try { const v = await db.cmd('GET', 'lock:' + key); return v ? Number(await db.cmd('TTL', 'lock:' + key)) : 0; } catch (e) {} }
  const t = mem.get(key); return t && t.until > Date.now() ? Math.ceil((t.until - Date.now()) / 1000) : 0;
}
async function fail(key) {
  if (db.ready()) {
    try { const [n] = await db.pipe([['INCR', 'fail:' + key], ['EXPIRE', 'fail:' + key, 900, 'NX']]); if (n >= 5) await db.pipe([['SET', 'lock:' + key, 1, 'EX', 900], ['DEL', 'fail:' + key]]); return; } catch (e) {}
  }
  const t = mem.get(key) || { n: 0, until: 0 }; t.n++; if (t.n >= 5) { t.until = Date.now() + 900e3; t.n = 0; } mem.set(key, t);
}

module.exports = async (req, res) => {
  if (!A.configured()) return send(res, 503, { error: 'not-configured' });
  if (req.method === 'GET') { const s = await A.session(req); return send(res, s ? 200 : 401, s ? { ok: true, user: s.u, name: s.name, role: s.role, db: db.ready() } : { ok: false }); }
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  const b = body(req);
  if (b.action === 'logout') { const s = await A.session(req); if (s) db.log(s.u, 'logout', ''); res.setHeader('Set-Cookie', A.cookie('', true)); return send(res, 200, { ok: true }); }
  const who = ip(req), key = 'login:' + who;
  const wait = await locked(key);
  if (wait) { db.count('sec', 'blocked'); return send(res, 429, { error: 'locked', wait: Math.ceil(wait / 60) }); }
  await new Promise(r => setTimeout(r, 400));
  const u = await A.check(b.u, b.p);
  if (u && u.blocked) { db.log(String(b.u || '').slice(0, 40), 'login refused', 'founder-only mode'); return send(res, 403, { error: 'founder-only' }); }
  if (!u) { await fail(key); db.count('sec', 'login_fail'); db.log(String(b.u || '').slice(0, 40) || '?', 'login failed', 'from ' + who); return send(res, 401, { error: 'wrong' }); }
  if (db.ready()) db.cmd('DEL', 'fail:' + key).catch(() => {}); else mem.delete(key);
  db.count('sec', 'login_ok'); db.log(u.username, 'login', 'role ' + u.role);
  res.setHeader('Set-Cookie', A.cookie(A.sign({ u: u.username, v: u.v || 0, exp: Date.now() + A.HOURS * 3600e3 })));
  return send(res, 200, { ok: true, user: u.username, role: u.role });
};
