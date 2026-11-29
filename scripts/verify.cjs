// End-to-end checks in a real browser (Playwright + Chromium).
//   Terminal 1: node scripts/smtp-sink.mjs
//   Terminal 2: SMTP_HOST=127.0.0.1 SMTP_PORT=2525 MAINTENANCE_TO=team-inbox@example.com npm start
//   Terminal 3: node scripts/verify.cjs
const { chromium, devices } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUTBOX = path.resolve(__dirname, '../outbox');
const SHOTS = process.env.SHOTS_DIR || path.resolve(__dirname, '../.verify');
fs.mkdirSync(SHOTS, { recursive: true });
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? '  ✓' : '  ✗'} ${msg}`); if (!cond) failures++; };
const outbox = () => (fs.existsSync(OUTBOX) ? fs.readdirSync(OUTBOX).filter((f) => f.endsWith('.eml')).sort() : []);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// decode RFC 2047 encoded-words (=?UTF-8?Q?...?= / =?UTF-8?B?...?=) in email headers
const decodeHeader = (h) => h.replace(/\r?\n\s+/g, ' ').replace(/=\?UTF-8\?([QB])\?([^?]*)\?=\s*/gi, (_, enc, txt) => enc.toUpperCase() === 'B'
  ? Buffer.from(txt, 'base64').toString('utf8')
  : Buffer.from(txt.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/gi, (m, x) => String.fromCharCode(parseInt(x, 16))), 'latin1').toString('utf8'));
const subjectOf = (eml) => decodeHeader((eml.match(/^Subject: (.*(?:\r?\n[ \t].*)*)/m) || [])[1] || '');

async function settle(page) {
  let prev = -1;
  for (let i = 0; i < 60; i++) {
    const y = await page.evaluate(() => scrollY);
    if (Math.abs(y - prev) < 1) return y;
    prev = y;
    await page.waitForTimeout(150);
  }
  return prev;
}
async function wheelTo(page, target) {
  // real wheel input (Lenis has momentum, so wait for each glide to settle before measuring)
  for (let i = 0; i < 60; i++) {
    const y = await settle(page);
    const d = target - y;
    if (Math.abs(d) < 30) break;
    await page.mouse.wheel(0, Math.max(-1500, Math.min(1500, d)));
  }
  await page.waitForTimeout(1200);
}

(async () => {
  const browser = await chromium.launch({ args: GL });

  // ------------------------------------------------------------ 1. cinematic home page
  console.log('\nHome page — scroll-driven film');
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForFunction(() => document.querySelector('.film-ready'), null, { timeout: 180000 });
    ok(await page.evaluate(() => !document.documentElement.classList.contains('no-film')), 'film is running (no fallback)');
    ok(await page.evaluate(() => document.documentElement.classList.contains('lenis')), 'Lenis smooth scroll is active');
    const total = await page.evaluate(() => document.getElementById('film').offsetHeight - innerHeight);
    const mode = await page.evaluate(() => (document.documentElement.dataset.filmFrames ? 'frames' : '3d'));
    ok(true, `film mode: ${mode === 'frames' ? 'generated cinema film (canvas frame sequence)' : 'real-time 3D city'}`);
    const labels = ['Mount Royal at dawn — hero title', 'Downtown — “Bâti sur Montréal”', 'Old Montreal — heritage', 'Old Port — the river'];
    const checkpoints = (await page.$$eval('.beat', (bs) => bs.map((b) => [+b.dataset.in, Math.min(1, +b.dataset.out)])))
      .map(([a, z], i) => [i === 0 ? 0 : +((a + z) / 2).toFixed(3), i, labels[i]]);
    let last = -1;
    for (const [p, beat, label] of checkpoints) {
      await wheelTo(page, Math.round(total * p));
      const st = await page.evaluate(() => ({ film: window.__film.progress, beats: [...document.querySelectorAll('.beat')].map((b) => +b.style.opacity || 0), rail: [...document.querySelectorAll('.rail button')].findIndex((x) => x.classList.contains('active')) }));
      ok(st.film >= last && Math.abs(st.film - p) < 0.05, `${label}: film at ${st.film.toFixed(3)} (expected ≈ ${p})`);
      ok(st.beats[beat] > 0.95 && st.beats.filter((o, i) => i !== beat && o > 0.05).length === 0, `${label}: only its text beat is visible [${st.beats.join(' ')}]`);
      const expected = await page.$$eval('.rail button', (bs, p) => bs.reduce((acc, b, i) => (p >= +b.dataset.p - 0.02 ? i : acc), 0), st.film);
      ok(st.rail === expected, `${label}: chapter rail highlights chapter ${expected + 1}`);

      last = st.film;
      await page.screenshot({ path: path.join(SHOTS, `film-${String(p).replace('.', '_')}.png`) });
    }
    const letter = await page.evaluate(() => getComputedStyle(document.querySelector('.beat h1')).letterSpacing);
    ok(parseFloat(letter) > 0, `hero title tracking animates (letter-spacing ${letter})`);
    // chapter rail click scrolls back up
    const officeP = +(await page.getAttribute('.rail li:nth-child(3) button', 'data-p'));
    await page.click('.rail li:nth-child(3) button', { force: true });
    await page.waitForTimeout(3500);
    const back = await page.evaluate(() => window.__film.progress);
    ok(Math.abs(back - officeP) < 0.04, `chapter rail click jumps to “The office” (film at ${back.toFixed(3)})`);
    // after the film
    await page.evaluate(() => document.getElementById('buildings').scrollIntoView());
    await page.waitForTimeout(2500);
    const blds = await page.$$eval('#buildings .bcard', (els) => els.map((e) => e.querySelector('.bnum').textContent + ' ' + e.querySelector('.bstreet').textContent));
    ok(blds.join(',') === '5615 Emerald,5616 Emerald,5623 Emerald,5625 Emerald', `Buildings section: ${blds.join(', ')}`);
    ok((await page.$$('.partner, #partners')).length === 0, 'Partners section removed');
    ok((await page.$$('#services-beat, .service, .nav a[href$="#story"], .nav a[href$="#services-beat"]')).length === 0, 'Vision and Services parts removed (menu and film overlays)');
    await page.screenshot({ path: path.join(SHOTS, 'buildings.png') });
    ok((await page.$$('#journal .card')).length === 3, 'Journal section shows the 3 latest posts');
    await page.screenshot({ path: path.join(SHOTS, 'partners.png') });
    ok(errors.length === 0, `no JavaScript errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
    await page.close();
  }

  // ------------------------------------------------------------ 2. maintenance form (FR) -> inbox
  console.log('\nMaintenance tab — request delivered to the inbox');
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(BASE + '/');
    await page.click('.nav a.tab');
    await page.waitForURL('**/entretien/');
    ok(true, 'Maintenance tab in the main navigation opens /entretien/');
    // client-side validation
    let posted = 0;
    page.on('request', (r) => { if (r.url().includes('/api/maintenance')) posted++; });
    await page.click('#maintenance-form button[type=submit]');
    const invalid = await page.$$eval('#maintenance-form .field.invalid', (els) => els.length);
    ok(invalid >= 8 && posted === 0, `empty form is blocked client-side (${invalid} fields flagged, no request sent)`);

    const png = path.join(SHOTS, 'leak.png');
    await page.screenshot({ path: png, clip: { x: 0, y: 0, width: 320, height: 200 } });
    const before = outbox().length;
    await page.fill('#m-name', 'Test Tenant');
    await page.fill('#m-email', 'tenant@example.com');
    await page.fill('#m-phone', '514 555 0142');
    await page.fill('#m-unit', '402');
    await page.fill('#m-building', '1200 rue Test, Montréal');
    await page.selectOption('#m-category', 'plumbing');
    await page.check('input[name=urgency][value=urgent]', { force: true });
    await page.fill('#m-desc', 'Fuite sous l’évier de la cuisine depuis ce matin, l’eau coule dans l’armoire.');
    await page.setInputFiles('#m-photos', png);
    await page.fill('#m-access', 'Semaine après 17 h');
    await page.check('input[name=permission_to_enter][value=yes]', { force: true });
    await page.waitForTimeout(2600); // honeypot timing guard
    await page.click('#maintenance-form button[type=submit]');
    await page.waitForSelector('#maint-success:not([hidden])', { timeout: 15000 });
    const ref = (await page.textContent('#maint-success .ref')).trim();
    ok(/^EB-\d{6}-[A-Z0-9]{4}$/.test(ref), `confirmation screen shows reference ${ref}`);
    await page.screenshot({ path: path.join(SHOTS, 'maintenance-success.png'), fullPage: false });
    await sleep(1500);
    const mails = outbox().slice(before).map((f) => fs.readFileSync(path.join(OUTBOX, f), 'utf8'));
    const team = mails.find((m) => /^To: .*team-inbox@example\.com/m.test(m));
    const tenant = mails.find((m) => /^To: .*tenant@example\.com/m.test(m));
    ok(!!team, 'request email arrived in the team inbox');
    if (team) {
      const subj = subjectOf(team);
      ok(subj === '[Maintenance – Urgent] 1200 rue Test, Montréal – Unit 402 – Plumbing', `subject: “${subj}”`);
      ok(/^Reply-To: .*tenant@example\.com/m.test(team), 'Reply-To is the tenant');
      ok(/Content-Disposition: attachment; filename=leak\.png/.test(team), 'photo is attached');
      ok(team.includes(ref), 'email contains the reference number');
    }
    ok(!!tenant && subjectOf(tenant).startsWith('Demande d’entretien reçue — EB-'), `automatic confirmation to the tenant, in French: “${tenant ? subjectOf(tenant) : 'missing'}”`);

    // honeypot: bots are rejected server-side
    const bot = await page.evaluate(async () => {
      const fd = new FormData(); fd.set('name', 'Bot'); fd.set('company_website', 'spam.example'); fd.set('lang', 'en');
      const r = await fetch('/api/maintenance', { method: 'POST', body: fd }); return r.status;
    });
    ok(bot === 400, `honeypot submission rejected (HTTP ${bot})`);
    await page.close();
  }

  // ------------------------------------------------------------ 3. English maintenance + contact form
  console.log('\nEnglish pages and the private-viewing form');
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(BASE + '/en/maintenance/');
    ok((await page.textContent('h1')).includes('Maintenance request'), '/en/maintenance/ is in English');
    ok(await page.isVisible('.alert'), 'emergency notice (call 911) is visible');
    await page.goto(BASE + '/en/');
    await page.evaluate(() => document.getElementById('contact').scrollIntoView());
    const before = outbox().length;
    await page.fill('#c-name', 'Test Buyer');
    await page.fill('#c-email', 'buyer@example.com');
    await page.fill('#c-msg', 'Interested in a private viewing of a plex in Rosemont.');
    await page.waitForTimeout(2600);
    await page.click('#contact-form button[type=submit]');
    await page.waitForSelector('#contact-success:not([hidden])', { timeout: 15000 });
    await sleep(800);
    const mails = outbox().slice(before).map((f) => fs.readFileSync(path.join(OUTBOX, f), 'utf8'));
    ok(mails.some((m) => /Private viewing/.test(m)), 'private-viewing request delivered to the inbox');
    await page.close();
  }

  // ------------------------------------------------------------ 3b. buildings & apartments
  console.log('\nBuildings — subpages and rental inquiries');
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const pages = [['/immeubles/5615-emerald/', '5615'], ['/immeubles/5616-emerald/', '5616'], ['/immeubles/5623-emerald/', '5623'], ['/immeubles/5625-emerald/', '5625'], ['/en/buildings/5615-emerald/', '5615']];
    for (const [url, addr] of pages) {
      const res = await page.goto(BASE + url);
      const st = await page.evaluate(() => ({
        h1: document.querySelector('h1').innerText,
        form: !!document.getElementById('rent-form'),
        schema: [...document.querySelectorAll('script[type="application/ld+json"]')].some((x) => x.textContent.includes('ApartmentComplex')),
        alt: document.querySelectorAll('link[hreflang]').length,
      }));
      ok(res.status() === 200 && st.h1.includes(addr) && st.form && st.schema && st.alt === 3, `${url}: page, apartment list, inquiry form, ApartmentComplex schema`);
    }
    await page.goto(BASE + '/');
    await page.click('#buildings .bcard >> nth=2');
    await page.waitForURL('**/immeubles/5623-emerald/');
    ok(true, 'home building card opens /immeubles/5623-emerald/');
    const before = outbox().length;
    await page.fill('#r-name', 'Future Tenant');
    await page.fill('#r-email', 'future@example.com');
    await page.fill('#r-msg', 'Je cherche un 4½ pour le 1er juillet, merci.');
    await page.waitForTimeout(2600);
    await page.click('#rent-form button[type=submit]');
    await page.waitForSelector('#rent-success:not([hidden])', { timeout: 15000 });
    await sleep(800);
    const mail = outbox().slice(before).map((f) => fs.readFileSync(path.join(OUTBOX, f), 'utf8')).find((m) => /Rental/.test(subjectOf(m)));
    ok(Boolean(mail) && subjectOf(mail) === '[Rental] 5623 Emerald – Waiting list — Future Tenant', `rental inquiry delivered: “${mail ? subjectOf(mail) : 'missing'}”`);
    await page.goto(BASE + '/immeubles/');
    ok((await page.$$('.bcard')).length === 4, '/immeubles/ lists the 4 buildings');
    await page.close();
  }

  // ------------------------------------------------------------ 4. SEO
  console.log('\nJournal & SEO');
  {
    const page = await browser.newPage();
    const posts = ['/journal/marche-immobilier-montreal-perspectives-2027/', '/en/journal/quebec-rent-increase-tal-guide/', '/journal/meilleurs-quartiers-montreal-investir/', '/en/journal/property-management-montreal-owners-guide/'];
    for (const url of posts) {
      const res = await page.goto(BASE + url);
      const seo = await page.evaluate(() => {
        const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent));
        const types = ld.flatMap((x) => [].concat(x['@type']));
        return {
          title: document.title, desc: document.querySelector('meta[name=description]')?.content || '',
          canonical: document.querySelector('link[rel=canonical]')?.href, hreflang: document.querySelectorAll('link[hreflang]').length,
          og: !!document.querySelector('meta[property="og:image"]'), h1: document.querySelectorAll('h1').length, types,
          words: (document.querySelector('.prose').innerText + ' ' + (document.querySelector('.faq')?.innerText || '')).split(/\s+/).length, internal: [...document.querySelectorAll('.prose a[href^="/"]')].length,
        };
      });
      const good = res.status() === 200 && seo.title.length <= 90 && seo.desc.length >= 110 && seo.desc.length <= 165 && seo.canonical && seo.hreflang === 3 && seo.og && seo.h1 === 1
        && ['Article', 'BreadcrumbList', 'FAQPage', 'RealEstateAgent'].every((t) => seo.types.includes(t)) && seo.words >= 1200 && seo.internal >= 2;
      ok(good, `${url} — ${seo.words} words, ${seo.internal} internal links, schema: ${[...new Set(seo.types)].join('/')}, description ${seo.desc.length} chars`);
    }
    const sitemap = await (await page.request.get(BASE + '/sitemap.xml')).text();
    ok((sitemap.match(/<loc>/g) || []).length === 24 && sitemap.includes('/immeubles/5625-emerald/'), 'sitemap.xml lists 24 URLs (incl. building pages) with hreflang alternates');
    const rss = await (await page.request.get(BASE + '/journal/rss.xml')).text();
    ok((rss.match(/<item>/g) || []).length === 4, 'French RSS feed has 4 items');
    const robots = await (await page.request.get(BASE + '/robots.txt')).text();
    ok(/Sitemap:/.test(robots), 'robots.txt points to the sitemap');
    await page.goto(BASE + '/');
    ok(await page.evaluate(() => document.documentElement.lang === 'fr-CA' && !!document.querySelector('link[hreflang="en-CA"]')), 'French is the default language, English alternate declared');
    await page.close();
  }

  // ------------------------------------------------------------ 5. mobile
  console.log('\nMobile (iPhone 13)');
  {
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForFunction(() => document.querySelector('.film-ready') || document.documentElement.classList.contains('no-film'), null, { timeout: 180000 });
    await page.waitForTimeout(2000);
    await page.screenshot({ path: path.join(SHOTS, 'mobile-hero.png') });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(overflow <= 0, `home: no horizontal scroll (overflow ${overflow}px)`);
    await page.evaluate(() => window.scrollTo(0, (document.getElementById('film').offsetHeight - innerHeight) * 0.4));
    await page.waitForTimeout(2500);
    ok(await page.evaluate(() => window.__film && window.__film.progress > 0.3), 'film scrubs on touch-sized viewport');
    await page.screenshot({ path: path.join(SHOTS, 'mobile-office.png') });
    await page.click('.menu-btn');
    ok(await page.isVisible('.nav a.tab'), 'menu opens and shows the Maintenance tab');
    await page.click('.nav a.tab');
    await page.waitForURL('**/entretien/');
    const o2 = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(o2 <= 0, `maintenance page fits the screen (overflow ${o2}px)`);
    await page.screenshot({ path: path.join(SHOTS, 'mobile-maintenance.png'), fullPage: true });
    ok(errors.length === 0, `no JavaScript errors on mobile${errors.length ? ': ' + errors.join(' | ') : ''}`);
    await ctx.close();
  }

  // ------------------------------------------------------------ 6. reduced motion
  console.log('\nReduced motion');
  {
    const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.goto(BASE + '/');
    await page.waitForTimeout(1200);
    const st = await page.evaluate(() => ({ noFilm: document.documentElement.classList.contains('no-film'), bg: getComputedStyle(document.querySelector('.beat')).backgroundImage }));
    ok(st.noFilm && /posters\/dawn/.test(st.bg), 'poster stills replace the film for reduced-motion users');
    await ctx.close();
  }

  await browser.close();
  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
})();
