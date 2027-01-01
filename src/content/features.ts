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
  /** Optional quote band after the big-night section, with short verbatim client words from the business's own site. */
  quote?: { text: string; by: string; voices?: { text: string; by: string }[] };
  /** Optional course block (ride theme): a challenge described by the business, drawn as a simple profile from its own grade numbers. */
  climb?: { eyebrow: string; title: string; titleAccent: string; detail: string; stats: { big: string; small: string }[]; grades: { pct: number; km: number }[]; note: string; image?: { src: string; alt: string } };
  night: { eyebrow: string; title: string; titleAccent: string; detail: string; when: string; image: string; alt: string; image2?: { src: string; alt: string; caption: string }; dates?: string[]; datesNote?: string };
  /** Small, checkable reasons to pick this pub (parking, games, late hours), from the pub's own posts. */
  perks?: { title: string; detail: string }[];
  /** Neighbourhoods the pub delivers to, as its website lists them. */
  delivery?: string[];
  menu: { title: string; detail: string; price?: string }[];
  menuNote: string;
  /** The pub's own food photos. */
  gallery?: { src: string; alt: string; caption: string }[];
  order: { label: string; url: string };
  /** Visual theme. Default is the neighbourhood-pub chalkboard; 'bistro' is a candlelit trattoria look; 'gym' is a fight-gym poster look; 'ride' is an indoor-cycling telemetry look. */
  theme?: 'pub' | 'bistro' | 'gym' | 'ride';
  /** Section wording for venues that aren't a pub. Anything left out keeps the pub wording. */
  copy?: {
    dealsCta?: string; dealsEyebrow?: string; dealsTitle?: string; dealsAccent?: string; dealsNote?: string; todayLabel?: string;
    perksEyebrow?: string; perksTitle?: string; perksAccent?: string;
    menuEyebrow?: string; menuTitle?: string; menuAccent?: string;
    visitEyebrow?: string; dockOrder?: string; datesLabel?: string;
    nightIcon?: 'mic' | 'glass' | 'flame' | 'bike';
  };
  /** Icon per perk, same order as perks. */
  /** Live schedule nudge (src/lib/featureClock.ts): today's deal with its closing time, or the next class start from `deals` times. */
  clock?: { kind: 'deals'; opens: string; closes: string } | { kind: 'classes'; days: number[]; /** Calgary dates (YYYY-MM-DD) with no classes, e.g. stat holidays. */ closed?: string[] };
  perkIcons?: ('car' | 'target' | 'circle' | 'trophy' | 'moon' | 'smile' | 'wine' | 'gift' | 'users' | 'utensils' | 'beer' | 'sun' | 'shield' | 'flame' | 'heart' | 'bike' | 'gauge')[];
}

/** An opt-in lead form on the feature's main call to action (src/lib/featureLeads.ts). */
export interface FeatureLeads {
  /** Where leads are emailed: the address on the business's own site. */
  to: string;
  /** What the reader is asking about, read as "contact me about ___". */
  purpose: string;
  /** Form heading and submit button. */
  title: string;
  button: string;
  /** Optional note field label; leave out to hide the field. */
  noteLabel?: string;
  notePlaceholder?: string;
  /** "Hi ___," in the business email; defaults to the feature name. */
  greeting?: string;
  subjectLead?: string;
  /** Shown to the reader after sending, e.g. "usually within a day". */
  replyTime?: string;
  /** Line under the form heading; defaults to "Tell <name> what you have in mind…". */
  lede?: string;
  /** Photo across the top of the form (one of the feature's own images). */
  image?: string;
  /** Where the reader can carry on after sending (the business's own page). */
  then?: { label: string; url: string };
}

/**
 * A CalgaryWatch reader perk: something the BUSINESS agreed to give readers
 * who show the pass (src/components/feature/PerkPass.tsx). Never invent one:
 * `agreed` records who said yes and when. Drafts stay `live: false` and only
 * show with ?preview=perk, marked as a preview, so we can show the owner.
 */
export interface FeaturePerk {
  live: boolean;
  /** "A free pop with any Saturday pizza". */
  title: string;
  /** One line on how to use it. */
  detail: string;
  /** Fine print, as the business set it. */
  terms: string;
  /** "Show this at the counter", "Show this to your coach". */
  show: string;
  from: string;
  until: string;
  /** Internal: who agreed and when, e.g. "Sandeep by email, Jan 4 2027". Not shown. */
  agreed: string;
}

export interface FeatureOffer {
  title: string; price: string; detail: string; url: string; cta: string;
  /** Opens the feature's lead form instead of linking out: for asks the business answers (a group booking), never for a sale. */
  lead?: boolean;
}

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
  /** Reader perk with a countdown, shown on the page and the card while live. */
  perk?: FeaturePerk;
  /** Turn the main call to action into an opt-in lead form emailed to the business. */
  leads?: FeatureLeads;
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
    { title: 'Group nights & parties', price: 'From $40 a person', detail: 'Christmas parties, team nights, stags and stagettes: dinner and live comedy for 8 to 110 guests. Christmas parties book to January 16. Or call 403-287-1120.', url: 'https://comedycave.com/group-specials/', cta: 'Ask about a group night', lead: true },
    { title: 'Digital gift cards', price: 'Any amount', detail: 'Let them pick the night. The easy stocking stuffer.', url: 'https://comedycave.com/digital-gift-card/', cta: 'Buy a gift card' },
  ],
  // Group and party requests only. Show tickets, the NYE shows, the Laugh Pass and gift cards stay direct links: nothing stands between a reader and a sale.
  leads: {
    to: 'thecomedycave@gmail.com',
    purpose: 'a group booking or private party',
    title: 'Bring the group to the Cave',
    button: 'Send my request',
    noteLabel: 'Date, group size and what you have in mind',
    notePlaceholder: 'e.g. Team of 20, a Friday in January, dinner and the show',
    greeting: 'Comedy Cave team',
    subjectLead: 'Group booking request',
    then: { label: 'see group specials and private events', url: 'https://comedycave.com/group-specials/' },
  },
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
    { id: 'groups', label: 'Group Specials', url: 'https://comedycave.com/group-specials/', publisher: 'Comedy Cave' },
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
    clock: { kind: 'deals', opens: '13:00', closes: '01:00' },
  },
  offers: [],
  perk: {
    live: false,
    title: 'A free pop with any Saturday pizza',
    detail: 'Order Saturday’s $14.99 pizza at the pub and show this pass for a free fountain pop.',
    terms: 'Dine in, one per table, Saturdays in January. Drafted for the pub to approve; not on offer yet.',
    show: 'Show this to your server when you order',
    from: '2027-01-02T00:00:00-06:00',
    until: '2027-02-01T00:00:00-06:00',
    agreed: 'DRAFT, not agreed yet',
  },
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

const CG_IMG = '/images/features/club-grupetto';
const CG_JOIN = 'https://clubgrupettoyyc.com/membership/';

export const CLUB_GRUPETTO: Feature = {
  slug: 'club-grupetto-yyc',
  entityId: 'biz-club-grupetto-yyc',
  name: 'Club Grupetto YYC',
  title: 'Ride through winter with Club Grupetto YYC',
  dek: 'At WinSport’s Canada Olympic Park, Club Grupetto YYC runs power-based indoor cycling classes six days a week, and first-timers ride in the same room as elite athletes. Your first class is a free trial.',
  published: '2026-12-16',
  updated: '2026-12-22',
  seo: {
    title: 'Indoor Cycling Classes in Calgary at Canada Olympic Park, January 2027 | Club Grupetto YYC | CalgaryWatch',
    description: 'Coached PowerWatts indoor cycling at WinSport’s Canada Olympic Park, Monday to Saturday from 7:30 am: free trial class, $30 drop-ins, $500 for any 4 months with lockers, showers and steam room, FTP testing, stage races and hill climb challenges.',
  },
  label: 'Featured partner',
  season: 'January 2027',
  card: { line: 'Free trial class · coached indoor cycling at Canada Olympic Park', cta: 'Ride free in January' },
  disclosure: 'Club Grupetto YYC is a CalgaryWatch Featured partner, and this feature is a paid placement. Classes, prices and coach bios come from the club’s own website, clubgrupettoyyc.com, and the studio photos were sent to us by the club; check it for the latest schedule before you go.',
  promo: { from: '2026-12-18T00:00:00-06:00', until: '2027-02-01T00:00:00-06:00' },
  relatedSourceIds: [],
  brand: { logo: `${CG_IMG}/logo.webp`, logoAlt: 'Grupetto YYC logo', badge: `${CG_IMG}/logo.webp` },
  hero: { kicker: 'Indoor cycling club · WinSport’s Canada Olympic Park', quote: 'Come ride with us!', quoteBy: 'Club Grupetto YYC' },
  shows: [],
  pub: {
    theme: 'ride',
    copy: {
      dealsCta: 'See class times', dealsEyebrow: 'Class schedule', dealsTitle: 'Monday to Saturday,', dealsAccent: 'pick your start.', todayLabel: 'Today',
      dealsNote: 'Five scheduled classes a day, Monday to Saturday. Each week brings three new 60-minute workouts and one 90-minute workout, with 2-hour course rides too. Members can also train outside class times.',
      perksEyebrow: 'Why riders stay', perksTitle: 'Serious training,', perksAccent: 'friendly room.',
      menuEyebrow: 'Ways to ride', menuTitle: 'Start free,', menuAccent: 'ride all winter.',
      visitEyebrow: 'Find the club', dockOrder: 'Free trial', nightIcon: 'bike',
    },
    hero: { image: `${CG_IMG}/hero.webp`, alt: 'Riders in team kit training side by side on PowerWatts bikes in the Club Grupetto YYC studio at Canada Olympic Park', title: 'Nobody', titleAccent: 'gets dropped.' },
    facts: [
      { big: 'Free', small: 'trial class to start' },
      { big: '30', small: 'scheduled classes a week' },
      { big: '$30', small: 'drop-in, no contract' },
    ],
    deals: [
      { day: '7:30 am', deal: '60-minute class' },
      { day: '8:00 am', deal: '60-minute class' },
      { day: '9:00 am', deal: '90-minute class' },
      { day: '9:30 am', deal: '60-minute class' },
      { day: '5:30 pm', deal: '60-minute class after work' },
    ],
    night: {
      eyebrow: 'How it works',
      title: 'Every watt,',
      titleAccent: 'on the screen.',
      detail: 'PowerWatts is a power-based indoor cycling system built for high-intensity training. Each fully adjustable bike feeds live numbers to the screens, so you see your power as you ride and your progress from week to week. Coaches build the intervals around climbing, sprinting, steady power, gearing and pedalling skills, and because everyone rides to their own numbers, a complete beginner can train right beside an elite athlete.',
      when: 'Coached · 60, 90 or 120 minutes',
      image: `${CG_IMG}/riders-studio.webp`,
      alt: 'Club Grupetto riders in their club jerseys smiling for the camera mid-class on a row of PowerWatts bikes',
      image2: { src: `${CG_IMG}/ride-summary.webp`, alt: 'PowerWatts ride summary screens showing average power, distance and calories for each rider', caption: 'Your ride, in numbers' },
    },
    quote: {
      text: 'The grupetto forms on mountain stages as non-climbers fall off the back of the peloton and ride to the finish in a group.',
      by: 'Club Grupetto YYC, on the name',
    },
    climb: {
      eyebrow: 'Hill Climb Challenge',
      title: '3.5 km.',
      titleAccent: '10 minutes. Go.',
      detail: 'Riders at every PowerWatts centre race the same mostly uphill course: finish it, or cover as much as you can, inside a 10-minute limit. There are stage races for points through the season too, and two FTP tests so you can see exactly how much fitter you got.',
      stats: [
        { big: '3.5 km', small: 'mostly uphill' },
        { big: '9%', small: 'steepest climb' },
        { big: '10:00', small: 'time limit' },
      ],
      grades: [{ pct: 5, km: 0.9 }, { pct: -5, km: 0.35 }, { pct: 7, km: 0.9 }, { pct: -5, km: 0.35 }, { pct: 9, km: 1.0 }],
      note: 'Course shape drawn from the club’s description: climbs of 5, 7 and 9% with 5% descents between. Segment lengths are illustrative.',
      image: { src: `${CG_IMG}/highwood.webp`, alt: 'Club Grupetto riders lined up with their road bikes at the Highwood Pass summit sign, 2206 metres' },
    },
    perkIcons: ['users', 'trophy', 'gauge', 'shield', 'heart', 'sun'],
    perks: [
      { title: 'Every level, one room', detail: 'Beginners and advanced riders train together in the same class, each working to their own power numbers.' },
      { title: 'Coaches who race', detail: 'Tom Kemp holds a USA Cycling Expert coach’s licence, and Anthony Killick has an MSc in Biomechanics.' },
      { title: 'Know your FTP', detail: 'Two FTP tests a season measure the power you can hold for 20 minutes, so your progress is a number, not a feeling.' },
      { title: 'Lockers, showers, steam', detail: 'The 4-month and annual options include the Performance Training Centre’s lockers, showers and steam room.' },
      { title: 'Profits go to athletes', detail: 'A not-for-profit club: year-end surplus supports athletes, with part donated to WinSport for amateur athletes training there.' },
      { title: 'Before work or after', detail: 'Classes from 7:30 am, plus a 5:30 pm class, Monday to Saturday at Canada Olympic Park.' },
    ],
    menu: [
      { title: 'Free trial', price: 'Free', detail: 'One coached class on the PowerWatts system, bike provided and set up for you.' },
      { title: 'Drop-in pass', price: '$30', detail: 'Any scheduled class, no limit on passes. Includes FTP testing, stage races and hill climbs.' },
      { title: 'Any 4 months', price: '$500', detail: 'Unlimited riding, in class or on your own time, plus lockers, showers, steam room and $68/month Performance Training Centre access (instead of $99).' },
      { title: 'Club membership', price: '$1,200/yr', detail: 'Train all year, coached or uncoached, as often as you like. Plus a $250 one-time initiation fee toward future equipment.' },
    ],
    menuNote: 'Prices as Club Grupetto YYC publishes them. Pick January to April for the 4-month option and the whole winter is covered. Bikes are fully adjustable and provided.',
    gallery: [
      { src: `${CG_IMG}/tom-kemp.webp`, alt: 'Coach Tom Kemp in cycling kit and helmet', caption: 'Tom Kemp' },
      { src: `${CG_IMG}/anthony-killick.webp`, alt: 'Coach Anthony Killick smiling on a mountain ride', caption: 'Anthony Killick' },
      { src: `${CG_IMG}/studio-bikes.webp`, alt: 'The Club Grupetto studio at Canada Olympic Park: rows of PowerWatts bikes facing big screens, a Santa hat on the coat rack', caption: 'The studio' },
      { src: `${CG_IMG}/studio-screens.webp`, alt: 'Three studio screens showing each rider’s live power, targets and course progress during a PowerWatts class', caption: 'Live numbers' },
      { src: `${CG_IMG}/bike-row.webp`, alt: 'A row of PowerWatts bikes with red wheels and yellow bar tape, set up and ready for class', caption: 'Your bike, set up' },
    ],
    order: { label: 'Request a free trial', url: CG_JOIN },
    clock: { kind: 'classes', days: [1, 2, 3, 4, 5, 6], closed: ['2027-01-01', '2027-02-15', '2027-03-26', '2027-05-24'] },
  },
  perk: {
    live: false,
    title: 'Bring a friend to your free trial',
    detail: 'Book your free first class and bring a friend, who rides free too.',
    terms: 'First-time riders only, January 2027. Drafted for the club to approve; not on offer yet.',
    show: 'Show this to your coach when you arrive',
    from: '2027-01-02T00:00:00-06:00',
    until: '2027-02-01T00:00:00-06:00',
    agreed: 'DRAFT, not agreed yet',
  },
  offers: [],
  leads: {
    to: 'clubgrupettoyyc@gmail.com',
    purpose: 'a free trial class',
    image: `${CG_IMG}/riders-studio.webp`,
    lede: 'Leave your details and a coach will get back to you to set up your first ride.',
    title: 'Ride your first class free',
    button: 'Request my free trial',
    noteLabel: 'Anything the coaches should know?',
    notePlaceholder: 'e.g. Brand new to indoor cycling, mornings work best',
    greeting: 'Club Grupetto team',
    subjectLead: 'Free trial request',
    replyTime: 'usually within a day or two',
    then: { label: 'see membership options and the class schedule', url: CG_JOIN },
  },
  visit: {
    address: '151 Canada Olympic Rd SW',
    area: 'WinSport’s Canada Olympic Park, Calgary',
    phone: '',
    mapQuery: 'Club Grupetto YYC, WinSport Canada Olympic Park, 151 Canada Olympic Rd SW, Calgary, AB T3B 5R5',
    hours: 'Mon to Fri 6 am to 9 pm, Sat 8 am to 6 pm, Sun and holidays 9 am to 3 pm.',
  },
  links: [
    { id: 'tickets', label: 'Request a free trial', url: CG_JOIN },
    { id: 'schedule', label: 'Class schedule', url: 'https://clubgrupettoyyc.com/class-schedule/' },
    { id: 'website', label: 'clubgrupettoyyc.com', url: 'https://clubgrupettoyyc.com/' },
    { id: 'email', label: 'clubgrupettoyyc@gmail.com', url: 'mailto:clubgrupettoyyc@gmail.com' },
  ],
  sources: [
    { id: 'membership', label: 'Pricing and membership', url: CG_JOIN, publisher: 'Club Grupetto YYC' },
    { id: 'schedule', label: 'Class schedule', url: 'https://clubgrupettoyyc.com/class-schedule/', publisher: 'Club Grupetto YYC' },
    { id: 'classes', label: 'Classes', url: 'https://clubgrupettoyyc.com/classes/', publisher: 'Club Grupetto YYC' },
    { id: 'coaches', label: 'Our coaches', url: 'https://clubgrupettoyyc.com/about-grupetto-yyc/our-coaches/', publisher: 'Club Grupetto YYC' },
  ],
};

export const FEATURES: Feature[] = [COMEDY_CAVE, CALGARY_PUB, CLUB_GRUPETTO];
