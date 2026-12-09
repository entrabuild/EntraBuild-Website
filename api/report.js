// Weekly report e-mail. Vercel runs this every Monday 9:00 am India time (see "crons" in vercel.json).
// Needs: CRON_SECRET, RESEND_API_KEY, REPORT_EMAILS (and optionally REPORT_FROM) in Vercel env.
const db = require('./_lib/db');
const E = require('./_lib/extra');
const { send } = require('./_lib/http');
module.exports = async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || String(req.headers.authorization || '') !== 'Bearer ' + secret) return send(res, 401, { error: 'unauthorized' });
  if (!db.ready()) return send(res, 503, { error: 'db-not-configured' });
  const r = await E.report();
  const m = await E.email(r.subject, r.text);
  db.log('system', 'weekly report', m.ok ? 'sent to ' + m.to.join(', ') : 'not sent: ' + m.why);
  return send(res, 200, { ok: m.ok, why: m.why || '' });
};
