/* The Emerald Buildings — scroll engine, film choreography, forms. */
(() => {
  'use strict';
  const doc = document.documentElement;
  doc.classList.remove('no-js');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) doc.classList.add('reduced');
  const lang = doc.lang.startsWith('fr') ? 'fr' : 'en';

  // ---------------------------------------------------------------- header + menu
  const header = document.querySelector('.site-header');
  const menuBtn = document.querySelector('.menu-btn');
  menuBtn?.addEventListener('click', () => {
    const open = document.body.classList.toggle('menu-open');
    menuBtn.setAttribute('aria-expanded', String(open));
  });
  document.querySelectorAll('.nav a').forEach((a) => a.addEventListener('click', () => document.body.classList.remove('menu-open')));

  // ---------------------------------------------------------------- smooth scroll
  let lenis = null;
  if (!reduced && window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.9, touchMultiplier: 1.4 });
    const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
    document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
      const el = document.querySelector(a.getAttribute('href'));
      if (el) { e.preventDefault(); lenis.scrollTo(el, { offset: 0, duration: 2.2 }); }
    }));
  }
  const scrollTo = (y) => (lenis ? lenis.scrollTo(y, { duration: 2.4 }) : window.scrollTo({ top: y, behavior: reduced ? 'auto' : 'smooth' }));

  // ---------------------------------------------------------------- reveals
  const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

  // ---------------------------------------------------------------- film
  const filmSection = document.getElementById('film');
  if (filmSection) initFilm();

  function webglOK() {
    try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
  }

  async function initFilm() {
    const stage = filmSection.querySelector('.film-stage');
    const canvas = document.getElementById('film-canvas');
    const beats = [...filmSection.querySelectorAll('.beat')];
    const railBtns = [...filmSection.querySelectorAll('.rail button')];
    const bar = filmSection.querySelector('.progress');
    const cue = filmSection.querySelector('.scroll-cue');

    // poster panels for the no-film fallback (reduced motion, no WebGL)
    const noFilm = () => {
      doc.classList.add('no-film');
      beats.forEach((b) => { if (b.dataset.poster) b.style.backgroundImage = `url(${b.dataset.poster})`; });
    };
    if (reduced) { noFilm(); return; }

    // Prefer the generated cinema film (frame sequence) when present; otherwise the real-time 3D city.
    let player = null;
    if (doc.dataset.filmFrames) {
      try {
        const res = await fetch(doc.dataset.filmFrames, { cache: 'no-store' });
        if (res.ok) player = createFramePlayer(canvas, await res.json());
      } catch { /* fall back to the real-time film */ }
    }
    if (!player) {
      if (!webglOK() || !window.EmeraldFilm) { noFilm(); return; }
      const lowPower = window.matchMedia('(max-width: 760px)').matches || (navigator.hardwareConcurrency || 8) <= 4;
      try {
        player = window.EmeraldFilm.createFilm(canvas, { lowPower, onReady: () => stage.classList.add('film-ready') });
      } catch (err) {
        console.warn('Film unavailable, falling back to posters.', err);
        noFilm();
        return;
      }
    }
    window.__film = player;

    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const ease = (t) => 1 - Math.pow(1 - t, 3);
    let visible = true;
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) player.resume?.(); else player.pause?.();
    }).observe(filmSection);

    function progress() {
      const r = filmSection.getBoundingClientRect();
      const total = filmSection.offsetHeight - window.innerHeight;
      return clamp(-r.top / total, 0, 1);
    }

    function update() {
      const p = progress();
      header?.classList.toggle('solid', p >= 0.995 || window.scrollY > filmSection.offsetHeight - window.innerHeight);
      if (!visible) return;
      player.setProgress(p);
      if (bar) bar.style.transform = `scaleX(${p})`;
      if (cue) cue.style.opacity = p > 0.015 ? 0 : 1;
      for (const b of beats) {
        const a = +b.dataset.in, z = +b.dataset.out;
        const len = z - a;
        const fade = Math.min(0.035, len * 0.3);
        let o = 0;
        if (p >= a && p <= z) o = Math.min(1, (p - a) / fade, (z - p) / fade);
        if (a === 0 && p <= fade) o = 1; // hero is visible at load
        if (z >= 1 && p >= a + fade) o = 1;
        o = clamp(o, 0, 1);
        const local = clamp((p - a) / len, 0, 1);
        const lift = (1 - ease(Math.min(1, o))) * 26 * (p < (a + z) / 2 ? 1 : -1);
        b.style.opacity = o.toFixed(3);
        b.style.visibility = o < 0.002 ? 'hidden' : 'visible';
        if (b.classList.contains('low')) b.style.transform = `translateY(${lift}px)`;
        else b.style.transform = `translateY(calc(-50% + ${lift}px))`;
        const h1 = b.querySelector('h1[data-track]');
        if (h1) {
          const intro = ease(clamp(performance.now() / 2600, 0, 1));
          const track = 0.22 + (1 - intro) * 0.4 + local * 0.18;
          h1.style.letterSpacing = `${track}em`;
          h1.style.marginRight = `-${track}em`;
        }
      }
      let active = 0;
      railBtns.forEach((btn, i) => { if (p >= +btn.dataset.p - 0.02) active = i; });
      railBtns.forEach((btn, i) => btn.classList.toggle('active', i === active));
    }

    railBtns.forEach((btn) => btn.addEventListener('click', () => {
      const total = filmSection.offsetHeight - window.innerHeight;
      scrollTo(filmSection.offsetTop + total * +btn.dataset.p + 2);
    }));

    if (lenis) lenis.on('scroll', update);
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    // animate the hero title tracking-in even before the first scroll
    const intro = () => { update(); if (performance.now() < 3000) requestAnimationFrame(intro); };
    requestAnimationFrame(intro);
    if (player.jumpTo) player.jumpTo(progress());
  }

  // Apple-style canvas frame sequence (used once the Cinema Studio clips are dropped into /film/).
  function createFramePlayer(canvas, manifest) {
    const ctx = canvas.getContext('2d');
    const frames = new Array(manifest.count);
    const src = (i) => `${manifest.path}${String(i + 1).padStart(manifest.pad || 4, '0')}.${manifest.ext || 'webp'}`;
    let target = 0, shown = -1;
    const load = (i) => { if (frames[i]) return; const img = new Image(); img.decoding = 'async'; img.src = src(i); img.onload = () => { if (Math.round(target * (manifest.count - 1)) === i) draw(i); }; frames[i] = img; };
    // coarse-to-fine progressive preload
    for (let step = 32; step >= 1; step = Math.floor(step / 2)) for (let i = 0; i < manifest.count; i += step) load(i);
    function size() { const d = Math.min(window.devicePixelRatio || 1, 2); canvas.width = canvas.clientWidth * d; canvas.height = canvas.clientHeight * d; shown = -1; draw(Math.round(target * (manifest.count - 1))); }
    function nearestLoaded(i) { for (let k = 0; k < manifest.count; k++) { for (const j of [i - k, i + k]) { const f = frames[j]; if (f && f.complete && f.naturalWidth) return j; } } return -1; }
    function draw(i) {
      const j = nearestLoaded(i); if (j < 0 || j === shown) return;
      const img = frames[j], cw = canvas.width, ch = canvas.height;
      const s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
      const w = img.naturalWidth * s, h = img.naturalHeight * s;
      ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
      shown = j;
      canvas.closest('.film-stage')?.classList.add('film-ready');
    }
    window.addEventListener('resize', size); size();
    return {
      setProgress(p) { target = p; requestAnimationFrame(() => draw(Math.round(target * (manifest.count - 1)))); },
      jumpTo(p) { this.setProgress(p); },
      get progress() { return target; },
      get frame() { return shown; },
    };
  }

  // ---------------------------------------------------------------- apartments: "Request a viewing" preselects the unit
  document.querySelectorAll('[data-unit]').forEach((btn) => btn.addEventListener('click', () => {
    const sel = document.getElementById('r-unit');
    if (sel) sel.value = btn.dataset.unit;
  }));

  // ---------------------------------------------------------------- forms
  document.querySelectorAll('form[data-endpoint]').forEach(initForm);

  function initForm(form) {
    const status = form.querySelector('.form-status');
    const startedAt = Date.now();
    const started = form.querySelector('input[name="_started"]');
    if (started) started.value = String(startedAt);
    const msg = JSON.parse(form.dataset.messages || '{}');

    const validate = () => {
      let ok = true, first = null;
      form.querySelectorAll('.field').forEach((f) => {
        const inputs = [...f.querySelectorAll('input,select,textarea')].filter((i) => i.name && i.type !== 'hidden');
        if (!inputs.length) return;
        let err = '';
        const el = inputs[0];
        if (el.type === 'radio') {
          if (inputs.some((i) => i.required) && !inputs.some((i) => i.checked)) err = msg.required;
        } else if (el.type === 'file') {
          const files = [...el.files];
          const max = +(el.dataset.maxFiles || 3), mb = +(el.dataset.maxMb || 8);
          if (files.length > max) err = msg.tooManyFiles;
          else if (files.some((x) => x.size > mb * 1048576)) err = msg.fileTooBig;
          else if (files.some((x) => !/^image\//.test(x.type))) err = msg.imagesOnly;
        } else if (el.required && !el.value.trim()) err = msg.required;
        else if (el.type === 'email' && el.value && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(el.value.trim())) err = msg.email;
        else if (el.type === 'tel' && el.value && el.value.replace(/\D/g, '').length < 10) err = msg.phone;
        else if (el.minLength > 0 && el.value.trim().length < el.minLength) err = msg.tooShort;
        f.classList.toggle('invalid', !!err);
        const out = f.querySelector('.err');
        if (out) out.textContent = err;
        if (err) { ok = false; first = first || el; }
      });
      if (first) first.focus({ preventScroll: false });
      return ok;
    };

    form.addEventListener('input', (e) => {
      const f = e.target.closest('.field');
      if (f?.classList.contains('invalid')) { f.classList.remove('invalid'); const out = f.querySelector('.err'); if (out) out.textContent = ''; }
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (status) status.textContent = '';
      if (!validate()) return;
      const btn = form.querySelector('button[type="submit"]');
      const label = btn.textContent;
      btn.disabled = true; btn.textContent = msg.sending || '…';
      try {
        const res = await fetch(form.dataset.endpoint, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.error || msg.failed);
        const done = document.getElementById(form.dataset.success);
        if (done) {
          done.querySelectorAll('[data-ref]').forEach((el) => { el.textContent = data.reference || ''; });
          done.hidden = false;
          form.hidden = true;
          done.focus();
          done.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
        }
      } catch (err) {
        if (status) status.textContent = err.message || msg.failed;
        btn.disabled = false; btn.textContent = label;
      }
    });
  }
})();
