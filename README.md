# The Emerald Buildings — website

A cinematic "3D scroll" website for The Emerald Buildings, a Montreal real estate company. Scrolling drives one continuous camera move through Montreal: from **Mount Royal at dawn** down into **downtown**, into a **corner office** where a man in a navy double-breasted suit drinks his coffee by the window, then out over **Old Montreal**, along the **Old Port** at golden hour, and up into **Montreal at night**.

French is the default language (Charter of the French language); English lives under `/en/`.

## Quick start

```bash
npm install
npm run build        # generates public/
npm start            # http://localhost:3000
```

## What's inside

| Path | What it is |
|---|---|
| `src/film/` | Real-time Three.js film of Montreal, used as a fallback when `film/frames/` is absent. |
| `film/` | The generated cinematic film (Fal.ai: Nano Banana Pro keyframes + Kling O1 clips): `emerald-film.mp4`, the scroll frame sequence `frames/`, keyframes and the pipeline — see `film/README.md`. |
| `static/` | CSS, scroll engine (`js/site.js`: Lenis smooth scroll, pinned text beats, chapter rail, forms), fonts, posters. |
| `content/journal/` | Blog posts, one Markdown file per language (`*.fr.md`, `*.en.md`) with JSON front matter. |
| `build.mjs` | Static site generator: FR/EN pages, maintenance pages, journal, JSON-LD, sitemap with hreflang, RSS, robots.txt, llms.txt. |
| `server.js` | Serves `public/` and the form API (`/api/maintenance`, `/api/contact`). |
| `lib/forms.mjs` | Validation, spam checks, email content (shared with the Cloudflare functions). |
| `lib/mailer.mjs` | Delivery to the Gmail inbox (Gmail app password, SMTP or Web3Forms). |
| `functions/api/` | Cloudflare Pages Functions version of the form API (Web3Forms). |
| `site.config.mjs` | Domain, phone numbers, inbox. |
| `content/buildings/` | The four buildings (5615, 5616, 5623, 5625 Emerald) and their apartments for rent, one JSON file each. |

## Maintenance requests → your Gmail inbox

The **Entretien / Maintenance** tab opens a tenant request form (name, email, phone, building, unit, category, urgency, description, up to 3 photos, access times, permission to enter). On submit:

- the team inbox receives `[Maintenance – Urgent] 1200 rue X – Unit 402 – Plumbing` with every field, the photos attached and **Reply-To set to the tenant**;
- the tenant receives a confirmation email in their language with a reference number (`EB-261127-XXXX`), also shown on screen;
- honeypot + timing checks and a per-IP rate limit block spam.

**On Render (free plan) the site uses the Gmail relay** in `gmail-relay/` — a Google Apps Script that sends from 5615emerald@gmail.com over HTTPS, because Render's free plan blocks SMTP. Set `GMAIL_RELAY_URL` and `GMAIL_RELAY_SECRET`; see `gmail-relay/README.md`.

On a host that allows SMTP you can instead use a Gmail app password. Configure it in `.env` (copy `.env.example`):

```bash
MAINTENANCE_TO=5615emerald@gmail.com     # default, already set in site.config.mjs
GMAIL_USER=5615emerald@gmail.com         # default
GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx   # Google Account → Security → 2-Step Verification → App passwords
SITE_EMERGENCY_PHONE=514 …               # shown on the page and in confirmations
```

Then prove the link works (logs in to Gmail and sends one test request to `MAINTENANCE_TO`):

```bash
node scripts/test-gmail.mjs
```

The server also checks the Gmail login when it starts (`Mail login OK (gmail)` in the logs) and reports its mail status at `/healthz`.

**Deploying with Gmail delivery.** Gmail sending needs a host that runs Node and allows outbound SMTP to `smtp.gmail.com`. The included `Dockerfile` runs anywhere that accepts one (Render, Railway, Fly.io, a VPS). Set `GMAIL_APP_PASSWORD` (the inbox 5615emerald@gmail.com is already the default), `SITE_URL` and `SITE_EMERGENCY_PHONE` as environment variables in the host's dashboard. Mark the password as a secret, and never commit it.

On static hosting (Cloudflare Pages), the functions in `functions/api/` deliver through Web3Forms instead: create an access key for your Gmail address at web3forms.com and set `WEB3FORMS_ACCESS_KEY` in the project settings (no photo attachments or tenant confirmation on that route).

## Buildings and apartments for rent

Each building has a page in French and English (`/immeubles/5615-emerald/`, `/en/buildings/5615-emerald/`, …), listed on the home page and at `/immeubles/`. Apartments come from `content/buildings/<building>.json`. Add one to the `apartments` list, then run `npm run build`:

```json
{
  "unit": "3",
  "type": "4½",
  "bedrooms": 2,
  "bathrooms": 1,
  "area_sqft": 950,
  "floor": 2,
  "rent": 1895,
  "available": "2027-07-01",
  "status": "available",
  "included": { "fr": ["Chauffage", "Eau chaude"], "en": ["Heating", "Hot water"] },
  "features": { "fr": ["Balcon", "Lave-vaisselle"], "en": ["Balcony", "Dishwasher"] },
  "description": { "fr": "Lumineux, coin sud-est…", "en": "Bright south-east corner unit…" },
  "photos": ["/img/apartments/5615-emerald/3-1.webp", "/img/apartments/5615-emerald/3-2.webp"]
}
```

- Only `unit` is required; every other field is optional and simply hidden when missing.
- `status`: `"available"` shows the unit; anything else (`"rented"`) hides it without deleting it.
- `available`: a past date or no date shows "Now".
- Photos go in `static/img/apartments/<building>/` (WebP or JPG, about 1600 px wide).
- The building's `description`, `features` and `city` fields are at the top of the same file.

Each page has a "Request a viewing" form (the button on a unit pre-selects it). Requests reach the inbox as `[Rental] 5615 Emerald – Unit 3 — Name`, or `– Waiting list` when no unit is chosen. Pages carry `ApartmentComplex` / `Apartment` / `Offer` structured data, so rents and availability can show in search results.

## The Journal (blog)

Add two files to `content/journal/` (French + English, same `key`), then `npm run build`. Front matter:

```json
{ "key": "my-topic", "lang": "fr", "slug": "mon-sujet", "title": "…", "description": "≤160 chars", "excerpt": "…", "date": "2026-12-04", "keywords": ["…"], "faq": [{ "q": "…", "a": "…" }] }
```

Each post gets its own URL, Article + FAQPage + BreadcrumbList + RealEstateAgent schema, canonical and hreflang tags, an RSS entry and a sitemap entry. The build warns when a title or description is too long.

## Testing

```bash
node scripts/smtp-sink.mjs                                                   # terminal 1: local inbox → ./outbox
SMTP_HOST=127.0.0.1 SMTP_PORT=2525 MAINTENANCE_TO=team@example.com \
  RATE_LIMIT_MAX=1000 npm start                                              # terminal 2
npm run verify                                                               # terminal 3: browser checks
```

`npm run verify` drives Chromium through the whole site: film progress and text beats at each chapter, Lenis, the chapter rail, the buildings and journal sections, every building page and a rental inquiry, the maintenance form (validation, photo upload, delivery to the inbox, tenant confirmation, honeypot), the contact form, SEO tags on every post, the sitemap/RSS, mobile layout and the reduced-motion fallback.

`npm run posters` re-renders the poster stills and Open Graph image from the 3D film.

## Before going live

- Set the real domain in `SITE_URL` (canonical URLs, sitemap, Open Graph).
- Set `SITE_PHONE` and `SITE_EMERGENCY_PHONE`.
- Configure the Gmail delivery (above) and send yourself a test request.
