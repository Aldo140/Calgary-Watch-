// /date-night: CalgaryWatch's picks for a night out for two. Each pick points at a
// real listing (by source and record id, so dates and expiry come from the
// organizer's own data) and adds a take written only from facts on that listing
// or its source page. Picks are editorial and never sold; see /partners.

export type DateVibe = 'Dinner and a show' | 'Laugh together' | 'Dress up' | 'Something festive' | 'Loud night out' | 'Quiet and bookish';

export interface DatePick {
  sourceId: string;
  recordId: string;
  vibe: DateVibe;
  /** Why it works as a date. Facts only; no invented visits. */
  take: string;
  /** A line quoted from the organizer, with who said it. */
  quote?: { text: string; by: string };
  /** A practical tip for making a night of it, from the listing's facts. */
  tip?: string;
}

export const DATE_PICKS: DatePick[] = [
  {
    sourceId: 'spruce-meadows', recordId: 'international-christmas-market-2026', vibe: 'Something festive',
    take: 'New this year, Friday evenings from 6 to 9 are 18+ only: the whole Christmas market, minus the strollers.',
    tip: 'Adult tickets are $20 plus GST and general parking is included, so skip the transit planning.',
  },
  {
    sourceId: 'alberta-ballet', recordId: 'nutcracker-calgary-2026', vibe: 'Dress up',
    take: 'An easy excuse to dress up, and the Calgary Philharmonic plays Tchaikovsky live, which you don’t get with most holiday shows.',
    tip: 'Evening shows are at 6 or 7 pm, early enough for a late dinner afterwards.',
  },
  {
    sourceId: 'vaycay-brew-co', recordId: 'wednesday-trivia-2026-11-25', vibe: 'Laugh together',
    take: 'Wednesday trivia and wings at Vaycay in Marda Loop: a team of two is plenty, and losing a round together is half the fun.',
    tip: 'Karaoke has ended at Vaycay, but Monday $2 oysters and half-price bottles carry on if you’d rather a quieter night.',
  },
];

/**
 * Dinner first: places to eat before the show, with the order chosen by the kitchen itself.
 * Each one is a real /local profile; the dishes and the quote are the owner's own words,
 * sent to us by email. Never paid for.
 */
export interface DinnerStop {
  /** /local profile slug. */
  slug: string;
  name: string;
  neighbourhood: string;
  /** What to order, in the kitchen's words. */
  order: Array<{ dish: string; what: string }>;
  quote?: { text: string; by: string };
  /** When the kitchen sent it (ISO date). */
  added: string;
}

export const DATE_DINNER: DinnerStop[] = [
  {
    slug: 'pb-and-j-yyc', name: 'PB and J YYC', neighbourhood: 'Kensington', added: '2026-11-03',
    order: [
      { dish: 'Bazuma', what: 'Italian sourdough, real cheddar, turkey sausage, crispy fried onions, parmesan and herbs.' },
      { dish: 'Brazen Blueberry', what: 'Italian sourdough, blueberry jam, butterscotch and house-made cashew butter.' },
    ],
    quote: { text: 'Share one savoury sandwich and one sweet one for dessert. The Brazen Blueberry tastes like a blueberry cheesecake!', by: 'Carol White, PB and J YYC' },
  },
  {
    slug: 'mestizo-taqueria', name: 'Mestizo Taqueria', neighbourhood: 'Kensington', added: '2026-11-03',
    order: [
      { dish: 'Alambres mar y tierra', what: 'A skillet for two. Mar y tierra means sea and land: shrimp and sirloin.' },
    ],
    quote: { text: 'For a perfect date night dish, I’d suggest our alambres, they are skillets for two.', by: 'Alexia García, Mestizo' },
  },
];

/** No tickets needed: evergreen ideas that point at our own guides and neighbourhoods. */
export const DATE_FREE_IDEAS: Array<{ title: string; body: string; to: string; cta: string; neighbourhood?: string }> = [
  { title: 'Walk the Bow at dusk', body: 'Prince’s Island Park to the Peace Bridge is flat, free and about as close to the river as downtown gets.', to: '/guides/a-day-along-the-bow-river', cta: 'The Bow River walk' },
  { title: 'An evening in Inglewood', body: 'Calgary’s oldest neighbourhood has the bars, music rooms and shops of 9 Avenue SE within a few blocks.', to: '/neighbourhoods', cta: 'Neighbourhood guide', neighbourhood: 'Inglewood' },
  { title: 'Kensington for the night', body: 'Two walkable streets of restaurants and a cinema, with the river a block away.', to: '/neighbourhoods', cta: 'Neighbourhood guide', neighbourhood: 'Kensington' },
];
