// Local stand-in for the Apps Script relay (gmail-relay/Code.gs), for tests only.
// Behaves like Apps Script: POST /exec is answered with a 302 to a GET URL that returns the JSON result.
// Messages are forwarded to the local SMTP sink (scripts/smtp-sink.mjs) so tests can inspect them.
//   RELAY_SECRET=test node scripts/mock-gmail-relay.mjs   -> http://127.0.0.1:4545/exec
import http from 'node:http';
import nodemailer from 'nodemailer';

const SECRET = process.env.RELAY_SECRET || 'test';
const sink = nodemailer.createTransport({ host: '127.0.0.1', port: 2525, secure: false, ignoreTLS: true });
const results = new Map();
let n = 0;

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET' && url.pathname === '/exec') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{"ok":true,"service":"emerald-gmail-relay"}'); }
  if (req.method === 'GET' && url.pathname === '/echo') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(results.get(url.searchParams.get('id')) || '{"ok":false}'); }
  if (req.method === 'POST' && url.pathname === '/exec') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', async () => {
      const id = String(++n);
      let out;
      try {
        const b = JSON.parse(Buffer.concat(chunks).toString());
        if (b.secret !== SECRET) out = { ok: false, error: 'unauthorized' };
        else {
          await sink.sendMail({ from: { name: 'The Emerald Buildings', address: 'relay@gmail.test' }, to: b.to, subject: b.subject, text: b.text, html: b.html, replyTo: b.replyTo?.address,
            attachments: (b.attachments || []).map((a) => ({ filename: a.filename, contentType: a.contentType, content: Buffer.from(a.base64, 'base64') })) });
          out = { ok: true, attached: (b.attachments || []).length };
        }
      } catch (e) { out = { ok: false, error: e.message }; }
      results.set(id, JSON.stringify(out));
      res.writeHead(302, { Location: `/echo?id=${id}` });
      res.end();
    });
    return;
  }
  res.writeHead(404); res.end();
}).listen(4545, '127.0.0.1', () => console.log('[mock relay] http://127.0.0.1:4545/exec'));
