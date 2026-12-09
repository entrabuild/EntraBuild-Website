// Public endpoint used by the website (no login):
//   POST {t:'lead', fields}   → saves an enquiry into the Leads inbox (spam-checked, merged if repeated within 24 h)
//   POST {t:'visit', p, r}    → counts a page view (no personal data stored; visitors are counted by a one-way hash)
//   POST {t:'plan', answers}  → writes a one-page project plan (AI if GROQ_API_KEY is set, otherwise a template)
//   POST {t:'simple', title, text} → "Explain simply" for the Aa button
const db = require('./_lib/db');
const L = require('./_lib/leads');
const E = require('./_lib/extra');
const { body, ip, hash, clip, send } = require('./_lib/http');
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor|curl|wget|python|axios|node-fetch/i;

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  const b = body(req), who = ip(req), ua = String(req.headers['user-agent'] || '');
  const t = String(b.t || '');
  try {
    if (t === 'visit') {
      if (!db.ready() || BOT.test(ua)) return send(res, 200, { ok: true });
      const d = db.day(), p = clip(b.p, 120).replace(/[?#].*$/, '') || '/';
      let ref = ''; try { ref = b.r ? new URL(b.r).hostname.replace(/^www\./, '') : ''; } catch (e) {}
      if (/entrabuild/.test(ref)) ref = '';
      const ops = [['INCR', 'vt:' + d], ['EXPIRE', 'vt:' + d, db.DAYS], ['HINCRBY', 'vp:' + d, p, 1], ['EXPIRE', 'vp:' + d, db.DAYS], ['SADD', 'uv:' + d, hash(who + ua + d)], ['EXPIRE', 'uv:' + d, db.DAYS], ['HINCRBY', 'api:' + d, 'visit', 1], ['EXPIRE', 'api:' + d, db.DAYS]];
      if (ref) ops.push(['HINCRBY', 'vr:' + d, clip(ref, 60), 1], ['EXPIRE', 'vr:' + d, db.DAYS]);
      if (/Mobi|Android|iPhone/i.test(ua)) ops.push(['HINCRBY', 'stat:' + d, 'mobile', 1]);
      await db.pipe(ops);
      return send(res, 200, { ok: true });
    }
    if (t === 'lead') {
      if (!db.ready()) return send(res, 200, { ok: true, stored: false });
      if (await db.limit('lead:' + hash(who), 6, 600)) { db.count('sec', 'rate_limited'); return send(res, 429, { error: 'slow down' }); }
      db.count('api', 'lead');
      const r = await L.save(b.fields || {}, hash(who));
      return send(res, 200, { ok: true, stored: true, merged: !!r.merged });
    }
    if (t === 'plan') {
      if (await db.limit('plan:' + hash(who), 8, 3600)) return send(res, 429, { error: 'slow down' });
      db.count('api', 'plan');
      const a = b.answers || {};
      const answers = { business: clip(a.business, 100), industry: clip(a.industry, 60), goal: clip(a.goal, 600), needs: (Array.isArray(a.needs) ? a.needs : []).map(x => clip(x, 20)).slice(0, 10), features: (Array.isArray(a.features) ? a.features : []).map(x => clip(x, 80)).slice(0, 15), users: clip(a.users, 60), timeline: clip(a.timeline, 40) };
      const text = await E.plan(answers);
      let saved = false;
      const c = b.contact || {};
      if (db.ready() && (c.phone || c.email)) {
        await L.save({ source: 'plan', name: c.name, phone: c.phone, email: c.email, company: answers.business, service: answers.needs.map(n => E.NEED_LABEL[n] || n).join(', '), budget: clip(a.budget, 60), message: (answers.goal ? answers.goal + '\n\n' : '') + text, _honey: c._honey, page: clip(b.page, 200) }, hash(who));
        saved = true;
      }
      return send(res, 200, { ok: true, plan: text, saved });
    }
    if (t === 'simple') {
      if (await db.limit('simple:' + hash(who), 20, 3600)) return send(res, 429, { error: 'slow down' });
      db.count('api', 'simple');
      return send(res, 200, { ok: true, text: await E.simple(b.title, b.text) });
    }
    return send(res, 400, { error: 'unknown' });
  } catch (e) {
    return send(res, 500, { error: 'server', detail: String(e.message || e).slice(0, 80) });
  }
};
