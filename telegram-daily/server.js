const http = require('http');
const https = require('https');

const PORT = process.env.PORT || 3000;
let TOKEN = (process.env.KK8_TELEGRAM_BOT_TOKEN && process.env.KK8_TELEGRAM_BOT_TOKEN !== 'REPLACE_ME') ? process.env.KK8_TELEGRAM_BOT_TOKEN : '';
let CHAT = (process.env.KK8_TELEGRAM_CHAT_ID && process.env.KK8_TELEGRAM_CHAT_ID !== 'REPLACE_ME') ? process.env.KK8_TELEGRAM_CHAT_ID : '';
const SEND_SECRET = process.env.SEND_SECRET || '';

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}
function authorized(req) {
  const h=req.headers['x-send-secret']; return !!h && ((SEND_SECRET && h===SEND_SECRET) || (TOKEN && h===TOKEN));
}
function telegram(method, payload) {
  return new Promise((resolve, reject) => {
    const data = payload ? JSON.stringify(payload) : null;
    const req = https.request({
      hostname: 'api.telegram.org',
      path: `/bot${TOKEN}/${method}`,
      method: payload ? 'POST' : 'GET',
      headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {},
      timeout: 15000,
    }, (r) => {
      let chunks = '';
      r.on('data', c => chunks += c);
      r.on('end', () => {
        try { resolve({ status: r.statusCode, body: JSON.parse(chunks) }); }
        catch { resolve({ status: r.statusCode, body: { ok: false, description: 'bad telegram response' } }); }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('telegram timeout')));
    if (data) req.write(data);
    req.end();
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'GET' && url.pathname === '/health') {
    return sendJson(res, 200, { ok: true, service: 'kk8-telegram-daily', token_set: !!TOKEN, chat_id_set: !!CHAT });
  }
  if (req.method === 'POST' && url.pathname === '/settoken') {
    const t = req.headers['x-send-secret'] || '';
    if (!t) return sendJson(res, 400, { ok: false, error: 'token header required' });
    if (TOKEN && TOKEN !== t) return sendJson(res, 403, { ok: false, error: 'token already set' });
    TOKEN = t;
    try { const r = await telegram('getMe', null); if (!r.body.ok) { TOKEN=''; return sendJson(res, 502, { ok:false, error: r.body.description||'telegram error' }); }
      return sendJson(res, 200, { ok:true, bot: r.body.result.username }); } catch(e){ TOKEN=''; return sendJson(res,502,{ok:false,error:'telegram request failed'}); }
  }
  if (req.method === 'POST' && url.pathname === '/setchat') {
    if (!authorized(req)) return sendJson(res, 401, { ok: false, error: 'unauthorized' });
    let raw=''; req.on('data',c=>raw+=c); req.on('end',()=>{ try{CHAT=String(JSON.parse(raw||'{}').chat_id||'');}catch{} return sendJson(res,200,{ok:true,chat_id_set:!!CHAT}); }); return;
  }
  if (url.pathname === '/send' || url.pathname === '/getupdates') {
    if (!authorized(req)) return sendJson(res, 401, { ok: false, error: 'unauthorized' });
    if (!TOKEN) return sendJson(res, 500, { ok: false, error: 'KK8_TELEGRAM_BOT_TOKEN not set in Render env' });
    try {
      if (req.method === 'GET' && url.pathname === '/getupdates') {
        const r = await telegram('getUpdates', null);
        if (!r.body.ok) return sendJson(res, 502, { ok: false, error: r.body.description || 'telegram error' });
        const chats = [];
        for (const u of r.body.result || []) {
          const m = u.message || u.edited_message;
          if (m && m.chat) chats.push({ chat_id: m.chat.id, username: m.chat.username || null, first_name: m.chat.first_name || null, text: (m.text || '').slice(0, 50) });
        }
        return sendJson(res, 200, { ok: true, chats });
      }
      if (req.method === 'POST' && url.pathname === '/send') {
        if (!CHAT) return sendJson(res, 500, { ok: false, error: 'KK8_TELEGRAM_CHAT_ID not set in Render env' });
        let raw = '';
        req.on('data', c => { raw += c; if (raw.length > 20000) req.destroy(); });
        req.on('end', async () => {
          let message = '';
          try { message = JSON.parse(raw || '{}').message || ''; } catch {}
          if (!message) return sendJson(res, 400, { ok: false, error: 'message required' });
          try {
            const r = await telegram('sendMessage', { chat_id: CHAT, text: String(message).slice(0, 4096) });
            if (!r.body.ok) return sendJson(res, 502, { ok: false, error: r.body.description || 'telegram error' });
            return sendJson(res, 200, { ok: true, message_id: r.body.result.message_id });
          } catch (e) { return sendJson(res, 502, { ok: false, error: 'telegram request failed' }); }
        });
        return;
      }
    } catch (e) { return sendJson(res, 502, { ok: false, error: 'telegram request failed' }); }
  }
  return sendJson(res, 404, { ok: false, error: 'not found' });
});
server.listen(PORT, () => console.log(`kk8-telegram-daily listening on ${PORT}`));
