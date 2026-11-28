// Pure form logic shared by the Node server (server.js) and the Cloudflare Pages Functions (functions/api/*).
// No Node-only APIs here.

export const CATEGORIES = {
  plumbing: { en: 'Plumbing', fr: 'Plomberie' },
  electrical: { en: 'Electrical', fr: 'Électricité' },
  heating: { en: 'Heating / AC', fr: 'Chauffage / climatisation' },
  appliances: { en: 'Appliances', fr: 'Électroménagers' },
  locks: { en: 'Doors & locks', fr: 'Portes & serrures' },
  pests: { en: 'Pests', fr: 'Parasites' },
  common: { en: 'Common areas', fr: 'Aires communes' },
  other: { en: 'Other', fr: 'Autre' },
};
export const URGENCIES = {
  emergency: { en: 'Emergency', fr: 'Urgence' },
  urgent: { en: 'Urgent', fr: 'Urgent' },
  routine: { en: 'Routine', fr: 'Courant' },
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const clean = (v, max = 2000) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
const oneLine = (v, max = 200) => clean(v, max).replace(/[\r\n]+/g, ' ');
const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function reference(prefix = 'EB', date = new Date()) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(4);
  globalThis.crypto.getRandomValues(bytes);
  const rand = [...bytes].map((b) => alphabet[b % alphabet.length]).join('');
  const d = date.toISOString().slice(2, 10).replace(/-/g, '');
  return `${prefix}-${d}-${rand}`;
}

/** Spam checks: honeypot filled, or submitted faster than a human could. Returns a reason or null. */
export function spamReason(fields, now = Date.now()) {
  if (clean(fields.company_website)) return 'honeypot';
  const started = Number(fields._started);
  if (started && now - started < 2500) return 'too-fast';
  return null;
}

export function validateMaintenance(f) {
  const errors = {};
  const v = {
    lang: f.lang === 'en' ? 'en' : 'fr',
    name: oneLine(f.name, 120),
    email: oneLine(f.email, 200).toLowerCase(),
    phone: oneLine(f.phone, 40),
    building: oneLine(f.building, 200),
    unit: oneLine(f.unit, 40),
    category: oneLine(f.category, 40),
    urgency: oneLine(f.urgency, 40),
    description: clean(f.description, 5000),
    access_times: oneLine(f.access_times, 300),
    permission_to_enter: oneLine(f.permission_to_enter, 10),
  };
  if (!v.name) errors.name = 'required';
  if (!EMAIL_RE.test(v.email)) errors.email = 'invalid';
  if (v.phone.replace(/\D/g, '').length < 10) errors.phone = 'invalid';
  if (!v.building) errors.building = 'required';
  if (!v.unit) errors.unit = 'required';
  if (!CATEGORIES[v.category]) errors.category = 'invalid';
  if (!URGENCIES[v.urgency]) errors.urgency = 'invalid';
  if (v.description.length < 15) errors.description = 'too-short';
  if (!['yes', 'no'].includes(v.permission_to_enter)) errors.permission_to_enter = 'required';
  return { ok: Object.keys(errors).length === 0, errors, value: v };
}

export function validateContact(f) {
  const errors = {};
  const v = {
    lang: f.lang === 'en' ? 'en' : 'fr',
    name: oneLine(f.name, 120),
    email: oneLine(f.email, 200).toLowerCase(),
    phone: oneLine(f.phone, 40),
    interest: oneLine(f.interest, 120),
    message: clean(f.message, 5000),
    building: oneLine(f.building, 120),
    unit: oneLine(f.unit, 40),
    move_in: /^\d{4}-\d{2}-\d{2}$/.test(oneLine(f.move_in, 10)) ? oneLine(f.move_in, 10) : '',
  };
  if (!v.name) errors.name = 'required';
  if (!EMAIL_RE.test(v.email)) errors.email = 'invalid';
  if (v.message.length < 10) errors.message = 'too-short';
  return { ok: Object.keys(errors).length === 0, errors, value: v };
}

function table(rows) {
  const tr = rows.map(([k, val]) => `<tr><td style="padding:8px 14px 8px 0;color:#6b6f6c;font:12px/1.4 Arial,sans-serif;text-transform:uppercase;letter-spacing:.08em;vertical-align:top;white-space:nowrap">${escHtml(k)}</td><td style="padding:8px 0;font:15px/1.5 Arial,sans-serif;color:#121412;white-space:pre-wrap">${escHtml(val || '—')}</td></tr>`).join('');
  return `<table role="presentation" cellspacing="0" cellpadding="0" style="border-collapse:collapse">${tr}</table>`;
}
function frame(title, inner, ref) {
  return `<div style="background:#f4f2ec;padding:24px"><div style="max-width:620px;margin:0 auto;background:#ffffff;border-top:4px solid #1f8a66;padding:28px 32px">
<p style="margin:0 0 4px;font:11px Arial,sans-serif;letter-spacing:.22em;color:#1f8a66;text-transform:uppercase">The Emerald Buildings</p>
<h1 style="margin:0 0 6px;font:500 24px Georgia,serif;color:#121412">${escHtml(title)}</h1>
${ref ? `<p style="margin:0 0 22px;font:13px Arial,sans-serif;color:#6b6f6c">Ref. ${escHtml(ref)}</p>` : ''}
${inner}</div></div>`;
}

/** Email to the team inbox for a maintenance request. */
export function maintenanceEmail(v, ref, photoCount = 0) {
  const urg = URGENCIES[v.urgency].en, cat = CATEGORIES[v.category].en;
  const subject = `[Maintenance – ${urg}] ${v.building} – Unit ${v.unit} – ${cat}`;
  const rows = [
    ['Reference', ref], ['Urgency', urg], ['Category', cat], ['Building', v.building], ['Unit', v.unit],
    ['Tenant', v.name], ['Email', v.email], ['Phone', v.phone],
    ['Permission to enter', v.permission_to_enter === 'yes' ? 'Yes — may enter if absent' : 'No — tenant must be present'],
    ['Access times', v.access_times], ['Photos', photoCount ? `${photoCount} attached` : 'None'], ['Language', v.lang === 'fr' ? 'Français' : 'English'],
    ['Description', v.description],
  ];
  const text = rows.map(([k, val]) => `${k}: ${val || '—'}`).join('\n');
  return { subject, text, html: frame(`Maintenance request — ${urg}`, table(rows), ref), replyTo: { name: v.name, address: v.email } };
}

/** Confirmation sent to the tenant, in their language. */
export function maintenanceConfirmation(v, ref, emergencyPhone = '') {
  const fr = v.lang === 'fr';
  const cat = CATEGORIES[v.category][v.lang], urg = URGENCIES[v.urgency][v.lang];
  const subject = fr ? `Demande d’entretien reçue — ${ref}` : `Maintenance request received — ${ref}`;
  const intro = fr
    ? `Bonjour ${v.name},\n\nNous avons bien reçu votre demande d’entretien. Votre numéro de référence est ${ref}. Notre équipe vous contactera pour planifier l’intervention.`
    : `Hello ${v.name},\n\nWe have received your maintenance request. Your reference number is ${ref}. Our team will contact you to schedule the visit.`;
  const emerg = fr
    ? `En cas d’urgence (fuite d’eau importante, odeur de gaz, incendie), appelez le 911${emergencyPhone ? `, puis notre ligne d’urgence au ${emergencyPhone}` : ''}.`
    : `In an emergency (major water leak, gas smell, fire), call 911${emergencyPhone ? `, then our emergency line at ${emergencyPhone}` : ''}.`;
  const rows = fr
    ? [['Immeuble', v.building], ['Logement', v.unit], ['Catégorie', cat], ['Urgence', urg], ['Description', v.description]]
    : [['Building', v.building], ['Unit', v.unit], ['Category', cat], ['Urgency', urg], ['Description', v.description]];
  const sign = fr ? '— L’équipe The Emerald Buildings' : '— The Emerald Buildings team';
  const text = `${intro}\n\n${rows.map(([k, val]) => `${k}: ${val}`).join('\n')}\n\n${emerg}\n\n${sign}`;
  const html = frame(fr ? 'Demande reçue' : 'Request received', `<p style="font:15px/1.6 Arial,sans-serif;color:#121412;white-space:pre-wrap">${escHtml(intro)}</p>${table(rows)}<p style="font:13px/1.6 Arial,sans-serif;color:#8a3b30;margin-top:22px">${escHtml(emerg)}</p><p style="font:14px Georgia,serif;color:#121412;margin-top:22px">${escHtml(sign)}</p>`, ref);
  return { subject, text, html };
}

export function contactEmail(v, ref) {
  // rental inquiries come from a building page and carry the building (and possibly the unit)
  const rental = !!v.building;
  const subject = rental
    ? `[Rental] ${v.building}${v.unit ? ` – Unit ${v.unit}` : ' – Waiting list'} — ${v.name}`
    : `[Private viewing] ${v.name} — ${v.interest || 'General'}`;
  const rows = [['Reference', ref], ['Name', v.name], ['Email', v.email], ['Phone', v.phone]];
  if (rental) rows.push(['Building', v.building], ['Unit', v.unit || 'Any (waiting list)'], ['Move-in', v.move_in]);
  else rows.push(['Interest', v.interest]);
  rows.push(['Language', v.lang === 'fr' ? 'Français' : 'English'], ['Message', v.message]);
  return { subject, text: rows.map(([k, val]) => `${k}: ${val || '—'}`).join('\n'), html: frame(rental ? 'Rental inquiry' : 'Private viewing request', table(rows), ref), replyTo: { name: v.name, address: v.email } };
}

export const API_MESSAGES = {
  fr: { invalid: 'Certains champs sont invalides. Vérifiez le formulaire.', spam: 'Envoi refusé.', server: 'L’envoi a échoué. Réessayez dans un instant.', rate: 'Trop de demandes. Réessayez dans quelques minutes.', unconfigured: 'Le formulaire n’est pas encore relié à notre boîte de réception.' },
  en: { invalid: 'Some fields are invalid. Please check the form.', spam: 'Submission refused.', server: 'Sending failed. Please try again in a moment.', rate: 'Too many requests. Please try again in a few minutes.', unconfigured: 'This form is not connected to our inbox yet.' },
};
