# Gmail relay (free, works on Render's free plan)

Render's free plan blocks SMTP, so the website sends each request over HTTPS to this small
Google Apps Script, which sends it with Gmail from **5615emerald@gmail.com** (photos attached,
Reply-To set to the tenant, tenant confirmation included). Gmail's limit for a regular account
is about 100 recipients a day.

## Setup (about 5 minutes, once)

1. Sign in to Google as **5615emerald@gmail.com** and open <https://script.google.com> → **New project**.
   Rename it "Emerald Gmail relay".
2. Delete the sample code and paste the whole of `Code.personal.gs` (your copy, with the secret
   already filled in — it is never committed to GitHub). Click **Save**.
3. In the toolbar choose the function **testSend** → **Run**. Approve the permissions
   (Review permissions → choose 5615emerald@gmail.com → Advanced → Go to "Emerald Gmail relay" → Allow).
   A test email arrives in the inbox.
4. **Deploy → New deployment** → gear icon → **Web app**.
   - Execute as: **Me (5615emerald@gmail.com)**
   - Who has access: **Anyone**
   Click **Deploy** and copy the **Web app URL** (ends in `/exec`).
5. On Render set `GMAIL_RELAY_URL` to that URL (`GMAIL_RELAY_SECRET` is already set) and redeploy.
   The server log then shows `Mail login OK (gmail-relay)`.

"Anyone" only means the URL can be called; every request must carry the secret, otherwise the
script refuses it. To rotate the secret, change it in both places (the script's `RELAY_SECRET`
and Render's `GMAIL_RELAY_SECRET`) and create a new deployment version.

`Code.gs` is the template (placeholder secret). `scripts/mock-gmail-relay.mjs` imitates the
relay locally for the test suite.
