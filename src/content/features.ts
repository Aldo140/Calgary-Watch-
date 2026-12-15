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

const MIKE_MILES_SITE = 'https://mikemiles.com/';

export const MIKE_MILES: Feature = {
  slug: 'mike-miles-muay-thai',
  entityId: 'biz-mike-miles-muay-thai',
  name: 'Mike Miles Muay Thai & Kickboxing',
  title: 'Start Muay Thai in January at Mike Miles, Calgary’s original Muay Thai gym',
  dek: 'Calgary’s original Muay Thai gym, open since 1977 and led by four-time world champion Ajarn Mike Miles. New members start with five beginner lessons, no gear needed, and your first class is free.',
  published: '2026-12-15',
  updated: '2026-12-15',
  seo: {
    title: 'Mike Miles Muay Thai & Kickboxing, Calgary: First Class Free, Beginner Lessons, Kids & Teens | CalgaryWatch',
    description: 'Start Muay Thai in January at Mike Miles Muay Thai & Kickboxing, 6041 6 St SE: first class free, five beginner lessons with no gear needed, cardio kickboxing, kids (5-12) and teens (13-17) classes. Open since 1977.',
  },
  label: 'Featured partner',
  season: 'January 2027',
  card: { line: 'First class free · Five beginner lessons, no gear needed', cta: 'Start Muay Thai in January' },
  disclosure: 'Mike Miles Muay Thai & Kickboxing is a CalgaryWatch Featured partner, and this feature is a paid placement. Classes, hours, prices and photos come from the gym’s own website; prices are before GST and can change, so check with the gym before you go.',
  promo: { from: '2027-01-01T00:00:00-06:00', until: '2027-02-01T00:00:00-06:00' },
  relatedSourceIds: [],
  brand: { logo: '/images/features/mike-miles/logo.webp', logoAlt: 'Mike Miles Muay Thai logo', badge: '/images/features/mike-miles/logo.webp' },
  hero: { kicker: 'Muay Thai & kickboxing · 6041 6 St SE · since 1977', quote: 'Whether you’re stepping on the mat for the first time or preparing to compete on the world stage, this is where champions are made.', quoteBy: 'Mike Miles Muay Thai' },
  shows: [],
  pub: {
    theme: 'gym',
    copy: {
      dealsCta: 'See the gym hours', dealsEyebrow: 'Gym hours', dealsTitle: 'Show up', dealsAccent: 'any day.', todayLabel: 'Today',
      dealsNote: 'Your first class is free. Beginners, mixed, cardio kickboxing, Thai pads, kids, teens and sparring classes run through the week.',
      perksEyebrow: 'Why Mike Miles', perksTitle: 'Calgary’s original', perksAccent: 'Muay Thai gym.',
      menuEyebrow: 'Classes', menuTitle: 'Find', menuAccent: 'your class.',
      visitEyebrow: 'Find the gym', dockOrder: 'Free class', nightIcon: 'flame', datesLabel: 'Ways to start',
    },
    hero: { image: '/images/features/mike-miles/in-the-gym.webp', alt: 'A kick on the pads in the red, yellow and blue training room at Mike Miles Muay Thai', title: 'Start Muay Thai', titleAccent: 'this January.' },
    facts: [
      { big: '1977', small: 'Calgary’s original Muay Thai gym' },
      { big: 'Free', small: 'your first class' },
      { big: '5', small: 'beginner lessons, no gear needed' },
    ],
    deals: [
      { day: 'Monday', deal: '9:30 am–2 pm · 4:30–9 pm' },
      { day: 'Tuesday', deal: '11 am–2 pm · 4:30–9 pm' },
      { day: 'Wednesday', deal: '9:30 am–2 pm · 4:30–9 pm' },
      { day: 'Thursday', deal: '11 am–2 pm · 4:30–9 pm' },
      { day: 'Friday', deal: '9:30 am–2 pm · 4:30–9 pm' },
      { day: 'Saturday', deal: '9 am–3 pm' },
      { day: 'Sunday', deal: '9:30–10:30 am' },
    ],
    night: {
      eyebrow: 'Start here',
      title: 'Five lessons,',
      titleAccent: 'no gear needed.',
      detail: 'Every new member starts with five beginner lessons that break down punching, kicking, knees and elbows, so nobody gets thrown in the deep end. You don’t need any gear for lessons one to five. After that you join the mixed classes, a mix of technique and fitness for every fitness level.',
      when: 'First class free · then 5 classes for $125 + GST',
      image: '/images/features/mike-miles/pads-with-mike.webp',
      alt: 'Ajarn Mike Miles holding pads for a student in the gym',
      image2: { src: '/images/features/mike-miles/team-miles.webp', alt: 'Team Miles lined up in the gym with coach Mike Miles', caption: 'Team Miles' },
      dates: ['First class: free', '5 classes: $125 + GST', '10 classes: $225 + GST', 'Drop-in: $30'],
      datesNote: 'Package prices are the gym’s current holiday deal. Adult memberships start at $480 for 3 months.',
    },
    perkIcons: ['trophy', 'shield', 'users', 'heart', 'flame', 'smile'],
    perks: [
      { title: 'A world champion coach', detail: 'Ajarn Yai Mike Miles: four professional world titles, and almost 40 world champions coached.' },
      { title: 'Egos at the door', detail: 'Sparring is technical and controlled, no hard sparring, so nobody gets hurt.' },
      { title: 'Kids 5 to 12', detail: 'Children’s classes several times a week: self-defence, respect and confidence.' },
      { title: 'Teens 13 to 17', detail: 'Technique, pads and sparring for teens, with coaches who came up through the juniors.' },
      { title: 'Cardio kickboxing', detail: 'Heavy bags, partner drills and conditioning. All fitness levels welcome.' },
      { title: 'A real community', detail: 'Members talk about the friends they’ve made as much as the training.' },
    ],
    menu: [
      { title: 'Beginners', detail: 'Your first five lessons: punches, kicks, knees and elbows, broken down step by step.' },
      { title: 'Mixed Muay Thai', detail: 'Technique plus fitness, after your first five lessons. Every fitness level.' },
      { title: 'Cardio kickboxing', detail: 'A fitness class: bag drills, partner drills, body weight and free weights.' },
      { title: 'Kids & teens', detail: 'Ages 5 to 12 and 13 to 17, several times a week.' },
    ],
    menuNote: 'Thai pads, sparring and clinch classes run for experienced students, and the fighters class is by invitation. Bring gloves and hand wraps once you move past the beginner lessons. Prices are before GST.',
    gallery: [
      { src: '/images/features/mike-miles/sparring-class.webp', alt: 'Students drilling kicks on pads in class at Mike Miles Muay Thai', caption: 'Class night' },
      { src: '/images/features/mike-miles/kick-on-pads.webp', alt: 'A student throwing a kick on the pads in the gym at Mike Miles Muay Thai', caption: 'Kicks on the pads' },
      { src: '/images/features/mike-miles/fight-night.webp', alt: 'Two fighters in the ring at a Muay Thai fight night', caption: 'Fight night' },
    ],
    order: { label: 'Book your free class', url: MIKE_MILES_SITE },
  },
  offers: [],
  visit: {
    address: '6041 6 St SE, Calgary',
    area: 'Manchester, south of downtown',
    phone: '403-244-8424',
    mapQuery: 'Mike Miles Muay Thai & Kickboxing, 6041 6 St SE, Calgary, AB T2H 1L8',
    hours: 'Open every day; see the hours above.',
  },
  links: [
    { id: 'tickets', label: 'Book your free class', url: MIKE_MILES_SITE },
    { id: 'website', label: 'mikemiles.com', url: MIKE_MILES_SITE },
    { id: 'instagram', label: '@mikemilesmt', url: 'https://www.instagram.com/mikemilesmt/' },
  ],
  sources: [
    { id: 'site', label: 'Classes, hours, prices, coaches and photos', url: MIKE_MILES_SITE, publisher: 'mikemiles.com' },
  ],
};

export const FEATURES: Feature[] = [COMEDY_CAVE, CALGARY_PUB, MIKE_MILES];
