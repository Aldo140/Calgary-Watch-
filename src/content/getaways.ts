/**
 * /getaways: Getaways from Calgary. Winter trips within a few hours' drive,
 * written by CalgaryWatch from each place's official source (Parks Canada,
 * Alberta Parks, the resort or museum's own site). Trips are editorial and
 * never sold.
 *
 * Two business slots, both off by default:
 * - GETAWAY_FEATURED: paid one-month Calgary pushes ($99). Each points at a
 *   /feature/<slug> page and is labelled Featured partner. Shows only between
 *   `from` and `until`.
 * - GETAWAY_LISTINGS: free listings for out-of-town businesses that said yes to
 *   being listed. Facts from their own website only, no reviews.
 *
 * Copy rules: no first-hand visits unless a member really went, no promised
 * snow or crowds, dated items carry `until` so they drop off by themselves.
 * Calgary is UTC-6 year-round: hand-entered times use -06:00.
 */

export type GetawayMood = 'Ski days' | 'Hot springs' | 'Festivals' | 'Museums' | 'Lights' | 'Spa' | 'Family';

export interface GetawaySource { label: string; url: string }

export interface GetawayThing {
  title: string;
  /** One or two lines, facts from the source. */
  detail: string;
  url: string;
  /** "Jan 21 to Feb 7" as the organizer prints it. */
  when?: string;
  /** Hide once this instant passes. */
  until?: string;
}

export interface GetawayTrip {
  slug: string;
  place: string;
  /** Province or area under the name on the sign. */
  area: string;
  /** Rough road distance from downtown Calgary, km. */
  km: number;
  /** Typical winter-free drive time, minutes. */
  minutes: number;
  route: string;
  moods: GetawayMood[];
  /** Short hook on the card. */
  hook: string;
  /** Why it works as a winter getaway. Facts only. */
  body: string;
  things: GetawayThing[];
  tip?: { text: string; until?: string };
  /** Something honest a visitor should know (closures, passes, roads). */
  heads?: string;
  sources: GetawaySource[];
  /** Card colour. */
  tone: string;
}

export interface GetawayFeatured {
  /** /feature/<slug> page for the push. */
  featureSlug: string;
  name: string;
  town: string;
  line: string;
  image?: { src: string; alt: string };
  from: string;
  until: string;
}

export interface GetawayListing {
  name: string;
  town: string;
  kind: 'Stay' | 'Eat & drink' | 'Do' | 'Museum';
  /** One line from their own website. */
  line: string;
  url: string;
  /** When they said yes (ISO date). */
  added: string;
  /** Trip slug this sits under, if any. */
  trip?: string;
}

const PARKS_PASS = 'A Parks Canada pass is needed to stop anywhere in Banff, Yoho or Kootenay national parks, even for a coffee.';

export const GETAWAY_TRIPS: GetawayTrip[] = [
  {
    slug: 'canmore-kananaskis', place: 'Canmore', area: 'and Kananaskis', km: 105, minutes: 70,
    route: 'Trans-Canada west, then Highway 40 for Kananaskis Village',
    moods: ['Ski days', 'Spa', 'Family'], tone: '#00c2e0',
    hook: 'Close enough for a day, good enough for a weekend.',
    body: 'The nearest mountain town to Calgary. Canmore Nordic Centre, the 1988 Olympic Nordic venue, grooms cross-country trails all winter, and Kananaskis Village is about half an hour down Highway 40 for the spa.',
    things: [
      { title: 'Canmore Nordic Centre', detail: 'Provincial park with groomed cross-country ski trails. Trail passes and season passes through Alberta Parks.', url: 'https://www.albertaparks.ca/parks/kananaskis/canmore-nordic-centre-pp/' },
      { title: 'Yora Nordic Spa Kananaskis', detail: 'Kananaskis Nordic Spa’s new name: hydrotherapy pools, massage and a bistro in Kananaskis Village.', url: 'https://www.kananaskisnordicspa.com/' },
    ],
    heads: 'Kananaskis Country needs an Alberta Parks Kananaskis Conservation Pass for vehicles that stop in the area.',
    sources: [
      { label: 'Canmore Nordic Centre Provincial Park, Alberta Parks', url: 'https://www.albertaparks.ca/parks/kananaskis/canmore-nordic-centre-pp/' },
      { label: 'Yora Nordic Spa Kananaskis', url: 'https://www.kananaskisnordicspa.com/' },
    ],
  },
  {
    slug: 'banff', place: 'Banff', area: 'Banff National Park', km: 128, minutes: 90,
    route: 'Trans-Canada Highway west',
    moods: ['Hot springs', 'Festivals', 'Family'], tone: '#ffdf4f',
    hook: 'A hot pool at 10 pm, snow on the ledge.',
    body: 'The Banff Upper Hot Springs are open every day of the winter until 10 pm, and SnowDays fills Banff and Lake Louise with snow sculptures, music and a play zone from late January.',
    things: [
      { title: 'Banff Upper Hot Springs', detail: 'Open daily 10 am to 10 pm, last entry 9:30 pm. Closed Christmas Day.', url: 'https://parks.canada.ca/pn-np/ab/banff/sources-banff-springs/heures-hours' },
      { title: 'Hot Chocolate Trail', detail: 'A winter hot chocolate trail through Banff and Lake Louise, running into SnowDays.', when: 'Nov 12 to Feb 7', until: '2027-02-08T00:00:00-06:00', url: 'https://www.banfflakelouise.com/snowdays' },
      { title: 'SnowDays Festival', detail: 'Snow sculptures, SnowNights, a Thursday-to-Sunday Play Zone and live music at the Bear Street Hub.', when: 'Jan 21 to Feb 7', until: '2027-02-08T00:00:00-06:00', url: 'https://www.banfflakelouise.com/snowdays' },
    ],
    heads: PARKS_PASS,
    sources: [
      { label: 'Banff Upper Hot Springs hours, Parks Canada', url: 'https://parks.canada.ca/pn-np/ab/banff/sources-banff-springs/heures-hours' },
      { label: 'SnowDays Festival, Banff & Lake Louise Tourism', url: 'https://www.banfflakelouise.com/snowdays' },
    ],
  },
  {
    slug: 'drumheller', place: 'Drumheller', area: 'Alberta badlands', km: 135, minutes: 105,
    route: 'Highway 2 north, then Highway 9 east',
    moods: ['Museums', 'Family'], tone: '#ff8a65',
    hook: 'Dinosaurs, all winter.',
    body: 'The Royal Tyrrell Museum stays open all winter, Tuesday to Sunday, which makes the badlands an easy, warm family day out.',
    things: [
      { title: 'Royal Tyrrell Museum', detail: 'Winter hours to May 14: Tuesday to Sunday, 10 am to 5 pm, last tickets 3:30 pm. Closed Mondays except holiday Mondays, and on a few holiday dates.', url: 'https://www.tyrrellmuseum.com/node/6' },
    ],
    sources: [{ label: 'Hours & Admission, Royal Tyrrell Museum', url: 'https://www.tyrrellmuseum.com/node/6' }],
  },
  {
    slug: 'lake-louise', place: 'Lake Louise', area: 'Banff National Park', km: 185, minutes: 120,
    route: 'Trans-Canada west past Banff',
    moods: ['Festivals', 'Ski days'], tone: '#bdf1f9',
    hook: 'Ice carving by the lake.',
    body: 'Ice Magic brings ice carving to Lake Louise in the first week of February, as part of SnowDays. Worth planning a weekend around.',
    things: [
      { title: 'Ice Magic in Lake Louise', detail: 'Ice carving at Lake Louise, part of the SnowDays Festival.', when: 'Feb 3 to 7', until: '2027-02-08T00:00:00-06:00', url: 'https://www.banfflakelouise.com/snowdays' },
    ],
    heads: PARKS_PASS,
    sources: [{ label: 'SnowDays Festival, Banff & Lake Louise Tourism', url: 'https://www.banfflakelouise.com/snowdays' }],
  },
  {
    slug: 'lethbridge', place: 'Lethbridge', area: 'Southern Alberta', km: 210, minutes: 130,
    route: 'Highway 2 south, then Highway 3 east',
    moods: ['Lights', 'Family'], tone: '#f4b8d0',
    hook: 'A Japanese garden, lit for winter.',
    body: 'Nikka Yuko Japanese Garden lights its paths for the Winter Light Festival, its 11th year. An evening walk there and a night in Lethbridge makes an easy prairie getaway.',
    things: [
      { title: 'Winter Light Festival, Nikka Yuko', detail: 'January and February: Friday to Monday, 6 to 9 pm, last admission 8:15. Open Family Day (Feb 15). Closed Jan 1.', when: 'To Feb 28', until: '2027-03-01T00:00:00-06:00', url: 'https://nikkayuko.com/winter-light-festival/' },
    ],
    sources: [{ label: 'Winter Light Festival, Nikka Yuko Japanese Garden', url: 'https://nikkayuko.com/winter-light-festival/' }],
  },
  {
    slug: 'golden', place: 'Golden', area: 'British Columbia', km: 262, minutes: 170,
    route: 'Trans-Canada west over Kicking Horse Pass',
    moods: ['Ski days'], tone: '#b9a4ff',
    hook: 'Big-mountain skiing, three hours out.',
    body: 'Kicking Horse Mountain Resort sits just above Golden. Its 2026-27 opening day was set for Friday, December 11, conditions permitting.',
    things: [
      { title: 'Kicking Horse Mountain Resort', detail: 'Opening day Friday, Dec 11, 2026 (conditions dependent).', url: 'https://kickinghorseresort.com/' },
    ],
    tip: { text: 'RCR’s Rockies Card is $149 for 3 ski days across its 4 mountains until December 24.', until: '2026-12-25T00:00:00-06:00' },
    heads: 'BC requires winter tires (or chains) on most highways from October 1 to March 31, and to April 30 on many mountain passes. Check DriveBC before you go.',
    sources: [{ label: 'Kicking Horse Mountain Resort', url: 'https://kickinghorseresort.com/' }, { label: 'DriveBC', url: 'https://www.drivebc.ca/' }],
  },
  {
    slug: 'radium', place: 'Radium Hot Springs', area: 'British Columbia', km: 260, minutes: 180,
    route: 'Trans-Canada west, then Highway 93 south through Kootenay National Park',
    moods: ['Hot springs'], tone: '#00c2e0',
    hook: 'A canyon drive to a hot pool.',
    body: 'Highway 93 runs through Kootenay National Park and Sinclair Canyon to the Radium hot pools, open every day of the winter.',
    things: [
      { title: 'Radium Hot Springs pools', detail: 'Hot pool to May: weekdays 11:30 am to 9 pm, weekends 10:30 am to 9 pm, last entry 8:30. The cool pool opens Friday evenings and weekends only.', url: 'https://www.parks.canada.ca/pn-np/bc/kootenay/sources-radium-springs/heures-hours' },
    ],
    heads: `${PARKS_PASS} BC winter tire rules apply on Highway 93.`,
    sources: [{ label: 'Radium Hot Springs hours, Parks Canada', url: 'https://www.parks.canada.ca/pn-np/bc/kootenay/sources-radium-springs/heures-hours' }, { label: 'DriveBC', url: 'https://www.drivebc.ca/' }],
  },
  {
    slug: 'fernie', place: 'Fernie', area: 'British Columbia', km: 300, minutes: 195,
    route: 'Highway 22 south, then Highway 3 west through the Crowsnest Pass',
    moods: ['Ski days'], tone: '#ffdf4f',
    hook: 'Powder town through the Crowsnest.',
    body: 'Fernie Alpine Resort is the big draw, and two new chairlifts are coming in 2027. The Crowsnest Pass drive is part of the trip.',
    things: [
      { title: 'Fernie Alpine Resort', detail: 'Opening day for 2026-27 has been delayed; the resort posts updates on its site.', url: 'https://www.skifernie.com/' },
    ],
    tip: { text: 'RCR’s Rockies Card is $149 for 3 ski days across its 4 mountains until December 24.', until: '2026-12-25T00:00:00-06:00' },
    heads: 'BC winter tire rules apply once you cross the Crowsnest Pass.',
    sources: [{ label: 'Fernie Alpine Resort', url: 'https://www.skifernie.com/' }, { label: 'DriveBC', url: 'https://www.drivebc.ca/' }],
  },
  {
    slug: 'kimberley', place: 'Kimberley', area: 'British Columbia', km: 400, minutes: 255,
    route: 'Highway 93 south through Kootenay National Park, then Highway 95',
    moods: ['Ski days', 'Family'], tone: '#ff8a65',
    hook: 'The quieter hill.',
    body: 'Kimberley Alpine Resort runs a full season, and the town hosts the Fat Bike World Championships in 2027.',
    things: [
      { title: 'Kimberley Alpine Resort', detail: 'Season Dec 11, 2026 to Apr 4, 2027, conditions permitting.', url: 'https://skikimberley.com/' },
    ],
    tip: { text: 'RCR’s Rockies Card is $149 for 3 ski days across its 4 mountains until December 24.', until: '2026-12-25T00:00:00-06:00' },
    heads: `${PARKS_PASS} BC winter tire rules apply.`,
    sources: [{ label: 'Kimberley Alpine Resort', url: 'https://skikimberley.com/' }, { label: 'DriveBC', url: 'https://www.drivebc.ca/' }],
  },
];

/** Paid $99 one-month pushes. Empty until a business approves its draft and pays. */
export const GETAWAY_FEATURED: GetawayFeatured[] = [];

/** Free listings for out-of-town businesses that said yes. Facts from their own site. */
export const GETAWAY_LISTINGS: GetawayListing[] = [
  {
    name: 'Burrito Grill',
    town: 'Kimberley, BC',
    kind: 'Eat & drink',
    line: 'Award-winning, Mexican-inspired food made fresh daily, with tortilla chips cooked every day. Dine-in, take-out and delivery, with gluten-free and vegan options.',
    url: 'https://www.burritogrill.ca/',
    added: '2026-12-08',
    trip: 'kimberley',
  },
  {
    name: 'Kootenai Brown Historical Park',
    town: 'Pincher Creek, AB',
    kind: 'Museum',
    line: 'Six acres of Pincher Creek history: 38 restored heritage buildings full of period artifacts, a First Nations exhibit and the Garden Cafe. Open weekdays 10 am to 5 pm; in winter it may close in snow, ice or strong wind, so check before you drive.',
    url: 'https://www.kootenaibrown.ca/',
    added: '2026-12-10',
  },
  {
    name: 'The Pass Beer Co.',
    town: 'Blairmore, AB (Crowsnest Pass)',
    kind: 'Eat & drink',
    line: 'Your last stop for Alberta craft beer before crossing into BC: small-batch beer and wood-fired pizza in a bright taproom, or on the patio and beer garden with Rocky Mountain views. Family-friendly, and dogs are welcome on the patio.',
    url: 'https://passbeer.ca/',
    added: '2026-12-11',
  },
];

export const GETAWAY_MOODS: GetawayMood[] = ['Ski days', 'Hot springs', 'Festivals', 'Lights', 'Museums', 'Spa', 'Family'];

export const GETAWAYS_UPDATED = '2026-12-08';
