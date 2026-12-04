/**
 * CalgaryWatch Features: paid holiday pushes for local businesses (the $99
 * "holiday push": a write-up, a Featured spot for the searches they own, and
 * two social graphics). Unlike Spotlights these are paid, so every page and
 * card says so (`disclosure`, `label`).
 *
 * Copy rules: every fact comes from the business's own website or ticket
 * pages (`sources`), shows and prices are copied as they publish them, and
 * there are no first-hand reviews unless a member really went. Images are the
 * business's own promo art, used with their OK for this feature.
 */

export interface FeatureSource { id: string; label: string; url: string; publisher: string }

export interface FeatureShow {
  /** "Dec 7 to 12" — as the business prints it. */
  when: string;
  act: string;
  /** One line, from the business's own description. */
  line: string;
  /** "$15", "$10", "From $25". */
  price?: string;
  time?: string;
  image?: { src: string; alt: string };
  url: string;
  /** Hide the show once this instant passes. */
  until: string;
  tag?: string;
}

export interface FeatureOffer { title: string; price: string; detail: string; url: string; cta: string }

export interface Feature {
  slug: string;
  /** The business's /local profile id; its profile carries the card. */
  entityId: string;
  name: string;
  title: string;
  dek: string;
  published: string;
  updated: string;
  seo: { title: string; description: string };
  label: string;
  disclosure: string;
  /** Cards on /events, the profile and related listings run inside this window. */
  promo: { from: string; until: string };
  /** Reviewed-source ids whose event pages carry the card. */
  relatedSourceIds: string[];
  brand: { logo: string; logoAlt: string; badge: string };
  hero: { kicker: string; quote: string; quoteBy: string };
  shows: FeatureShow[];
  nye: { title: string; headliner: string; headlinerLine: string; image: string; options: { name: string; time: string; price: string; detail: string; url: string }[]; after?: { title: string; detail: string; url: string } };
  offers: FeatureOffer[];
  visit: { address: string; area: string; phone: string; mapQuery: string; hours: string };
  links: { id: string; label: string; url: string }[];
  sources: FeatureSource[];
}

const SHOWPASS = 'https://www.showpass.com/o/comedy-cave/';

export const COMEDY_CAVE: Feature = {
  slug: 'comedy-cave',
  entityId: 'biz-comedy-cave',
  name: 'The Comedy Cave',
  title: 'Holiday laughs at The Comedy Cave',
  dek: 'Calgary’s comedy club, 25 years in: a new headliner every week, open on Christmas Day, and two ways to ring in 2027.',
  published: '2026-12-07',
  updated: '2026-12-07',
  seo: {
    title: 'Comedy Cave Christmas & New Year’s Eve 2026 Shows, Calgary | CalgaryWatch',
    description: 'The Comedy Cave’s December 2026 lineup in Calgary: weekly headliners, a $10 Christmas Day show, the NYE Dinner & Show Gala and Countdown Show, plus Laugh Pass and gift card ideas.',
  },
  label: 'Featured partner',
  disclosure: 'The Comedy Cave is a CalgaryWatch Featured partner, and this holiday feature is a paid placement. Shows, prices and descriptions come from Comedy Cave’s own website and Showpass pages; acts are subject to change, so check the ticket page before you go.',
  promo: { from: '2026-12-07T00:00:00-06:00', until: '2027-01-02T00:00:00-06:00' },
  relatedSourceIds: ['comedy-cave'],
  brand: { logo: '/images/features/comedy-cave/logo-25th.webp', logoAlt: 'Comedy Cave 25th anniversary logo', badge: '/images/features/comedy-cave/logo-red.webp' },
  hero: {
    kicker: 'Calgary’s comedy club · 1020 8 Ave SW',
    quote: 'December is wrapped in laughter.',
    quoteBy: 'The Comedy Cave',
  },
  shows: [
    { when: 'Dec 7 to 12', act: 'Jarvis Zawatsky', line: 'Saskatchewan comic with relatable stand-up about his generation, dating, family and growing up on the Prairies.', price: '$15', time: '7:30 pm', image: { src: '/images/features/comedy-cave/jarvis-zawatsky.webp', alt: 'Comedian Jarvis Zawatsky' }, url: 'https://www.showpass.com/performing-december-7-gene-harding/', until: '2026-12-13T00:00:00-06:00', tag: 'Headliner' },
    { when: 'Dec 14 to 19', act: 'Nick Viagas', line: 'New York comic, a regular at The Stand and New York Comedy Club, who made his TV debut this year on Comics Unleashed.', price: '$15', time: '7:30 pm', image: { src: '/images/features/comedy-cave/nick-viagas.webp', alt: 'Comedian Nick Viagas' }, url: 'https://www.showpass.com/performing-december-14-nick-viagas/', until: '2026-12-20T00:00:00-06:00', tag: 'Headliner' },
    { when: 'Dec 22 to 26, 29 & 30', act: 'Local Showcase', line: 'Calgary’s local Laugh Makers, every night of the Christmas break, including Christmas Eve, Christmas Day and Boxing Day.', price: '$10', time: '7:30 pm', image: { src: '/images/features/comedy-cave/local-showcase.webp', alt: 'Comedy Cave Local Showcase comedians' }, url: 'https://www.showpass.com/dec-25th-local-showcase-merry-christmas-yes-were-open/', until: '2026-12-31T00:00:00-06:00', tag: 'Open Christmas Day' },
  ],
  nye: {
    title: 'New Year’s Eve, two ways',
    headliner: 'Gerard Michaels',
    headlinerLine: 'Three acts, headlined by Gerard Michaels, and a champagne toast at both shows.',
    image: '/images/features/comedy-cave/gerard-michaels.webp',
    options: [
      { name: 'NYE Early Dinner & Show Gala', time: 'Dec 31 · 6 pm', price: '$45 + GST', detail: 'Dinner, three comedians and an East Coast countdown with a champagne toast.', url: 'https://www.showpass.com/the-caves-nye-early-dinner-show-gala/' },
      { name: 'NYE Countdown Show', time: 'Dec 31 · 10 pm', price: '$25 + GST', detail: 'Three comedians and a midnight champagne toast to welcome 2027.', url: 'https://www.showpass.com/the-caves-nye-early-dinner-show-gala-2/' },
    ],
    after: { title: 'Top Secret New Year’s Day Show', detail: 'Jan 1, 2027: a surprise lineup to start the year laughing.', url: 'https://comedycave.com/' },
  },
  offers: [
    { title: 'Laugh Your Pass Off', price: '$45', detail: 'One membership for the rest of 2026 and all of 2027: a new headliner every week, six nights a week.', url: 'https://comedycave.com/laugh-pass/', cta: 'Gift a Laugh Pass' },
    { title: 'Dinner & Show', price: '$39.99 for 2', detail: 'Ribs, fries and coleslaw, then the show. $59.99 for four. Monday to Saturday, dinner 6:30, show 7:30.', url: 'https://comedycave.com/experience/', cta: 'Pre-order a night' },
    { title: 'Christmas parties', price: 'From $40 a person', detail: 'Dinner and live comedy for 8 to 110 guests, booking to January 16. Call 403-287-1120.', url: 'https://comedycave.com/christmas-party/', cta: 'Plan the party' },
    { title: 'Digital gift cards', price: 'Any amount', detail: 'Let them pick the night. The easy stocking stuffer.', url: 'https://comedycave.com/digital-gift-card/', cta: 'Buy a gift card' },
  ],
  visit: {
    address: '1020 8 Avenue SW, Calgary',
    area: 'West Downtown Entertainment District',
    phone: '403-287-1120',
    mapQuery: 'Comedy Cave, 1020 8 Avenue SW, Calgary, AB',
    hours: 'Shows six nights a week. Mondays are The Workshop open mic.',
  },
  links: [
    { id: 'tickets', label: 'All show tickets', url: SHOWPASS },
    { id: 'website', label: 'comedycave.com', url: 'https://comedycave.com/' },
    { id: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/thecomedycaveyyc/' },
    { id: 'facebook', label: 'Facebook', url: 'https://www.facebook.com/ComedyCave/' },
  ],
  sources: [
    { id: 'home', label: 'Calgary’s Comedy Club', url: 'https://comedycave.com/', publisher: 'Comedy Cave' },
    { id: 'showpass', label: 'Comedy Cave events', url: SHOWPASS, publisher: 'Showpass' },
    { id: 'pass', label: 'Laugh Your Pass Off 2027', url: 'https://comedycave.com/laugh-pass/', publisher: 'Comedy Cave' },
    { id: 'experience', label: 'Dinner & Show Experience', url: 'https://comedycave.com/experience/', publisher: 'Comedy Cave' },
    { id: 'party', label: 'Christmas Party Venue', url: 'https://comedycave.com/christmas-party/', publisher: 'Comedy Cave' },
  ],
};

export const FEATURES: Feature[] = [COMEDY_CAVE];
