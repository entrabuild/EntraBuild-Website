// Super Admin login. Users and passwords live only in Vercel environment variables:
//   SUPERADMIN_USERS   = "salvin:StrongPass1,shalini:StrongPass2"
//   SUPERADMIN_SECRET  = any long random text (used to sign the login cookie)
const crypto = require('crypto');
const COOKIE = 'eb_sa';
const HOURS = 8;
const tries = new Map();

function users() {
  return String(process.env.SUPERADMIN_USERS || '').split(',').map(s => s.trim()).filter(Boolean).map(s => {
    const i = s.indexOf(':'); return i > 0 ? [s.slice(0, i).trim().toLowerCase(), s.slice(i + 1)] : null;
  }).filter(Boolean);
}
function same(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest(), y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}
function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', process.env.SUPERADMIN_SECRET).update(body).digest('base64url');
  return body + '.' + mac;
}
function verify(token) {
  if (!token || !process.env.SUPERADMIN_SECRET) return null;
  const [body, mac] = String(token).split('.');
  if (!body || !mac) return null;
  const good = crypto.createHmac('sha256', process.env.SUPERADMIN_SECRET).update(body).digest('base64url');
  if (mac.length !== good.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(good))) return null;
  try { const p = JSON.parse(Buffer.from(body, 'base64url').toString()); return p.exp > Date.now() && users().some(([u]) => u === p.u) ? p : null; } catch (e) { return null; }
}
function readCookie(req) {
  const m = String(req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : '';
}
function cookie(v, clear) {
  return `${COOKIE}=${clear ? '' : encodeURIComponent(v)}; Path=/; HttpOnly; Secure; SameSite=Strict${clear ? '; Max-Age=0' : ''}`;
}

const handler = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.SUPERADMIN_SECRET || !users().length) return res.status(503).json({ error: 'not-configured' });
  if (req.method === 'GET') { const p = verify(readCookie(req)); return res.status(p ? 200 : 401).json(p ? { ok: true, user: p.u } : { ok: false }); }
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  let body = req.body; if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};
  if (body.action === 'logout') { res.setHeader('Set-Cookie', cookie('', true)); return res.status(200).json({ ok: true }); }
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  const t = tries.get(ip) || { n: 0, until: 0 };
  if (t.until > Date.now()) return res.status(429).json({ error: 'locked', wait: Math.ceil((t.until - Date.now()) / 60000) });
  const u = String(body.u || '').trim().toLowerCase(), pw = String(body.p || '');
  await new Promise(r => setTimeout(r, 400));
  const hit = users().find(([name, pass]) => same(name, u) && same(pass, pw));
  if (!hit) { t.n++; if (t.n >= 5) { t.until = Date.now() + 15 * 60000; t.n = 0; } tries.set(ip, t); return res.status(401).json({ error: 'wrong' }); }
  tries.delete(ip);
  res.setHeader('Set-Cookie', cookie(sign({ u: hit[0], exp: Date.now() + HOURS * 3600e3 })));
  return res.status(200).json({ ok: true, user: hit[0] });
};
handler.verify = verify; handler.readCookie = readCookie;
module.exports = handler;
