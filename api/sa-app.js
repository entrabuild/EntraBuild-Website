// Sends the Super Admin console only to a signed-in team member. Everyone else goes to the login page.
const fs = require('fs');
const path = require('path');
const A = require('./_lib/auth');
const db = require('./_lib/db');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Frame-Options', 'DENY');
  const s = A.configured() ? await A.session(req) : null;
  if (!s) { res.statusCode = 302; res.setHeader('Location', '/superadmin/'); return res.end(); }
  const content = /[?&]p=content\b|\/superadmin\/content/.test(req.url || '') || (req.query && req.query.p === 'content');
  if (content && !s.founder) { res.statusCode = 302; res.setHeader('Location', '/superadmin/app'); return res.end(); }
  let html = fs.readFileSync(path.join(process.cwd(), 'private', content ? 'content-app.html' : 'superadmin-app.html'), 'utf8');
  const me = { u: s.u, name: s.name, role: s.role, owner: s.owner, founder: !!s.founder, db: db.ready(), teamOpen: await A.teamOpen() };
  html = html.replace('</head>', `<script>window.EB_SA_USER=${JSON.stringify(s.u)};window.EB_ME=${JSON.stringify(me).replace(/</g, '\\u003c')}</script></head>`);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.statusCode = 200; res.end(html);
};
