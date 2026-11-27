// Cloudflare Pages Function — same endpoint as server.js, for static hosting.
// Delivers through Web3Forms (Workers cannot open SMTP connections).
// Set WEB3FORMS_ACCESS_KEY (created for your Gmail address) in the Pages project settings.
import { reference, spamReason, validateMaintenance, maintenanceEmail, API_MESSAGES } from '../../lib/forms.mjs';

export async function onRequestPost({ request, env }) {
  const form = await request.formData();
  const fields = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === 'string'));
  const photos = form.getAll('photos').filter((f) => typeof f !== 'string' && f.size > 0);
  const t = API_MESSAGES[fields.lang === 'en' ? 'en' : 'fr'];
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  if (spamReason(fields)) return reply(400, { ok: false, error: t.spam });
  const check = validateMaintenance(fields);
  if (!check.ok) return reply(422, { ok: false, error: t.invalid, fields: check.errors });
  if (!env.WEB3FORMS_ACCESS_KEY) return reply(503, { ok: false, error: t.unconfigured });
  const ref = reference('EB');
  const mail = maintenanceEmail(check.value, ref, 0);
  const note = photos.length ? `\n\n(${photos.length} photo(s) selected — ask the tenant to reply to this email with them.)` : '';
  const res = await fetch('https://api.web3forms.com/submit', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ access_key: env.WEB3FORMS_ACCESS_KEY, subject: mail.subject, from_name: 'The Emerald Buildings website', replyto: check.value.email, message: mail.text + note }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) return reply(502, { ok: false, error: t.server });
  return reply(200, { ok: true, reference: ref });
}
