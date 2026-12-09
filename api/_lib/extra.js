// Project plan writer, "explain simply" and the weekly report.
const db = require('./db');
const { clip, groq } = require('./http');

const NEED_LABEL = { website: 'Business website', store: 'Online store', app: 'Mobile app (Android / iOS)', admin: 'Admin dashboard', crm: 'Leads / CRM system', billing: 'Billing and stock software', booking: 'Booking or appointments', ai: 'AI chatbot or automation', saas: 'SaaS platform', other: 'Something else' };
const WEEKS = { website: [2, 3], store: [4, 6], app: [6, 10], admin: [3, 5], crm: [4, 6], billing: [4, 7], booking: [3, 5], ai: [2, 4], saas: [8, 14], other: [3, 6] };

function planTemplate(a) {
  const needs = (a.needs || []).filter(n => NEED_LABEL[n]);
  if (!needs.length) needs.push('website');
  const lo = Math.max(...needs.map(n => WEEKS[n][0])), hi = needs.reduce((s, n) => s + WEEKS[n][1], 0) - (needs.length - 1);
  const biz = a.business || 'your business';
  const phases = needs.length > 1
    ? needs.map((n, i) => `Phase ${i + 1}: ${NEED_LABEL[n]}`)
    : ['Phase 1: Design and first working version', 'Phase 2: Testing with your team, then launch'];
  return [
    `PROJECT PLAN — ${biz}`,
    '',
    'GOAL',
    a.goal ? clip(a.goal, 400) : `Give ${biz} software that saves time every day and brings in more customers.`,
    '',
    'WHAT WE WOULD BUILD',
    ...needs.map(n => '• ' + NEED_LABEL[n]),
    ...(a.features && a.features.length ? ['', 'KEY FEATURES', ...a.features.slice(0, 12).map(f => '• ' + clip(f, 80))] : []),
    '',
    'HOW WE WOULD DELIVER IT',
    ...phases.map(p => '• ' + p),
    '• You own the code and data after the final payment of each phase',
    '',
    'ROUGH TIMELINE',
    `About ${lo}–${Math.max(lo + 1, hi)} weeks${a.timeline ? ` (you asked for: ${clip(a.timeline, 40)})` : ''}. We confirm exact dates after a short call.`,
    '',
    'NEXT STEP',
    'A free 15-minute call with EntraBuild to confirm the scope. We then send a fixed quote, in phases.',
    'WhatsApp / call: +91 99444 42061 · reach@entrabuild.in'
  ].join('\n');
}

async function plan(a) {
  const base = planTemplate(a);
  const ai = await groq([
    { role: 'system', content: 'You are a senior solution consultant at EntraBuild, a software studio in Chennai. Improve the draft project plan for this client. Keep the same headings in CAPITALS and bullet style "•". Plain English, concrete, max 320 words. NEVER give prices or costs. Keep the NEXT STEP section exactly. Do not invent facts about the client.' },
    { role: 'user', content: 'Client answers: ' + JSON.stringify(a).slice(0, 2000) + '\n\nDraft:\n' + base }
  ], 650, 0.3);
  return ai && /NEXT STEP/.test(ai) ? ai : base;
}

async function simple(title, text) {
  const ai = await groq([
    { role: 'system', content: 'Explain this web page to a busy shop owner in very simple English: 4 short bullet points starting with "•", max 90 words total. No jargon.' },
    { role: 'user', content: clip(title, 200) + '\n\n' + clip(text, 3500) }
  ], 220, 0.2);
  if (ai) return ai;
  const sents = clip(text, 4000).replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).filter(s => s.length > 40 && s.length < 220).slice(0, 4);
  return sents.length ? sents.map(s => '• ' + s).join('\n') : '• ' + clip(title, 200);
}

async function report() {
  const days = []; for (let i = 6; i >= 0; i--) days.push(db.day(new Date(Date.now() - i * 86400e3)));
  const ops = [];
  for (const d of days) ops.push(['HGETALL', 'stat:' + d], ['SCARD', 'uv:' + d], ['GET', 'vt:' + d], ['HGETALL', 'sec:' + d]);
  const r = await db.pipe(ops);
  const H = a => { const o = {}; if (Array.isArray(a)) for (let i = 0; i < a.length; i += 2) o[a[i]] = +a[i + 1]; return o; };
  let leads = 0, spam = 0, uv = 0, pv = 0, fails = 0;
  days.forEach((d, i) => { const s = H(r[i * 4]); leads += s.leads || 0; spam += s.spam || 0; uv += +r[i * 4 + 1] || 0; pv += +r[i * 4 + 2] || 0; fails += H(r[i * 4 + 3]).login_fail || 0; });
  const ids = await db.cmd('ZREVRANGEBYSCORE', 'leads', '+inf', Date.now() - 7 * 86400e3, 'LIMIT', 0, 100) || [];
  const list = (await db.mgetJSON(ids.map(i => 'lead:' + i))).filter(Boolean).filter(l => !l.spam);
  const open = list.filter(l => l.status === 'new');
  const hot = list.filter(l => (l.score || 0) >= 70).sort((a, b) => b.score - a.score).slice(0, 5);
  const won = list.filter(l => l.status === 'won').length;
  const lines = [
    `EntraBuild weekly report · ${days[0]} to ${days[6]}`, '',
    `Visitors: ${uv} (page views ${pv})`, `New enquiries: ${leads}  ·  still "new": ${open.length}  ·  won: ${won}`, `Spam blocked: ${spam}  ·  failed admin logins: ${fails}`, '',
    'Hottest leads:', ...(hot.length ? hot.map(l => `• ${l.name || 'No name'} (${l.score}) — ${l.service || l.source}${l.phone ? ' — ' + l.phone : ''}`) : ['• none this week']), '',
    open.length ? `Action: ${open.length} enquir${open.length === 1 ? 'y is' : 'ies are'} waiting for a first reply. Open Super Admin → Leads.` : 'All enquiries have been answered. 👍'
  ];
  return { subject: `EntraBuild weekly report — ${leads} enquiries, ${uv} visitors`, text: lines.join('\n'), stats: { uv, pv, leads, spam, won, open: open.length } };
}

async function email(subject, text) {
  const key = process.env.RESEND_API_KEY, to = String(process.env.REPORT_EMAILS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!key || !to.length) return { ok: false, why: 'Set RESEND_API_KEY and REPORT_EMAILS in Vercel to send emails.' };
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: process.env.REPORT_FROM || 'EntraBuild <onboarding@resend.dev>', to, subject, text }) });
  const j = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, to } : { ok: false, why: j.message || ('email failed ' + r.status) };
}

module.exports = { plan, planTemplate, simple, report, email, NEED_LABEL };
