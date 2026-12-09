// Small helpers shared by the API functions.
const crypto = require('crypto');
function body(req) {
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  return b && typeof b === 'object' ? b : {};
}
function ip(req) { return String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || String((req.socket && req.socket.remoteAddress) || 'x'); }
function hash(s) { return crypto.createHash('sha256').update(String(s) + (process.env.SUPERADMIN_SECRET || 'eb')).digest('hex').slice(0, 24); }
function id() { return Date.now().toString(36) + crypto.randomBytes(4).toString('hex'); }
function clip(s, n) { return String(s == null ? '' : s).replace(/\u0000/g, '').trim().slice(0, n); }
function send(res, code, obj) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(obj)); }
async function groq(messages, max = 400, temp = 0.3) {
  const key = process.env.GROQ_API_KEY; if (!key) return null;
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 9000);
  try {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body: JSON.stringify({ model: process.env.GROQ_MODEL || 'llama-3.1-8b-instant', temperature: temp, max_tokens: max, messages }) });
    if (!r.ok) return null; const j = await r.json();
    return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content || '').trim() || null;
  } catch (e) { return null; } finally { clearTimeout(t); }
}
module.exports = { body, ip, hash, id, clip, send, groq };
