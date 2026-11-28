// Static site generator for The Emerald Buildings.
// node build.mjs  ->  public/  (FR at /, EN at /en/; journal from content/journal/*.md)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { marked } from 'marked';
import site from './site.config.mjs';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(ROOT, 'public');
const BUILD_DATE = new Date().toISOString().slice(0, 10);
let BUILDINGS = [];
const FILM_FRAMES = fs.existsSync(path.join(ROOT, 'film/frames/manifest.json'));
// [in, out] scroll positions of each text beat. The generated film is six equal clips:
// dawn→downtown, downtown→office window, office, →Notre-Dame, →Old Port, →night.
const BEATS = FILM_FRAMES
  ? { hero: [0, 0.1], story: [0.12, 0.26], office: [0.36, 0.48], heritage: [0.56, 0.665], port: [0.74, 0.83], services: [0.86, 1.01] }
  : { hero: [0, 0.1], story: [0.14, 0.27], office: [0.32, 0.43], heritage: [0.49, 0.61], port: [0.66, 0.78], services: [0.84, 1.01] };
const CHAPTERS = FILM_FRAMES ? [0, 0.17, 0.36, 0.56, 0.74, 0.88] : [0.0, 0.17, 0.33, 0.5, 0.66, 0.85];

// ---------------------------------------------------------------- helpers
const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const abs = (p) => site.url.replace(/\/$/, '') + p;
const write = (rel, content) => {
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};
const slugify = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const fmtDate = (iso, lang) => new Date(iso + 'T12:00:00Z').toLocaleDateString(lang === 'fr' ? 'fr-CA' : 'en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
const jsonld = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

// ---------------------------------------------------------------- copy
const T = {
  fr: {
    htmlLang: 'fr-CA', ogLocale: 'fr_CA', prefix: '',
    nav: { story: 'Vision', heritage: 'Patrimoine', services: 'Services', buildings: 'Immeubles', journal: 'Journal', maintenance: 'Entretien', contact: 'Visite privée', menu: 'Menu', close: 'Fermer' },
    switchLabel: 'EN', switchAria: 'English version',
    skip: 'Aller au contenu',
    homeTitle: 'The Emerald Buildings — Immobilier à Montréal',
    homeDesc: 'The Emerald Buildings : location résidentielle et commerciale, gestion immobilière, acquisitions et développement à Montréal. Patience, retenue, et le long terme.',
    tagline: 'Bâtir Montréal, avec retenue.',
    beats: {
      heroKicker: 'Montréal — Immobilier',
      story: { k: '01 — Bâti sur Montréal', h: 'Bâti sur <em>Montréal.</em>', p: 'Nous acquérons avec patience, construisons avec retenue, et gérons chaque adresse comme si c’était la nôtre.' },
      office: { k: '02 — La vision', h: 'Une vue pensée pour <em>le long terme.</em>', p: 'Chaque décision commence à la fenêtre : la montagne, le fleuve, et la ville entre les deux.' },
      heritage: { k: '03 — Patrimoine & portfolio', h: 'De la pierre grise <em>au verre.</em>', p: 'Des immeubles patrimoniaux restaurés avec soin. De nouvelles adresses construites pour bien vieillir.' },
      port: { k: '04 — Le fleuve', h: 'Là où la ville rejoint <em>le fleuve.</em>' },
      services: { k: '05 — Services', h: 'Trois disciplines. <em>Une seule exigence.</em>' },
    },
    services: [
      ['Location résidentielle & commerciale', 'Des logements et des espaces commerciaux choisis, loués avec discrétion et rigueur.'],
      ['Gestion immobilière', 'Entretien, conformité, relations locataires : chaque immeuble tenu au même standard.'],
      ['Acquisitions & développement', 'Repérer, acquérir, transformer. Des projets mesurés, financés avec prudence.'],
    ],
    chapters: ['Mont-Royal', 'Centre-ville', 'Le bureau', 'Vieux-Montréal', 'Vieux-Port', 'La nuit'],
    scroll: 'Défiler',
    places: ['Vieux-Montréal', 'Centre-ville', 'Griffintown', 'Plateau'],
    bld: {
      path: '/immeubles/', slugBase: '/immeubles/', k: 'Nos adresses', h: 'Nos immeubles', p: 'Quatre adresses, un même standard. Choisissez un immeuble pour voir ses logements à louer.',
      indexTitle: 'Nos immeubles et logements à louer — The Emerald Buildings',
      indexDesc: 'Logements à louer dans les immeubles de The Emerald Buildings : 5615, 5616, 5623 et 5625 Emerald. Disponibilités, loyers et demandes de visite en ligne.',
      pageTitle: (a) => `${a} — Logements à louer | The Emerald Buildings`,
      pageDesc: (a) => `Logements à louer au ${a}, un immeuble de The Emerald Buildings : loyers, disponibilités, inclusions et demande de visite en ligne.`,
      count: (n) => (n === 0 ? 'Aucun logement disponible' : n === 1 ? '1 logement disponible' : `${n} logements disponibles`),
      see: 'Voir les logements', aptsH: 'Logements à louer', none: 'Aucun logement n’est disponible dans cet immeuble pour le moment.',
      noneP: 'Laissez-nous vos coordonnées : nous vous écrirons dès qu’un logement se libère.',
      rent: 'Loyer', perMonth: '/ mois', availableFrom: 'Disponible', now: 'Maintenant', area: 'Superficie', floor: 'Étage', bedrooms: 'Chambres', bathrooms: 'Salles de bain',
      included: 'Inclus', unit: 'Logement', features: 'Caractéristiques', visit: 'Demander une visite',
      inquireH: 'Demander une visite', inquireP: 'Indiquez le logement qui vous intéresse ; nous répondons sous un jour ouvrable.',
      unitSelect: 'Logement souhaité', anyUnit: 'Liste d’attente — tout logement', moveIn: 'Date d’emménagement souhaitée', send: 'Envoyer la demande',
      interest: 'Location', other: 'Nos autres immeubles', tenants: 'Déjà locataire ?', all: 'Tous nos immeubles',
      successH: 'Merci, votre demande est reçue.', successP: 'Nous vous répondons sous un jour ouvrable. Référence :',
    },
    journalK: 'Le Journal', journalH: 'Lectures pour propriétaires et investisseurs', journalP: 'Marché, réglementation, quartiers. Une analyse par semaine.', journalAll: 'Tous les articles', read: 'Lire',
    contactK: 'Visite privée', contactH: 'Parlons de votre prochaine adresse.', contactP: 'Acheter, louer, confier un immeuble. Écrivez-nous, nous répondons sous un jour ouvrable.',
    tenantsK: 'Locataires', tenantsP: 'Un problème dans votre logement ?', tenantsLink: 'Faire une demande d’entretien',
    footTag: 'Bâtir Montréal, avec retenue.', footExplore: 'Explorer', footTenants: 'Locataires', footContact: 'Contact', rights: 'Tous droits réservés.', city: 'Montréal, Québec',
    form: {
      name: 'Nom complet', email: 'Courriel', phone: 'Téléphone', interest: 'Intérêt', message: 'Message',
      interests: ['Louer un logement', 'Louer un espace commercial', 'Confier la gestion d’un immeuble', 'Vendre ou acquérir', 'Autre'],
      send: 'Envoyer', sending: 'Envoi…', optional: 'facultatif',
      privacy: 'Vos renseignements servent uniquement à répondre à votre demande (Loi 25).',
      success: 'Merci. Votre message est bien reçu.', successP: 'Nous vous répondons sous un jour ouvrable. Référence :',
      messages: { required: 'Ce champ est requis.', email: 'Adresse courriel invalide.', phone: 'Numéro de téléphone invalide.', tooShort: 'Merci de donner un peu plus de détails.', tooManyFiles: 'Trois photos au maximum.', fileTooBig: 'Chaque photo doit faire moins de 8 Mo.', imagesOnly: 'Images seulement (JPG, PNG, HEIC…).', sending: 'Envoi…', failed: 'L’envoi a échoué. Réessayez ou écrivez-nous directement.' },
    },
    maint: {
      path: '/entretien/', title: 'Demande d’entretien — The Emerald Buildings', desc: 'Locataires de The Emerald Buildings : soumettez une demande d’entretien en ligne (plomberie, électricité, chauffage, électroménagers, serrures, parasites). Réponse rapide, suivi par numéro de référence.',
      k: 'Locataires', h: 'Demande d’entretien', lede: 'Décrivez le problème, nous nous occupons du reste. Chaque demande reçoit un numéro de référence et un courriel de confirmation.',
      emergency: (phone) => `<strong>Urgence (fuite d’eau importante, odeur de gaz, incendie) :</strong> appelez d’abord le 911${phone ? `, puis notre ligne d’urgence au <a href="tel:${esc(phone.replace(/[^\d+]/g, ''))}">${esc(phone)}</a>` : ', puis soumettez ce formulaire en choisissant « Urgence »'}.`,
      building: 'Immeuble / adresse', unit: 'Logement (n° d’unité)', category: 'Catégorie', urgency: 'Urgence', description: 'Description du problème', photos: 'Photos', photosHint: 'Jusqu’à 3 images, 8 Mo chacune.',
      access: 'Disponibilités pour l’accès', accessPh: 'p. ex. jours de semaine après 17 h',
      permission: 'Autorisez-vous l’entrée en votre absence ?', yes: 'Oui', no: 'Non',
      descPh: 'Où, depuis quand, ce que vous avez constaté…',
      categories: [['plumbing', 'Plomberie'], ['electrical', 'Électricité'], ['heating', 'Chauffage / climatisation'], ['appliances', 'Électroménagers'], ['locks', 'Portes & serrures'], ['pests', 'Parasites'], ['common', 'Aires communes'], ['other', 'Autre']],
      urgencies: [['emergency', 'Urgence'], ['urgent', 'Urgent (24–48 h)'], ['routine', 'Courant']],
      submit: 'Envoyer la demande',
      successH: 'Demande reçue.', successP: 'Votre numéro de référence :', successNote: 'Une confirmation vient d’être envoyée à votre courriel. Nous vous contacterons pour planifier l’intervention.',
      asideH: 'Comment ça fonctionne', steps: ['Vous décrivez le problème, avec photos si possible.', 'La demande arrive immédiatement à notre équipe.', 'Vous recevez une confirmation avec votre numéro de référence.', 'Nous vous contactons pour planifier l’accès.'],
      asideNote: 'Rappel : le locataire doit aviser le propriétaire de toute défectuosité ou détérioration substantielle dans un délai raisonnable (C.c.Q., art. 1866).',
    },
    journal: { path: '/journal/', title: 'Le Journal — Immobilier à Montréal | The Emerald Buildings', desc: 'Analyses hebdomadaires du marché immobilier montréalais : prix, loyers, réglementation du TAL, quartiers où investir et gestion immobilière.', h: 'Le Journal', lede: 'Une analyse par semaine sur le marché immobilier de Montréal : chiffres, règles, quartiers. Écrite pour les propriétaires, investisseurs et locataires exigeants.', k: 'Analyses' },
    post: { toc: 'Sommaire', faq: 'Questions fréquentes', minutes: 'min de lecture', by: 'Par l’équipe The Emerald Buildings', updated: 'Mis à jour', ctaH: 'Un projet à Montréal ?', ctaP: 'Acquisition, location ou gestion : parlons-en en toute discrétion.', ctaBtn: 'Demander une visite privée', disclaimer: 'Cet article est fourni à titre informatif et ne constitue pas un avis juridique, fiscal ou financier. Vérifiez les règles en vigueur auprès du TAL et de vos conseillers.', home: 'Accueil' },
    notFound: { title: 'Page introuvable', p: 'Cette adresse n’existe pas, ou plus.', back: 'Retour à l’accueil' },
  },
  en: {
    htmlLang: 'en-CA', ogLocale: 'en_CA', prefix: '/en',
    nav: { story: 'Vision', heritage: 'Heritage', services: 'Services', buildings: 'Buildings', journal: 'Journal', maintenance: 'Maintenance', contact: 'Private viewing', menu: 'Menu', close: 'Close' },
    switchLabel: 'FR', switchAria: 'Version française',
    skip: 'Skip to content',
    homeTitle: 'The Emerald Buildings — Montreal Real Estate',
    homeDesc: 'The Emerald Buildings: residential and commercial leasing, property management, acquisitions and development in Montreal. Patience, restraint, and the long view.',
    tagline: 'Building Montreal, with restraint.',
    beats: {
      heroKicker: 'Montréal — Real Estate',
      story: { k: '01 — Built on Montreal', h: 'Built on <em>Montreal.</em>', p: 'We acquire with patience, build with restraint, and manage every address as if it were our own.' },
      office: { k: '02 — The vision', h: 'A view held for <em>the long term.</em>', p: 'Every decision begins at the window: the mountain, the river, and the city between.' },
      heritage: { k: '03 — Heritage & portfolio', h: 'From greystone <em>to glass.</em>', p: 'Heritage buildings restored with care. New addresses built to age with grace.' },
      port: { k: '04 — The river', h: 'Where the city meets <em>the river.</em>' },
      services: { k: '05 — Services', h: 'Three disciplines. <em>One standard.</em>' },
    },
    services: [
      ['Residential & Commercial Leasing', 'Chosen homes and commercial spaces, leased with discretion and rigour.'],
      ['Property Management', 'Maintenance, compliance, tenant relations: every building held to one standard.'],
      ['Acquisitions & Development', 'Find, acquire, transform. Measured projects, prudently financed.'],
    ],
    chapters: ['Mount Royal', 'Downtown', 'The office', 'Old Montreal', 'Old Port', 'Night'],
    scroll: 'Scroll',
    places: ['Old Montreal', 'Downtown', 'Griffintown', 'Plateau'],
    bld: {
      path: '/en/buildings/', slugBase: '/en/buildings/', k: 'Our addresses', h: 'Our buildings', p: 'Four addresses, one standard. Choose a building to see its apartments for rent.',
      indexTitle: 'Our Buildings & Apartments for Rent — The Emerald Buildings',
      indexDesc: 'Apartments for rent in The Emerald Buildings: 5615, 5616, 5623 and 5625 Emerald. Availability, rents and online viewing requests.',
      pageTitle: (a) => `${a} — Apartments for Rent | The Emerald Buildings`,
      pageDesc: (a) => `Apartments for rent at ${a}, a building of The Emerald Buildings: rents, availability, what's included and online viewing requests.`,
      count: (n) => (n === 0 ? 'No apartment available' : n === 1 ? '1 apartment available' : `${n} apartments available`),
      see: 'See apartments', aptsH: 'Apartments for rent', none: 'No apartment is available in this building right now.',
      noneP: 'Leave us your details and we will write to you as soon as a unit becomes available.',
      rent: 'Rent', perMonth: '/ month', availableFrom: 'Available', now: 'Now', area: 'Size', floor: 'Floor', bedrooms: 'Bedrooms', bathrooms: 'Bathrooms',
      included: 'Included', unit: 'Unit', features: 'Features', visit: 'Request a viewing',
      inquireH: 'Request a viewing', inquireP: 'Tell us which apartment interests you; we reply within one business day.',
      unitSelect: 'Apartment', anyUnit: 'Waiting list — any unit', moveIn: 'Preferred move-in date', send: 'Send request',
      interest: 'Rental', other: 'Our other buildings', tenants: 'Already a tenant?', all: 'All our buildings',
      successH: 'Thank you, your request has arrived.', successP: 'We will reply within one business day. Reference:',
    },
    journalK: 'The Journal', journalH: 'Reading for owners and investors', journalP: 'Market, regulation, neighbourhoods. One analysis a week.', journalAll: 'All articles', read: 'Read',
    contactK: 'Private viewing', contactH: 'Let’s talk about your next address.', contactP: 'Buying, leasing, or entrusting us with a building. Write to us; we reply within one business day.',
    tenantsK: 'Tenants', tenantsP: 'Something wrong in your unit?', tenantsLink: 'Submit a maintenance request',
    footTag: 'Building Montreal, with restraint.', footExplore: 'Explore', footTenants: 'Tenants', footContact: 'Contact', rights: 'All rights reserved.', city: 'Montréal, Québec',
    form: {
      name: 'Full name', email: 'Email', phone: 'Phone', interest: 'Interest', message: 'Message',
      interests: ['Rent a home', 'Lease a commercial space', 'Property management', 'Sell or acquire', 'Other'],
      send: 'Send', sending: 'Sending…', optional: 'optional',
      privacy: 'Your information is used only to answer your request (Quebec Law 25).',
      success: 'Thank you. Your message has arrived.', successP: 'We will reply within one business day. Reference:',
      messages: { required: 'This field is required.', email: 'Please enter a valid email.', phone: 'Please enter a valid phone number.', tooShort: 'Please add a little more detail.', tooManyFiles: 'Three photos at most.', fileTooBig: 'Each photo must be under 8 MB.', imagesOnly: 'Images only (JPG, PNG, HEIC…).', sending: 'Sending…', failed: 'Sending failed. Please try again or write to us directly.' },
    },
    maint: {
      path: '/en/maintenance/', title: 'Maintenance Request — The Emerald Buildings', desc: 'Tenants of The Emerald Buildings: submit a maintenance request online (plumbing, electrical, heating, appliances, locks, pests). Fast response, tracked with a reference number.',
      k: 'Tenants', h: 'Maintenance request', lede: 'Tell us what’s wrong; we’ll take it from there. Every request gets a reference number and a confirmation email.',
      emergency: (phone) => `<strong>Emergencies (major water leak, gas smell, fire):</strong> call 911 first${phone ? `, then our emergency line at <a href="tel:${esc(phone.replace(/[^\d+]/g, ''))}">${esc(phone)}</a>` : ', then submit this form marked “Emergency”'}.`,
      building: 'Building / address', unit: 'Unit number', category: 'Category', urgency: 'Urgency', description: 'Describe the problem', photos: 'Photos', photosHint: 'Up to 3 images, 8 MB each.',
      access: 'Preferred access times', accessPh: 'e.g. weekdays after 5 pm',
      permission: 'May we enter if you are not home?', yes: 'Yes', no: 'No',
      descPh: 'Where, since when, what you noticed…',
      categories: [['plumbing', 'Plumbing'], ['electrical', 'Electrical'], ['heating', 'Heating / air conditioning'], ['appliances', 'Appliances'], ['locks', 'Doors & locks'], ['pests', 'Pests'], ['common', 'Common areas'], ['other', 'Other']],
      urgencies: [['emergency', 'Emergency'], ['urgent', 'Urgent (24–48 h)'], ['routine', 'Routine']],
      submit: 'Send request',
      successH: 'Request received.', successP: 'Your reference number:', successNote: 'A confirmation has been sent to your email. We will contact you to schedule the visit.',
      asideH: 'How it works', steps: ['Describe the problem, with photos if you can.', 'Your request reaches our team immediately.', 'You receive a confirmation with your reference number.', 'We contact you to schedule access.'],
      asideNote: 'Reminder: tenants must notify the landlord of any substantial defect or deterioration within a reasonable time (Civil Code of Québec, art. 1866).',
    },
    journal: { path: '/en/journal/', title: 'The Journal — Montreal Real Estate Insights | The Emerald Buildings', desc: 'Weekly analysis of the Montreal real estate market: prices, rents, TAL rules, neighbourhoods to invest in, and property management.', h: 'The Journal', lede: 'One analysis a week on Montreal real estate: numbers, rules, neighbourhoods. Written for discerning owners, investors and tenants.', k: 'Insights' },
    post: { toc: 'Contents', faq: 'Frequently asked questions', minutes: 'min read', by: 'By The Emerald Buildings team', updated: 'Updated', ctaH: 'A project in Montreal?', ctaP: 'Acquisition, leasing or management: let’s talk, in confidence.', ctaBtn: 'Request a private viewing', disclaimer: 'This article is for information only and is not legal, tax or financial advice. Check the rules in force with the TAL and your advisers.', home: 'Home' },
    notFound: { title: 'Page not found', p: 'This address does not exist, or no longer does.', back: 'Back home' },
  },
};

// ---------------------------------------------------------------- posts
function loadPosts() {
  const dir = path.join(ROOT, 'content/journal');
  const posts = [];
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.md'))) {
    const raw = fs.readFileSync(path.join(dir, f), 'utf8');
    const m = raw.match(/^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/);
    if (!m) throw new Error(`Missing front matter in ${f}`);
    const meta = JSON.parse(m[1]);
    for (const k of ['key', 'lang', 'slug', 'title', 'description', 'date', 'excerpt']) if (!meta[k]) throw new Error(`${f}: missing "${k}"`);
    if (meta.description.length > 165) console.warn(`! ${f}: meta description is ${meta.description.length} chars (aim for <= 160)`);
    if (meta.title.length > 70) console.warn(`! ${f}: title is ${meta.title.length} chars (aim for <= 65)`);
    const body = m[2];
    const words = body.split(/\s+/).filter(Boolean).length;
    posts.push({ ...meta, body, words, minutes: Math.max(1, Math.round(words / 230)), file: f });
  }
  posts.sort((a, b) => (b.date + (b.order || 0)).localeCompare(a.date + (a.order || 0)) || (b.order || 0) - (a.order || 0));
  return posts;
}

function renderMarkdown(md) {
  const toc = [];
  const renderer = new marked.Renderer();
  renderer.heading = function ({ tokens, depth }) {
    const text = this.parser.parseInline(tokens);
    const plain = text.replace(/<[^>]+>/g, '');
    const id = slugify(plain);
    if (depth === 2) toc.push({ id, text: plain });
    return `<h${depth} id="${id}">${text}</h${depth}>\n`;
  };
  renderer.table = function (token) {
    const html = marked.Renderer.prototype.table.call(this, token);
    return `<div class="table-wrap">${html}</div>`;
  };
  const html = marked.parse(md, { renderer, gfm: true });
  return { html, toc };
}

const postPath = (p) => `${T[p.lang].prefix}/journal/${p.slug}/`;

// ---------------------------------------------------------------- layout
const logo = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 3h14l6 6v14l-6 6H9l-6-6V9z" fill="none" stroke="#c9b27c" stroke-width="1.1"/><path d="M11.5 8h9l3.5 3.5v9L20.5 24h-9L8 20.5v-9z" fill="#1f8a66"/><path d="M11.5 8 16 16l4.5-8M8 11.5 16 16l8-4.5M8 20.5 16 16l8 4.5M11.5 24 16 16l4.5 8" stroke="#0c3a2c" stroke-width=".7" fill="none"/></svg>`;

function head({ lang, title, desc, pathname, alt, ogType = 'website', image = '/img/og.jpg', extra = '', preload = '' }) {
  const t = T[lang];
  const altLinks = alt ? `
<link rel="alternate" hreflang="fr-CA" href="${abs(alt.fr)}">
<link rel="alternate" hreflang="en-CA" href="${abs(alt.en)}">
<link rel="alternate" hreflang="x-default" href="${abs(alt.fr)}">` : '';
  return `<!doctype html>
<html lang="${t.htmlLang}" class="no-js"${FILM_FRAMES ? ' data-film-frames="/film/manifest.json"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${abs(pathname)}">${altLinks}
<meta name="theme-color" content="#090a09">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:locale" content="${t.ogLocale}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${abs(pathname)}">
<meta property="og:image" content="${abs(image)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${abs(image)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="${esc(t.journal.h)} — ${esc(site.name)}" href="${abs(t.prefix + '/journal/rss.xml')}">
<link rel="preload" href="/fonts/CormorantGaramond-500.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/Inter-300.woff2" as="font" type="font/woff2" crossorigin>${preload}
<link rel="stylesheet" href="/css/main.css">
${extra}
</head>`;
}

function header(lang, current, alt) {
  const t = T[lang], p = t.prefix, home = p + '/';
  const altHref = alt ? alt[lang === 'fr' ? 'en' : 'fr'] : (lang === 'fr' ? '/en/' : '/');
  const a = (href, label, key, cls = '') => `<a href="${href}"${cls ? ` class="${cls}"` : ''}${current === key ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<body>
<a class="skip" href="#main">${t.skip}</a>
<header class="site-header${current === 'home' ? '' : ' solid'}">
  <a class="brand" href="${home}" aria-label="${esc(site.name)} — ${lang === 'fr' ? 'accueil' : 'home'}">${logo}<span>THE <span class="long">EMERALD BUILDINGS</span></span></a>
  <button class="menu-btn" aria-expanded="false" aria-controls="site-nav">${t.nav.menu}</button>
  <nav class="nav" id="site-nav" aria-label="${lang === 'fr' ? 'Navigation principale' : 'Main navigation'}">
    ${a(home + '#story', t.nav.story, 'story')}
    ${a(home + '#services-beat', t.nav.services, 'services')}
    ${a(t.bld.path, t.nav.buildings, 'buildings')}
    ${a(p + '/journal/', t.nav.journal, 'journal')}
    ${a(home + '#contact', t.nav.contact, 'contact')}
    ${a(t.maint.path, t.nav.maintenance, 'maintenance', 'tab')}
    <a class="lang" href="${altHref}" hreflang="${lang === 'fr' ? 'en-CA' : 'fr-CA'}" lang="${lang === 'fr' ? 'en' : 'fr'}" aria-label="${t.switchAria}">${t.switchLabel}</a>
  </nav>
</header>`;
}

function footer(lang) {
  const t = T[lang], p = t.prefix;
  const phone = site.phone ? `<li><a href="tel:${site.phone.replace(/[^\d+]/g, '')}">${esc(site.phone)}</a></li>` : '';
  return `<footer class="site-footer">
  <div class="foot">
    <div><a class="brand" href="${p}/">${logo}<span>THE EMERALD BUILDINGS</span></a><p class="tag">${t.footTag}</p></div>
    <div><h2>${t.footExplore}</h2><ul>
      <li><a href="${p}/#story">${t.nav.story}</a></li>
      <li><a href="${p}/#services-beat">${t.nav.services}</a></li>
      <li><a href="${t.bld.path}">${t.nav.buildings}</a></li>
      <li><a href="${p}/journal/">${t.nav.journal}</a></li></ul></div>
    <div><h2>${t.footTenants}</h2><ul>
      <li><a href="${t.maint.path}">${t.tenantsLink}</a></li>
      <li><a href="${p}/#contact">${t.nav.contact}</a></li>${phone}
      <li><span style="color:var(--ivory-faint);font-size:.92rem">${t.city}</span></li></ul></div>
  </div>
  <div class="legal"><span>© ${new Date().getFullYear()} ${esc(site.name)}. ${t.rights}</span><span><a href="${lang === 'fr' ? '/en/' : '/'}" style="color:inherit">${lang === 'fr' ? 'English' : 'Français'}</a></span></div>
</footer>
<script src="/vendor/lenis.min.js" defer></script>
<script src="/js/site.js" defer></script>
</body>
</html>`;
}

function orgSchema(lang) {
  const t = T[lang];
  const org = {
    '@context': 'https://schema.org',
    '@type': ['RealEstateAgent', 'LocalBusiness'],
    '@id': abs('/#organization'),
    name: site.name,
    url: abs(t.prefix + '/'),
    logo: abs('/favicon.svg'),
    image: abs('/img/og.jpg'),
    description: t.homeDesc,
    slogan: t.tagline,
    address: { '@type': 'PostalAddress', addressLocality: site.city, addressRegion: site.region, addressCountry: site.country },
    areaServed: site.areaServed.map((n) => ({ '@type': 'Place', name: n })),
    knowsLanguage: ['fr-CA', 'en-CA'],
    makesOffer: t.services.map(([name, d]) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name, description: d } })),
  };
  if (site.phone) org.telephone = site.phone;
  return org;
}

// ---------------------------------------------------------------- home
function contactForm(lang) {
  const t = T[lang], f = t.form;
  return `<form class="form reveal" id="contact-form" data-endpoint="/api/contact" data-success="contact-success" data-messages='${esc(JSON.stringify(f.messages))}' novalidate>
      <input type="hidden" name="lang" value="${lang}"><input type="hidden" name="_started">
      <div class="hp" aria-hidden="true"><label>Website <input type="text" name="company_website" tabindex="-1" autocomplete="off"></label></div>
      <div class="row">
        <div class="field"><label for="c-name">${f.name} <span class="req">*</span></label><input id="c-name" name="name" autocomplete="name" required><span class="err" aria-live="polite"></span></div>
        <div class="field"><label for="c-email">${f.email} <span class="req">*</span></label><input id="c-email" name="email" type="email" autocomplete="email" required><span class="err" aria-live="polite"></span></div>
      </div>
      <div class="row">
        <div class="field"><label for="c-phone">${f.phone} <span class="hint">(${f.optional})</span></label><input id="c-phone" name="phone" type="tel" autocomplete="tel"><span class="err" aria-live="polite"></span></div>
        <div class="field"><label for="c-interest">${f.interest}</label><select id="c-interest" name="interest">${f.interests.map((i) => `<option>${esc(i)}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label for="c-msg">${f.message} <span class="req">*</span></label><textarea id="c-msg" name="message" required minlength="10"></textarea><span class="err" aria-live="polite"></span></div>
      <p class="form-note">${f.privacy}</p>
      <div><button class="btn" type="submit">${f.send}</button></div>
      <p class="form-status" role="alert"></p>
    </form>
    <div class="success" id="contact-success" tabindex="-1" hidden><h3>${f.success}</h3><p>${f.successP}</p><p class="ref" data-ref></p></div>`;
}

function home(lang, posts, buildings) {
  const t = T[lang], b = t.beats, p = t.prefix;
  const alt = { fr: '/', en: '/en/' };
  const latest = posts.filter((x) => x.lang === lang).slice(0, 3);
  const chapterP = CHAPTERS;
  const schema = [orgSchema(lang), { '@context': 'https://schema.org', '@type': 'WebSite', '@id': abs('/#website'), url: abs(p + '/'), name: site.name, inLanguage: t.htmlLang, publisher: { '@id': abs('/#organization') } }];
  return `${head({ lang, title: t.homeTitle, desc: t.homeDesc, pathname: p + '/', alt, extra: schema.map(jsonld).join('\n'), preload: FILM_FRAMES ? '\n<link rel="preload" href="/film/frame_0001.webp" as="image">' : '\n<link rel="preload" href="/js/film.js" as="script">' })}
${header(lang, 'home', alt)}
<main id="main">
  <section id="film" aria-label="${lang === 'fr' ? 'Film : Montréal, de l’aube à la nuit' : 'Film: Montreal, from dawn to night'}">
    <div class="film-stage letterbox">
      <div class="film-poster" style="background-image:url(/img/posters/dawn.webp)" aria-hidden="true"></div>
      <canvas id="film-canvas" aria-hidden="true"></canvas>
      <div class="vignette" aria-hidden="true"></div>
      <div class="grain" aria-hidden="true"></div>
      <div class="beats">
        <div class="beat center" data-in="${BEATS.hero[0]}" data-out="${BEATS.hero[1]}" data-poster="/img/posters/dawn.webp">
          <div class="inner">
            <p class="kicker">${b.heroKicker}</p>
            <h1 data-track>THE EMERALD BUILDINGS</h1>
            <p class="sub">${t.tagline}</p>
            <div class="hero-rule" aria-hidden="true"></div>
          </div>
        </div>
        <div class="beat" id="story" data-in="${BEATS.story[0]}" data-out="${BEATS.story[1]}" data-poster="/img/posters/downtown.webp">
          <div class="inner"><p class="kicker">${b.story.k}</p><h2>${b.story.h}</h2><p>${b.story.p}</p></div>
        </div>
        <div class="beat right" data-in="${BEATS.office[0]}" data-out="${BEATS.office[1]}" data-poster="/img/posters/office.webp">
          <div class="inner"><p class="kicker">${b.office.k}</p><h2>${b.office.h}</h2><p>${b.office.p}</p></div>
        </div>
        <div class="beat" id="heritage" data-in="${BEATS.heritage[0]}" data-out="${BEATS.heritage[1]}" data-poster="/img/posters/old-montreal.webp">
          <div class="inner"><p class="kicker">${b.heritage.k}</p><h2>${b.heritage.h}</h2><p>${b.heritage.p}</p>
          <ul class="places">${t.places.map((x) => `<li>${x}</li>`).join('')}</ul></div>
        </div>
        <div class="beat right low" data-in="${BEATS.port[0]}" data-out="${BEATS.port[1]}" data-poster="/img/posters/old-port.webp">
          <div class="inner"><p class="kicker">${b.port.k}</p><h2>${b.port.h}</h2></div>
        </div>
        <div class="beat center" id="services-beat" data-in="${BEATS.services[0]}" data-out="${BEATS.services[1]}" data-poster="/img/posters/night.webp">
          <div class="inner"><p class="kicker">${b.services.k}</p><h2>${b.services.h}</h2>
            <div class="services">${t.services.map(([h, d], i) => `<div class="service"><span class="num">0${i + 1}</span><h3>${h}</h3><p>${d}</p></div>`).join('')}</div>
          </div>
        </div>
      </div>
      <ul class="rail" aria-label="${lang === 'fr' ? 'Chapitres' : 'Chapters'}">${t.chapters.map((c, i) => `<li><button data-p="${chapterP[i]}"><span>${c}</span></button></li>`).join('')}</ul>
      <div class="scroll-cue" aria-hidden="true">${t.scroll}</div>
      <div class="progress" aria-hidden="true"></div>
    </div>
  </section>

  <section class="section" id="buildings" aria-labelledby="buildings-h">
    <div class="shell">
      <p class="section-kicker reveal">${t.bld.k}</p>
      <h2 class="section-title reveal" id="buildings-h">${t.bld.h}</h2>
      <p class="section-sub reveal">${t.bld.p}</p>
      <div class="bgrid">${buildings.map((b) => buildingCard(b, lang)).join('')}</div>
    </div>
  </section>

  <section class="section" id="journal" aria-labelledby="journal-h">
    <div class="shell">
      <p class="section-kicker reveal">${t.journalK}</p>
      <h2 class="section-title reveal" id="journal-h">${t.journalH}</h2>
      <p class="section-sub reveal">${t.journalP}</p>
      <div class="cards">${latest.map((x) => card(x, lang)).join('')}</div>
      <a class="link-line reveal" href="${p}/journal/">${t.journalAll}</a>
    </div>
  </section>

  <section class="section" id="contact" aria-labelledby="contact-h">
    <div class="shell split">
      <div>
        <p class="section-kicker reveal">${t.contactK}</p>
        <h2 class="section-title reveal" id="contact-h">${t.contactH}</h2>
        <p class="section-sub reveal">${t.contactP}</p>
        <p class="section-sub reveal" style="margin-top:2.4rem"><span class="kicker" style="display:block;margin:0 0 .4rem">${t.tenantsK}</span>${t.tenantsP} <a href="${t.maint.path}" style="color:var(--emerald-bright)">${t.tenantsLink} →</a></p>
      </div>
      <div>${contactForm(lang)}</div>
    </div>
  </section>
</main>
${FILM_FRAMES ? '' : '<script src="/js/film.js" defer></script>'}
${footer(lang)}`;
}

function card(x, lang) {
  return `<a class="card reveal" href="${postPath(x)}"><span class="meta">${fmtDate(x.date, lang)} · ${x.minutes} ${T[lang].post.minutes}</span><h3>${esc(x.title)}</h3><p>${esc(x.excerpt)}</p><span class="more">${T[lang].read} →</span></a>`;
}

// ---------------------------------------------------------------- maintenance
function maintenance(lang) {
  const t = T[lang], m = t.maint, f = t.form;
  const alt = { fr: T.fr.maint.path, en: T.en.maint.path };
  const radios = (name, list, required = true) => list.map(([v, l]) => `<label class="choice ${v}"><input type="radio" name="${name}" value="${v}"${required ? ' required' : ''}><span>${l}</span></label>`).join('');
  const schema = [
    orgSchema(lang),
    { '@context': 'https://schema.org', '@type': 'WebPage', name: m.h, description: m.desc, url: abs(m.path), inLanguage: t.htmlLang, isPartOf: { '@id': abs('/#website') } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: t.post.home, item: abs(t.prefix + '/') }, { '@type': 'ListItem', position: 2, name: m.h, item: abs(m.path) }] },
  ];
  return `${head({ lang, title: m.title, desc: m.desc, pathname: m.path, alt, extra: schema.map(jsonld).join('\n') })}
${header(lang, 'maintenance', alt)}
<main id="main">
  <section class="page-hero">
    <div class="shell">
      <p class="crumbs"><a href="${t.prefix}/">${t.post.home}</a> / ${m.h}</p>
      <p class="section-kicker" style="margin-top:2rem">${m.k}</p>
      <h1>${m.h}</h1>
      <p class="lede">${m.lede}</p>
      <div class="alert" role="note"><span aria-hidden="true">⚠</span><p style="margin:0">${m.emergency(site.emergencyPhone)}</p></div>
    </div>
  </section>
  <section class="section" style="border-top:0;padding-top:1rem">
    <div class="shell maint-grid">
      <div>
        <form class="form" id="maintenance-form" data-endpoint="/api/maintenance" data-success="maint-success" data-messages='${esc(JSON.stringify(f.messages))}' enctype="multipart/form-data" novalidate>
          <input type="hidden" name="lang" value="${lang}"><input type="hidden" name="_started">
          <div class="hp" aria-hidden="true"><label>Website <input type="text" name="company_website" tabindex="-1" autocomplete="off"></label></div>
          <div class="row">
            <div class="field"><label for="m-name">${f.name} <span class="req">*</span></label><input id="m-name" name="name" autocomplete="name" required><span class="err" aria-live="polite"></span></div>
            <div class="field"><label for="m-email">${f.email} <span class="req">*</span></label><input id="m-email" name="email" type="email" autocomplete="email" required><span class="err" aria-live="polite"></span></div>
          </div>
          <div class="row">
            <div class="field"><label for="m-phone">${f.phone} <span class="req">*</span></label><input id="m-phone" name="phone" type="tel" autocomplete="tel" required><span class="err" aria-live="polite"></span></div>
            <div class="field"><label for="m-unit">${m.unit} <span class="req">*</span></label><input id="m-unit" name="unit" required><span class="err" aria-live="polite"></span></div>
          </div>
          <div class="field"><label for="m-building">${m.building} <span class="req">*</span></label><input id="m-building" name="building" list="our-buildings" autocomplete="off" required><datalist id="our-buildings">${BUILDINGS.map((b) => `<option value="${esc(b.address)}">`).join('')}</datalist><span class="err" aria-live="polite"></span></div>
          <div class="field"><label for="m-category">${m.category} <span class="req">*</span></label><select id="m-category" name="category" required><option value="">—</option>${m.categories.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select><span class="err" aria-live="polite"></span></div>
          <fieldset class="field"><legend>${m.urgency} <span class="req">*</span></legend><div class="choices">${radios('urgency', m.urgencies)}</div><span class="err" aria-live="polite"></span></fieldset>
          <div class="field"><label for="m-desc">${m.description} <span class="req">*</span></label><textarea id="m-desc" name="description" required minlength="15" placeholder="${esc(m.descPh)}"></textarea><span class="err" aria-live="polite"></span></div>
          <div class="field"><label for="m-photos">${m.photos} <span class="hint">(${f.optional})</span></label><input id="m-photos" name="photos" type="file" accept="image/*" multiple data-max-files="3" data-max-mb="8"><span class="hint">${m.photosHint}</span><span class="err" aria-live="polite"></span></div>
          <div class="field"><label for="m-access">${m.access}</label><input id="m-access" name="access_times" placeholder="${esc(m.accessPh)}"></div>
          <fieldset class="field"><legend>${m.permission} <span class="req">*</span></legend><div class="choices">${radios('permission_to_enter', [['yes', m.yes], ['no', m.no]])}</div><span class="err" aria-live="polite"></span></fieldset>
          <p class="form-note">${f.privacy}</p>
          <div><button class="btn" type="submit">${m.submit}</button></div>
          <p class="form-status" role="alert"></p>
        </form>
        <div class="success" id="maint-success" tabindex="-1" hidden>
          <h3>${m.successH}</h3><p>${m.successP}</p><p class="ref" data-ref></p><p style="color:var(--ivory-dim)">${m.successNote}</p>
        </div>
      </div>
      <aside class="maint-aside">
        <h2>${m.asideH}</h2>
        <ol>${m.steps.map((s) => `<li>${s}</li>`).join('')}</ol>
        <p class="form-note">${m.asideNote}</p>
      </aside>
    </div>
  </section>
</main>
${footer(lang)}`;
}

// ---------------------------------------------------------------- journal
function journalIndex(lang, posts) {
  const t = T[lang], j = t.journal;
  const list = posts.filter((x) => x.lang === lang);
  const alt = { fr: T.fr.journal.path, en: T.en.journal.path };
  const schema = [
    { '@context': 'https://schema.org', '@type': 'Blog', name: `${j.h} — ${site.name}`, url: abs(j.path), inLanguage: t.htmlLang, description: j.desc, publisher: { '@id': abs('/#organization') },
      blogPost: list.map((x) => ({ '@type': 'BlogPosting', headline: x.title, url: abs(postPath(x)), datePublished: x.date })) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: t.post.home, item: abs(t.prefix + '/') }, { '@type': 'ListItem', position: 2, name: j.h, item: abs(j.path) }] },
  ];
  return `${head({ lang, title: j.title, desc: j.desc, pathname: j.path, alt, extra: schema.map(jsonld).join('\n') })}
${header(lang, 'journal', alt)}
<main id="main">
  <section class="page-hero"><div class="shell">
    <p class="crumbs"><a href="${t.prefix}/">${t.post.home}</a> / ${j.h}</p>
    <p class="section-kicker" style="margin-top:2rem">${j.k}</p>
    <h1>${j.h}</h1><p class="lede">${j.lede}</p>
  </div></section>
  <section class="section" style="border-top:0;padding-top:0"><div class="shell"><div class="cards">${list.map((x) => card(x, lang)).join('')}</div></div></section>
</main>
${footer(lang)}`;
}

function postPage(post, posts) {
  const lang = post.lang, t = T[lang], j = t.journal;
  const twin = posts.find((x) => x.key === post.key && x.lang !== lang);
  const alt = twin ? { [lang]: postPath(post), [twin.lang]: postPath(twin) } : null;
  const { html, toc } = renderMarkdown(post.body);
  const pathname = postPath(post);
  const faq = post.faq || [];
  const schema = [
    { '@context': 'https://schema.org', '@type': 'Article', headline: post.title, description: post.description, inLanguage: t.htmlLang,
      datePublished: post.date, dateModified: post.updated || post.date, wordCount: post.words, keywords: (post.keywords || []).join(', '),
      mainEntityOfPage: { '@type': 'WebPage', '@id': abs(pathname) }, image: abs('/img/og.jpg'),
      author: { '@type': 'Organization', name: site.name, url: abs(t.prefix + '/') }, publisher: { '@id': abs('/#organization') }, about: post.about || undefined },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: t.post.home, item: abs(t.prefix + '/') },
      { '@type': 'ListItem', position: 2, name: j.h, item: abs(j.path) },
      { '@type': 'ListItem', position: 3, name: post.title, item: abs(pathname) }] },
    orgSchema(lang),
  ];
  if (faq.length) schema.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
  const related = posts.filter((x) => x.lang === lang && x.key !== post.key).slice(0, 3);
  return `${head({ lang, title: `${post.title} | ${site.name}`, desc: post.description, pathname, alt, ogType: 'article', extra: schema.map(jsonld).join('\n') + `\n<meta property="article:published_time" content="${post.date}">\n<meta property="article:modified_time" content="${post.updated || post.date}">` })}
${header(lang, 'journal', alt)}
<main id="main">
  <article>
    <header class="page-hero"><div class="shell" style="max-width:44rem">
      <p class="crumbs"><a href="${t.prefix}/">${t.post.home}</a> / <a href="${j.path}">${j.h}</a></p>
      <h1 style="font-size:clamp(2.2rem,5vw,3.9rem)">${esc(post.title)}</h1>
      <p class="lede">${esc(post.excerpt)}</p>
      <div class="post-meta"><time datetime="${post.date}">${fmtDate(post.date, lang)}</time>${post.updated && post.updated !== post.date ? `<span>${t.post.updated} ${fmtDate(post.updated, lang)}</span>` : ''}<span>${post.minutes} ${t.post.minutes}</span><span>${t.post.by}</span></div>
    </div></header>
    <div class="post-wrap">
      <div class="prose">
        ${toc.length > 2 ? `<nav class="toc" aria-label="${t.post.toc}"><p>${t.post.toc}</p><ol>${toc.map((x) => `<li><a href="#${x.id}">${esc(x.text)}</a></li>`).join('')}</ol></nav>` : ''}
        ${html}
      </div>
      ${faq.length ? `<section class="faq" aria-labelledby="faq-h"><h2 id="faq-h" class="section-title" style="font-size:clamp(1.7rem,3vw,2.3rem)">${t.post.faq}</h2>${faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</section>` : ''}
      <aside class="post-cta"><h2>${t.post.ctaH}</h2><p>${t.post.ctaP}</p><a class="btn" href="${t.prefix}/#contact">${t.post.ctaBtn}</a></aside>
      <p class="disclaimer">${t.post.disclaimer}</p>
    </div>
  </article>
  ${related.length ? `<section class="section"><div class="shell"><p class="section-kicker">${j.h}</p><div class="cards">${related.map((x) => card(x, lang)).join('')}</div></div></section>` : ''}
</main>
${footer(lang)}`;
}

function notFound(lang) {
  const t = T[lang];
  return `${head({ lang, title: `${t.notFound.title} — ${site.name}`, desc: t.notFound.p, pathname: '/404.html' }).replace('index, follow', 'noindex')}
${header(lang, '404', null)}
<main id="main"><section class="page-hero" style="min-height:70vh"><div class="shell"><p class="section-kicker">404</p><h1>${t.notFound.title}</h1><p class="lede">${t.notFound.p}</p><p style="margin-top:2rem"><a class="btn" href="${t.prefix}/">${t.notFound.back}</a></p></div></section></main>
${footer(lang)}`;
}

// ---------------------------------------------------------------- buildings & apartments
// Data: content/buildings/<slug>.json — see README ("Buildings and apartments for rent").
function loadBuildings() {
  const dir = path.join(ROOT, 'content/buildings');
  const list = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => {
    const b = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    for (const k of ['slug', 'address']) if (!b[k]) throw new Error(`${f}: missing "${k}"`);
    b.apartments = (b.apartments || []).map((a, i) => {
      if (!a.unit) throw new Error(`${f}: apartment #${i + 1} needs a "unit"`);
      return { status: 'available', ...a };
    });
    b.available = b.apartments.filter((a) => a.status === 'available');
    return b;
  });
  return list.sort((x, y) => (x.order || 0) - (y.order || 0) || x.address.localeCompare(y.address));
}

const bldPath = (b, lang) => `${T[lang].bld.slugBase}${b.slug}/`;
const money = (n, lang) => new Intl.NumberFormat(lang === 'fr' ? 'fr-CA' : 'en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(n);
const tr = (v, lang) => (v && typeof v === 'object' && !Array.isArray(v) ? v[lang] ?? v.fr ?? v.en : v);
const splitAddress = (a) => { const m = String(a).match(/^(\d+[A-Za-z-]*)\s+(.*)$/); return m ? [m[1], m[2]] : ['', a]; };

function buildingCard(b, lang) {
  const t = T[lang].bld, [num, street] = splitAddress(b.address), n = b.available.length;
  return `<a class="bcard reveal" href="${bldPath(b, lang)}">
        <span class="bnum">${esc(num)}</span><span class="bstreet">${esc(street)}</span>
        <span class="bcount${n ? ' has' : ''}">${t.count(n)}</span>
        <span class="more">${t.see} →</span>
      </a>`;
}

function aptCard(b, a, lang) {
  const t = T[lang].bld;
  const rows = [
    a.type && [lang === 'fr' ? 'Type' : 'Type', esc(a.type)],
    a.bedrooms != null && [t.bedrooms, esc(a.bedrooms)],
    a.bathrooms != null && [t.bathrooms, esc(a.bathrooms)],
    a.area_sqft && [t.area, `${esc(a.area_sqft)} pi²`.replace('pi²', lang === 'fr' ? 'pi²' : 'sq ft')],
    a.floor != null && [t.floor, esc(a.floor)],
    [t.availableFrom, a.available && a.available > BUILD_DATE ? fmtDate(a.available, lang) : t.now],
  ].filter(Boolean);
  const included = tr(a.included, lang) || [], features = tr(a.features, lang) || [], photos = a.photos || [];
  return `<article class="apt reveal" id="unit-${esc(a.unit)}">
        ${photos.length ? `<div class="apt-photos">${photos.map((ph, i) => `<img src="${esc(ph)}" alt="${esc(`${b.address} — ${t.unit} ${a.unit}${i ? ` (${i + 1})` : ''}`)}" loading="lazy" decoding="async">`).join('')}</div>` : ''}
        <div class="apt-body">
          <p class="meta">${t.unit} ${esc(a.unit)}${a.type ? ` · ${esc(a.type)}` : ''}</p>
          ${a.rent ? `<p class="apt-rent">${money(a.rent, lang)} <span>${t.perMonth}</span></p>` : ''}
          <dl class="apt-facts">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
          ${tr(a.description, lang) ? `<p class="apt-desc">${esc(tr(a.description, lang))}</p>` : ''}
          ${included.length ? `<p class="apt-tags"><span>${t.included}</span>${included.map((x) => `<em>${esc(x)}</em>`).join('')}</p>` : ''}
          ${features.length ? `<p class="apt-tags"><span>${t.features}</span>${features.map((x) => `<em>${esc(x)}</em>`).join('')}</p>` : ''}
          <a class="btn ghost" href="#inquire" data-unit="${esc(a.unit)}">${t.visit}</a>
        </div>
      </article>`;
}

function inquiryForm(b, lang) {
  const t = T[lang], f = t.form, k = t.bld;
  return `<form class="form" id="rent-form" data-endpoint="/api/contact" data-success="rent-success" data-messages='${esc(JSON.stringify(f.messages))}' novalidate>
          <input type="hidden" name="lang" value="${lang}"><input type="hidden" name="_started">
          <input type="hidden" name="interest" value="${esc(`${k.interest} — ${b.address}`)}"><input type="hidden" name="building" value="${esc(b.address)}">
          <div class="hp" aria-hidden="true"><label>Website <input type="text" name="company_website" tabindex="-1" autocomplete="off"></label></div>
          <div class="row">
            <div class="field"><label for="r-name">${f.name} <span class="req">*</span></label><input id="r-name" name="name" autocomplete="name" required><span class="err" aria-live="polite"></span></div>
            <div class="field"><label for="r-email">${f.email} <span class="req">*</span></label><input id="r-email" name="email" type="email" autocomplete="email" required><span class="err" aria-live="polite"></span></div>
          </div>
          <div class="row">
            <div class="field"><label for="r-phone">${f.phone} <span class="hint">(${f.optional})</span></label><input id="r-phone" name="phone" type="tel" autocomplete="tel"><span class="err" aria-live="polite"></span></div>
            <div class="field"><label for="r-unit">${k.unitSelect}</label><select id="r-unit" name="unit"><option value="">${k.anyUnit}</option>${b.available.map((a) => `<option value="${esc(a.unit)}">${k.unit} ${esc(a.unit)}${a.type ? ` · ${esc(a.type)}` : ''}${a.rent ? ` · ${money(a.rent, lang)}` : ''}</option>`).join('')}</select></div>
          </div>
          <div class="field"><label for="r-move">${k.moveIn}</label><input id="r-move" name="move_in" type="date"></div>
          <div class="field"><label for="r-msg">${f.message} <span class="req">*</span></label><textarea id="r-msg" name="message" required minlength="10"></textarea><span class="err" aria-live="polite"></span></div>
          <p class="form-note">${f.privacy}</p>
          <div><button class="btn" type="submit">${k.send}</button></div>
          <p class="form-status" role="alert"></p>
        </form>
        <div class="success" id="rent-success" tabindex="-1" hidden><h3>${k.successH}</h3><p>${k.successP}</p><p class="ref" data-ref></p></div>`;
}

function buildingsIndex(lang, buildings) {
  const t = T[lang], k = t.bld;
  const alt = { fr: T.fr.bld.path, en: T.en.bld.path };
  const schema = [
    { '@context': 'https://schema.org', '@type': 'ItemList', name: k.h, itemListElement: buildings.map((b, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(bldPath(b, lang)), name: b.address })) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: t.post.home, item: abs(t.prefix + '/') }, { '@type': 'ListItem', position: 2, name: k.h, item: abs(k.path) }] },
  ];
  return `${head({ lang, title: k.indexTitle, desc: k.indexDesc, pathname: k.path, alt, extra: schema.map(jsonld).join('\n') })}
${header(lang, 'buildings', alt)}
<main id="main">
  <section class="page-hero"><div class="shell">
    <p class="crumbs"><a href="${t.prefix}/">${t.post.home}</a> / ${k.h}</p>
    <p class="section-kicker" style="margin-top:2rem">${k.k}</p>
    <h1>${k.h}</h1><p class="lede">${k.p}</p>
  </div></section>
  <section class="section" style="border-top:0;padding-top:0"><div class="shell"><div class="bgrid">${buildings.map((b) => buildingCard(b, lang)).join('')}</div>
    <p class="section-sub" style="margin-top:3rem"><span class="kicker" style="display:block;margin:0 0 .4rem">${k.tenants}</span><a href="${t.maint.path}" style="color:var(--emerald-bright)">${t.tenantsLink} →</a></p>
  </div></section>
</main>
${footer(lang)}`;
}

function buildingPage(lang, b, buildings) {
  const t = T[lang], k = t.bld, pathname = bldPath(b, lang);
  const alt = { fr: bldPath(b, 'fr'), en: bldPath(b, 'en') };
  const [num, street] = splitAddress(b.address);
  const address = { '@type': 'PostalAddress', streetAddress: b.address, ...(b.city ? { addressLocality: b.city } : {}), addressRegion: site.region, addressCountry: site.country };
  const schema = [
    { '@context': 'https://schema.org', '@type': 'ApartmentComplex', name: b.address, url: abs(pathname), description: tr(b.description, lang), address,
      numberOfAvailableAccommodationUnits: b.available.length,
      containsPlace: b.available.map((a) => ({ '@type': 'Apartment', name: `${b.address} — ${k.unit} ${a.unit}`, url: abs(`${pathname}#unit-${a.unit}`),
        ...(a.bedrooms != null ? { numberOfBedrooms: a.bedrooms } : {}), ...(a.bathrooms != null ? { numberOfBathroomsTotal: a.bathrooms } : {}),
        ...(a.area_sqft ? { floorSize: { '@type': 'QuantitativeValue', value: a.area_sqft, unitCode: 'FTK' } } : {}),
        ...(a.rent ? { offers: { '@type': 'Offer', price: a.rent, priceCurrency: 'CAD', availability: 'https://schema.org/InStock', ...(a.available ? { availabilityStarts: a.available } : {}), businessFunction: 'http://purl.org/goodrelations/v1#LeaseOut' } } : {}) })),
      provider: { '@id': abs('/#organization') } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: t.post.home, item: abs(t.prefix + '/') },
      { '@type': 'ListItem', position: 2, name: k.h, item: abs(k.path) },
      { '@type': 'ListItem', position: 3, name: b.address, item: abs(pathname) }] },
  ];
  const features = tr(b.features, lang) || [];
  const others = buildings.filter((x) => x.slug !== b.slug);
  return `${head({ lang, title: k.pageTitle(b.address), desc: k.pageDesc(b.address), pathname, alt, extra: schema.map(jsonld).join('\n') })}
${header(lang, 'buildings', alt)}
<main id="main">
  <section class="page-hero bhero"><div class="shell">
    <p class="crumbs"><a href="${t.prefix}/">${t.post.home}</a> / <a href="${k.path}">${k.h}</a> / ${esc(b.address)}</p>
    <h1><span class="bnum">${esc(num)}</span> <span class="bstreet">${esc(street)}</span></h1>
    <p class="lede">${esc(tr(b.description, lang))}</p>
    ${features.length ? `<p class="apt-tags" style="margin-top:1.4rem">${features.map((x) => `<em>${esc(x)}</em>`).join('')}</p>` : ''}
    <p class="bcount${b.available.length ? ' has' : ''}" style="margin-top:2rem">${k.count(b.available.length)}</p>
  </div></section>
  <section class="section" aria-labelledby="apts-h" style="border-top:0;padding-top:1rem"><div class="shell">
    <h2 class="section-title" id="apts-h" style="font-size:clamp(1.8rem,3.4vw,2.8rem)">${k.aptsH}</h2>
    ${b.available.length ? `<div class="apts">${b.available.map((a) => aptCard(b, a, lang)).join('')}</div>` : `<div class="empty"><p>${k.none}</p><p>${k.noneP}</p></div>`}
  </div></section>
  <section class="section" id="inquire" aria-labelledby="inq-h"><div class="shell split">
    <div><p class="section-kicker">${esc(b.address)}</p><h2 class="section-title" id="inq-h">${k.inquireH}</h2><p class="section-sub">${k.inquireP}</p>
      <p class="section-sub" style="margin-top:2.4rem"><span class="kicker" style="display:block;margin:0 0 .4rem">${k.tenants}</span><a href="${t.maint.path}" style="color:var(--emerald-bright)">${t.tenantsLink} →</a></p></div>
    <div>${inquiryForm(b, lang)}</div>
  </div></section>
  <section class="section"><div class="shell"><p class="section-kicker">${k.other}</p><div class="bgrid three">${others.map((x) => buildingCard(x, lang)).join('')}</div></div></section>
</main>
${footer(lang)}`;
}

// ---------------------------------------------------------------- feeds
function rss(lang, posts) {
  const t = T[lang], list = posts.filter((x) => x.lang === lang);
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>${esc(t.journal.h)} — ${esc(site.name)}</title>
<link>${abs(t.journal.path)}</link>
<atom:link href="${abs(t.prefix + '/journal/rss.xml')}" rel="self" type="application/rss+xml"/>
<description>${esc(t.journal.desc)}</description>
<language>${t.htmlLang}</language>
<lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${list.map((x) => `<item><title>${esc(x.title)}</title><link>${abs(postPath(x))}</link><guid>${abs(postPath(x))}</guid><pubDate>${new Date(x.date + 'T12:00:00Z').toUTCString()}</pubDate><description>${esc(x.description)}</description></item>`).join('\n')}
</channel>
</rss>`;
}

function sitemap(posts, buildings) {
  const pages = [
    { fr: '/', en: '/en/', pri: '1.0', freq: 'weekly' },
    { fr: T.fr.maint.path, en: T.en.maint.path, pri: '0.8', freq: 'monthly' },
    { fr: T.fr.journal.path, en: T.en.journal.path, pri: '0.9', freq: 'weekly' },
    { fr: T.fr.bld.path, en: T.en.bld.path, pri: '0.9', freq: 'daily' },
    ...buildings.map((b) => ({ fr: bldPath(b, 'fr'), en: bldPath(b, 'en'), pri: '0.9', freq: 'daily' })),
  ];
  const keys = [...new Set(posts.map((p) => p.key))];
  for (const k of keys) {
    const fr = posts.find((p) => p.key === k && p.lang === 'fr'), en = posts.find((p) => p.key === k && p.lang === 'en');
    pages.push({ fr: fr && postPath(fr), en: en && postPath(en), pri: '0.7', freq: 'monthly', lastmod: (fr || en).updated || (fr || en).date });
  }
  const urls = [];
  for (const p of pages) for (const l of ['fr', 'en']) {
    if (!p[l]) continue;
    const alts = ['fr', 'en'].filter((x) => p[x]).map((x) => `<xhtml:link rel="alternate" hreflang="${x}-CA" href="${abs(p[x])}"/>`).join('');
    urls.push(`<url><loc>${abs(p[l])}</loc><lastmod>${p.lastmod || BUILD_DATE}</lastmod><changefreq>${p.freq}</changefreq><priority>${p.pri}</priority>${alts}</url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
}

// ---------------------------------------------------------------- build
function build() {
  BUILDINGS = loadBuildings();
  const t0 = Date.now();
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'static'), OUT, { recursive: true });
  // optional generated cinema film (see film/README.md)
  if (fs.existsSync(path.join(ROOT, 'film/frames/manifest.json'))) fs.cpSync(path.join(ROOT, 'film/frames'), path.join(OUT, 'film'), { recursive: true });

  // bundle the real-time 3D film
  execFileSync(path.join(ROOT, 'node_modules/.bin/esbuild'), ['src/film/main.js', '--bundle', '--minify', '--format=iife', '--target=es2020', '--legal-comments=none', `--outfile=${path.join(OUT, 'js/film.js')}`, '--log-level=error'], { cwd: ROOT, stdio: 'inherit' });

  const posts = loadPosts();
  const buildings = BUILDINGS;
  for (const lang of ['fr', 'en']) {
    const p = T[lang].prefix;
    write(`${p}/index.html`, home(lang, posts, buildings));
    write(`${T[lang].bld.path}index.html`, buildingsIndex(lang, buildings));
    for (const b of buildings) write(`${bldPath(b, lang)}index.html`, buildingPage(lang, b, buildings));
    write(`${T[lang].maint.path}index.html`, maintenance(lang));
    write(`${p}/journal/index.html`, journalIndex(lang, posts));
    write(`${p}/journal/rss.xml`, rss(lang, posts));
  }
  for (const post of posts) write(`${postPath(post)}index.html`, postPage(post, posts));
  write('404.html', notFound('fr'));
  write('sitemap.xml', sitemap(posts, buildings));
  write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${abs('/sitemap.xml')}\n`);
  write('llms.txt', `# ${site.name}\n\n> Montreal real estate company: residential & commercial leasing, property management, acquisitions & development. Bilingual (French default, English at /en/).\n\n## Pages\n- [Accueil](${abs('/')}) / [Home](${abs('/en/')})\n- [Demande d’entretien](${abs(T.fr.maint.path)}) / [Maintenance request](${abs(T.en.maint.path)})\n- [Le Journal](${abs(T.fr.journal.path)}) / [The Journal](${abs(T.en.journal.path)})\n- [Immeubles](${abs(T.fr.bld.path)}) / [Buildings](${abs(T.en.bld.path)}): ${buildings.map((b) => `${b.address} (${b.available.length} available)`).join(', ')}\n\n## Journal\n${posts.map((x) => `- [${x.title}](${abs(postPath(x))}) (${x.lang})`).join('\n')}\n`);
  write('_headers', `/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n/img/*\n  Cache-Control: public, max-age=2592000\n/film/*\n  Cache-Control: public, max-age=31536000, immutable\n/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n`);
  console.log(`Built ${posts.length} posts, ${fs.readdirSync(OUT).length} top-level entries in ${Date.now() - t0} ms -> public/`);
}

build();
