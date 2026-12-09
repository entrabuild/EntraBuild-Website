// Leads: save, merge repeats, spam shield, AI score with a no-key fallback.
const db = require('./db');
const { hash, id, clip, groq } = require('./http');

const STATUSES = ['new', 'contacted', 'proposal', 'won', 'lost', 'spam'];
const SPAMWORDS = /\b(viagra|casino|crypto ?airdrop|forex signals?|loan offer|seo services? cheap|backlinks?|bitcoin doubling|adult|escort|porn|betting)\b/i;

function spamCheck(l) {
  const text = [l.name, l.message, l.company].join(' ');
  const links = (text.match(/https?:\/\//gi) || []).length;
  if (l.honey) return 'hidden field filled (bot)';
  if (SPAMWORDS.test(text)) return 'spam words';
  if (links >= 3) return 'too many links';
  if (/[Ѐ-ӿ]{6,}/.test(text) && !/[a-z]{3}/i.test(l.name || '')) return 'unrelated script';
  if (l.message && l.message.length > 30 && !/[aeiou]/i.test(l.message)) return 'gibberish';
  return '';
}

function ruleScore(l) {
  let s = 30, why = [];
  if (l.phone) { s += 15; why.push('phone given'); }
  if (l.email && !/@(gmail|yahoo|outlook|hotmail|rediffmail)\./i.test(l.email)) { s += 10; why.push('company email'); }
  if (l.company) { s += 10; why.push('company named'); }
  if (/(budget|₹|rs\.?|lakh|lac|\d{2,}k)/i.test((l.message || '') + (l.budget || ''))) { s += 10; why.push('budget mentioned'); }
  if (/(urgent|asap|this week|immediately|deadline|launch)/i.test(l.message || '')) { s += 10; why.push('urgent'); }
  if ((l.message || '').length > 120) { s += 10; why.push('detailed need'); }
  if (l.source === 'plan') { s += 10; why.push('made a project plan'); }
  if (l.repeat > 1) { s += 5; why.push('came back again'); }
  return { score: Math.min(100, s), reason: why.join(', ') || 'basic enquiry' };
}

async function aiScore(l) {
  const r = await groq([
    { role: 'system', content: 'You score sales leads for EntraBuild, an Indian software studio (websites from Rs 15,000, apps, custom software, AI tools). Reply ONLY as JSON: {"score":0-100,"reason":"max 15 words"}. High = clear need, budget or timeline, real business, contact details. Low = vague, student homework, job seekers, spam.' },
    { role: 'user', content: JSON.stringify({ source: l.source, service: l.service, budget: l.budget, company: l.company, hasPhone: !!l.phone, hasEmail: !!l.email, message: (l.message || '').slice(0, 800) }) }
  ], 80, 0);
  if (!r) return null;
  try { const j = JSON.parse(r.match(/\{[\s\S]*\}/)[0]); const s = Math.max(0, Math.min(100, Math.round(+j.score))); if (isNaN(s)) return null; return { score: s, reason: clip(j.reason, 120), ai: true }; } catch (e) { return null; }
}

function clean(f, ipHash) {
  const g = k => clip(f[k], k === 'message' ? 3000 : 200);
  const l = {
    source: clip(f.source || 'contact', 30).toLowerCase(), subject: g('subject'),
    name: g('name'), email: g('email').toLowerCase(), phone: g('phone').replace(/[^\d+ -]/g, ''), company: g('company'),
    service: g('service') || g('need') || g('role') || g('who'), budget: g('budget') || g('amount'), message: g('message') || g('summary') || g('details') || g('about'),
    page: g('page'), lang: clip(f.language || f.lang, 10), extra: {}, honey: !!clip(f._honey, 50), ipHash
  };
  for (const [k, v] of Object.entries(f)) if (!(k in l) && !/^_|^(page|language|lang|subject|summary|details|about|amount)$/.test(k) && typeof v !== 'object') { if (Object.keys(l.extra).length < 20) l.extra[clip(k, 40)] = clip(v, 500); }
  return l;
}

async function save(fields, ipHash) {
  const l = clean(fields, ipHash);
  const why = spamCheck(l);
  const dupKey = (l.phone || l.email) ? 'leaddup:' + hash((l.phone.replace(/\D/g, '').slice(-10)) || l.email) : '';
  const now = Date.now();
  if (dupKey) {
    const old = await db.cmd('GET', dupKey);
    if (old) {
      const rec = await db.getJSON('lead:' + old);
      if (rec) {
        rec.repeat = (rec.repeat || 1) + 1; rec.updatedAt = now;
        rec.notes = (rec.notes || []).concat([{ by: 'website', at: now, text: 'Came back (' + l.source + '): ' + (l.message || l.service || '').slice(0, 400) }]).slice(-50);
        if (rec.status === 'lost') rec.status = 'new';
        await db.pipe([['SET', 'lead:' + rec.id, JSON.stringify(rec)], ['ZADD', 'leads', now, rec.id]]);
        return { id: rec.id, merged: true };
      }
    }
  }
  const rec = { id: id(), createdAt: now, updatedAt: now, ...l, status: why ? 'spam' : 'new', spam: !!why, spamWhy: why, owner: '', notes: [], repeat: 1 };
  delete rec.honey;
  const sc = why ? { score: 0, reason: 'spam: ' + why } : ((await aiScore(rec)) || ruleScore(rec));
  rec.score = sc.score; rec.scoreReason = sc.reason; rec.scoreAI = !!sc.ai;
  const ops = [['SET', 'lead:' + rec.id, JSON.stringify(rec)], ['ZADD', 'leads', now, rec.id]];
  if (dupKey && !why) ops.push(['SET', dupKey, rec.id, 'EX', 86400]);
  await db.pipe(ops);
  db.count('stat', why ? 'spam' : 'leads');
  return { id: rec.id, spam: !!why };
}

async function draft(l, channel) {
  const first = (l.name || '').split(' ')[0] || 'there';
  const ai = await groq([
    { role: 'system', content: `You write short, warm, professional replies for EntraBuild (software studio, Chennai; WhatsApp +91 99444 42061, reach@entrabuild.in). Write a ${channel === 'whatsapp' ? 'WhatsApp message under 70 words, no subject' : 'email under 140 words starting with "Subject: ..." on the first line'}. Thank them, reflect their need in one line, propose a 15-minute call with two time options, sign off "EntraBuild team". Never promise prices or dates. No placeholders in brackets.` },
    { role: 'user', content: JSON.stringify({ name: l.name, company: l.company, service: l.service, budget: l.budget, message: (l.message || '').slice(0, 1200) }) }
  ], 300, 0.4);
  if (ai) return ai;
  const need = l.service || 'your project';
  return channel === 'whatsapp'
    ? `Hi ${first}, thank you for reaching out to EntraBuild about ${need}. We'd love to understand it better. Could we do a quick 15-minute call today evening or tomorrow morning? — EntraBuild team`
    : `Subject: Your enquiry about ${need}\n\nHi ${first},\n\nThank you for contacting EntraBuild about ${need}. We've read your message and would like to understand your goals in a short 15-minute call.\n\nWould today evening or tomorrow morning suit you? Reply with a time that works and we'll send an invite.\n\nRegards,\nEntraBuild team\nreach@entrabuild.in · +91 99444 42061`;
}

module.exports = { STATUSES, save, draft, ruleScore, spamCheck };
