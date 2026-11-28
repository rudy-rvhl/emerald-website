// Delivery of form submissions to the team's Gmail inbox.
//
// Transports (picked automatically from environment variables, or forced with MAIL_TRANSPORT):
//   gmail-relay  GMAIL_RELAY_URL + GMAIL_RELAY_SECRET (Google Apps Script web app in gmail-relay/ — HTTPS only,
//                works on hosts that block SMTP such as Render's free plan; sends from the Gmail account itself)
//   gmail      GMAIL_USER + GMAIL_APP_PASSWORD   (Google account with 2-Step Verification -> App passwords)
//   smtp       SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_SECURE
//   web3forms  WEB3FORMS_ACCESS_KEY               (key created for the Gmail address at web3forms.com; no attachments)
//   outbox     development only: writes .eml files to ./outbox instead of sending
//
// MAINTENANCE_TO  inbox that receives maintenance requests (default: site.config.mjs → 5615emerald@gmail.com)
// CONTACT_TO      inbox for private-viewing requests (defaults to MAINTENANCE_TO)
// MAIL_FROM       sender address (defaults to GMAIL_USER / SMTP_USER)
import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import site from '../site.config.mjs';

const env = process.env;
// Gmail account used to send: defaults to the site's inbox (5615emerald@gmail.com) — only the app password must be provided.
const gmailUser = () => (env.GMAIL_USER || site.inbox).trim();

export function pickTransport() {
  if (env.MAIL_TRANSPORT) return env.MAIL_TRANSPORT;
  if (env.GMAIL_RELAY_URL && env.GMAIL_RELAY_SECRET) return 'gmail-relay';
  if (env.GMAIL_APP_PASSWORD) return 'gmail';
  if (env.SMTP_HOST) return 'smtp';
  if (env.WEB3FORMS_ACCESS_KEY) return 'web3forms';
  return env.NODE_ENV === 'production' ? 'none' : 'outbox';
}

let transporter = null;
function nodemailerTransport(kind) {
  if (transporter) return transporter;
  if (kind === 'gmail') {
    // Google shows app passwords as four groups of four letters; spaces are not part of the password
    transporter = nodemailer.createTransport({ service: 'gmail', auth: { user: gmailUser(), pass: env.GMAIL_APP_PASSWORD.replace(/\s+/g, '') } });
  } else if (kind === 'smtp') {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST, port: Number(env.SMTP_PORT || 587), secure: env.SMTP_SECURE === 'true',
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
      tls: env.SMTP_INSECURE_TLS === 'true' ? { rejectUnauthorized: false } : undefined,
    });
  } else if (kind === 'outbox') {
    transporter = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' });
  }
  return transporter;
}

/** Checks the login with the mail server without sending anything. */
export async function verifyTransport() {
  const kind = pickTransport();
  if (kind === 'gmail-relay') {
    const res = await fetch(env.GMAIL_RELAY_URL, { redirect: 'follow' });
    const data = await res.json().catch(() => ({}));
    if (!data.ok) throw new Error(`relay did not answer (HTTP ${res.status}) — check GMAIL_RELAY_URL and that the web app is deployed for "Anyone"`);
    return { transport: kind, verified: true };
  }
  if (kind === 'web3forms' || kind === 'none') return { transport: kind, verified: false };
  await nodemailerTransport(kind).verify();
  return { transport: kind, verified: true };
}

export function inboxFor(kind) {
  return kind === 'contact' ? env.CONTACT_TO || env.MAINTENANCE_TO || site.inbox : env.MAINTENANCE_TO || site.inbox;
}

/** Sends one message. `to` defaults to the team inbox. Returns { transport, id }. */
export async function send({ to, subject, text, html, replyTo, attachments = [] }) {
  const kind = pickTransport();
  if (kind === 'none') throw Object.assign(new Error('Mail transport not configured'), { code: 'UNCONFIGURED' });
  if (!to) throw Object.assign(new Error('MAINTENANCE_TO is not set'), { code: 'UNCONFIGURED' });

  if (kind === 'gmail-relay') {
    const files = attachments.map((a) => ({ filename: a.filename, contentType: a.contentType, base64: Buffer.from(a.content).toString('base64') }));
    const res = await fetch(env.GMAIL_RELAY_URL, {
      method: 'POST',
      redirect: 'follow', // Apps Script answers through a redirect to googleusercontent.com
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: env.GMAIL_RELAY_SECRET, to, subject, text, html, replyTo, attachments: files }),
    });
    const data = await res.json().catch(() => ({}));
    if (!data.ok) throw new Error(`Gmail relay: ${data.error || `HTTP ${res.status}`}`);
    return { transport: kind, attached: data.attached };
  }

  if (kind === 'web3forms') {
    // Web3Forms delivers to the inbox the access key was created for; it cannot carry attachments
    // or send the tenant confirmation, so those are skipped on this transport.
    if (to !== inboxFor('maintenance') && to !== inboxFor('contact')) return { transport: kind, skipped: true };
    const res = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ access_key: env.WEB3FORMS_ACCESS_KEY, subject, from_name: 'The Emerald Buildings website', replyto: replyTo?.address, message: text }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(`Web3Forms: ${data.message || res.status}`);
    return { transport: kind, id: data.data?.id };
  }

  const from = env.MAIL_FROM || (kind === 'gmail' ? gmailUser() : env.SMTP_USER) || 'website@localhost';
  const info = await nodemailerTransport(kind).sendMail({
    from: { name: 'The Emerald Buildings', address: from },
    to, subject, text, html, replyTo, attachments,
  });
  if (kind === 'outbox') {
    const dir = path.resolve('outbox');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${Date.now()}-${subject.replace(/[^\w-]+/g, '_').slice(0, 80)}.eml`);
    fs.writeFileSync(file, info.message);
    console.log(`[outbox] ${subject} -> ${to} (${path.relative(process.cwd(), file)})`);
  }
  return { transport: kind, id: info.messageId };
}
