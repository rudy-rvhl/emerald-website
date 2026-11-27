// Renders poster stills (reduced-motion fallback + Open Graph image) from the live 3D film.
//   npm run build && npm start   (in another terminal)   then   node scripts/posters.cjs
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT = path.resolve(__dirname, '../static/img/posters');
const shots = { dawn: 0.02, downtown: 0.215, office: 0.395, 'old-montreal': 0.565, 'old-port': 0.725, night: 0.975 };

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__film && document.querySelector('.film-ready'), null, { timeout: 180000 });
  await page.addStyleTag({ content: '.beats,.site-header,.rail,.progress,.scroll-cue,.grain,.film-poster{display:none!important}.letterbox::before,.letterbox::after{display:none!important}' });
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'posters-'));
  for (const [name, p] of Object.entries(shots)) {
    await page.evaluate((p) => window.__film.jumpTo(p), p);
    await page.waitForTimeout(1500);
    const png = path.join(tmp, name + '.png');
    await page.screenshot({ path: png });
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', png, '-c:v', 'libwebp', '-quality', '78', path.join(OUT, name + '.webp')]);
    console.log('poster', name);
  }
  // Open Graph image: dawn with the title
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.addStyleTag({ content: '.beats{display:block!important}' });
  await page.evaluate(() => { window.scrollTo(0, 0); window.__film.jumpTo(0.02); });
  await page.waitForTimeout(3500);
  const ogPng = path.join(tmp, 'og.png');
  await page.screenshot({ path: ogPng });
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', ogPng, '-q:v', '3', path.resolve(__dirname, '../static/img/og.jpg')]);
  console.log('og image');
  await browser.close();
})();
