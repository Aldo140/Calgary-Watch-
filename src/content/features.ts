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

export interface PubFeature {
  hero: { image: string; alt: string; title: string; titleAccent: string };
  facts: { big: string; small: string }[];
  /** Every day of the week, as the pub prints it. */
  deals: { day: string; deal: string }[];
  night: { eyebrow: string; title: string; titleAccent: string; detail: string; when: string; image: string; alt: string; image2?: { src: string; alt: string; caption: string }; dates?: string[]; datesNote?: string };
  /** Small, checkable reasons to pick this pub (parking, games, late hours), from the pub's own posts. */
  perks?: { title: string; detail: string }[];
  /** Neighbourhoods the pub delivers to, as its website lists them. */
  delivery?: string[];
  menu: { title: string; detail: string }[];
  menuNote: string;
  /** The pub's own food photos. */
  gallery?: { src: string; alt: string; caption: string }[];
  order: { label: string; url: string };
  /** Visual theme. Default is the neighbourhood-pub chalkboard; 'bistro' is a candlelit trattoria look; 'gym' is a fight-gym poster look. */
  theme?: 'pub' | 'bistro' | 'gym';
  /** Section wording for venues that aren't a pub. Anything left out keeps the pub wording. */
  copy?: {
    dealsCta?: string; dealsEyebrow?: string; dealsTitle?: string; dealsAccent?: string; dealsNote?: string; todayLabel?: string;
    perksEyebrow?: string; perksTitle?: string; perksAccent?: string;
    menuEyebrow?: string; menuTitle?: string; menuAccent?: string;
    visitEyebrow?: string; dockOrder?: string; datesLabel?: string;
    nightIcon?: 'mic' | 'glass' | 'flame';
  };
  /** Icon per perk, same order as perks. */
  perkIcons?: ('car' | 'target' | 'circle' | 'trophy' | 'moon' | 'smile' | 'wine' | 'gift' | 'users' | 'utensils' | 'beer' | 'sun' | 'shield' | 'flame' | 'heart')[];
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
  nye?: { title: string; headliner: string; headlinerLine: string; image: string; options: { name: string; time: string; price: string; detail: string; url: string }[]; after?: { title: string; detail: string; url: string } };
  /** Season tag on the label and card, e.g. "Holiday 2026", "January 2027". */
  season?: string;
  /** Card copy when there are no shows: the line and the call to action. */
  card?: { line: string; cta: string };
  /** A neighbourhood pub/restaurant feature (weekly deals, nights, menu) instead of a show lineup. */
  pub?: PubFeature;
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

const PUB_ORDER = 'https://orders.iorders.online/calagry-pub-restaurant-calgary-5643';

/** Calgary Pub & Restaurant, January 2027 push (paid, approved by the pub before it runs). */
export const CALGARY_PUB: Feature = {
  slug: 'calgary-pub',
  entityId: 'biz-calgary-pub-restaurant',
  name: 'Calgary Pub & Restaurant',
  title: 'A deal every day at Calgary Pub & Restaurant',
  dek: 'A family-friendly neighbourhood pub in Dover with a deal on every day of the week, new dishes on the menu and karaoke every Saturday night, all ages welcome.',
  published: '2026-12-11',
  updated: '2026-12-11',
  seo: {
    title: 'Calgary Pub & Restaurant Daily Deals & Saturday Karaoke, Dover SE Calgary | CalgaryWatch',
    description: 'Daily deals at Calgary Pub & Restaurant in Dover, SE Calgary: $5 off burgers Monday, 50% off wings Wednesday, $3.75 tacos Thursday, $14.99 pizza Saturday, plus all-ages karaoke Saturdays 6 to 10 pm.',
  },
  label: 'Featured partner',
  season: 'January 2027',
  card: { line: 'Wings 50% off Wednesdays · Karaoke Saturdays', cta: 'See the week’s deals' },
  disclosure: 'Calgary Pub & Restaurant is a CalgaryWatch Featured partner, and this feature is a paid placement. Deals, menu items, hours and photos come from the pub itself and its website; deals can change, so check with the pub before you go.',
  promo: { from: '2027-01-01T00:00:00-06:00', until: '2027-02-01T00:00:00-06:00' },
  relatedSourceIds: ['calgary-pub'],
  brand: { logo: '/images/features/calgary-pub/logo.webp', logoAlt: 'Calgary Pub & Restaurant logo', badge: '/images/features/calgary-pub/logo.webp' },
  hero: { kicker: 'Neighbourhood pub · 4501 26 Ave SE, Dover', quote: 'All friends and family are welcome.', quoteBy: 'Calgary Pub & Restaurant' },
  shows: [],
  pub: {
    hero: { image: '/images/features/calgary-pub/room-flag.webp', alt: 'Inside Calgary Pub & Restaurant: a giant Canadian flag, game on the TVs, a Flames banner and the pool table', title: 'Your local in Dover,', titleAccent: 'a deal every day.' },
    facts: [
      { big: '7', small: 'daily deals' },
      { big: '1 pm', small: 'to 1 am, every day' },
      { big: 'Sat', small: 'karaoke, all ages' },
    ],
    deals: [
      { day: 'Monday', deal: 'Burgers $5 off' },
      { day: 'Tuesday', deal: 'Pasta $5 off' },
      { day: 'Wednesday', deal: 'Wings 50% off' },
      { day: 'Thursday', deal: 'Tacos $3.75 each' },
      { day: 'Friday', deal: 'Fish & chips $11.99' },
      { day: 'Saturday', deal: 'Any pizza $14.99' },
      { day: 'Sunday', deal: 'Regular poutine or Caesar salad $7.99' },
    ],
    night: {
      eyebrow: 'Every Saturday',
      title: 'Saturday is',
      titleAccent: 'karaoke night.',
      detail: 'The pub’s signature night: lyrics up on the big screen, the mic going round the room, and everyone welcome, friends, family and kids too. Order Saturday’s $14.99 pizza for the table and pick your song.',
      when: 'Saturdays · 6 to 10 pm · all ages',
      image: '/images/features/calgary-pub/karaoke-night.webp',
      alt: 'Karaoke night at Calgary Pub & Restaurant: a singer with the mic, lyrics on the TV screen and tables around the room',
      image2: { src: '/images/features/calgary-pub/karaoke-room.webp', alt: 'A Saturday karaoke night at Calgary Pub & Restaurant, seen from the pool table', caption: 'A real Saturday at the pub' },
      dates: ['Sat Jan 2', 'Sat Jan 9', 'Sat Jan 16', 'Sat Jan 23', 'Sat Jan 30'],
      datesNote: 'Every Saturday in January, 6 to 10 pm.',
    },
    perks: [
      { title: 'Free parking', detail: 'Plenty of free spots right at the pub.' },
      { title: 'Free darts', detail: 'Grab the darts and play, on the house.' },
      { title: 'Pool table', detail: 'In the games room under the Flames banner.' },
      { title: 'Game on the TVs', detail: 'Catch the Flames with wings and a cold one.' },
      { title: 'Open late', detail: 'Every day from 1 pm to 1 am.' },
      { title: 'Kids welcome', detail: 'Family-friendly, karaoke included.' },
    ],
    delivery: ['Dover', 'Forest Lawn', 'Albert Park / Radisson Heights', 'Southview', 'Penbrooke Meadows', 'Erin Woods', 'Forest Heights', 'Ogden', 'Lynnwood', 'Millican Estates', 'Inglewood', 'Ramsay', 'Abbeydale', 'Applewood Park', 'Marlborough', 'Red Carpet', 'Belvedere', 'Copperfield', 'Bridgeland'],
    menu: [
      { title: 'Paneer chilli cheese', detail: 'Chilli cheese made with paneer.' },
      { title: 'Stir-fried noodles', detail: 'With chicken or shrimp.' },
      { title: 'Fried rice', detail: 'With chicken, shrimp or egg.' },
      { title: 'Butter chicken platter', detail: 'New on the menu.' },
    ],
    menuNote: 'Alongside the pub favourites: wings (half price every Wednesday), 14" pizzas, chicken parmesan, carbonara, burgers, nachos and poutine. Dine in, take out, or order online for delivery.',
    gallery: [
      { src: '/images/features/calgary-pub/burger.webp', alt: 'A loaded burger with fries at Calgary Pub & Restaurant', caption: 'Monday: burgers $5 off' },
      { src: '/images/features/calgary-pub/burger-stack.webp', alt: 'A stacked burger with cheese and fries at Calgary Pub & Restaurant', caption: 'Pub burgers, served with fries' },
      { src: '/images/features/calgary-pub/fish-and-chips.webp', alt: 'Fish and chips with salad and lime at Calgary Pub & Restaurant', caption: 'Friday: fish & chips $11.99' },
    ],
    order: { label: 'Order online', url: PUB_ORDER },
  },
  offers: [],
  visit: {
    address: '4501 26 Ave SE, Calgary',
    area: 'Dover, southeast Calgary',
    phone: '587-439-7770',
    mapQuery: 'Calgary Pub & Restaurant, 4501 26 Ave SE, Calgary, AB T2B 2K4',
    hours: 'Open every day, 1 pm to 1 am.',
  },
  links: [
    { id: 'tickets', label: 'Order online', url: PUB_ORDER },
    { id: 'website', label: 'calgarypubrestaurant.ca', url: 'https://www.calgarypubrestaurant.ca/' },
  ],
  sources: [
    { id: 'pub', label: 'Daily deals, new menu items and karaoke night (sent to CalgaryWatch, Dec 11 2026)', url: 'https://www.calgarypubrestaurant.ca/', publisher: 'Calgary Pub & Restaurant' },
    { id: 'site', label: 'Hours, address, menu and delivery areas', url: 'https://www.calgarypubrestaurant.ca/', publisher: 'calgarypubrestaurant.ca' },
    { id: 'fb', label: 'Free darts, free parking, karaoke photos', url: 'https://www.facebook.com/p/Calgary-Pub-Restaurant-61576079884312/', publisher: 'Calgary Pub & Restaurant on Facebook' },
  ],
};

const NIKOS_RESERVE = 'https://www.opentable.ca/nikos-bistro';
const NIKOS_DELIVERY = 'https://www.ubereats.com/ca/store/nikos-bistro/G_T9ckg8VQmncU-MmouxzA';

export const NIKOS_BISTRO: Feature = {
  slug: 'nikos-bistro',
  entityId: 'biz-nikos-bistro',
  name: 'Niko’s Bistro',
  title: 'A week of Italian dinners at Niko’s Bistro in Kensington',
  dek: 'An intimate Italian bistro in the heart of Kensington: pasta, veal and mussels from a kitchen that makes its own crepes, meatballs and sausage, a cellar of small Italian growers, and a dining room made for a quiet weeknight dinner or your next private event.',
  published: '2026-12-14',
  updated: '2026-12-14',
  seo: {
    title: 'Niko’s Bistro, Italian Restaurant in Kensington, Calgary: Dinner Every Night, Private Events | CalgaryWatch',
    description: 'Niko’s Bistro at 1241 Kensington Rd NW: Italian dinner seven nights a week, lunch Wednesday to Friday, a $72 five-course family-style dinner, private events, and a cellar of small Italian growers.',
  },
  label: 'Featured partner',
  season: 'January 2027',
  card: { line: 'Five-course family dinner $72 · Private events', cta: 'See the week at Niko’s' },
  disclosure: 'Niko’s Bistro is a CalgaryWatch Featured partner, and this feature is a paid placement. Dishes, prices and photos come from Niko’s own menu, website and Instagram; menus and prices can change, so check with the bistro before you go.',
  promo: { from: '2027-01-01T00:00:00-06:00', until: '2027-02-01T00:00:00-06:00' },
  relatedSourceIds: [],
  brand: { logo: '/images/features/nikos-bistro/logo.webp', logoAlt: 'Niko’s Bistro logo', badge: '/images/features/nikos-bistro/logo.webp' },
  hero: { kicker: 'Italian bistro · 1241 Kensington Rd NW', quote: 'A refined menu of fresh Italian dishes, wrapped in ambience and sensational service.', quoteBy: 'Niko’s Bistro' },
  shows: [],
  pub: {
    theme: 'bistro',
    copy: {
      dealsCta: 'Your week at Niko’s', dealsEyebrow: 'Seven nights a week', dealsTitle: 'A night for', dealsAccent: 'every night.', todayLabel: 'Tonight',
      dealsNote: 'One pick from the regular menu for each night, at menu prices. Dinner every night, lunch Wednesday to Friday.',
      perksEyebrow: 'Good to know', perksTitle: 'Small bistro,', perksAccent: 'big details.',
      menuEyebrow: 'From the kitchen', menuTitle: 'Worth the trip', menuAccent: 'to Kensington.',
      visitEyebrow: 'Find the bistro', dockOrder: 'Reserve', nightIcon: 'glass',
    },
    hero: { image: '/images/features/nikos-bistro/dining-room.webp', alt: 'The candlelit dining room at Niko’s Bistro at night, glasses and plates on the tables', title: 'Kensington’s Italian bistro,', titleAccent: 'seven nights a week.' },
    facts: [
      { big: '7', small: 'nights a week for dinner' },
      { big: 'Wed–Fri', small: 'open for lunch too' },
      { big: '$72', small: 'five-course family dinner' },
    ],
    deals: [
      { day: 'Sunday', deal: 'Family-style dinner, five courses · $72 a person' },
      { day: 'Monday', deal: 'Penne con vodka · $25' },
      { day: 'Tuesday', deal: 'Pasta combo, chef’s choice of three · $25' },
      { day: 'Wednesday', deal: 'Lunch + dinner · gnocchi alla panna $28' },
      { day: 'Thursday', deal: 'Lunch + dinner · cozze alla crema $20' },
      { day: 'Friday', deal: 'Lunch + dinner · Aperol spritz $16' },
      { day: 'Saturday', deal: 'Vitello saltimbocca · $33' },
    ],
    night: {
      eyebrow: 'Private events',
      title: 'Your people,',
      titleAccent: 'our dining room.',
      detail: 'Birthdays, rehearsal dinners, a team night out: Niko’s loves hosting private events in its intimate Kensington dining room. Go family style and the kitchen sends out a five-course sampling of its best sellers, $72 a person, with a cellar of Italian bottles to match.',
      when: 'Book it: troy@nikosbistro.ca · 403.270.0082',
      image: '/images/features/nikos-bistro/bar-spritz.webp',
      alt: 'Spritzes being poured at the bar at Niko’s Bistro',
      image2: { src: '/images/features/nikos-bistro/mussels-flame.webp', alt: 'Mussels cooking in a pan over the flame in Niko’s kitchen', caption: 'Straight from the pass' },
    },
    perkIcons: ['wine', 'users', 'utensils', 'beer', 'gift', 'sun'],
    perks: [
      { title: 'An Italian cellar', detail: 'Bottles from independent growers and family estates across Italy, seldom found on conventional lists.' },
      { title: 'Family style', detail: 'A five-course sampling of best sellers for the table, $72 a person.' },
      { title: 'Made in-house', detail: 'The crepes for the cannelloni and manicotti, the meatballs and the Italian sausage.' },
      { title: 'Calgary beer', detail: 'Every beer poured comes from Calgary’s Establishment Brewing Company.' },
      { title: 'Gift certificates', detail: 'A Niko’s gift certificate, for a dinner someone will remember. Ask at the bistro.' },
      { title: 'Lunch midweek', detail: 'Open for lunch Wednesday, Thursday and Friday, in the heart of Kensington.' },
    ],
    menu: [
      { title: 'Penne con vodka · $25', detail: 'Mushrooms, pancetta, onion and a vodka rosé sauce.' },
      { title: 'Cozze alla crema · $20', detail: 'Steamed mussels, garlic, white wine, cream and butter, with bread.' },
      { title: 'Vitello saltimbocca · $33', detail: 'Veal scallopini, prosciutto, sage, garlic and a white wine sauce.' },
      { title: 'Tiramisu · $14', detail: 'Creamy custard over espresso-soaked ladyfingers.' },
    ],
    menuNote: 'Entrees come with pasta and steamed vegetables, and any pasta can be gluten-free (+$5). Parties of eight or more have a 20% gratuity added. Dine in, reserve on OpenTable, or order delivery on Uber Eats.',
    gallery: [
      { src: '/images/features/nikos-bistro/penne-con-vodka.webp', alt: 'Penne con vodka with mushrooms in a rosé sauce at Niko’s Bistro', caption: 'Penne con vodka' },
      { src: '/images/features/nikos-bistro/cozze-alla-crema.webp', alt: 'Cozze alla crema: mussels in a cream sauce with garlic bread at Niko’s Bistro', caption: 'Cozze alla crema' },
      { src: '/images/features/nikos-bistro/gnocchi-alla-panna.webp', alt: 'Gnocchi alla panna with peas in a parmesan cream sauce at Niko’s Bistro', caption: 'Gnocchi alla panna' },
    ],
    order: { label: 'Reserve a table', url: NIKOS_RESERVE },
  },
  offers: [],
  visit: {
    address: '1241 Kensington Rd NW, Calgary',
    area: 'Kensington, northwest Calgary',
    phone: '403-270-0082',
    mapQuery: 'Niko’s Bistro, 1241 Kensington Rd NW, Calgary, AB',
    hours: 'Dinner seven nights a week; lunch Wednesday to Friday.',
  },
  links: [
    { id: 'tickets', label: 'Reserve on OpenTable', url: NIKOS_RESERVE },
    { id: 'delivery', label: 'Delivery on Uber Eats', url: NIKOS_DELIVERY },
    { id: 'website', label: 'nikosbistro.ca', url: 'https://nikosbistro.ca/' },
    { id: 'instagram', label: '@nikosbistro', url: 'https://www.instagram.com/nikosbistro/' },
  ],
  sources: [
    { id: 'menu', label: 'Dinner, wine and dessert menu', url: 'https://nikosbistro.ca/wp-content/uploads/2026/09/Nikos-Bistro-Menu-Authentic-Italian-26.08.30.pdf', publisher: 'Niko’s Bistro' },
    { id: 'site', label: 'Hours, cellar, address', url: 'https://nikosbistro.ca/', publisher: 'nikosbistro.ca' },
    { id: 'ig', label: 'Photos', url: 'https://www.instagram.com/nikosbistro/', publisher: 'Niko’s Bistro on Instagram' },
  ],
};

export const FEATURES: Feature[] = [COMEDY_CAVE, CALGARY_PUB, NIKOS_BISTRO];
