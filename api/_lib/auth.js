// Logins and roles for the Super Admin.
// Owners come from Vercel env SUPERADMIN_USERS ("salvin:pass,shalini:pass") and are always Super admins.
// Extra team members (Super admin / Admin / Viewer) are stored in the database and managed in the console.
const crypto = require('crypto');
const db = require('./db');
const COOKIE = 'eb_sa';
const HOURS = 8;
const ROLES = ['superadmin', 'admin', 'viewer'];

function owners() {
  return String(process.env.SUPERADMIN_USERS || '').split(',').map(s => s.trim()).filter(Boolean).map(s => {
    const i = s.indexOf(':'); return i > 0 ? [s.slice(0, i).trim().toLowerCase(), s.slice(i + 1)] : null;
  }).filter(Boolean);
}
function founder() { const f = String(process.env.FOUNDER_USER || '').trim().toLowerCase(); return f || ((owners()[0] || [])[0] || ''); }
// Founder-only mode (default ON): only the founder can sign in. The founder can open it to the team in Team & roles.
async function teamOpen() { if (!db.ready()) return false; try { return (await db.cmd('GET', 'cfg:team')) === 'on'; } catch (e) { return false; } }
async function allowed(u) { return u === founder() || await teamOpen(); }
function configured() { return !!process.env.SUPERADMIN_SECRET && owners().length > 0; }
function same(a, b) { const x = crypto.createHash('sha256').update(String(a)).digest(), y = crypto.createHash('sha256').update(String(b)).digest(); return crypto.timingSafeEqual(x, y); }
function hashPass(pw, salt) { salt = salt || crypto.randomBytes(16).toString('hex'); return { salt, hash: crypto.scryptSync(String(pw), salt, 32).toString('hex') }; }
function passProblem(pw) { pw = String(pw || ''); if (pw.length < 10) return 'Password must be at least 10 characters.'; if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Use letters and numbers.'; return null; }

async function getUser(u) {
  u = String(u || '').trim().toLowerCase();
  const o = owners().find(([n]) => n === u);
  if (o) return { username: u, name: u.charAt(0).toUpperCase() + u.slice(1), role: 'superadmin', owner: true, active: true };
  if (!db.ready() || !/^[a-z0-9._-]{2,32}$/.test(u)) return null;
  try { return await db.getJSON('user:' + u); } catch (e) { return null; }
}
async function check(u, pw) {
  u = String(u || '').trim().toLowerCase();
  let hit = null;
  for (const [n, p] of owners()) if (same(n, u) & same(p, pw)) hit = n; // & on purpose: always compare both
  if (hit) return (await allowed(hit)) ? getUser(hit) : { blocked: true };
  const rec = await getUser(u);
  if (!rec || rec.owner || !rec.active || !rec.hash) { hashPass(pw, 'x'); return null; }
  if (!same(hashPass(pw, rec.salt).hash, rec.hash)) return null;
  return (await allowed(rec.username)) ? rec : { blocked: true };
}
function sign(payload) {
  const b = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return b + '.' + crypto.createHmac('sha256', process.env.SUPERADMIN_SECRET).update(b).digest('base64url');
}
function readCookie(req) { const m = String(req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([^;]+)')); return m ? decodeURIComponent(m[1]) : ''; }
async function verify(token) {
  if (!token || !process.env.SUPERADMIN_SECRET) return null;
  const [b, mac] = String(token).split('.'); if (!b || !mac) return null;
  const good = crypto.createHmac('sha256', process.env.SUPERADMIN_SECRET).update(b).digest('base64url');
  if (mac.length !== good.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(good))) return null;
  let p; try { p = JSON.parse(Buffer.from(b, 'base64url').toString()); } catch (e) { return null; }
  if (!(p.exp > Date.now())) return null;
  const u = await getUser(p.u);
  if (!u || !u.active || (u.v || 0) !== (p.v || 0)) return null; // switched off or password changed → logged out
  if (!(await allowed(u.username))) return null; // founder-only mode
  return { u: u.username, name: u.name || u.username, role: u.role, owner: !!u.owner, founder: u.username === founder() };
}
async function session(req) { return verify(readCookie(req)); }
function cookie(v, clear) { return `${COOKIE}=${clear ? '' : encodeURIComponent(v)}; Path=/; HttpOnly; Secure; SameSite=Strict${clear ? '; Max-Age=0' : ''}`; }
const RANK = { viewer: 1, admin: 2, superadmin: 3 };
function can(s, need) { return !!s && (RANK[s.role] || 0) >= (RANK[need] || 9); }

module.exports = { founder, teamOpen, COOKIE, HOURS, ROLES, owners, configured, getUser, check, sign, verify, session, cookie, can, hashPass, passProblem, readCookie };
