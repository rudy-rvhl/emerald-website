// Cloudflare Pages Function for the private-viewing form (see maintenance.js).
import { reference, spamReason, validateContact, contactEmail, API_MESSAGES } from '../../lib/forms.mjs';

export async function onRequestPost({ request, env }) {
  const fields = Object.fromEntries([...(await request.formData()).entries()].filter(([, v]) => typeof v === 'string'));
  const t = API_MESSAGES[fields.lang === 'en' ? 'en' : 'fr'];
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  if (spamReason(fields)) return reply(400, { ok: false, error: t.spam });
  const check = validateContact(fields);
  if (!check.ok) return reply(422, { ok: false, error: t.invalid, fields: check.errors });
  if (!env.WEB3FORMS_ACCESS_KEY) return reply(503, { ok: false, error: t.unconfigured });
  const ref = reference('EBV');
  const mail = contactEmail(check.value, ref);
  const res = await fetch('https://api.web3forms.com/submit', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ access_key: env.WEB3FORMS_ACCESS_KEY, subject: mail.subject, from_name: 'The Emerald Buildings website', replyto: check.value.email, message: mail.text }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) return reply(502, { ok: false, error: t.server });
  return reply(200, { ok: true, reference: ref });
}
