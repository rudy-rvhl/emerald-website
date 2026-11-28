/**
 * The Emerald Buildings — Gmail relay (Google Apps Script web app).
 *
 * The website (on Render, where SMTP is blocked) POSTs each maintenance / rental / contact
 * request here over HTTPS; this script sends it with GmailApp from the Gmail account that
 * deployed it (5615emerald@gmail.com). Setup: gmail-relay/README.md.
 *
 * RELAY_SECRET must match the GMAIL_RELAY_SECRET environment variable on Render.
 */
var RELAY_SECRET = '__RELAY_SECRET__';
var SENDER_NAME = 'The Emerald Buildings';
var MAX_ATTACHMENT_BYTES = 18 * 1024 * 1024; // Gmail allows 25 MB per message

function doGet() {
  // health check used by the website at startup; reveals nothing about the account
  return json_({ ok: true, service: 'emerald-gmail-relay' });
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!RELAY_SECRET || RELAY_SECRET.indexOf('__') === 0 || body.secret !== RELAY_SECRET) {
      return json_({ ok: false, error: 'unauthorized' });
    }
    if (!body.to || !body.subject) return json_({ ok: false, error: 'missing to/subject' });

    var options = { name: SENDER_NAME, htmlBody: body.html || undefined };
    if (body.replyTo && body.replyTo.address) options.replyTo = body.replyTo.address;

    var total = 0, blobs = [];
    (body.attachments || []).forEach(function (a) {
      var bytes = Utilities.base64Decode(a.base64);
      total += bytes.length;
      blobs.push(Utilities.newBlob(bytes, a.contentType || 'application/octet-stream', a.filename || 'photo'));
    });
    if (blobs.length && total <= MAX_ATTACHMENT_BYTES) options.attachments = blobs;

    GmailApp.sendEmail(String(body.to), String(body.subject).slice(0, 250), body.text || '', options);
    return json_({ ok: true, attached: options.attachments ? blobs.length : 0 });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Run once from the editor (▶ testSend) to authorize Gmail and receive a test email. */
function testSend() {
  var me = Session.getEffectiveUser().getEmail();
  GmailApp.sendEmail(me, '[Test] The Emerald Buildings — Gmail relay is working', 'The website can now deliver requests to this inbox.', { name: SENDER_NAME });
}
