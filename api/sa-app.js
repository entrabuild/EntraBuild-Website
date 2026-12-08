// Sends the Super Admin console only to a signed-in Super Admin. Everyone else goes to the login page.
const fs = require('fs');
const path = require('path');
const auth = require('./sa-auth.js');

module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Frame-Options', 'DENY');
  const p = auth.verify(auth.readCookie(req));
  if (!p) { res.statusCode = 302; res.setHeader('Location', '/superadmin/'); return res.end(); }
  let html = fs.readFileSync(path.join(process.cwd(), 'private', 'superadmin-app.html'), 'utf8');
  html = html.replace('</head>', `<script>window.EB_SA_USER=${JSON.stringify(p.u)}</script></head>`);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.statusCode = 200; res.end(html);
};
