// The Emerald Buildings — static site + form API.
//   npm run build && npm start      ->  http://localhost:3000
// Environment: see .env.example (mail transport and inbox addresses).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import Busboy from 'busboy';
import { reference, spamReason, validateMaintenance, validateContact, maintenanceEmail, maintenanceConfirmation, contactEmail, API_MESSAGES } from './lib/forms.mjs';
import { send, pickTransport, inboxFor, verifyTransport } from './lib/mailer.mjs';

// load .env if present (no dependency)
if (fs.existsSync('.env')) {
  for (const line of fs.readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const PORT = Number(process.env.PORT || 3000);
const PUBLIC = path.resolve('public');
const MAX_FILES = 3, MAX_FILE_BYTES = 8 * 1024 * 1024;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif',
  '.woff2': 'font/woff2', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon', '.mp4': 'video/mp4',
};

// ---------------------------------------------------------------- rate limiting (per IP, in memory)
const hits = new Map();
function limited(ip, max = Number(process.env.RATE_LIMIT_MAX || 6), windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(ip, list);
  return list.length > max;
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function parseForm(req) {
  return new Promise((resolve, reject) => {
    const fields = {}, files = [];
    let tooBig = false;
    const bb = Busboy({ headers: req.headers, limits: { files: MAX_FILES, fileSize: MAX_FILE_BYTES, fields: 40, fieldSize: 20000 } });
    bb.on('field', (name, val) => { fields[name] = val; });
    bb.on('file', (name, stream, info) => {
      const chunks = [];
      stream.on('data', (c) => chunks.push(c));
      stream.on('limit', () => { tooBig = true; });
      stream.on('end', () => {
        const buf = Buffer.concat(chunks);
        if (buf.length && /^image\//.test(info.mimeType) && !tooBig) files.push({ filename: path.basename(info.filename || 'photo').slice(0, 100), contentType: info.mimeType, content: buf });
      });
    });
    bb.on('filesLimit', () => { tooBig = true; });
    bb.on('error', reject);
    bb.on('close', () => resolve({ fields, files, tooBig }));
    req.pipe(bb);
  });
}

async function handleForm(req, res, kind) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  let parsed;
  try { parsed = await parseForm(req); } catch { return json(res, 400, { ok: false, error: API_MESSAGES.fr.invalid }); }
  const { fields, files, tooBig } = parsed;
  const t = API_MESSAGES[fields.lang === 'en' ? 'en' : 'fr'];
  if (limited(ip)) return json(res, 429, { ok: false, error: t.rate });
  const spam = spamReason(fields);
  if (spam) { console.warn(`[${kind}] rejected as spam (${spam}) from ${ip}`); return json(res, 400, { ok: false, error: t.spam }); }
  if (tooBig) return json(res, 413, { ok: false, error: t.invalid });

  const check = kind === 'maintenance' ? validateMaintenance(fields) : validateContact(fields);
  if (!check.ok) return json(res, 422, { ok: false, error: t.invalid, fields: check.errors });
  const v = check.value;
  const transport = pickTransport();
  const to = inboxFor(kind) || (transport === 'outbox' ? 'team-inbox@localhost' : '');
  if (transport === 'none' || !to) {
    console.error(`[${kind}] mail not configured: set MAINTENANCE_TO and a transport (see .env.example)`);
    return json(res, 503, { ok: false, error: t.unconfigured });
  }

  const ref = reference(kind === 'maintenance' ? 'EB' : 'EBV');
  try {
    if (kind === 'maintenance') {
      const mail = maintenanceEmail(v, ref, files.length);
      await send({ to, ...mail, attachments: files });
      // tenant confirmation — never block the request on it
      const conf = maintenanceConfirmation(v, ref, process.env.SITE_EMERGENCY_PHONE || '');
      send({ to: v.email, ...conf }).catch((e) => console.error(`[maintenance] confirmation to tenant failed: ${e.message}`));
    } else {
      await send({ to, ...contactEmail(v, ref) });
    }
    console.log(`[${kind}] ${ref} delivered via ${transport}`);
    return json(res, 200, { ok: true, reference: ref });
  } catch (e) {
    console.error(`[${kind}] delivery failed: ${e.message}`);
    return json(res, 502, { ok: false, error: t.server });
  }
}

// ---------------------------------------------------------------- static files
function serveStatic(req, res) {
  let urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = path.join(PUBLIC, urlPath);
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    if (!urlPath.endsWith('/')) { res.writeHead(301, { Location: urlPath + '/' }); return res.end(); }
    file = path.join(file, 'index.html');
  }
  if (!fs.existsSync(file)) {
    const nf = path.join(PUBLIC, '404.html');
    res.writeHead(404, { 'Content-Type': TYPES['.html'] });
    return res.end(fs.existsSync(nf) ? fs.readFileSync(nf) : 'Not found');
  }
  const ext = path.extname(file).toLowerCase();
  const immutable = /^\/(fonts|film)\//.test(urlPath);
  res.writeHead(200, {
    'Content-Type': TYPES[ext] || 'application/octet-stream',
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (req.method === 'POST' && pathname === '/api/maintenance') return handleForm(req, res, 'maintenance');
  if (req.method === 'POST' && pathname === '/api/contact') return handleForm(req, res, 'contact');
  if (pathname === '/healthz') return json(res, 200, { ok: true, mail: pickTransport(), inbox: inboxFor('maintenance') ? 'set' : 'missing' });
  if (pathname.startsWith('/api/')) return json(res, 405, { ok: false });
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  serveStatic(req, res);
});

if (!fs.existsSync(PUBLIC)) console.warn('public/ is missing — run `npm run build` first.');
server.listen(PORT, () => {
  console.log(`The Emerald Buildings → http://localhost:${PORT}  (mail transport: ${pickTransport()}, maintenance inbox: ${inboxFor('maintenance') || 'NOT SET'})`);
  // fail loudly at boot if the Gmail login is wrong, instead of on a tenant's first request
  verifyTransport()
    .then((r) => r.verified && console.log(`Mail login OK (${r.transport})`))
    .catch((e) => console.error(`MAIL LOGIN FAILED (${pickTransport()}): ${e.message}`));
});
