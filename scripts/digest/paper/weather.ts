/**
 * Weather for CalgaryWatch emails: fetch, validate, shape. No rendering here
 * (see weatherRender.ts) and no reader data ever leaves the process.
 *
 * Ground rule (emailv4/weather/PLAN.md): weather is only fetched numbers and
 * fetched words. Any failure (timeout, 429, 5xx, wrong shape, stale issue,
 * out-of-range values) yields `null`, and every renderer then returns ''. A
 * send is never blocked or delayed by more than about 20 s by weather.
 *
 * Every number comes from Environment and Climate Change Canada (MSC), under
 * the Open Government Licence - Canada. Sources, verified with curl on
 * 2027-01-01:
 * - Forecast, normals, sunrise / sunset: the Calgary city page (ab-52,
 *   s0000047), one request: MSC GeoMet OGC API
 *   `citypageweather-realtime/items/ab-52` (JSON). If that fails or is stale
 *   (the API has served weeks-old pages for some cities), the same page as
 *   MSC Datamart XML: `dd.weather.gc.ca/today/citypage_weather/AB/{HH}/`
 *   (timestamped file names, so the hour folder is listed first). The old
 *   fixed path `citypage_weather/xml/AB/s0000047_e.xml` answers 404 now.
 *   The city page is a 7-day *period* forecast (Today, Tonight, Saturday,
 *   Saturday night, ...) plus 24 hourly rows; there is no 7-day hourly data.
 * - Warnings: MSC GeoMet `weather-alerts` filtered to `feature_id=fea1-1961`
 *   (the "City of Calgary" public forecast zone). The ingest's bbox also
 *   catches Rocky View zones, which must never be called "in effect for Calgary".
 *
 * Calgary is UTC-6 all year (src/lib/calgaryTz.ts), so Calgary wall-clock math
 * here is a fixed offset, same as src/lib/sky.ts sunTimes().
 */

import { sunTimes } from '../../../src/lib/sky.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const CALGARY_POINT = { lat: 51.0447, lng: -114.0719 } as const;
/** Calgary is UTC-6 year-round. */
export const CALGARY_OFFSET_MS = -6 * 3600_000;
export const CALGARY_OFFSET_SECONDS = -21600;

export const ECCC_ALERTS_URL = 'https://api.weather.gc.ca/collections/weather-alerts/items';
/** The Calgary city page on MSC GeoMet (JSON). */
export const ECCC_CITYPAGE_URL = 'https://api.weather.gc.ca/collections/citypageweather-realtime/items/ab-52';
/** The same city page on MSC Datamart (XML), one folder per UTC hour. */
export const ECCC_DATAMART_DIR = 'https://dd.weather.gc.ca/today/citypage_weather/AB';
/** GeoMet id and Datamart site code of the Calgary city page. */
export const ECCC_CITYPAGE_ID = 'ab-52';
export const ECCC_SITE_CODE = 's0000047';
/** "City of Calgary" public standard forecast zone (CLC 072400). */
export const ECCC_CALGARY_ZONE = 'fea1-1961';
/** Where every warning links (same page the site links). */
export const ECCC_WARNINGS_PAGE = 'https://weather.gc.ca/warnings/index_e.html?prov=ab';
/** A city page issued longer ago than this is stale: say nothing rather than print an old forecast. */
export const MAX_FORECAST_AGE_MS = 18 * 3600_000;

/** Generic client name: no personal address in the User-Agent. */
const USER_AGENT = 'CalgaryWatch-email/1.0';
/** Fewer surviving days than this and the week block is dropped. */
export const MIN_WEEK_DAYS = 5;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Glyph files under brand/email-marks/weather (ink + night twins, and a colour cut). */
export type GlyphKey = 'sun' | 'partsun' | 'cloud' | 'snow' | 'rain' | 'wind' | 'chinook';
export type PrecipKind = 'snow' | 'rain' | null;

export interface Sky {
  /** ECCC's own abbreviated words, sentence case: "Mainly sunny", "Chance of flurries". Untrusted text: always escape. */
  word: string;
  glyph: GlyphKey;
  precip: PrecipKind;
}

/** One ECCC forecast period: a day ("Saturday", high) or a night ("Saturday night", low). */
export interface PeriodForecast {
  part: 'day' | 'night';
  /** Calgary date the period belongs to (a night is filed under its evening). */
  date: string;
  weekday: Weekday;
  /** ECCC's period name: "Today", "Tonight", "Saturday", "Saturday night". */
  name: string;
  /** The high (day) or low (night), whole degrees C. */
  temp: number;
  sky: Sky;
  /** ECCC icon code, 0-48, when given. */
  icon: number | null;
  /** 0-100, only when ECCC states one ("40 percent chance of flurries"). */
  precipChance: number | null;
  /** Coldest wind chill ECCC gives for the period, when it gives one. */
  windChill: number | null;
  /** Snow accumulation ECCC gives for the period, cm. */
  snowCm: number | null;
  windMax: number | null;
  gustMax: number | null;
  /** Direction of the strongest wind, degrees (where it blows from). */
  windDir: number | null;
}

export interface DayForecast {
  /** Calgary date, YYYY-MM-DD. */
  date: string;
  /** "Mon" .. "Sun". */
  weekday: Weekday;
  /** Day of month, 1-31. */
  dayOfMonth: number;
  /** 0-11. */
  month: number;
  /** The day period's sky. */
  sky: Sky;
  /** Day period high, whole degrees C. */
  high: number;
  /**
   * The following night's low. null for the last day of the forecast (ECCC
   * ends on a day period). Can be above the high (a warming night).
   */
  low: number | null;
  /** Coldest wind chill of the day / night period, when ECCC gives one. */
  windChillDay: number | null;
  windChillNight: number | null;
  /** The day period's stated chance of precipitation, 0-100, or null. */
  precipChance: number | null;
  /** Day + night snow accumulation, cm, when ECCC gives one. */
  snowCm: number | null;
  windMax: number | null;
  gustMax: number | null;
  /** Direction of the day's strongest wind, degrees (meteorological). */
  windDir: number | null;
  /** Epoch ms (ECCC's for the page's own date, else computed by sky.ts sunTimes()). */
  sunrise: number | null;
  sunset: number | null;
  day: PeriodForecast;
  night: PeriodForecast | null;
}

export interface HourForecast {
  /** Epoch ms of the hour start. */
  at: number;
  /** Calgary date of the hour, YYYY-MM-DD. */
  date: string;
  /** Calgary hour, 0-23. */
  hour: number;
  temp: number;
  windChill: number | null;
  sky: Sky | null;
  /** ECCC "likelihood of precipitation", 0-100. */
  precipChance: number | null;
}

export interface WeekForecast {
  source: 'eccc';
  /** Epoch ms ECCC issued the forecast (stamped into the block). */
  issuedAt: number;
  /** Epoch ms of the fetch. */
  fetchedAt: number;
  /** The city page's site (ECCC's Calgary point). */
  point: { lat: number; lng: number };
  days: DayForecast[];
  /** Every period in order, including a leading "Tonight" that has no day. */
  periods: PeriodForecast[];
  /** ECCC's hourly rows: the next 24 hours only. */
  hours: HourForecast[];
}

export type WarningType = 'warning' | 'watch' | 'advisory' | 'statement';

export interface WeatherWarning {
  id: string;
  /** Sentence case, e.g. "Extreme cold warning". Untrusted text: always escape. */
  name: string;
  type: WarningType;
  issued: number | null;
  expires: number | null;
  /** ECCC risk colour, ordering only (never a colour in the design). */
  risk: 'red' | 'orange' | 'yellow' | null;
  zone: string;
}

export interface Normals { high: number; low: number }

/** Everything a renderer needs. Each part is independently optional. */
export interface WeatherData {
  forecast: WeekForecast | null;
  /** null = the fetch failed (say nothing); [] = fetched, nothing in effect. */
  warnings: WeatherWarning[] | null;
  normals: Normals | null;
}

export const NO_WEATHER: WeatherData = { forecast: null, warnings: null, normals: null };

export type Weekday = 'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';
export const WEEKDAYS: Weekday[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAY_LONG: Record<Weekday, string> = {
  Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday',
};
export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// ---------------------------------------------------------------------------
// Calgary clock (fixed UTC-6)
// ---------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, '0');
const localOf = (ms: number) => new Date(ms + CALGARY_OFFSET_MS);

/** Calgary date of an instant, YYYY-MM-DD. */
export function calgaryDate(ms: number): string {
  const d = localOf(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Calgary hour (0-23) and minute of an instant. */
export function calgaryClock(ms: number): { hour: number; minute: number } {
  const d = localOf(ms);
  return { hour: d.getUTCHours(), minute: d.getUTCMinutes() };
}

/** Weekday of a YYYY-MM-DD date. */
export function weekdayOf(date: string): Weekday {
  const [y, m, d] = date.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** YYYY-MM-DD plus n days. */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

// ---------------------------------------------------------------------------
// ECCC icon codes
// ---------------------------------------------------------------------------

/**
 * ECCC weather icon codes (weather.gc.ca/weathericons/NN.gif) to our glyphs.
 * 00-19 are day icons, 30-39 the night twins, 40-48 special. The words always
 * come from ECCC's own text; the glyph is decoration (alt="").
 */
const ICON_GLYPH: Record<number, GlyphKey | 'mixed'> = {
  0: 'sun', 1: 'partsun', 2: 'partsun', 3: 'cloud', 4: 'cloud', 5: 'partsun',
  6: 'rain', 7: 'mixed', 8: 'snow', 9: 'rain', 10: 'cloud', 11: 'mixed', 12: 'rain', 13: 'rain', 14: 'rain',
  15: 'mixed', 16: 'snow', 17: 'snow', 18: 'snow', 19: 'rain', 22: 'partsun', 23: 'cloud', 24: 'cloud',
  25: 'snow', 26: 'snow', 27: 'rain', 28: 'rain',
  30: 'cloud', 31: 'cloud', 32: 'cloud', 33: 'cloud', 34: 'cloud', 35: 'cloud', 36: 'rain', 37: 'mixed', 38: 'snow', 39: 'rain',
  40: 'snow', 41: 'wind', 42: 'wind', 43: 'wind', 44: 'cloud', 45: 'wind', 46: 'rain', 47: 'rain', 48: 'wind',
};

/** Every icon code ECCC documents (00-48, minus the unused ones). */
export const ECCC_ICON_CODES = new Set(Object.keys(ICON_GLYPH).map(Number));

/** Sentence case, single spaces, no control characters, at most 60 characters. */
function cleanWords(s: string): string {
  const clean = s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).trim();
  return clean ? clean[0].toUpperCase() + clean.slice(1) : '';
}

/**
 * A sky from ECCC's words and icon. Mixed icons (rain or snow) and unknown
 * icons decide by the words, then by the temperature. Night never gets the
 * sun glyph (there is no moon in the set).
 */
export function skyFromEccc(words: string, icon: number | null, options: { temp?: number | null; night?: boolean } = {}): Sky | null {
  const word = cleanWords(words);
  if (!word) return null;
  const snowy = /snow|flurr|ice pellet|blizzard/i.test(word);
  const wet = /rain|shower|drizzle|thunder|hail/i.test(word);
  const byTemp = (): GlyphKey => ((options.temp ?? 0) <= 0 ? 'snow' : 'rain');
  let glyph: GlyphKey;
  const mapped = icon !== null ? ICON_GLYPH[icon] : undefined;
  if (mapped === 'mixed' || (!mapped && snowy && wet)) glyph = snowy && !wet ? 'snow' : wet && !snowy ? 'rain' : byTemp();
  else if (mapped) glyph = mapped;
  else glyph = snowy ? 'snow' : wet ? 'rain' : /wind/i.test(word) ? 'wind' : /sun/i.test(word) ? 'partsun' : 'cloud';
  if (options.night && (glyph === 'sun' || glyph === 'partsun')) glyph = 'cloud';
  const precip: PrecipKind = glyph === 'snow' ? 'snow' : glyph === 'rain' ? 'rain' : snowy ? 'snow' : wet ? 'rain' : null;
  return { word, glyph, precip };
}

// ---------------------------------------------------------------------------
// Parsing + validation
// ---------------------------------------------------------------------------

const num = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && /^\s*[-+]?\d+(\.\d+)?\s*$/.test(v)) return Number(v);
  return null;
};
const inRange = (v: number | null, lo: number, hi: number): v is number => v !== null && v >= lo && v <= hi;
/** Whole degrees, never "-0". */
export const roundTemp = (v: number): number => { const r = Math.round(v); return r === 0 ? 0 : r; };
const optIn = (v: unknown, lo: number, hi: number): number | null => { const n = num(v); return inRange(n, lo, hi) ? n : null; };
const tempOf = (v: unknown): number | null => { const n = optIn(v, -55, 45); return n === null ? null : roundTemp(n); };
const chillOf = (v: unknown): number | null => { const n = optIn(v, -75, 10); return n === null ? null : roundTemp(n); };

/** A city page reduced to what both encodings (JSON, XML) carry. */
export interface RawCityPage {
  /** "ab-52" (GeoMet) or "s0000047" (Datamart). */
  site: string;
  issuedAt: number;
  periods: RawPeriod[];
  hours: RawHour[];
  sunrise: number | null;
  sunset: number | null;
  normals: { high: number | null; low: number | null };
}

export interface RawPeriod {
  /** textForecastName: "Today", "Tonight", "Saturday night". */
  name: string;
  /** The period's own label: "Friday", "Friday night". */
  value: string;
  temps: { cls: string; value: unknown }[];
  abbr: string;
  icon: unknown;
  /** Stated POP, when the encoding has the field (XML). */
  pop: unknown;
  /** Full forecast words (POP is read from "40 percent chance" here too). */
  text: string;
  windChillText: string;
  windChill: unknown[];
  snow: unknown;
  winds: { speed: unknown; gust: unknown; bearing: unknown }[];
}

export interface RawHour { at: number; temp: unknown; windChill: unknown; condition: string; icon: unknown; lop: unknown }

const en = (v: unknown): unknown => (v && typeof v === 'object' && 'en' in (v as object) ? (v as { en: unknown }).en : v);
const str = (v: unknown): string => { const x = en(v); return typeof x === 'string' ? x : typeof x === 'number' ? String(x) : ''; };
const arr = <T = unknown>(v: unknown): T[] => (Array.isArray(v) ? v as T[] : v && typeof v === 'object' ? [v as T] : []);
type J = Record<string, unknown>;
const obj = (v: unknown): J => (v && typeof v === 'object' && !Array.isArray(v) ? v as J : {});

/** The GeoMet JSON city page (`citypageweather-realtime/items/ab-52`) as a RawCityPage, or null. */
export function readCityPageJson(json: unknown): RawCityPage | null {
  const f = obj(json);
  const p = obj(f.properties);
  const fg = obj(p.forecastGroup);
  if (!Array.isArray(fg.forecasts)) return null;
  const issuedAt = Date.parse(str(fg.timestamp) || (typeof p.lastUpdated === 'string' ? p.lastUpdated : ''));
  if (!Number.isFinite(issuedAt)) return null;
  const periods: RawPeriod[] = (fg.forecasts as unknown[]).map((x) => {
    const o = obj(x);
    const per = obj(o.period);
    const ab = obj(o.abbreviatedForecast);
    const wc = obj(o.windChill);
    const acc = arr<J>(obj(o.precipitation).accumulation).find((a) => /snow/i.test(str(a.name)));
    const amount = obj(acc?.amount);
    return {
      name: str(per.textForecastName),
      value: str(per.value),
      temps: arr<J>(obj(o.temperatures).temperature).map((t) => ({ cls: str(t.class), value: en(t.value) })),
      abbr: str(ab.textSummary),
      icon: en(obj(ab.icon).value),
      pop: en(obj(ab.pop).value ?? ab.pop),
      text: [str(o.textSummary), str(o.cloudPrecip)].join(' '),
      windChillText: str(wc.textSummary),
      windChill: arr(wc.calculated).map((c) => en(obj(c).value ?? c)),
      snow: acc && /cm/i.test(str(amount.units) || 'cm') ? en(amount.value) : null,
      winds: arr<J>(obj(o.winds).periods).map((w) => ({ speed: en(obj(w.speed).value), gust: en(obj(w.gust).value), bearing: en(obj(w.bearing).value) })),
    };
  });
  const hours: RawHour[] = arr<J>(obj(p.hourlyForecastGroup).hourlyForecasts).map((h) => ({
    at: Date.parse(typeof h.timestamp === 'string' ? h.timestamp : str(h.timestamp)),
    temp: en(obj(h.temperature).value),
    windChill: en(obj(h.windChill).value),
    condition: str(h.condition),
    icon: en(obj(h.iconCode).value),
    lop: en(obj(h.lop).value),
  }));
  const rs = obj(p.riseSet);
  const normals = { high: null as number | null, low: null as number | null };
  for (const t of arr<J>(obj(fg.regionalNormals).temperature)) {
    const v = tempOf(en(t.value));
    if (str(t.class) === 'high') normals.high = v;
    if (str(t.class) === 'low') normals.low = v;
  }
  const rise = Date.parse(str(rs.sunrise));
  const set = Date.parse(str(rs.sunset));
  return {
    site: typeof f.id === 'string' ? f.id : '',
    issuedAt, periods, hours,
    sunrise: Number.isFinite(rise) ? rise : null,
    sunset: Number.isFinite(set) ? set : null,
    normals,
  };
}

// --- A small reader for the Datamart XML (one fixed, documented schema; no dependency) ---

const XML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const xmlText = (s: string): string => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/<[^>]*>/g, '')
  .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') { const c = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(c) && c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; }
    return XML_ENTITIES[e.toLowerCase()] ?? m;
  })
  .trim();

interface XmlEl { attrs: Record<string, string>; inner: string }

/** Every `<tag ...>...</tag>` (or self-closing) directly in `xml`, in order. Tags in this schema never nest in themselves. */
function xmlAll(xml: string, tag: string): XmlEl[] {
  const out: XmlEl[] = [];
  const re = new RegExp(`<${tag}(?=[\\s>/])([^>]*?)(/>|>([\\s\\S]*?)</${tag}>)`, 'g');
  for (const m of xml.matchAll(re)) {
    const attrs: Record<string, string> = {};
    for (const a of m[1].matchAll(/([\w:-]+)="([^"]*)"/g)) attrs[a[1]] = xmlText(a[2]);
    out.push({ attrs, inner: m[3] ?? '' });
  }
  return out;
}
const xmlOne = (xml: string, tag: string): XmlEl | null => xmlAll(xml, tag)[0] ?? null;
const xmlVal = (xml: string, tag: string): string => { const e = xmlOne(xml, tag); return e ? xmlText(e.inner) : ''; };

/** `<dateTime name=".." zone="UTC">` as epoch ms, from its `timeStamp` (YYYYMMDDHHMMSS). */
function xmlUtc(xml: string, name: string): number | null {
  const el = xmlAll(xml, 'dateTime').find((d) => d.attrs.name === name && d.attrs.zone === 'UTC');
  const m = el ? /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?$/.exec(xmlVal(el.inner, 'timeStamp')) : null;
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)) : null;
}

/** The Datamart XML city page (`..._MSC_CitypageWeather_s0000047_en.xml`) as a RawCityPage, or null. */
export function readCityPageXml(xml: unknown): RawCityPage | null {
  if (typeof xml !== 'string' || !/<siteData[\s>]/.test(xml)) return null;
  const fgEl = xmlOne(xml, 'forecastGroup');
  if (!fgEl) return null;
  const fg = fgEl.inner;
  const issuedAt = xmlUtc(fg, 'forecastIssue');
  if (issuedAt === null) return null;
  const site = xmlAll(xmlOne(xml, 'location')?.inner ?? '', 'name')[0]?.attrs.code ?? '';
  const periods: RawPeriod[] = xmlAll(fg, 'forecast').map(({ inner: f }) => {
    const per = xmlOne(f, 'period');
    const ab = xmlOne(f, 'abbreviatedForecast')?.inner ?? '';
    const wc = xmlOne(f, 'windChill')?.inner ?? '';
    const acc = xmlAll(xmlOne(f, 'precipitation')?.inner ?? '', 'accumulation').find((a) => /snow/i.test(xmlVal(a.inner, 'name')));
    const amount = acc ? xmlOne(acc.inner, 'amount') : null;
    return {
      name: per?.attrs.textForecastName ?? '',
      value: per ? xmlText(per.inner) : '',
      temps: xmlAll(xmlOne(f, 'temperatures')?.inner ?? '', 'temperature').map((t) => ({ cls: t.attrs.class ?? '', value: xmlText(t.inner) })),
      abbr: xmlVal(ab, 'textSummary'),
      icon: xmlVal(ab, 'iconCode'),
      pop: xmlVal(ab, 'pop'),
      text: [xmlText(xmlAll(f, 'textSummary')[0]?.inner ?? ''), xmlVal(xmlOne(f, 'cloudPrecip')?.inner ?? '', 'textSummary')].join(' '),
      windChillText: xmlVal(wc, 'textSummary'),
      windChill: xmlAll(wc, 'calculated').map((c) => xmlText(c.inner)),
      snow: amount && /cm/i.test(amount.attrs.units ?? 'cm') ? xmlText(amount.inner) : null,
      winds: xmlAll(xmlOne(f, 'winds')?.inner ?? '', 'wind').map(({ inner: w }) => ({ speed: xmlVal(w, 'speed'), gust: xmlVal(w, 'gust'), bearing: xmlVal(w, 'bearing') })),
    };
  });
  const hourly = xmlOne(xml, 'hourlyForecastGroup')?.inner ?? '';
  const hours: RawHour[] = xmlAll(hourly, 'hourlyForecast').map(({ attrs, inner: h }) => {
    const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(attrs.dateTimeUTC ?? '');
    return {
      at: m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : Number.NaN,
      temp: xmlVal(h, 'temperature'),
      windChill: xmlVal(h, 'windChill'),
      condition: xmlVal(h, 'condition'),
      icon: xmlVal(h, 'iconCode'),
      lop: xmlVal(h, 'lop'),
    };
  });
  const normals = { high: null as number | null, low: null as number | null };
  for (const t of xmlAll(xmlOne(fg, 'regionalNormals')?.inner ?? '', 'temperature')) {
    if (t.attrs.class === 'high') normals.high = tempOf(xmlText(t.inner));
    if (t.attrs.class === 'low') normals.low = tempOf(xmlText(t.inner));
  }
  const riseSet = xmlOne(xml, 'riseSet')?.inner ?? '';
  return { site, issuedAt, periods, hours, sunrise: xmlUtc(riseSet, 'sunrise'), sunset: xmlUtc(riseSet, 'sunset'), normals };
}

const WEEKDAY_BY_NAME: Record<string, Weekday> = {
  sunday: 'Sun', monday: 'Mon', tuesday: 'Tue', wednesday: 'Wed', thursday: 'Thu', friday: 'Fri', saturday: 'Sat',
};

/** Stated POP: the field when present, else "40 percent chance" in ECCC's words (the JSON drops the field). */
function popOf(p: RawPeriod): number | null {
  const field = optIn(p.pop, 0, 100);
  if (field !== null) return Math.round(field);
  let best: number | null = null;
  for (const m of p.text.matchAll(/\b(\d{1,3}) percent chance\b/gi)) {
    const v = Number(m[1]);
    if (v >= 0 && v <= 100 && (best === null || v > best)) best = v;
  }
  return best;
}

/** Coldest wind chill: the calculated values and every "minus N" in the wind chill words. */
function windChillOf(p: RawPeriod): number | null {
  const vals = p.windChill.map(chillOf).filter((v): v is number => v !== null);
  for (const m of p.windChillText.matchAll(/\bminus (\d{1,2})\b/gi)) vals.push(-Number(m[1]));
  return vals.length ? Math.min(...vals) : null;
}

/** ECCC forecast bearings are in tens of degrees ("27" = 270); plain degrees are left alone. */
const bearingOf = (v: unknown): number | null => {
  const n = optIn(v, 0, 360);
  if (n === null) return null;
  return n <= 36 ? (n * 10) % 360 : n;
};

function periodOf(p: RawPeriod, date: string, part: 'day' | 'night'): PeriodForecast | null {
  const want = part === 'day' ? 'high' : 'low';
  const t = p.temps.find((x) => x.cls === want) ?? p.temps[0];
  const temp = t ? tempOf(t.value) : null;
  if (temp === null) return null;
  const iconNum = num(p.icon);
  const icon = iconNum !== null && ECCC_ICON_CODES.has(iconNum) ? iconNum : null;
  const sky = skyFromEccc(p.abbr, icon, { temp, night: part === 'night' });
  if (!sky) return null;
  const winds = p.winds.map((w) => ({ speed: optIn(w.speed, 0, 200), gust: optIn(w.gust, 0, 250), dir: bearingOf(w.bearing) }));
  const strongest = winds.filter((w) => w.speed !== null).sort((a, b) => (b.speed as number) - (a.speed as number))[0];
  const gusts = winds.map((w) => w.gust).filter((g): g is number => g !== null && g > 0);
  const snow = optIn(p.snow, 0, 300);
  return {
    part, date, weekday: weekdayOf(date), name: cleanWords(p.name) || (part === 'night' ? 'Night' : 'Day'),
    temp, sky, icon,
    precipChance: popOf(p),
    windChill: windChillOf(p),
    snowCm: snow !== null && snow > 0 ? snow : null,
    windMax: strongest?.speed ?? null,
    gustMax: gusts.length ? Math.max(...gusts) : null,
    windDir: strongest?.dir ?? null,
  };
}

/**
 * Turn a city page into the week model. Returns null unless it is Calgary's
 * page, issued within MAX_FORECAST_AGE_MS of `now`, with periods whose
 * weekdays run in order from the issue date, and at least MIN_WEEK_DAYS days
 * with a high from Calgary `today` on. A single unreadable period is dropped
 * rather than printed blank (its day loses that half).
 */
export function cityPageForecast(raw: RawCityPage | null, options: { now: number }): WeekForecast | null {
  if (!raw) return null;
  if (raw.site !== ECCC_CITYPAGE_ID && raw.site !== ECCC_SITE_CODE) return null;
  if (!(raw.issuedAt <= options.now + 3600_000 && options.now - raw.issuedAt <= MAX_FORECAST_AGE_MS)) return null;
  const issueDate = calgaryDate(raw.issuedAt);
  const periods: PeriodForecast[] = [];
  let prevDate: string | null = null;
  let prevPart: 'day' | 'night' | null = null;
  for (const p of raw.periods) {
    const m = /^\s*(sunday|monday|tuesday|wednesday|thursday|friday|saturday)(\s+night)?\s*$/i.exec(p.value);
    if (!m) return null; // unknown period label: do not guess dates
    const wd = WEEKDAY_BY_NAME[m[1].toLowerCase()];
    const part: 'day' | 'night' = m[2] ? 'night' : 'day';
    let date: string | null = null;
    if (prevDate === null) {
      date = [issueDate, addDays(issueDate, 1), addDays(issueDate, -1)].find((d) => weekdayOf(d) === wd) ?? null;
    } else if (prevPart === 'day' && part === 'night' && weekdayOf(prevDate) === wd) {
      date = prevDate;
    } else if (prevPart === 'night' && part === 'day' && weekdayOf(addDays(prevDate, 1)) === wd) {
      date = addDays(prevDate, 1);
    }
    if (date === null) return null; // out of order: the whole page is suspect
    prevDate = date;
    prevPart = part;
    const period = periodOf(p, date, part);
    if (period) periods.push(period);
  }
  const today = calgaryDate(options.now);
  const days: DayForecast[] = [];
  for (const d of periods.filter((x) => x.part === 'day' && x.date >= today)) {
    const night = periods.find((x) => x.part === 'night' && x.date === d.date) ?? null;
    const sun = raw.sunrise !== null && raw.sunset !== null && calgaryDate(raw.sunrise) === d.date
      ? { rise: raw.sunrise, set: raw.sunset }
      : sunTimes(new Date(Date.parse(`${d.date}T18:00:00Z`))); // noon in Calgary
    const snow = (d.snowCm ?? 0) + (night?.snowCm ?? 0);
    days.push({
      date: d.date,
      weekday: d.weekday,
      dayOfMonth: Number(d.date.slice(8, 10)),
      month: Number(d.date.slice(5, 7)) - 1,
      sky: d.sky,
      high: d.temp,
      low: night?.temp ?? null,
      windChillDay: d.windChill,
      windChillNight: night?.windChill ?? null,
      precipChance: d.precipChance,
      snowCm: snow > 0 ? snow : null,
      windMax: [d.windMax, night?.windMax ?? null].reduce<number | null>((a, b) => (b === null ? a : a === null ? b : Math.max(a, b)), null),
      gustMax: [d.gustMax, night?.gustMax ?? null].reduce<number | null>((a, b) => (b === null ? a : a === null ? b : Math.max(a, b)), null),
      windDir: d.windDir,
      sunrise: sun?.rise ?? null,
      sunset: sun?.set ?? null,
      day: d,
      night,
    });
  }
  // Dates come from ECCC's own labels, so a dropped period leaves a gap, never a shift.
  if (days.length < MIN_WEEK_DAYS) return null;

  const hours: HourForecast[] = [];
  for (const h of raw.hours) {
    const temp = tempOf(h.temp);
    if (!Number.isFinite(h.at) || temp === null || h.at % 3600_000 !== 0) continue;
    const { hour } = calgaryClock(h.at);
    const iconNum = num(h.icon);
    const icon = iconNum !== null && ECCC_ICON_CODES.has(iconNum) ? iconNum : null;
    const date = calgaryDate(h.at);
    const day = days.find((d) => d.date === date);
    const night = day?.sunset != null && day.sunrise != null ? (h.at >= day.sunset || h.at < day.sunrise) : (hour < 8 || hour >= 17);
    const lop = optIn(h.lop, 0, 100);
    hours.push({ at: h.at, date, hour, temp, windChill: chillOf(h.windChill), sky: skyFromEccc(h.condition, icon, { temp, night }), precipChance: lop === null ? null : Math.round(lop) });
  }
  return { source: 'eccc', issuedAt: raw.issuedAt, fetchedAt: options.now, point: { ...CALGARY_POINT }, days, periods: periods.filter((p) => p.date >= today), hours };
}

/** Regional normals from a city page (`forecastGroup.regionalNormals`). */
export function cityPageNormals(raw: RawCityPage | null): Normals | null {
  if (!raw) return null;
  const { high, low } = raw.normals;
  return high !== null && low !== null && low <= high ? { high, low } : null;
}

/** GeoMet JSON city page straight to the week model (tests, previews). */
export const parseCityPageJson = (json: unknown, options: { now: number }): WeekForecast | null => cityPageForecast(readCityPageJson(json), options);
/** Datamart XML city page straight to the week model. */
export const parseCityPageXml = (xml: unknown, options: { now: number }): WeekForecast | null => cityPageForecast(readCityPageXml(xml), options);
/** Regional normals from the GeoMet JSON city page. */
export const parseEcccNormals = (json: unknown): Normals | null => cityPageNormals(readCityPageJson(json));

// ---------------------------------------------------------------------------
// ECCC warnings
// ---------------------------------------------------------------------------

interface EcccAlertFeature { id?: unknown; properties?: Record<string, unknown> }

const sentenceCase = (s: string) => {
  const clean = s.replace(/\s+/g, ' ').trim();
  return clean ? clean[0].toUpperCase() + clean.slice(1).toLowerCase() : clean;
};
const RISK_ORDER = { red: 0, orange: 1, yellow: 2 } as const;
const TYPE_ORDER: Record<WarningType, number> = { warning: 0, watch: 1, advisory: 2, statement: 3 };

/**
 * Active ECCC alerts for the City of Calgary zone, most severe first.
 * Ended / cancelled / expired ones and other zones are dropped.
 * Returns null when the payload is not a FeatureCollection.
 */
export function parseEcccAlerts(json: unknown, options: { now: number }): WeatherWarning[] | null {
  if (!json || typeof json !== 'object') return null;
  const fc = json as { type?: unknown; features?: unknown };
  if (fc.type !== 'FeatureCollection' || !Array.isArray(fc.features)) return null;
  const out = new Map<string, WeatherWarning>();
  for (const f of fc.features as EcccAlertFeature[]) {
    const p = f?.properties ?? {};
    const zone = typeof p.feature_id === 'string' ? p.feature_id : '';
    if (zone !== ECCC_CALGARY_ZONE) continue;
    const status = String(p.status_en ?? '').toLowerCase();
    if (status === 'ended' || status === 'cancelled') continue;
    const type = String(p.alert_type ?? '').toLowerCase() as WarningType;
    if (!(type in TYPE_ORDER)) continue;
    const rawName = typeof p.alert_name_en === 'string' ? p.alert_name_en : '';
    if (!rawName.trim()) continue;
    const expires = typeof p.expiration_datetime === 'string' ? Date.parse(p.expiration_datetime) : Number.NaN;
    if (Number.isFinite(expires) && expires <= options.now) continue;
    const issued = typeof p.publication_datetime === 'string' ? Date.parse(p.publication_datetime) : Number.NaN;
    const riskRaw = String(p.risk_colour_en ?? '').toLowerCase();
    const w: WeatherWarning = {
      id: String(f.id ?? `${zone}-${rawName}`),
      name: sentenceCase(rawName).slice(0, 80),
      type,
      issued: Number.isFinite(issued) ? issued : null,
      expires: Number.isFinite(expires) ? expires : null,
      risk: riskRaw === 'red' || riskRaw === 'orange' || riskRaw === 'yellow' ? riskRaw : null,
      zone,
    };
    // ECCC repeats one alert per language / update: keep the latest per name.
    const key = `${w.type}:${w.name}`;
    const prev = out.get(key);
    if (!prev || (w.issued ?? 0) > (prev.issued ?? 0)) out.set(key, w);
  }
  return [...out.values()].sort((a, b) =>
    TYPE_ORDER[a.type] - TYPE_ORDER[b.type]
    || (a.risk ? RISK_ORDER[a.risk] : 3) - (b.risk ? RISK_ORDER[b.risk] : 3)
    || (a.expires ?? Infinity) - (b.expires ?? Infinity));
}

// ---------------------------------------------------------------------------
// Fetching
// ---------------------------------------------------------------------------

export type Fetcher = (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<{
  ok: boolean; status: number; headers: { get(name: string): string | null }; json(): Promise<unknown>; text?(): Promise<string>;
}>;

export interface FetchOptions {
  fetch?: Fetcher;
  /** Per-attempt timeout. Default 5 s. */
  timeoutMs?: number;
  /** Retries after the first attempt, only on 429 / 5xx / network / timeout. Default 1. */
  retries?: number;
  /** Wait before a retry. Default 2 s. */
  backoffMs?: number;
  /** Called with one line per request, for the send log / audit. */
  log?: (line: string) => void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET with timeout + bounded retry. Never throws: null on any failure or a body of the wrong kind. */
async function getBody(url: string, kind: 'json' | 'text', options: FetchOptions = {}): Promise<unknown | null> {
  const doFetch: Fetcher = options.fetch ?? (globalThis.fetch as unknown as Fetcher);
  const tries = 1 + Math.max(0, options.retries ?? 1);
  const host = (() => { try { return new URL(url).host; } catch { return 'bad-url'; } })();
  for (let attempt = 1; attempt <= tries; attempt++) {
    let retryable = true;
    // Our own (ref'd) timer: AbortSignal.timeout() is unref'd, so a hung socket
    // in a script with nothing else pending could end the process mid-await.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('weather timeout')), options.timeoutMs ?? 5000);
    try {
      const res = await doFetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: kind === 'json' ? 'application/json' : 'application/xml,text/xml,text/html' },
        signal: controller.signal,
      });
      if (res.ok) {
        const type = res.headers.get('content-type') ?? '';
        if (kind === 'json') {
          if (!/json/i.test(type)) { options.log?.(`weather: ${host} answered ${type || 'no content type'}`); return null; }
          return await res.json();
        }
        if (!/xml|html|text/i.test(type) || typeof res.text !== 'function') { options.log?.(`weather: ${host} answered ${type || 'no content type'}`); return null; }
        return await res.text();
      }
      retryable = res.status === 429 || res.status >= 500;
      options.log?.(`weather: ${host} HTTP ${res.status} (attempt ${attempt})`);
    } catch (error) {
      options.log?.(`weather: ${host} ${controller.signal.aborted ? 'timeout' : (error as Error)?.name ?? 'error'} (attempt ${attempt})`);
    } finally {
      clearTimeout(timer);
    }
    if (!retryable || attempt === tries) break;
    await sleep(options.backoffMs ?? 2000);
  }
  return null;
}

/** GET JSON with timeout + bounded retry. Never throws: null on any failure. */
export const getJson = (url: string, options: FetchOptions = {}): Promise<unknown | null> => getBody(url, 'json', options);
/** GET XML / HTML text with timeout + bounded retry. Never throws: null on any failure. */
export const getText = (url: string, options: FetchOptions = {}): Promise<string | null> => getBody(url, 'text', options) as Promise<string | null>;

export const ecccAlertsUrl = (): string => `${ECCC_ALERTS_URL}?f=json&feature_id=${ECCC_CALGARY_ZONE}&limit=50`;
export const ecccCityPageUrl = (): string => `${ECCC_CITYPAGE_URL}?f=json`;
/** The Datamart folder for one UTC hour (files are named `<UTC stamp>_MSC_CitypageWeather_<site>_en.xml`). */
export const datamartHourUrl = (utcHour: number): string => `${ECCC_DATAMART_DIR}/${String(utcHour).padStart(2, '0')}/`;

/** The newest English Calgary file named in a Datamart folder listing, or null. */
export function latestDatamartFile(listing: string | null): string | null {
  if (!listing) return null;
  const names = [...listing.matchAll(new RegExp(`href="(\\d{8}T\\d{6}(?:\\.\\d+)?Z_MSC_CitypageWeather_${ECCC_SITE_CODE}_en\\.xml)"`, 'g'))].map((m) => m[1]);
  return names.sort().pop() ?? null;
}

/** A fetched city page, in whichever encoding answered. */
export interface CityPage { raw: RawCityPage; via: 'geomet' | 'datamart' }

/**
 * The Calgary city page: GeoMet JSON first (one request); if that fails or
 * does not validate (stale issue, wrong site, bad shape), the Datamart XML
 * for this UTC hour or the two before it (ECCC writes a new file each time the
 * page changes, so the current hour can still be empty just after it turns).
 */
export async function fetchCityPage(now: number, options: FetchOptions = {}): Promise<CityPage | null> {
  const json = await getJson(ecccCityPageUrl(), options);
  const viaApi = readCityPageJson(json);
  if (viaApi && cityPageForecast(viaApi, { now })) return { raw: viaApi, via: 'geomet' };
  options.log?.(`weather: GeoMet city page ${json === null ? 'unavailable' : 'failed validation'}, trying Datamart`);
  const hourNow = new Date(now).getUTCHours();
  // The hour folders hold a rolling day, so just after 00:00 UTC the previous
  // day's 23 and 22 folders are the ones with a file (QA round 2).
  for (let back = 0; back <= 2; back++) {
    const dir = datamartHourUrl((hourNow - back + 24) % 24);
    const file = latestDatamartFile(await getText(dir, { ...options, retries: 0 }));
    if (!file) continue;
    const raw = readCityPageXml(await getText(`${dir}${file}`, options));
    if (raw && cityPageForecast(raw, { now })) return { raw, via: 'datamart' };
    options.log?.('weather: Datamart city page failed validation');
    return null;
  }
  options.log?.('weather: no Datamart city page in the last hours');
  return null;
}

export async function fetchForecast(now: number, options: FetchOptions = {}): Promise<WeekForecast | null> {
  const page = await fetchCityPage(now, options);
  return page ? cityPageForecast(page.raw, { now }) : null;
}

export async function fetchWarnings(now: number, options: FetchOptions = {}): Promise<WeatherWarning[] | null> {
  const json = await getJson(ecccAlertsUrl(), options);
  return json === null ? null : parseEcccAlerts(json, { now });
}

// ---------------------------------------------------------------------------
// Per-run cache
// ---------------------------------------------------------------------------

export interface WeatherRun {
  /** The Calgary forecast (the city page is city-wide: every email is labelled Calgary). */
  forecast(): Promise<WeekForecast | null>;
  warnings(): Promise<WeatherWarning[] | null>;
  normals(): Promise<Normals | null>;
  /** All three, fetched in parallel, once. */
  data(): Promise<WeatherData>;
  /** How many network calls this run actually made (for the audit log). */
  readonly requests: number;
  /** Which encoding served the city page, once it has been fetched. */
  readonly via: CityPage['via'] | null;
}

/**
 * One per send run. Every reader shares the same promises, so a run makes two
 * requests in the normal case (city page, warnings), and a few more only when
 * GeoMet fails and the Datamart copy is tried.
 *
 *   const weather = createWeatherRun({ now: Date.now(), log: console.log });
 *   const data = await weather.data();   // once, before the reader loop
 */
export function createWeatherRun(options: FetchOptions & { now: number; enabled?: boolean }): WeatherRun {
  let page: Promise<CityPage | null> | null = null;
  let forecast: Promise<WeekForecast | null> | null = null;
  let normals: Promise<Normals | null> | null = null;
  let warnings: Promise<WeatherWarning[] | null> | null = null;
  let requests = 0;
  let via: CityPage['via'] | null = null;
  const base: Fetcher = options.fetch ?? (globalThis.fetch as unknown as Fetcher);
  const counted: Fetcher = (url, init) => { requests++; return base(url, init); };
  const opts: FetchOptions = { ...options, fetch: counted };
  const off = options.enabled === false;
  const cityPage = (): Promise<CityPage | null> => {
    page ??= fetchCityPage(options.now, opts).then((p) => { via = p?.via ?? null; return p; }).catch(() => null);
    return page;
  };
  const run: WeatherRun = {
    forecast() {
      if (off) return Promise.resolve(null);
      forecast ??= cityPage().then((p) => (p ? cityPageForecast(p.raw, { now: options.now }) : null)).catch(() => null);
      return forecast;
    },
    warnings() {
      if (off) return Promise.resolve(null);
      warnings ??= fetchWarnings(options.now, opts).catch(() => null);
      return warnings;
    },
    normals() {
      if (off) return Promise.resolve(null);
      normals ??= cityPage().then((p) => (p ? cityPageNormals(p.raw) : null)).catch(() => null);
      return normals;
    },
    async data() {
      const [forecast, w, n] = await Promise.all([run.forecast(), run.warnings(), run.normals()]);
      return { forecast, warnings: w, normals: n };
    },
    get requests() { return requests; },
    get via() { return via; },
  };
  return run;
}

// ---------------------------------------------------------------------------
// Selection helpers
// ---------------------------------------------------------------------------

export const dayOn = (forecast: WeekForecast | null | undefined, date: string): DayForecast | null =>
  forecast?.days.find((d) => d.date === date) ?? null;

/**
 * The Mon-Sun week the Monday brief looks ahead to: this week when today
 * (Calgary) is Monday, otherwise the coming Monday to Sunday. Returns the days
 * the forecast has, in order (fewer than 7 near the edge of the range).
 */
export function weekAheadDays(forecast: WeekForecast | null | undefined, now: number): DayForecast[] {
  if (!forecast) return [];
  const today = calgaryDate(now);
  const dow = WEEKDAYS.indexOf(weekdayOf(today)); // 0 Sun .. 6 Sat
  // A Tuesday is a late Monday run (GitHub has started the 09:00 cron up to
  // 21 h late): still this week, from today, not next week's empty range (QA round 2).
  const monday = dow === 1 ? today : dow === 2 ? addDays(today, -1) : addDays(today, ((8 - dow) % 7) || 7);
  const out: DayForecast[] = [];
  for (let i = 0; i < 7; i++) { const d = dayOn(forecast, addDays(monday, i)); if (d) out.push(d); }
  return out;
}

/**
 * The Fri-Sun weekend a Thursday (or Monday "Your week") email is about.
 * Mon-Thu: the coming Fri, Sat, Sun. Fri-Sun: what is left of this weekend
 * from today (Calgary date, so a late Sunday UTC run is still Sunday here).
 */
export function weekendDays(forecast: WeekForecast | null | undefined, now: number): DayForecast[] {
  if (!forecast) return [];
  const today = calgaryDate(now);
  const dow = WEEKDAYS.indexOf(weekdayOf(today));
  let dates: string[];
  if (dow === 5) dates = [today, addDays(today, 1), addDays(today, 2)];
  else if (dow === 6) dates = [today, addDays(today, 1)];
  else if (dow === 0) dates = [today];
  else { const fri = addDays(today, 5 - dow); dates = [fri, addDays(fri, 1), addDays(fri, 2)]; }
  return dates.map((d) => dayOn(forecast, d)).filter((d): d is DayForecast => d !== null);
}

export interface EventWeather {
  /** The day the event starts on (Calgary date), when the forecast has its day period. */
  day: DayForecast | null;
  /** ECCC's hourly row for the start, when the start is inside the next 24 hours. */
  hour: HourForecast | null;
  /**
   * The ECCC period the start falls in: the day period before sunset, the
   * night period from sunset, and the previous night in the small hours.
   */
  period: PeriodForecast | null;
  /** True when the start is at or after that day's sunset. */
  afterSunset: boolean;
}

/** Forecast for an event start (epoch ms). Null outside the forecast range. */
export function forecastForEvent(forecast: WeekForecast | null | undefined, start: number): EventWeather | null {
  if (!forecast || !Number.isFinite(start)) return null;
  const date = calgaryDate(start);
  const day = dayOn(forecast, date);
  const { hour: clockHour } = calgaryClock(start);
  const sunset = day?.sunset ?? sunTimes(new Date(start))?.set ?? null;
  const afterSunset = sunset !== null ? start >= sunset : clockHour >= 17;
  const find = (part: 'day' | 'night', on: string) => forecast.periods.find((p) => p.part === part && p.date === on) ?? null;
  const period = clockHour < 6 ? find('night', addDays(date, -1)) : afterSunset ? find('night', date) : find('day', date);
  const nearest = Math.round(start / 3600_000) * 3600_000;
  const hour = forecast.hours.find((h) => h.at === nearest) ?? null;
  if (!period && !hour) return null;
  return { day, hour, period, afterSunset };
}

/** The temperature a reader dresses for at the start: wind chill first, then the hour, else the period's. */
export function eventFeels(ew: EventWeather | null | undefined): number | null {
  if (!ew) return null;
  if (ew.hour) return ew.hour.windChill ?? ew.hour.temp;
  if (ew.period) return ew.period.windChill ?? ew.period.temp;
  return null;
}

/** Active warnings and watches (what alerts and the weekend ever show). */
export const majorWarnings = (warnings: WeatherWarning[] | null | undefined): WeatherWarning[] =>
  (warnings ?? []).filter((w) => w.type === 'warning' || w.type === 'watch');

/** Warnings, watches and advisories (what the Monday / Your week block shows). */
export const blockWarnings = (warnings: WeatherWarning[] | null | undefined): WeatherWarning[] =>
  (warnings ?? []).filter((w) => w.type !== 'statement');

// ---------------------------------------------------------------------------
// Pick rules (PLAN.md 4.2)
// ---------------------------------------------------------------------------

export interface PickFacts {
  /** Listing tags, as stored. */
  tags?: string[];
  /** Markets: true for an outdoor market (i.e. a market that is not marketDays.isIndoor()). */
  outdoorMarket?: boolean;
  /** Start, epoch ms. */
  start: number;
  /** Venue outside Calgary (Cochrane, Okotoks, Canmore): the city forecast does not apply. */
  outsideCity?: boolean;
}

export const taggedOutdoor = (tags: string[] | undefined): boolean => (tags ?? []).some((t) => /^outdoors?$/i.test(t.trim()));
export const taggedIndoor = (tags: string[] | undefined): boolean => (tags ?? []).some((t) => /^indoors?$/i.test(t.trim()));

/**
 * Whether a pick gets a per-pick weather line: tagged outdoor, an outdoor
 * market, or starting at/after sunset. Never for venues outside the city.
 */
export function pickGetsWeather(forecast: WeekForecast | null | undefined, pick: PickFacts): EventWeather | null {
  if (pick.outsideCity) return null;
  const ew = forecastForEvent(forecast, pick.start);
  if (!ew || (!ew.hour && !ew.period)) return null;
  return taggedOutdoor(pick.tags) || pick.outdoorMarket === true || ew.afterSunset ? ew : null;
}

/** Wind chill (or temperature) at or below this at a going / hero pick earns the one "dress warm" line. */
export const DRESS_WARM_AT = -15;

/**
 * Index of the one pick (going or hero, in email order) that gets the
 * "Dress warm" line, or -1. At most once per email.
 */
export function dressWarmIndex(forecast: WeekForecast | null | undefined, picks: (PickFacts & { going?: boolean; hero?: boolean })[]): number {
  return picks.findIndex((p) => {
    if (!p.going && !p.hero) return false;
    const feels = eventFeels(pickGetsWeather(forecast, p));
    return feels !== null && feels <= DRESS_WARM_AT;
  });
}
