/**
 * Weather for CalgaryWatch emails: fetch, validate, shape. No rendering here
 * (see weatherRender.ts) and no reader data ever leaves the process.
 *
 * Ground rule (emailv4/weather/PLAN.md): weather is only fetched numbers and
 * fetched words. Any failure (timeout, 429, 5xx, wrong shape, wrong offset,
 * out-of-range values) yields `null`, and every renderer then returns ''. A
 * send is never blocked or delayed by more than about 12 s by weather.
 *
 * Sources, verified with curl on 2027-01-01:
 * - Forecast: Open-Meteo (the site's own source, src/hooks/useCalgaryWeather.ts)
 *   https://api.open-meteo.com/v1/forecast, timezone America/Edmonton, asserted
 *   to be UTC-6 (`utc_offset_seconds === -21600`). If a stale server ever
 *   answers UTC-7 we retry once with `Etc/GMT+6`, else drop the section.
 * - Warnings: Environment and Climate Change Canada, MSC GeoMet OGC API,
 *   `weather-alerts` filtered to `feature_id=fea1-1961` (the "City of Calgary"
 *   public forecast zone). The ingest's bbox also catches Rocky View zones,
 *   which must never be called "in effect for Calgary".
 * - Normals: ECCC city page `citypageweather-realtime/items/ab-52`
 *   (`forecastGroup.regionalNormals`).
 *
 * Calgary is UTC-6 all year (src/lib/calgaryTz.ts), so Calgary wall-clock math
 * here is a fixed offset, same as src/lib/sky.ts sunTimes().
 */

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const CALGARY_POINT = { lat: 51.0447, lng: -114.0719 } as const;
/** Calgary is UTC-6 year-round. */
export const CALGARY_OFFSET_MS = -6 * 3600_000;
export const CALGARY_OFFSET_SECONDS = -21600;

export const OPEN_METEO_URL = 'https://api.open-meteo.com/v1/forecast';
export const ECCC_ALERTS_URL = 'https://api.weather.gc.ca/collections/weather-alerts/items';
export const ECCC_CITYPAGE_URL = 'https://api.weather.gc.ca/collections/citypageweather-realtime/items/ab-52';
/** "City of Calgary" public standard forecast zone (CLC 072400). */
export const ECCC_CALGARY_ZONE = 'fea1-1961';
/** Where every warning links (same page the site links). */
export const ECCC_WARNINGS_PAGE = 'https://weather.gc.ca/warnings/index_e.html?prov=ab';

/** Generic client name: no personal address in the User-Agent. */
const USER_AGENT = 'CalgaryWatch-email/1.0';
const DAILY_FIELDS = [
  'weather_code', 'temperature_2m_max', 'temperature_2m_min', 'apparent_temperature_max', 'apparent_temperature_min',
  'precipitation_probability_max', 'precipitation_sum', 'snowfall_sum', 'wind_speed_10m_max', 'wind_gusts_10m_max',
  'wind_direction_10m_dominant', 'sunrise', 'sunset',
] as const;
const HOURLY_FIELDS = ['temperature_2m', 'apparent_temperature', 'weather_code', 'precipitation_probability'] as const;
/** 8 days so a Sunday-evening run still covers the whole Mon-Sun week ahead. */
const FORECAST_DAYS = 8;
/** Fewer surviving days than this and the week block is dropped. */
export const MIN_WEEK_DAYS = 5;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Glyph files under brand/email-marks/weather (ink + night twins, and a colour cut). */
export type GlyphKey = 'sun' | 'partsun' | 'cloud' | 'snow' | 'rain' | 'wind' | 'chinook';
export type PrecipKind = 'snow' | 'rain' | null;

export interface Sky {
  /** Plain words, sentence case: "Mainly sunny", "Snow", "Flurries". */
  word: string;
  glyph: GlyphKey;
  precip: PrecipKind;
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
  code: number;
  sky: Sky;
  /** Rounded whole degrees C. */
  high: number;
  low: number;
  feelsHigh: number | null;
  feelsLow: number | null;
  /** 0-100, or null when the model gave none. */
  precipChance: number | null;
  precipMm: number | null;
  snowCm: number | null;
  windMax: number | null;
  gustMax: number | null;
  /** Dominant direction, degrees (meteorological, where the wind blows from). */
  windDir: number | null;
  /** Epoch ms, when given. */
  sunrise: number | null;
  sunset: number | null;
}

export interface HourForecast {
  /** Epoch ms of the hour start. */
  at: number;
  /** Calgary date of the hour, YYYY-MM-DD. */
  date: string;
  /** Calgary hour, 0-23. */
  hour: number;
  temp: number;
  feels: number | null;
  code: number | null;
  precipChance: number | null;
}

export interface WeekForecast {
  source: 'open-meteo';
  /** Epoch ms of the fetch (stamped into the block). */
  fetchedAt: number;
  /** The grid point that was requested (never a reader's raw home). */
  point: { lat: number; lng: number };
  days: DayForecast[];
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

/** Epoch ms of a Calgary wall-clock "YYYY-MM-DDTHH:MM" (Open-Meteo local times). */
export function fromCalgaryLocal(local: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return Number.NaN;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - CALGARY_OFFSET_MS;
}

// ---------------------------------------------------------------------------
// WMO codes
// ---------------------------------------------------------------------------

/**
 * WMO weather interpretation code (Open-Meteo) to plain words and a glyph.
 * Words follow Environment Canada's vocabulary ("Mainly sunny", "Flurries")
 * so the email reads like the forecast Calgarians already know. Night hours
 * never get the sun glyph (there is no moon in the set): clear nights use cloud.
 */
export function skyFor(code: number, options: { night?: boolean } = {}): Sky {
  const night = options.night === true;
  const clear = (word: string, nightWord: string, glyph: GlyphKey): Sky =>
    ({ word: night ? nightWord : word, glyph: night ? 'cloud' : glyph, precip: null });
  switch (true) {
    case code === 0: return clear('Sunny', 'Clear', 'sun');
    case code === 1: return clear('Mainly sunny', 'Mainly clear', 'partsun');
    case code === 2: return clear('Mix of sun and cloud', 'Partly cloudy', 'partsun');
    case code === 3: return { word: 'Cloudy', glyph: 'cloud', precip: null };
    case code === 45 || code === 48: return { word: 'Fog', glyph: 'cloud', precip: null };
    case code >= 51 && code <= 55: return { word: 'Drizzle', glyph: 'rain', precip: 'rain' };
    case code === 56 || code === 57: return { word: 'Freezing drizzle', glyph: 'rain', precip: 'rain' };
    case code >= 61 && code <= 65: return { word: code === 61 ? 'Light rain' : code === 65 ? 'Heavy rain' : 'Rain', glyph: 'rain', precip: 'rain' };
    case code === 66 || code === 67: return { word: 'Freezing rain', glyph: 'rain', precip: 'rain' };
    case code === 71: return { word: 'Flurries', glyph: 'snow', precip: 'snow' };
    case code === 73: return { word: 'Snow', glyph: 'snow', precip: 'snow' };
    case code === 75: return { word: 'Heavy snow', glyph: 'snow', precip: 'snow' };
    case code === 77: return { word: 'Snow', glyph: 'snow', precip: 'snow' };
    case code >= 80 && code <= 82: return { word: 'Showers', glyph: 'rain', precip: 'rain' };
    case code === 85: return { word: 'Flurries', glyph: 'snow', precip: 'snow' };
    case code === 86: return { word: 'Snow showers', glyph: 'snow', precip: 'snow' };
    case code === 95: return { word: 'Thunderstorms', glyph: 'rain', precip: 'rain' };
    case code === 96 || code === 99: return { word: 'Thunderstorms with hail', glyph: 'rain', precip: 'rain' };
    default: return { word: 'Cloudy', glyph: 'cloud', precip: null };
  }
}

/** Known WMO codes. Anything else fails validation rather than print a guess. */
export const WMO_CODES = new Set([0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]);

// ---------------------------------------------------------------------------
// Parsing + validation
// ---------------------------------------------------------------------------

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const inRange = (v: number | null, lo: number, hi: number) => v !== null && v >= lo && v <= hi;
/** Whole degrees, never "-0". */
export const roundTemp = (v: number): number => { const r = Math.round(v); return r === 0 ? 0 : r; };
const optIn = (v: unknown, lo: number, hi: number): number | null => { const n = num(v); return inRange(n, lo, hi) ? n : null; };

interface OpenMeteoJson {
  utc_offset_seconds?: unknown;
  daily?: Record<string, unknown[]>;
  hourly?: Record<string, unknown[]>;
}

/**
 * Parse and validate an Open-Meteo response. Returns null unless it is the
 * right shape at UTC-6 with at least MIN_WEEK_DAYS usable consecutive days
 * starting on Calgary `today` (or tomorrow, for a fetch made just before midnight).
 * Single bad days are dropped rather than printed blank.
 */
export function parseOpenMeteo(json: unknown, options: { now: number; point?: { lat: number; lng: number } }): WeekForecast | null {
  if (!json || typeof json !== 'object') return null;
  const j = json as OpenMeteoJson;
  if (j.utc_offset_seconds !== CALGARY_OFFSET_SECONDS) return null;
  const daily = j.daily;
  if (!daily || !Array.isArray(daily.time)) return null;
  const times = daily.time;
  const today = calgaryDate(options.now);
  const first = typeof times[0] === 'string' ? times[0] : '';
  if (first !== today && first !== addDays(today, -1) && first !== addDays(today, 1)) return null;

  const col = (k: string, i: number) => (Array.isArray(daily[k]) ? daily[k][i] : undefined);
  const days: DayForecast[] = [];
  for (let i = 0; i < times.length; i++) {
    const date = times[i];
    if (typeof date !== 'string' || date !== addDays(first, i)) return null; // must be consecutive
    const code = num(col('weather_code', i));
    const hi = num(col('temperature_2m_max', i));
    const lo = num(col('temperature_2m_min', i));
    if (code === null || !WMO_CODES.has(code) || !inRange(hi, -55, 45) || !inRange(lo, -55, 45) || (lo as number) > (hi as number)) continue;
    const rise = typeof col('sunrise', i) === 'string' ? fromCalgaryLocal(col('sunrise', i) as string) : Number.NaN;
    const set = typeof col('sunset', i) === 'string' ? fromCalgaryLocal(col('sunset', i) as string) : Number.NaN;
    const pop = optIn(col('precipitation_probability_max', i), 0, 100);
    days.push({
      date,
      weekday: weekdayOf(date),
      dayOfMonth: Number(date.slice(8, 10)),
      month: Number(date.slice(5, 7)) - 1,
      code,
      sky: skyFor(code),
      high: roundTemp(hi as number),
      low: roundTemp(lo as number),
      feelsHigh: (() => { const v = optIn(col('apparent_temperature_max', i), -70, 50); return v === null ? null : roundTemp(v); })(),
      feelsLow: (() => { const v = optIn(col('apparent_temperature_min', i), -70, 50); return v === null ? null : roundTemp(v); })(),
      precipChance: pop === null ? null : Math.round(pop),
      precipMm: optIn(col('precipitation_sum', i), 0, 500),
      snowCm: optIn(col('snowfall_sum', i), 0, 300),
      windMax: optIn(col('wind_speed_10m_max', i), 0, 200),
      gustMax: optIn(col('wind_gusts_10m_max', i), 0, 200),
      windDir: optIn(col('wind_direction_10m_dominant', i), 0, 360),
      sunrise: Number.isFinite(rise) ? rise : null,
      sunset: Number.isFinite(set) ? set : null,
    });
  }
  // Drop days already over (a fetch from before midnight), keep from today.
  const kept = days.filter((d) => d.date >= today);
  if (kept.length < MIN_WEEK_DAYS) return null;

  const hours: HourForecast[] = [];
  const hourly = j.hourly;
  if (hourly && Array.isArray(hourly.time)) {
    const h = (k: string, i: number) => (Array.isArray(hourly[k]) ? hourly[k][i] : undefined);
    for (let i = 0; i < hourly.time.length; i++) {
      const local = hourly.time[i];
      if (typeof local !== 'string') continue;
      const at = fromCalgaryLocal(local);
      const temp = num(h('temperature_2m', i));
      if (!Number.isFinite(at) || !inRange(temp, -55, 45)) continue;
      const code = num(h('weather_code', i));
      const feels = optIn(h('apparent_temperature', i), -70, 50);
      const pop = optIn(h('precipitation_probability', i), 0, 100);
      hours.push({
        at,
        date: local.slice(0, 10),
        hour: Number(local.slice(11, 13)),
        temp: roundTemp(temp as number),
        feels: feels === null ? null : roundTemp(feels),
        code: code !== null && WMO_CODES.has(code) ? code : null,
        precipChance: pop === null ? null : Math.round(pop),
      });
    }
  }
  return { source: 'open-meteo', fetchedAt: options.now, point: options.point ?? { ...CALGARY_POINT }, days: kept, hours };
}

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

/** Regional normals from the ECCC city page (`forecastGroup.regionalNormals`). */
export function parseEcccNormals(json: unknown): Normals | null {
  const p = (json as { properties?: { forecastGroup?: { regionalNormals?: { temperature?: unknown } } } })?.properties;
  const temps = p?.forecastGroup?.regionalNormals?.temperature;
  if (!Array.isArray(temps)) return null;
  let high: number | null = null;
  let low: number | null = null;
  for (const t of temps as { class?: { en?: unknown }; value?: { en?: unknown } }[]) {
    const v = typeof t?.value?.en === 'number' ? t.value.en : Number(t?.value?.en);
    if (!Number.isFinite(v) || v < -55 || v > 45) continue;
    if (t?.class?.en === 'high') high = roundTemp(v);
    if (t?.class?.en === 'low') low = roundTemp(v);
  }
  return high !== null && low !== null && low <= high ? { high, low } : null;
}

// ---------------------------------------------------------------------------
// Fetching
// ---------------------------------------------------------------------------

export type Fetcher = (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<{ ok: boolean; status: number; headers: { get(name: string): string | null }; json(): Promise<unknown> }>;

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

/** GET JSON with timeout + bounded retry. Never throws: null on any failure. */
export async function getJson(url: string, options: FetchOptions = {}): Promise<unknown | null> {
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
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: controller.signal,
      });
      if (res.ok) {
        const type = res.headers.get('content-type') ?? '';
        if (!/json/i.test(type)) { options.log?.(`weather: ${host} answered ${type || 'no content type'}`); return null; }
        return await res.json();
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

export function openMeteoUrl(point: { lat: number; lng: number }, timezone = 'America/Edmonton'): string {
  const q = new URLSearchParams({
    latitude: point.lat.toFixed(4),
    longitude: point.lng.toFixed(4),
    daily: DAILY_FIELDS.join(','),
    hourly: HOURLY_FIELDS.join(','),
    timezone,
    forecast_days: String(FORECAST_DAYS),
  });
  return `${OPEN_METEO_URL}?${q.toString()}`;
}

export const ecccAlertsUrl = (): string => `${ECCC_ALERTS_URL}?f=json&feature_id=${ECCC_CALGARY_ZONE}&limit=50`;
export const ecccCityPageUrl = (): string => `${ECCC_CITYPAGE_URL}?f=json`;

export async function fetchForecast(point: { lat: number; lng: number }, now: number, options: FetchOptions = {}): Promise<WeekForecast | null> {
  const json = await getJson(openMeteoUrl(point), options);
  if (json === null) return null;
  const parsed = parseOpenMeteo(json, { now, point });
  if (parsed) return parsed;
  // A server with stale tzdata may answer America/Edmonton as UTC-7: ask once more with the fixed zone.
  if ((json as OpenMeteoJson)?.utc_offset_seconds !== CALGARY_OFFSET_SECONDS) {
    options.log?.('weather: Open-Meteo offset was not UTC-6, retrying with Etc/GMT+6');
    const again = await getJson(openMeteoUrl(point, 'Etc/GMT+6'), { ...options, retries: 0 });
    return again === null ? null : parseOpenMeteo(again, { now, point });
  }
  options.log?.('weather: Open-Meteo response failed validation');
  return null;
}

export async function fetchWarnings(now: number, options: FetchOptions = {}): Promise<WeatherWarning[] | null> {
  const json = await getJson(ecccAlertsUrl(), options);
  return json === null ? null : parseEcccAlerts(json, { now });
}

export async function fetchNormals(options: FetchOptions = {}): Promise<Normals | null> {
  const json = await getJson(ecccCityPageUrl(), options);
  return json === null ? null : parseEcccNormals(json);
}

// ---------------------------------------------------------------------------
// Per-run cache + coarse grid
// ---------------------------------------------------------------------------

/** ~5.5 km north-south. */
export const GRID_LAT_DEG = 0.05;
/** ~4.9 km east-west at Calgary's latitude. */
export const GRID_LNG_DEG = 0.07;

/**
 * Snap a point to the centre of its ~5 km grid cell, so a reader's home is
 * never sent to a weather API and nearby readers share one request. Returns
 * the city point for anything that is not a finite coordinate.
 */
export function snapToGrid(point: { lat: number; lng: number } | null | undefined): { lat: number; lng: number } {
  if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng) || Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180) {
    return { ...CALGARY_POINT };
  }
  const cell = (v: number, step: number) => Number(((Math.floor(v / step) + 0.5) * step).toFixed(4));
  return { lat: cell(point.lat, GRID_LAT_DEG), lng: cell(point.lng, GRID_LNG_DEG) };
}

export interface WeatherRun {
  /** Forecast for a grid cell; default the city point (what every email uses today). */
  forecast(point?: { lat: number; lng: number } | null): Promise<WeekForecast | null>;
  warnings(): Promise<WeatherWarning[] | null>;
  normals(): Promise<Normals | null>;
  /** All three for the city point, fetched in parallel, once. */
  data(point?: { lat: number; lng: number } | null): Promise<WeatherData>;
  /** How many network calls this run actually made (for the audit log). */
  readonly requests: number;
}

/**
 * One per send run. Every reader shares the same promises, so a run makes at
 * most three requests for the city point (forecast, warnings, normals) and one
 * more forecast per distinct ~5 km cell if a caller asks for per-reader points.
 *
 *   const weather = createWeatherRun({ now: Date.now(), log: console.log });
 *   const data = await weather.data();   // once, before the reader loop
 */
export function createWeatherRun(options: FetchOptions & { now: number; enabled?: boolean }): WeatherRun {
  const forecasts = new Map<string, Promise<WeekForecast | null>>();
  let warnings: Promise<WeatherWarning[] | null> | null = null;
  let normals: Promise<Normals | null> | null = null;
  let requests = 0;
  const counted: Fetcher | undefined = (() => {
    const base: Fetcher = options.fetch ?? (globalThis.fetch as unknown as Fetcher);
    return (url, init) => { requests++; return base(url, init); };
  })();
  const opts: FetchOptions = { ...options, fetch: counted };
  const off = options.enabled === false;
  const run: WeatherRun = {
    forecast(point) {
      if (off) return Promise.resolve(null);
      // No point: the city centre itself (what every email uses). A reader point: its ~5 km cell.
      const cell = point ? snapToGrid(point) : { ...CALGARY_POINT };
      const key = `${cell.lat},${cell.lng}`;
      let hit = forecasts.get(key);
      if (!hit) { hit = fetchForecast(cell, options.now, opts).catch(() => null); forecasts.set(key, hit); }
      return hit;
    },
    warnings() {
      if (off) return Promise.resolve(null);
      warnings ??= fetchWarnings(options.now, opts).catch(() => null);
      return warnings;
    },
    normals() {
      if (off) return Promise.resolve(null);
      normals ??= fetchNormals(opts).catch(() => null);
      return normals;
    },
    async data(point) {
      const [forecast, w, n] = await Promise.all([run.forecast(point), run.warnings(), run.normals()]);
      return { forecast, warnings: w, normals: n };
    },
    get requests() { return requests; },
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
  const monday = dow === 1 ? today : addDays(today, ((8 - dow) % 7) || 7);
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
  day: DayForecast;
  /** The forecast hour nearest the start, when hourly data covers it. */
  hour: HourForecast | null;
  /** True when the start is at or after that day's sunset. */
  afterSunset: boolean;
}

/** Forecast for an event start (epoch ms). Null outside the forecast range. */
export function forecastForEvent(forecast: WeekForecast | null | undefined, start: number): EventWeather | null {
  if (!forecast || !Number.isFinite(start)) return null;
  const day = dayOn(forecast, calgaryDate(start));
  if (!day) return null;
  const nearest = Math.round(start / 3600_000) * 3600_000;
  const hour = forecast.hours.find((h) => h.at === nearest) ?? null;
  const afterSunset = day.sunset !== null ? start >= day.sunset : false;
  return { day, hour, afterSunset };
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
  if (!ew || !ew.hour) return null;
  return taggedOutdoor(pick.tags) || pick.outdoorMarket === true || ew.afterSunset ? ew : null;
}

/** Feels-like at or below this at a going / hero pick earns the one "dress warm" line. */
export const DRESS_WARM_AT = -15;

/**
 * Index of the one pick (going or hero, in email order) that gets the
 * "Dress warm" line, or -1. At most once per email.
 */
export function dressWarmIndex(forecast: WeekForecast | null | undefined, picks: (PickFacts & { going?: boolean; hero?: boolean })[]): number {
  return picks.findIndex((p) => {
    if (!p.going && !p.hero) return false;
    const ew = pickGetsWeather(forecast, p);
    const feels = ew?.hour?.feels ?? ew?.hour?.temp;
    return feels != null && feels <= DRESS_WARM_AT;
  });
}
