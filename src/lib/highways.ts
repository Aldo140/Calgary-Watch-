/**
 * Highway conditions between Calgary and the places people drive to.
 *
 * Search demand, Dec 2026: "edmonton to calgary highway", "trans highway 1 w"
 * and "trans canada highway" came back empty or with one unrelated listing.
 * This module is shared by the ingest job (scripts/ingest/highways.ts), which
 * matches 511 Alberta's winter road reports, closures and weather stations to
 * each corridor, and by the site (/highways and the /search answer card).
 *
 * No browser or Node imports here, so both sides can use it.
 */

export type LatLng = [lat: number, lng: number];

export interface CorridorStop {
  name: string;
  /** Share of the way from Calgary, 0..1, for the road strip. */
  at: number;
}

export interface Corridor {
  id: string;
  /** "Calgary to Edmonton". */
  title: string;
  /** The far end, for "Edmonton" in "Calgary ↔ Edmonton". */
  to: string;
  /** Highway shields shown on the card, Calgary end first. */
  shields: string[];
  /** Highway numbers 511 uses on this route (matched against RoadwayName). */
  highways: string[];
  km: number;
  /** Rough drive time in good conditions. */
  minutes: number;
  route: string;
  /** Calgary end first. Points sit on the highway, roughly every 20-40 km. */
  path: LatLng[];
  stops: CorridorStop[];
  /** Places that, typed with "to" or a road word, mean this route. */
  places: string[];
  /** Where the route leaves Alberta: link DriveBC for the rest. */
  bc?: { note: string; url: string };
  tip?: string;
}

export const HIGHWAYS_PATH = '/highways';
export const corridorPath = (c: Pick<Corridor, 'id'>) => `${HIGHWAYS_PATH}/${c.id}`;
export const HIGHWAYS_COLLECTION = 'live_data';
export const HIGHWAYS_DOC_ID = 'highways';
export const HIGHWAYS_REFRESH_MS = 10 * 60 * 1000;
/** The snapshot job runs about every 15 minutes; older than this, say the data is late. */
export const HIGHWAYS_STALE_MS = 2 * 60 * 60 * 1000;
export const ALBERTA_511_MAP = 'https://511.alberta.ca/';
export const ALBERTA_511_CAMERAS = 'https://511.alberta.ca/cctv';
export const DRIVEBC = 'https://www.drivebc.ca/';

export const CORRIDORS: Corridor[] = [
  {
    id: 'calgary-edmonton', title: 'Calgary to Edmonton', to: 'Edmonton', shields: ['2'], highways: ['2', '2a'],
    km: 300, minutes: 180, route: 'Highway 2 (QEII) north through Airdrie, Red Deer and Leduc',
    path: [[51.175, -114.0], [51.29, -113.995], [51.43, -114.03], [51.66, -114.04], [51.79, -113.99], [52.03, -113.95], [52.27, -113.81], [52.47, -113.73], [52.68, -113.58], [52.97, -113.49], [53.27, -113.55], [53.43, -113.49]],
    stops: [{ name: 'Calgary', at: 0 }, { name: 'Airdrie', at: 0.05 }, { name: 'Olds', at: 0.24 }, { name: 'Red Deer', at: 0.5 }, { name: 'Ponoka', at: 0.66 }, { name: 'Leduc', at: 0.91 }, { name: 'Edmonton', at: 1 }],
    places: ['edmonton', 'red deer', 'airdrie', 'crossfield', 'didsbury', 'olds', 'innisfail', 'penhold', 'lacombe', 'ponoka', 'wetaskiwin', 'millet', 'leduc', 'nisku', 'edmonton airport', 'yeg'],
    tip: 'The QEII’s worst stretch in a storm is usually Olds to Red Deer, where blowing snow crosses open fields.',
  },
  {
    id: 'calgary-banff', title: 'Calgary to Banff and Lake Louise', to: 'Banff', shields: ['1'], highways: ['1'],
    km: 185, minutes: 120, route: 'Trans-Canada Highway 1 west past Canmore and Banff to Lake Louise and the BC border',
    path: [[51.095, -114.25], [51.087, -114.47], [51.08, -114.7], [51.1, -114.9], [51.07, -115.03], [51.06, -115.2], [51.09, -115.36], [51.18, -115.57], [51.27, -115.92], [51.43, -116.18], [51.45, -116.29]],
    stops: [{ name: 'Calgary', at: 0 }, { name: 'Highway 22', at: 0.12 }, { name: 'Kananaskis', at: 0.38 }, { name: 'Canmore', at: 0.55 }, { name: 'Banff', at: 0.68 }, { name: 'Lake Louise', at: 0.95 }, { name: 'BC border', at: 1 }],
    places: ['banff', 'canmore', 'lake louise', 'golden', 'field', 'revelstoke', 'kamloops', 'vancouver', 'bc', 'british columbia', 'exshaw', 'dead mans flats', 'sunshine', 'sunshine village', 'norquay', 'kicking horse', 'rogers pass', 'castle junction', 'radium'],
    bc: { note: 'Past the BC border (Kicking Horse Pass to Golden and Rogers Pass), conditions come from DriveBC. Winter tires or chains are required on most BC highways until March 31.', url: DRIVEBC },
    tip: 'Banff National Park needs a Parks Canada pass to stop. Winter closures for avalanche control happen east of Golden and at Rogers Pass in BC.',
  },
  {
    id: 'calgary-medicine-hat', title: 'Calgary to Medicine Hat', to: 'Medicine Hat', shields: ['1'], highways: ['1'],
    km: 295, minutes: 180, route: 'Trans-Canada Highway 1 east through Strathmore, Bassano and Brooks',
    path: [[51.05, -113.93], [51.05, -113.6], [51.04, -113.4], [50.95, -112.95], [50.79, -112.47], [50.66, -112.15], [50.57, -111.9], [50.37, -111.45], [50.17, -111.0], [50.04, -110.68]],
    stops: [{ name: 'Calgary', at: 0 }, { name: 'Strathmore', at: 0.13 }, { name: 'Bassano', at: 0.4 }, { name: 'Brooks', at: 0.57 }, { name: 'Medicine Hat', at: 1 }],
    places: ['medicine hat', 'strathmore', 'gleichen', 'bassano', 'brooks', 'redcliff', 'swift current', 'regina', 'saskatchewan', 'winnipeg'],
    tip: 'Long open prairie: crosswinds and blowing snow are the usual winter problem, not heavy snowfall.',
  },
  {
    id: 'calgary-lethbridge', title: 'Calgary to Lethbridge', to: 'Lethbridge', shields: ['2', '3'], highways: ['2', '3', '2a'],
    km: 210, minutes: 135, route: 'Highway 2 south past Okotoks, High River and Fort Macleod, then Highway 3 east',
    path: [[50.89, -113.98], [50.79, -113.98], [50.73, -113.97], [50.58, -113.9], [50.35, -113.77], [50.18, -113.67], [50.03, -113.58], [49.87, -113.45], [49.73, -113.4], [49.72, -113.1], [49.7, -112.84]],
    stops: [{ name: 'Calgary', at: 0 }, { name: 'Okotoks', at: 0.08 }, { name: 'High River', at: 0.2 }, { name: 'Nanton', at: 0.33 }, { name: 'Claresholm', at: 0.5 }, { name: 'Fort Macleod', at: 0.75 }, { name: 'Lethbridge', at: 1 }],
    places: ['lethbridge', 'okotoks', 'high river', 'aldersyde', 'nanton', 'stavely', 'claresholm', 'granum', 'fort macleod', 'pincher creek', 'waterton', 'coaldale', 'taber', 'montana', 'great falls', 'cardston'],
    tip: 'Chinook winds can make the Nanton to Fort Macleod stretch hard for high vehicles even on dry roads.',
  },
  {
    id: 'calgary-drumheller', title: 'Calgary to Drumheller', to: 'Drumheller', shields: ['72', '9'], highways: ['72', '9'],
    km: 135, minutes: 90, route: 'Highway 2 north, Highway 72 east past Beiseker, then Highway 9',
    path: [[51.25, -113.99], [51.29, -113.75], [51.32, -113.55], [51.38, -113.35], [51.42, -113.05], [51.46, -112.71]],
    stops: [{ name: 'Calgary', at: 0 }, { name: 'Highway 72', at: 0.1 }, { name: 'Beiseker', at: 0.38 }, { name: 'Highway 9', at: 0.55 }, { name: 'Drumheller', at: 1 }],
    places: ['drumheller', 'beiseker', 'irricana', 'three hills', 'royal tyrrell'],
  },
  {
    id: 'calgary-cochrane', title: 'Calgary to Cochrane', to: 'Cochrane', shields: ['1A'], highways: ['1a'],
    km: 35, minutes: 30, route: 'Highway 1A (Crowchild Trail west) to Cochrane',
    path: [[51.13, -114.22], [51.155, -114.32], [51.18, -114.42], [51.19, -114.47]],
    stops: [{ name: 'Calgary', at: 0 }, { name: 'Cochrane', at: 1 }],
    places: ['cochrane', 'ghost lake', 'ghost'],
  },
  {
    id: 'kananaskis', title: 'Kananaskis Trail (Highway 40)', to: 'Kananaskis Village', shields: ['40'], highways: ['40'],
    km: 100, minutes: 70, route: 'Trans-Canada west, then Highway 40 south to Kananaskis Village and the winter gate',
    path: [[51.07, -115.03], [51.0, -115.05], [50.93, -115.13], [50.82, -115.15], [50.7, -115.08], [50.62, -115.0]],
    stops: [{ name: 'Highway 1', at: 0 }, { name: 'Kananaskis Village', at: 0.35 }, { name: 'Fortress Junction', at: 0.7 }, { name: 'Winter gate', at: 1 }],
    places: ['kananaskis', 'kananaskis village', 'nakiska', 'k country', 'kcountry', 'fortress', 'peter lougheed'],
    tip: 'Highway 40 south of Kananaskis Lakes Trail closes every winter from December 1 to June 15.',
  },
  {
    id: 'icefields-parkway', title: 'Icefields Parkway (Lake Louise to Jasper)', to: 'Jasper', shields: ['93'], highways: ['93'],
    km: 230, minutes: 180, route: 'Highway 93 north from Lake Louise past the Columbia Icefield to Jasper',
    path: [[51.45, -116.18], [51.72, -116.5], [51.97, -116.72], [52.22, -117.22], [52.45, -117.5], [52.7, -117.85], [52.88, -118.08]],
    stops: [{ name: 'Lake Louise', at: 0 }, { name: 'Saskatchewan Crossing', at: 0.35 }, { name: 'Columbia Icefield', at: 0.55 }, { name: 'Jasper', at: 1 }],
    places: ['jasper', 'icefields', 'icefields parkway', 'columbia icefield', 'saskatchewan crossing'],
    tip: 'No gas, food or phone signal for most of the Parkway in winter. Parks Canada can close it for avalanche control with little notice.',
  },
];

export const corridorById = (id: string | undefined) => CORRIDORS.find(c => c.id === id);

// ---------------------------------------------------------------------------
// Conditions
// ---------------------------------------------------------------------------

/** 0 good, 1 caution, 2 poor, 3 closed or travel not recommended; -1 no report. */
export type Level = -1 | 0 | 1 | 2 | 3;

export const LEVEL_LABEL: Record<Level, string> = { [-1]: 'No report', 0: 'Good', 1: 'Use caution', 2: 'Poor', 3: 'Closed or not advised' };
export const LEVEL_CLASS: Record<Level, string> = { [-1]: 'none', 0: 'good', 1: 'fair', 2: 'poor', 3: 'closed' };

/** 511 winter road wording ("Bare Dry", "Partly Snow Covered", "Travel Not Recommended") to a level. */
/** 511's shorthand ("Ptly Cvd Snw") in plain words ("Partly Covered Snow"). */
export function expandCondition(s: string): string {
  return s.replace(/\bPtly\b/gi, 'Partly').replace(/\bPchy\b/gi, 'Patchy').replace(/\bCvd\b/gi, 'Covered')
    .replace(/\bSnw\b/gi, 'Snow').replace(/\bWt\b/gi, 'Wet').replace(/\bCmpct\b/gi, 'Compact').replace(/\s+/g, ' ').trim();
}

export function conditionLevel(primary?: string | null, secondary: readonly string[] = [], visibility?: string | null): Level {
  const p = expandCondition(primary ?? '').toLowerCase();
  // Snow on the shoulder is normal all winter: it doesn't make a bare lane a caution.
  const extra = [...secondary.filter(x => !/^\s*shoulder/i.test(x)), visibility ?? ''].map(expandCondition).join(' ').toLowerCase();
  if (!p || /no report|not reported|unknown|no data/.test(p)) return /closed|not recommended/.test(extra) ? 3 : -1;
  let level: Level;
  if (/closed|not recommended|impassable/.test(p)) level = 3;
  else if (/partly|partial|patch|spots|track|wheel|frost/.test(p)) level = 1;
  else if (/ice|icy|snow|slush|covered|drift|compact/.test(p)) level = 2;
  else if (/wet|moist|damp/.test(p)) level = 0;
  else if (/bare|dry|good|normal/.test(p)) level = 0;
  else level = 1;
  if (level < 3 && /closed|not recommended/.test(extra)) level = 3;
  if (level < 2 && /black ice|whiteout|blowing snow|drifting/.test(extra)) level = 2;
  if (level < 1 && /poor|fog|reduced|\bice\b|icy|slush|slippery|snowing|packed snow/.test(extra)) level = 1;
  return level;
}

export interface HighwaySegment {
  id: string;
  road: string;
  where: string;
  condition: string;
  secondary: string[];
  visibility?: string;
  level: Level;
  /** Share of the way from the corridor's first point. */
  at: number;
  /** Unix ms. */
  updatedAt: number;
}

export interface HighwayEvent {
  id: string;
  road: string;
  direction?: string;
  text: string;
  kind: 'closure' | 'collision' | 'roadwork' | 'other';
  fullClosure: boolean;
  at: number;
  lat: number;
  lng: number;
  updatedAt: number;
}

export interface HighwayWeather {
  /** °C. */
  air?: number;
  pavement?: number;
  /** km/h. */
  wind?: number;
  at: number;
  updatedAt: number;
}

export interface CorridorSnapshot {
  level: Level;
  segments: HighwaySegment[];
  events: HighwayEvent[];
  weather: HighwayWeather[];
}

export interface HighwaysSnapshot {
  status: 'ok' | 'no_key' | 'error';
  /** Unix ms of the last successful 511 read. */
  updatedAt: number;
  source: string;
  corridors: Record<string, CorridorSnapshot>;
}

export function corridorLevel(segments: readonly HighwaySegment[], events: readonly HighwayEvent[]): Level {
  let level: Level = -1;
  for (const s of segments) if (s.level > level) level = s.level;
  if (events.some(e => e.fullClosure)) level = 3;
  else if (events.some(e => e.kind === 'collision') && level < 1) level = 1;
  return level;
}

/** One line for a card: "Snow covered near Red Deer", "Good the whole way". */
export function corridorHeadline(c: Corridor, snap: CorridorSnapshot | undefined): string {
  if (!snap || (!snap.segments.length && !snap.events.length)) return 'No 511 report for this route right now';
  const closure = snap.events.find(e => e.fullClosure);
  if (closure) return `Closure: ${closure.road}${closure.direction ? ` ${closure.direction.toLowerCase()}` : ''} near ${stopNear(c, closure.at)}`;
  const worst = [...snap.segments].sort((a, b) => b.level - a.level || a.at - b.at)[0];
  if (!worst || worst.level <= 0) {
    const crash = snap.events.find(e => e.kind === 'collision');
    return crash ? `Good roads, collision reported near ${stopNear(c, crash.at)}` : 'Good roads the whole way';
  }
  const bad = snap.segments.filter(s => s.level === worst.level);
  const a = stopNear(c, bad[0].at), b = stopNear(c, bad[bad.length - 1].at);
  return `${segmentLabel(worst)} ${a !== b ? `from ${a} to ${b}` : `near ${a}`}`;
}

/**
 * What made a stretch its level: "Bare Dry" with icy sections is a caution
 * because of the ice, so say "Icy Sections", not "Bare Dry".
 */
export function segmentLabel(s: Pick<HighwaySegment, 'condition' | 'secondary' | 'visibility' | 'level'>): string {
  if (conditionLevel(s.condition) >= s.level) return s.condition;
  const why = s.secondary.find(x => !/^\s*shoulder/i.test(x) && conditionLevel('Bare Dry', [x]) >= 1);
  if (why) return why;
  return s.visibility ? `${s.visibility} visibility` : s.condition;
}

/** The named stop closest to a point along the route. */
export function stopNear(c: Corridor, at: number): string {
  return [...c.stops].sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0]?.name ?? c.to;
}

// ---------------------------------------------------------------------------
// Geometry (used by the ingest job; exported for tests)
// ---------------------------------------------------------------------------

/** Google encoded polyline to points. */
export function decodePolyline(encoded: string): LatLng[] {
  const out: LatLng[] = [];
  let i = 0, lat = 0, lng = 0;
  while (i < encoded.length) {
    for (const which of [0, 1]) {
      let shift = 0, result = 0, b: number;
      do {
        if (i >= encoded.length) return out;
        b = encoded.charCodeAt(i++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (which === 0) lat += d; else lng += d;
    }
    out.push([lat / 1e5, lng / 1e5]);
  }
  return out;
}

const KM_PER_DEG = 111.32;
/** Flat-earth km offsets, plenty for a few hundred km of Alberta. */
function xy([lat, lng]: LatLng, lat0: number): [number, number] {
  return [lng * KM_PER_DEG * Math.cos(lat0 * Math.PI / 180), lat * KM_PER_DEG];
}

/** Distance (km) from a point to the corridor and how far along it (0..1) the nearest spot is. */
export function project(c: Pick<Corridor, 'path'>, p: LatLng): { km: number; at: number } {
  const lat0 = c.path[0][0];
  const pts = c.path.map(q => xy(q, lat0));
  const [px, py] = xy(p, lat0);
  const lens = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]));
  const total = lens.reduce((a, b) => a + b, 0) || 1;
  let best = { km: Infinity, at: 0 };
  let before = 0;
  for (let i = 0; i < lens.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const len = lens[i];
    const t = len ? Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / (len * len))) : 0;
    const km = Math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)));
    if (km < best.km) best = { km, at: (before + t * len) / total };
    before += len;
  }
  return best;
}

/**
 * Highway numbers a 511 roadway name refers to: "HWY-2", "Highway 2A",
 * "Hwy 1 (Trans-Canada)", "QEII", a bare "93". Empty when it names a
 * street or nothing we can read.
 */
export function highwayNumbers(name?: string | null): string[] {
  const n = (name ?? '').toLowerCase();
  const out = new Set<string>();
  for (const m of n.matchAll(/\b(?:hwy|highway|ab|alberta|route|rte|sh)\s*[-#]?\s*(\d{1,3}[a-z]?)\b/g)) out.add(m[1]);
  if (/^\s*(\d{1,3}[a-z]?)\s*$/.test(n)) out.add(n.trim());
  if (/trans[\s-]*canada|tch\b/.test(n)) out.add('1');
  if (/\bqe\s*(?:ii|2)\b|queen elizabeth/.test(n)) out.add('2');
  if (/icefields/.test(n)) out.add('93');
  if (/kananaskis trail/.test(n)) out.add('40');
  return [...out];
}

/**
 * Does a 511 item belong on this corridor? It must sit on the route's line,
 * and when its roadway name says which highway it is, that highway must be
 * one of the route's: a crossing road two km off Highway 2 isn't the QEII.
 */
export function onCorridor(c: Corridor, road: string | null | undefined, points: readonly LatLng[]): { at: number } | null {
  if (!points.length) return null;
  const nums = highwayNumbers(road);
  // Only numbered highways: a town street or a side road beside the route
  // (Tunnel Mountain Dr, Lac Beauvert Rd) closing is not the highway closing.
  if (!nums.length || !nums.some(x => c.highways.includes(x))) return null;
  // Named highway: within 4 km of our sketch of it. Unreadable name: stay tight.
  const buffer = 4;
  const hits = points.map(p => project(c, p)).filter(r => r.km <= buffer);
  if (hits.length < Math.ceil(points.length * 0.6)) return null;
  const at = hits.reduce((s, r) => s + r.at, 0) / hits.length;
  return { at };
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

const words = (q: string) => q.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/highway/g, ' highway ').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);

const ROAD_WORDS = new Set(['highway', 'highways', 'hwy', 'hwys', 'road', 'roads', 'conditions', 'condition', 'driving', 'drive', 'drivebc', '511', 'qe2', 'qeii', 'trans', 'transcanada', 'closure', 'closures', 'closed', 'route']);
const FILLER = new Set(['to', 'from', 'and', 'the', 'between', 'on', 'of', 'in', 'is', 'are', 'today', 'now', 'tonight', 'tomorrow', 'current', 'live', 'report', 'reports', 'status', 'update', 'updates', 'how', 'whats', 'what', 'canada', 'canadian', 'alberta', 'ab', 'yyc', 'winter', 'travel', 'trip', 'safe', 'traffic', 'w', 'e', 'n', 's', 'west', 'east', 'north', 'south', 'westbound', 'eastbound', 'northbound', 'southbound', 'wb', 'eb', 'nb', 'sb', 'map', 'cameras', 'camera', 'weather']);

export interface HighwayAnswer {
  corridors: Corridor[];
  /** "road conditions" with no route: the overview answers. */
  overview: boolean;
  /** "edmonton to calgary": show the far end first. */
  reverse: boolean;
}

/**
 * "edmonton to calgary highway", "calgary to banff roads", "trans highway 1 w",
 * "qe2", "highway 2 north", "road conditions". Null for anything else, so a
 * lone "banff" or "edmonton" stays an ordinary search.
 */
export function highwayAnswerFor(q: string): HighwayAnswer | null {
  const w = words(q);
  if (!w.length) return null;
  // Calgary streets named after the towns they lead to are not the drive there.
  const text = ` ${w.join(' ')} `.replace(/ (?:edmonton|banff|cochrane) trail /g, ' street ');
  const roadWord = w.some(x => ROAD_WORDS.has(x)) || /\b(?:trans canada|transcanada)\b/.test(text);
  const toWord = w.includes('to') || w.includes('from') || w.includes('between');

  // Places named, in the order typed.
  const named: { c: Corridor; pos: number }[] = [];
  for (const c of CORRIDORS) {
    for (const p of c.places) {
      const pos = text.indexOf(` ${p} `);
      if (pos >= 0) { named.push({ c, pos }); break; }
    }
  }
  const calgaryPos = text.indexOf(' calgary ');

  // Highway numbers typed: "highway 2", "hwy 1a", "1 w", "qe2".
  const nums = new Set<string>();
  for (const m of text.matchAll(/\b(?:highway|hwy|ab|route)\s*(\d{1,3}a?)\b/g)) nums.add(m[1]);
  if (/\b(?:qe2|qeii|qe ii|queen elizabeth)\b/.test(text)) nums.add('2');
  if (/\b(?:trans canada|transcanada|tch)\b/.test(text) || (w.includes('trans') && roadWord)) nums.add('1');
  if (/\bicefields\b/.test(text)) nums.add('93');
  const dir = /\b(?:w|west|westbound|wb)\b/.test(text) ? 'w' : /\b(?:e|east|eastbound|eb)\b/.test(text) ? 'e'
    : /\b(?:n|north|northbound|nb)\b/.test(text) ? 'n' : /\b(?:s|south|southbound|sb)\b/.test(text) ? 's' : '';

  // With no road word, only a bare "calgary to banff" counts: "things to do in banff" is not a drive.
  let leftover = text;
  for (const c of CORRIDORS) for (const p of c.places) leftover = leftover.replaceAll(` ${p} `, ' ');
  const bareTrip = toWord && (calgaryPos >= 0 || named.length >= 2)
    && words(leftover).every(x => FILLER.has(x) || x === 'calgary');

  let corridors: Corridor[] = [];
  if (named.length && (roadWord || bareTrip)) corridors = [...new Map(named.map(n => [n.c.id, n.c])).values()];
  else if (nums.size && roadWord) {
    const byNum = CORRIDORS.filter(c => c.highways.some(h => nums.has(h)));
    // "1 w" is Banff, "1 e" Medicine Hat; "2 n" Edmonton, "2 s" Lethbridge. No direction: both.
    const ends: Record<string, string> = nums.has('1') ? { w: 'calgary-banff', e: 'calgary-medicine-hat' } : nums.has('2') ? { n: 'calgary-edmonton', s: 'calgary-lethbridge' } : {};
    const chosen = ends[dir];
    corridors = chosen ? byNum.filter(c => c.id === chosen || !Object.values(ends).includes(c.id)) : byNum;
  }
  if (corridors.length) {
    const reverse = named.length === 1 && calgaryPos >= 0 && named[0].pos < calgaryPos;
    return { corridors: corridors.slice(0, 3), overview: false, reverse };
  }
  // Nothing route-specific: "road conditions", "highway conditions", "highways", "511".
  const rest = w.filter(x => !FILLER.has(x) && x !== 'calgary');
  const generic = rest.length > 0 && rest.every(x => ROAD_WORDS.has(x) || x === 'report') && rest.some(x => x !== 'route' && x !== 'drive' && x !== 'driving' && x !== 'closed');
  return generic && (rest.includes('highway') || rest.includes('highways') || rest.includes('hwy') || rest.includes('conditions') || rest.includes('condition') || rest.includes('511') || rest.includes('roads') || rest.includes('qe2') || rest.includes('qeii'))
    ? { corridors: [], overview: true, reverse: false } : null;
}

/** "1 h 10" / "45 min". */
export function driveTime(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

/** "12 min ago", "3 h ago". */
export function agoLabel(ms: number, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - ms) / 60000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}
