// Super Admin data API. Every call needs a signed-in team member; each action checks the role:
//   viewer     → read leads, chats and visitor stats
//   admin      → + update leads, notes, reply drafts, CSV export, send changes for approval
//   superadmin → + delete, team & roles, approvals, activity log, weekly report
const A = require('./_lib/auth');
const db = require('./_lib/db');
const L = require('./_lib/leads');
const E = require('./_lib/extra');
const { body, clip, id, send } = require('./_lib/http');

const NEED = { 'me': 'viewer', 'leads': 'viewer', 'lead': 'viewer', 'chats': 'viewer', 'chat': 'viewer', 'stats': 'viewer',
  'lead.update': 'admin', 'lead.draft': 'admin', 'lead.rescore': 'admin', 'leads.csv': 'admin', 'appr.submit': 'admin', 'appr.mine': 'admin',
  'lead.delete': 'superadmin', 'chat.delete': 'superadmin', 'activity': 'superadmin', 'users': 'superadmin', 'user.save': 'superadmin', 'user.delete': 'superadmin',
  'appr.list': 'superadmin', 'appr.decide': 'superadmin', 'report.preview': 'superadmin', 'report.send': 'superadmin', 'cfg.team': 'superadmin' };

const H = a => { const o = {}; if (Array.isArray(a)) for (let i = 0; i < a.length; i += 2) o[a[i]] = +a[i + 1] || 0; return o; };
const csvCell = v => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };

async function listLeads(q) {
  const ids = await db.cmd('ZREVRANGE', 'leads', 0, 999) || [];
  let list = (await db.mgetJSON(ids.map(i => 'lead:' + i))).filter(Boolean);
  const st = String(q.status || ''), s = String(q.q || '').toLowerCase().trim();
  if (st === 'open') list = list.filter(l => !['won', 'lost', 'spam'].includes(l.status));
  else if (st) list = list.filter(l => l.status === st);
  else list = list.filter(l => l.status !== 'spam');
  if (s) list = list.filter(l => [l.name, l.email, l.phone, l.company, l.message, l.service, l.source].join(' ').toLowerCase().includes(s));
  return list;
}

module.exports = async (req, res) => {
  if (!A.configured()) return send(res, 503, { error: 'not-configured' });
  const me = await A.session(req);
  if (!me) return send(res, 401, { error: 'login' });
  const b = req.method === 'POST' ? body(req) : {};
  const q = Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  const act = String(q.a || b.a || '');
  if (!NEED[act]) return send(res, 400, { error: 'unknown action' });
  if (!A.can(me, NEED[act])) return send(res, 403, { error: 'Your role (' + me.role + ') cannot do this.' });
  if (act === 'me') return send(res, 200, { me, db: db.ready(), ai: !!process.env.GROQ_API_KEY, mail: !!(process.env.RESEND_API_KEY && process.env.REPORT_EMAILS) });
  if (!db.ready()) return send(res, 503, { error: 'db-not-configured' });
  if (req.method !== 'GET' && req.method !== 'POST') return send(res, 405, { error: 'method' });
  const mutating = !['leads', 'lead', 'chats', 'chat', 'stats', 'activity', 'users', 'appr.list', 'appr.mine', 'report.preview', 'leads.csv'].includes(act);
  if (mutating && req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  try {
    switch (act) {
      case 'leads': { const list = await listLeads(q); return send(res, 200, { leads: list.slice(0, 300), total: list.length }); }
      case 'lead': { const l = await db.getJSON('lead:' + clip(q.id, 40)); return l ? send(res, 200, { lead: l }) : send(res, 404, { error: 'not found' }); }
      case 'lead.update': {
        const l = await db.getJSON('lead:' + clip(b.id, 40)); if (!l) return send(res, 404, { error: 'not found' });
        const ch = [];
        if (b.status && L.STATUSES.includes(b.status) && b.status !== l.status) { ch.push('status ' + l.status + ' → ' + b.status); l.status = b.status; l.spam = b.status === 'spam'; }
        if (typeof b.owner === 'string' && b.owner !== l.owner) { l.owner = clip(b.owner, 40); ch.push('owner ' + (l.owner || 'none')); }
        if (b.note) { l.notes = (l.notes || []).concat([{ by: me.u, at: Date.now(), text: clip(b.note, 1000) }]).slice(-80); ch.push('note'); }
        l.updatedAt = Date.now();
        await db.setJSON('lead:' + l.id, l);
        db.log(me.u, 'lead updated', (l.name || l.id) + ': ' + ch.join(', '));
        return send(res, 200, { lead: l });
      }
      case 'lead.delete': { const k = clip(b.id, 40); await db.pipe([['DEL', 'lead:' + k], ['ZREM', 'leads', k]]); db.log(me.u, 'lead deleted', k); return send(res, 200, { ok: true }); }
      case 'lead.draft': { const l = await db.getJSON('lead:' + clip(b.id, 40)); if (!l) return send(res, 404, { error: 'not found' }); return send(res, 200, { text: await L.draft(l, b.channel === 'whatsapp' ? 'whatsapp' : 'email') }); }
      case 'lead.rescore': {
        const l = await db.getJSON('lead:' + clip(b.id, 40)); if (!l) return send(res, 404, { error: 'not found' });
        const r = L.ruleScore(l); l.score = r.score; l.scoreReason = r.reason; l.scoreAI = false; await db.setJSON('lead:' + l.id, l); return send(res, 200, { lead: l });
      }
      case 'leads.csv': {
        const list = await listLeads(q);
        const cols = ['createdAt', 'status', 'score', 'source', 'name', 'phone', 'email', 'company', 'service', 'budget', 'owner', 'message'];
        const out = [cols.join(',')].concat(list.map(l => cols.map(c => csvCell(c === 'createdAt' ? new Date(l.createdAt).toISOString() : l[c])).join(','))).join('\r\n');
        db.log(me.u, 'leads exported', list.length + ' rows');
        res.statusCode = 200; res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', 'attachment; filename="entrabuild-leads.csv"'); res.setHeader('Cache-Control', 'no-store');
        return res.end('﻿' + out);
      }
      case 'chats': {
        const ids = await db.cmd('ZREVRANGE', 'chats', 0, 199) || [];
        const list = (await db.mgetJSON(ids.map(i => 'chat:' + i))).filter(Boolean).map(c => ({ sid: c.sid, started: c.started, updated: c.updated, page: c.page, lang: c.lang, count: (c.messages || []).length, first: ((c.messages || []).find(m => m.role === 'user') || {}).content || '' }));
        return send(res, 200, { chats: list });
      }
      case 'chat': { const c = await db.getJSON('chat:' + clip(q.id, 60)); return c ? send(res, 200, { chat: c }) : send(res, 404, { error: 'not found' }); }
      case 'chat.delete': { const k = clip(b.id, 60); await db.pipe([['DEL', 'chat:' + k], ['ZREM', 'chats', k]]); db.log(me.u, 'chat deleted', k); return send(res, 200, { ok: true }); }
      case 'stats': {
        const n = Math.min(90, Math.max(7, +q.days || 14)), days = [];
        for (let i = n - 1; i >= 0; i--) days.push(db.day(new Date(Date.now() - i * 86400e3)));
        const ops = []; for (const d of days) ops.push(['GET', 'vt:' + d], ['SCARD', 'uv:' + d], ['HGETALL', 'stat:' + d], ['HGETALL', 'sec:' + d], ['HGETALL', 'api:' + d]);
        const today = days[days.length - 1];
        ops.push(['HGETALL', 'vp:' + today], ['HGETALL', 'vr:' + today], ['ZCARD', 'leads'], ['ZCARD', 'chats']);
        const r = await db.pipe(ops);
        const series = days.map((d, i) => ({ day: d, views: +r[i * 5] || 0, visitors: +r[i * 5 + 1] || 0, ...H(r[i * 5 + 2]), sec: H(r[i * 5 + 3]), api: H(r[i * 5 + 4]) }));
        const k = days.length * 5, top = o => Object.entries(H(o)).sort((a, b) => b[1] - a[1]).slice(0, 10);
        return send(res, 200, { series, topPages: top(r[k]), topRefs: top(r[k + 1]), totals: { leads: +r[k + 2] || 0, chats: +r[k + 3] || 0 } });
      }
      case 'activity': { const a = await db.cmd('LRANGE', 'activity', 0, 299) || []; return send(res, 200, { items: a.map(x => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean) }); }
      case 'users': {
        const names = await db.cmd('SMEMBERS', 'users') || [];
        const recs = (await db.mgetJSON(names.map(n => 'user:' + n))).filter(Boolean).map(u => ({ username: u.username, name: u.name, role: u.role, active: u.active, createdAt: u.createdAt, createdBy: u.createdBy }));
        return send(res, 200, { owners: A.owners().map(([u]) => ({ username: u, role: 'superadmin', owner: true })), users: recs });
      }
      case 'user.save': {
        const u = clip(b.username, 32).toLowerCase();
        if (!/^[a-z0-9._-]{2,32}$/.test(u)) return send(res, 400, { error: 'Username: 2–32 letters, numbers, dot, dash or underscore.' });
        if (A.owners().some(([n]) => n === u)) return send(res, 400, { error: 'That is an owner login. Owners are managed in Vercel.' });
        if (!A.ROLES.includes(b.role)) return send(res, 400, { error: 'Pick a role.' });
        const old = await db.getJSON('user:' + u);
        const rec = old ? { ...old } : { username: u, createdAt: Date.now(), createdBy: me.u, v: 0 };
        rec.name = clip(b.name, 60) || u; rec.role = b.role; rec.active = b.active !== false;
        if (b.password) { const pr = A.passProblem(b.password); if (pr) return send(res, 400, { error: pr }); const h = A.hashPass(b.password); rec.salt = h.salt; rec.hash = h.hash; rec.v = (rec.v || 0) + 1; }
        else if (!old) return send(res, 400, { error: 'Set a password for the new member.' });
        if (old && (old.active !== rec.active || old.role !== rec.role)) rec.v = (rec.v || 0) + 1; // force re-login
        await db.pipe([['SET', 'user:' + u, JSON.stringify(rec)], ['SADD', 'users', u]]);
        db.log(me.u, old ? 'member updated' : 'member added', `${u} · ${rec.role}${rec.active ? '' : ' · switched off'}${b.password ? ' · new password' : ''}`);
        return send(res, 200, { ok: true });
      }
      case 'user.delete': { const u = clip(b.username, 32).toLowerCase(); await db.pipe([['DEL', 'user:' + u], ['SREM', 'users', u]]); db.log(me.u, 'member removed', u); return send(res, 200, { ok: true }); }
      case 'appr.submit': {
        const a = { id: id(), at: Date.now(), by: me.u, title: clip(b.title, 140) || 'Website change', note: clip(b.note, 500), payload: b.payload || {}, status: 'pending' };
        if (JSON.stringify(a.payload).length > 200000) return send(res, 400, { error: 'Change is too large.' });
        await db.pipe([['SET', 'appr:' + a.id, JSON.stringify(a)], ['ZADD', 'apprs', a.at, a.id]]);
        db.log(me.u, 'sent for approval', a.title);
        return send(res, 200, { ok: true, id: a.id });
      }
      case 'appr.list': case 'appr.mine': {
        const ids = await db.cmd('ZREVRANGE', 'apprs', 0, 99) || [];
        let list = (await db.mgetJSON(ids.map(i => 'appr:' + i))).filter(Boolean);
        if (act === 'appr.mine') list = list.filter(a => a.by === me.u).map(a => ({ ...a, payload: undefined }));
        return send(res, 200, { items: list });
      }
      case 'appr.decide': {
        const a = await db.getJSON('appr:' + clip(b.id, 40)); if (!a) return send(res, 404, { error: 'not found' });
        if (a.status !== 'pending') return send(res, 400, { error: 'Already ' + a.status });
        a.status = b.decision === 'approve' ? 'approved' : 'rejected'; a.decidedBy = me.u; a.decidedAt = Date.now(); a.reply = clip(b.reply, 300);
        await db.setJSON('appr:' + a.id, a);
        db.log(me.u, 'change ' + a.status, a.title + ' (from ' + a.by + ')');
        return send(res, 200, { ok: true });
      }
      case 'cfg.team': {
        if (!me.founder) return send(res, 403, { error: 'Only the founder can change who may sign in.' });
        const on = b.open === true;
        await db.cmd('SET', 'cfg:team', on ? 'on' : 'off');
        db.log(me.u, on ? 'team sign-in opened' : 'founder-only sign-in', '');
        return send(res, 200, { ok: true, open: on });
      }
      case 'report.preview': return send(res, 200, await E.report());
      case 'report.send': { const r = await E.report(); const m = await E.email(r.subject, r.text); db.log(me.u, 'weekly report sent by hand', m.ok ? m.to.join(', ') : m.why); return send(res, m.ok ? 200 : 400, m.ok ? { ok: true, to: m.to } : { error: m.why }); }
    }
  } catch (e) { return send(res, 500, { error: String(e.message || e).slice(0, 120) }); }
  return send(res, 400, { error: 'unknown' });
};
