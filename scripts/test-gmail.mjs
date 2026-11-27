// Proves the Gmail link works: logs in to Gmail with the app password and sends one test request
// to MAINTENANCE_TO, formatted exactly like a real tenant request.
//   node scripts/test-gmail.mjs            (reads .env or the host's environment variables)
import fs from 'node:fs';

if (fs.existsSync('.env')) {
  for (const line of fs.readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const { send, pickTransport, inboxFor, verifyTransport } = await import('../lib/mailer.mjs');
const { reference, maintenanceEmail } = await import('../lib/forms.mjs');

const missing = ['MAINTENANCE_TO', 'GMAIL_USER', 'GMAIL_APP_PASSWORD'].filter((k) => !process.env[k]);
if (missing.length) { console.error(`Missing: ${missing.join(', ')} (see .env.example)`); process.exit(1); }

try {
  const v = await verifyTransport();
  console.log(`✓ Logged in to Gmail as ${process.env.GMAIL_USER} (${v.transport})`);
} catch (e) {
  if (['EDNS', 'ENOTFOUND', 'ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET', 'ESOCKET', 'ECONNECTION'].includes(e.code) || /ENOTFOUND|ECONNREFUSED|ETIMEDOUT|timeout/i.test(e.message)) {
    console.error(`✗ Cannot reach Gmail's mail server from this machine (${e.code}). The host must allow outbound SMTP to smtp.gmail.com (port 465 or 587).`);
  } else {
    console.error(`✗ Gmail refused the login: ${e.message}`);
    console.error('  Check that 2-Step Verification is on and that GMAIL_APP_PASSWORD is an App password, not your normal password.');
  }
  process.exit(1);
}
const ref = reference('EB-TEST');
const mail = maintenanceEmail({
  lang: 'fr', name: 'Test — The Emerald Buildings website', email: process.env.GMAIL_USER, phone: '514 000 0000',
  building: 'Test building', unit: '000', category: 'other', urgency: 'routine',
  description: 'This is a test sent by scripts/test-gmail.mjs to confirm maintenance requests reach this inbox.',
  access_times: '', permission_to_enter: 'no',
}, ref, 0);
await send({ to: inboxFor('maintenance'), ...mail });
console.log(`✓ Test request ${ref} sent to ${inboxFor('maintenance')} via ${pickTransport()} — check that inbox.`);
