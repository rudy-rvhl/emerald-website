// Site-wide settings. Values marked TODO must be filled in before going live.
export default {
  name: 'The Emerald Buildings',
  // TODO: replace with the real production domain (used for canonical URLs, sitemap, RSS, Open Graph).
  url: process.env.SITE_URL || 'https://theemeraldbuildings.com',
  city: 'Montréal',
  region: 'QC',
  country: 'CA',
  // TODO: office phone and 24/7 emergency line. Leave empty to hide them on the site.
  phone: process.env.SITE_PHONE || '',
  emergencyPhone: process.env.SITE_EMERGENCY_PHONE || '',
  founded: '',
  // Inbox that receives maintenance and private-viewing requests (also the Gmail account that sends them).
  inbox: process.env.MAINTENANCE_TO || '5615emerald@gmail.com',
  // Partners — carried over from the original website (rudy-rvhl/RVHLCONSULTING-).
  partners: ['PUMA', 'AUDI', 'BMW', 'RE/MAX', 'OSL'],
  areaServed: ['Montréal', 'Vieux-Montréal', 'Centre-ville', 'Griffintown', 'Plateau-Mont-Royal', 'Westmount', 'Outremont'],
};
