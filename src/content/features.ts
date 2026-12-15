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
  /** Visual theme. Default is the neighbourhood-pub chalkboard; 'bistro' is a candlelit trattoria look; 'gym' is a fight-gym poster look; 'golf' is a late-night simulator-lounge look. */
  theme?: 'pub' | 'bistro' | 'gym' | 'golf';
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

const NICEON_BOOK = 'https://booking.trackmangolf.com/venues/nice-on/booking';
const NICEON_IMG = '/images/features/nice-on';

export const NICE_ON: Feature = {
  slug: 'nice-on-indoor-golf',
  entityId: 'biz-nice-on-indoor-golf',
  name: 'Nice On Indoor Golf',
  title: 'Winter can’t cancel your tee time: Nice On is open 24/7 on Macleod Trail',
  dek: 'Five private TrackMan iO bays, 260+ courses and a putting green, open every hour of every day. Book online, walk in, play. No front desk, no waiting, and free parking minutes from Southcentre and Chinook.',
  published: '2026-12-15',
  updated: '2026-12-15',
  seo: {
    title: 'Nice On Indoor Golf, 24/7 TrackMan Simulator Bays in Calgary | CalgaryWatch',
    description: 'Nice On Indoor Golf at 10206 Macleod Trail SE: five private TrackMan iO bays open 24/7, 260+ courses, a putting green, 40 lockers, free parking and lessons with J.golf Academy coaches. Book online.',
  },
  label: 'Featured partner',
  season: 'January 2027',
  card: { line: 'Five TrackMan bays · Open 24/7', cta: 'Book a bay at Nice On' },
  disclosure: 'Nice On Indoor Golf is a CalgaryWatch Featured partner, and this feature is a paid placement. Details and photos come from Nice On’s own website; check availability when you book.',
  promo: { from: '2027-01-01T00:00:00-06:00', until: '2027-02-01T00:00:00-06:00' },
  relatedSourceIds: [],
  brand: { logo: `${NICEON_IMG}/logo.webp`, logoAlt: 'Nice On logo', badge: `${NICEON_IMG}/logo.webp` },
  hero: { kicker: 'Indoor golf lounge · 10206 Macleod Trail SE', quote: 'Ready when you are, always On.', quoteBy: 'Nice On' },
  shows: [],
  pub: {
    theme: 'golf',
    copy: {
      dealsCta: 'How it works', dealsEyebrow: 'Open 24 hours, 365 days', dealsTitle: 'Your bay is', dealsAccent: 'always waiting.', todayLabel: 'Today',
      dealsNote: 'Book a bay online on TrackMan, then walk in at your time. Bring your clubs; everything else is here.',
      perksEyebrow: 'Why Nice On', perksTitle: 'A private club feel,', perksAccent: 'at any hour.',
      menuEyebrow: 'Ways to play', menuTitle: 'Practise, play', menuAccent: 'or get coached.',
      visitEyebrow: 'Find the lounge', dockOrder: 'Book', nightIcon: 'flame',
    },
    hero: { image: `${NICEON_IMG}/bay-lesson.webp`, alt: 'A golfer swinging in a TrackMan simulator bay at Nice On while a coach watches', title: 'Winter can’t cancel', titleAccent: 'your tee time.' },
    facts: [
      { big: '24/7', small: 'open every day of the year' },
      { big: '5', small: 'private TrackMan iO bays' },
      { big: '260+', small: 'world courses to play' },
    ],
    deals: [
      { day: 'Book', deal: 'Pick a bay and a time online' },
      { day: 'Walk in', deal: 'No front desk, no waiting' },
      { day: 'Play', deal: '260+ courses or pure practice' },
      { day: 'Putt', deal: 'A dedicated high-tech putting green' },
      { day: 'Store', deal: '40 private lockers for your clubs' },
      { day: 'Park', deal: 'Free, minutes from Southcentre' },
    ],
    night: {
      eyebrow: 'J.golf Academy',
      title: 'Fix your swing',
      titleAccent: 'before the snow melts.',
      detail: 'Lessons run right in the bays with J.golf Academy’s certified coaches, CPGA, KPGA and LPGA pros, with TrackMan data on every shot. Start with a consultation and show up to spring with a better game.',
      when: 'Book a consultation · (403) 607-9482',
      image: `${NICEON_IMG}/coach-watching.webp`,
      alt: 'A coach watching a student’s shot on the TrackMan screen at Nice On',
    },
    perkIcons: ['moon', 'target', 'car', 'shield', 'trophy', 'users'],
    perks: [
      { title: 'Any hour', detail: 'Open 24 hours, 365 days. Swing at 6 am before work or midnight after the kids are down.' },
      { title: 'Tour-level data', detail: 'TrackMan iO, the launch monitor trusted by 95% of PGA Tour pros, with a 4K projector in every bay.' },
      { title: 'Free parking', detail: 'Plenty of it, at 10206 Macleod Trail SE, minutes from Southcentre and Chinook.' },
      { title: 'Private bays', detail: 'Five enclosed bays and a pro-grade hitting mat, just you and your group.' },
      { title: '260+ courses', detail: 'Play famous courses around the world, or run practice drills with every number on screen.' },
      { title: 'Lounge + lockers', detail: 'A comfortable waiting area and 40 private lockers, so your clubs can live here all winter.' },
    ],
    menu: [
      { title: 'Practice session', detail: 'Range mode with full TrackMan numbers: carry, spin, club path and more.' },
      { title: 'Play a round', detail: 'Bring friends and take on 260+ world courses in your own private bay.' },
      { title: 'Lessons', detail: 'One-on-one coaching with J.golf Academy’s certified pros, inside the bays.' },
      { title: 'Membership', detail: 'For regulars: join the membership list and the team will help you pick a plan.' },
    ],
    menuNote: 'Bays are booked online through TrackMan. Questions about lessons or memberships: niceongolf.info@gmail.com or (403) 607-9482.',
    order: { label: 'Book a bay', url: NICEON_BOOK },
  },
  offers: [],
  visit: {
    address: '10206 Macleod Trail SE, Calgary',
    area: 'Willow Park, south Calgary',
    phone: '403-607-9482',
    mapQuery: 'Nice On Indoor Golf, 10206 Macleod Trail SE, Calgary, AB',
    hours: 'Open 24 hours, 365 days a year. Book online and walk in.',
  },
  links: [
    { id: 'tickets', label: 'Book a bay on TrackMan', url: NICEON_BOOK },
    { id: 'website', label: 'niceon.ca', url: 'https://www.niceon.ca/' },
  ],
  sources: [
    { id: 'site', label: 'Bays, hours, location, coaches', url: 'https://www.niceon.ca/', publisher: 'niceon.ca' },
  ],
};

export const FEATURES: Feature[] = [COMEDY_CAVE, CALGARY_PUB, NICE_ON];
