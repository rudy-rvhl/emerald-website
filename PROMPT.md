Build me an award-winning cinematic "3D scroll" website for THE EMERALD BUILDINGS, a Montreal real estate company.

VISUALS — Use the most cinematic model available (Cinema Studio 3.0, 4K, epic/noir style). Generate a hero keyframe for each shot first, then animate them so every clip flows into the next: the last frame of each clip is the first frame of the next, so the whole sequence plays like one continuous movie. All clips 16:9, 5-10 seconds, no audio.
Camera language: one fluid, unbroken camera, like the opening of a feature film. Slow drone glides, gentle banking turns, crane and dolly moves, with the same lens feel and colour grade throughout. No extreme zooms, no warp effects, no "Inception"-style pull-backs. The light moves naturally from dawn to night across the sequence.

1. MOUNT ROYAL AT DAWN — a wide aerial at first light over Mount Royal: the summit cross, mist in the autumn maples, and the downtown Montreal skyline glowing gold beyond the Kondiaronk Belvedere.
2. DESCENT INTO DOWNTOWN — the camera glides off the mountain toward downtown, threading between the towers past Place Ville Marie and 1000 De La Gauchetière, with morning light flashing on the glass.
3. THE CORNER OFFICE — the camera drifts toward a high-floor window of a modern downtown business tower and passes through the glass into a corner office. A very handsome white man with short dark hair and a classy, modern beard, wearing a sharp, perfectly tailored navy double-breasted suit, stands at the floor-to-ceiling windows overlooking Mount Royal, thinking and drinking his coffee. Warm, quiet, expensive.
4. OLD MONTREAL — from over his shoulder, the camera continues out through the window and flows down into Old Montreal in late-afternoon light: the cobblestones of Place d'Armes, the twin towers of Notre-Dame Basilica, the silver dome of Bonsecours Market.
5. THE OLD PORT AT GOLDEN HOUR — gliding along the St. Lawrence past the Old Port and the Clock Tower, with Habitat 67 across the water and the Jacques Cartier Bridge starting to light up.
6. MONTREAL AT NIGHT — the camera rises and slowly pulls back into a final wide shot over the city as blue hour turns to night: the lights of the Jacques Cartier Bridge, the Olympic Stadium tower on the horizon, the Place Ville Marie beacon sweeping the sky, and the whole skyline glittering, with a subtle emerald tint in the reflections.

For accuracy, use real reference photos of each landmark as image references when generating the keyframes, and regenerate any shot where a landmark looks wrong.

WEBSITE —
Scroll-scrub the whole film as one continuous canvas frame sequence (the Apple-style effect where scrolling drives the camera from Mount Royal at dawn all the way to Montreal at night). Use Lenis smooth scroll, with text reveals pinned to scroll position. Preload frames progressively, and give mobile and reduced-motion users a poster-image fallback.

Sections (over the film):
- Cinematic hero: "THE EMERALD BUILDINGS" tracking in over Mount Royal at dawn.
- "Built on Montreal" story section, scrubbing down into downtown and into the corner office with the man.
- Heritage & portfolio section, scrubbing through Old Montreal and the Old Port.
- Services callouts over the Montreal night skyline: Residential & Commercial Leasing, Property Management, Acquisitions & Development.
- Partners section: reproduce the Partners section from my original website [ORIGINAL WEBSITE URL].
- Journal section: the 3 latest blog posts.
- Private viewing / contact CTA.

MAINTENANCE TAB — Add a "Maintenance" tab to the main navigation. It opens a dedicated /maintenance page (same design, no film) with a tenant maintenance request form:
full name, email, phone, building / address, unit number, category (plumbing, electrical, heating / air conditioning, appliances, doors & locks, pests, common areas, other), urgency (emergency / urgent / routine), description, optional photo upload, preferred access times, and permission to enter if the tenant is absent (yes / no).
On submit, the request goes straight to our Gmail inbox: [YOUR GMAIL ADDRESS]. Use a form-to-email service (Web3Forms or Formspree) or a small serverless function that sends through Gmail with an app password. Never put a secret in front-end code.
- Email subject: "[Maintenance – {urgency}] {building} – Unit {unit} – {category}". Put every field in the body, and set the tenant's email as reply-to.
- Add field validation, honeypot spam protection, a confirmation screen with a request reference number, and an automatic confirmation email to the tenant.
- Show this line on the page: "For emergencies (water leak, gas smell, fire), call 911, then [EMERGENCY PHONE NUMBER]."

BLOG — Build an SEO-first Journal with a static page for each post at /journal/<slug>. Each page needs:
- a unique title and meta description, Open Graph tags, a canonical URL and hreflang;
- Article, Organization and LocalBusiness (RealEstateAgent) JSON-LD schema;
- internal links to the services and maintenance pages;
- fast Core Web Vitals.
The site also needs sitemap.xml, an RSS feed and robots.txt.
Launch with 4 original, well-researched posts of 1,200-1,800 words each, aimed at high-intent Montreal keywords, for example:
- Montreal real estate market outlook 2027
- How rent increases work in Quebec (TAL)
- Best Montreal neighbourhoods to invest in
- Property management in Montreal: what owners should expect
Then set up a weekly scheduled task that researches, writes and publishes one new SEO-optimized post every week using the same template.

LANGUAGE — This is a Quebec business, so make the site bilingual French / English, with French as the default language (Charter of the French language) and an FR / EN toggle. Blog posts go up in both languages.

DESIGN — Off-black background, a deep emerald-green accent with fine champagne-gold details, and a high-contrast serif display font paired with a minimal sans. Copy tone: quiet, expensive, authoritative, very few words.

Launch it on localhost and verify all of this in the browser before telling me it's done:
- every scroll animation and the film scrub run smoothly from top to bottom;
- a test maintenance request actually arrives in the Gmail inbox;
- the blog pages render and pass an SEO check;
- the site works on mobile.
