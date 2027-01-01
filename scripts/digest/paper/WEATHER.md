# Weather in emails (`weather.ts`, `weatherRender.ts`)

Applicability plan: `emailv4/weather/PLAN.md`. Design: `emailv4/weather/sections/*`
(generator `emailv4/weather/build/wx.py`). Tests: `node --import tsx --test tests/emailWeather.test.ts`
(fixtures in `tests/fixtures/weather/`, no network).

Ground rule: only fetched numbers and fetched words. If a fetch fails or does not validate, every
render call returns `''` and the email is exactly what it was without weather. No placeholder,
no "forecast unavailable".

## Data (`weather.ts`)

| Source | URL | Used for |
|---|---|---|
| ECCC city page (GeoMet JSON, primary) | `api.weather.gc.ca/collections/citypageweather-realtime/items/ab-52?f=json` | 7-day period forecast (high/low, abbreviated text, icon, POP from the words, wind, wind chill), 24 hourly rows, sunrise/sunset, normals |
| ECCC city page (Datamart XML, fallback) | `dd.weather.gc.ca/today/citypage_weather/AB/{HH}/` listing, newest `*_MSC_CitypageWeather_s0000047_en.xml` (current UTC hour, then up to 2 back) | same fields, same parser output |
| ECCC alerts | `api.weather.gc.ca/collections/weather-alerts/items?feature_id=fea1-1961` (City of Calgary zone only) | warning / watch / advisory rows |

The forecast moved off Open-Meteo on 2027-01-01 (its free plan is non-commercial). The website's own
Open-Meteo use is untouched. Credit: "Forecast: Environment Canada." plus "Contains information licensed
under the Open Government Licence - Canada." The old `citypage_weather/xml/AB/s0000047_e.xml` path is 404.

Verified live with curl on 2027-01-01 (13 day/night periods ending on a day, so the last day has no
low; 24 hourly rows; `feature_id` filter really filters). Validation: site id is ab-52 / s0000047,
issue time not in the future and no older than 18 h (some GeoMet items were weeks stale; a stale page
falls through to Datamart), dates from the period weekday labels, known icon codes, temps -55..45,
% 0..100. A night low can be above the day's high (kept, drawn honestly). Bad single periods are
dropped (gaps allowed); under 5 days is `null`. JSON and XML of the same issue parse identically
(tested).
Each request: 5 s timeout (ref'd timer), one retry after 2 s on 429 / 5xx / network error. Worst case
about 12 s per source, all three in parallel.

```ts
import { createWeatherRun } from './paper/weather.js';

const weather = createWeatherRun({ now: Date.now(), log: (l) => console.log(l) });
const wxData = await weather.data();        // ONCE per run, before the reader loop
// wxData: { forecast: WeekForecast | null, warnings: WeatherWarning[] | null, normals: Normals | null }
console.log(`weather: ${weather.requests} requests, forecast ${wxData.forecast ? 'ok' : 'none'}`);
```

- One run, one fetch per source, shared by every reader (the promises are cached).
- One city forecast for every email (ECCC has one Calgary page); the section is labelled "Calgary".
  No reader location ever reaches a URL.
- `createWeatherRun({ enabled: false, ... })` makes no requests (dry runs, kill switch).
- Helpers: `weekAheadDays(forecast, now)` (Mon to Sun), `weekendDays(forecast, now)` (Fri to Sun,
  or what is left of it), `forecastForEvent(forecast, startMs)`, `pickGetsWeather(forecast, pick)`,
  `dressWarmIndex(forecast, picks)`, `majorWarnings()`, `blockWarnings()`. All Calgary dates
  (UTC-6 fixed), so a late-Sunday UTC run is still Sunday.

## Rendering (`weatherRender.ts`)

```ts
renderWeather(register, wxData, opts): string       // HTML; '' when not applicable
renderWeatherText(register, wxData, opts): string   // plain-text twin, 72 columns, units in words
weatherImages(html): InlineImage[]                  // glyph cid parts the HTML references
withWeatherCss(html): string                        // adds the section CSS before </head> (no-op without a section)
injectPlannerWeather(plannerHtml, wxData, plannerDates(wxData, now))  // planner heads, no kit change
```

Every sender that renders weather must finish with:

```ts
let html = paper.paperDocument({ ... });
html = withWeatherCss(html);
const inline = paper.paperImages(html, [...extra, ...weatherImages(html)]);  // validateImages stays clean
```

Glyphs: `brand/email-marks/weather/wx-{ink,night,colour}-{sun,partsun,cloud,snow,rain,wind,chinook}.png`,
96x96, under 1.4 KB each, cids `cw-wx-<style>-<key>`. Ink glyphs carry a night twin swapped by the kit's
`.cw-img-ink` / `.cw-img-night` rules. All `alt=""`: the sky word is always printed.

Slots (`opts.slot`) and the registers they render for (anything else returns `''`):

| slot | registers | returns | options |
|---|---|---|---|
| `week` | safety, both | full body row (`sectionRow`, `id="weather"`) | `now`, `quiet?`, `maxFacts?` (default 3 safety, 1 both/quiet), `title?`, `stamp?` |
| `weekend-row` | both | fragment for the night S4 card | `now`, `labels?`, `stamp?` |
| `planner-day` | events, both | fragment for a yellow planner head | `date` (YYYY-MM-DD) |
| `pick` | events, both | fragment (pill or line) | `pick: { start, tags?, outdoorMarket?, outsideCity? }`, `style: 'pill'\|'line'`, `dress?`, `dressNoun?`, `muted?`, `onYellow?` |
| `indoor-chip` | events, both | fragment, from tags only | `tags` |
| `caption` | safety, both, notice | escaped sentence "Today in Calgary: high −2, mainly sunny." | `now` |
| `alert` | stoppress | full body row, warnings / watches only | `top?`, `bottom?` |

## Where it goes, email by email (integration after the main build)

Fetch once at the top of each run: `weekly.ts` (Monday + Your week), `events.ts` (Thursday),
`scripts/alerts/send.ts` (alerts; only `weather.warnings()` is needed there), welcome senders
(forecast only). Pass `wxData` down to the renderers as an optional `weather?: WeatherData` argument;
renderers must treat `undefined` as "no weather".

**Monday brief (home, community, city / needsLocation, widened, quiet)** - register `safety`.
Insert the `week` row directly after S4 (the week looking back), before S5 (S7 in a quiet week):
```ts
body.push(renderWeather('safety', wxData, { slot: 'week', now, quiet: isQuiet }));
text.push(renderWeatherText('safety', wxData, { slot: 'week', now, quiet: isQuiet }));
```
Always labelled Calgary, never the reader's area. Shows ECCC warnings, watches and advisories at the top.

**Thursday picks (picks, first, fallback, no-area, going-only)** - register `events`.
1. Planner (S4): `planner = injectPlannerWeather(paper.weekendPlanner(days), wxData, dates)`. Going-only:
   pass `dates` with only the days that carry a going ticket. Cleaner alternative when the kit owner
   agrees: add `weather?: RawHtml` to the kit's `WeekendDay` and print it after the date line, fed by
   `renderWeather('events', wxData, { slot: 'planner-day', date })`.
2. Hero stub (S6): `renderWeather('events', wxData, { slot: 'pick', pick, style: 'pill', dress: i === dressAt, dressNoun: 'show' })`
   where `dressAt = dressWarmIndex(wxData.forecast, picksInEmailOrder)` (at most one "Dress warm" per email).
   Wired: `ticketHero` stub has `weather?` (after `extra`); `ticketRow` has `weather?` (after `meta`).
3. Going stubs / day tickets: `style: 'line'` (add `onYellow: true` on a yellow stub). `ticketRow({ meta })`
   already takes a raw `Text`, so `meta: paper.join(metaText, paper.raw(line))` works today.
4. Indoor chip: `renderWeather('events', null, { slot: 'indoor-chip', tags })`, only tag `indoor`.
Pick facts: `tags` from the listing; markets `outdoorMarket: !isIndoor(market)`; `outsideCity` for
Cochrane, Okotoks, Canmore and the like. The line shows only for outdoor-tagged, outdoor markets, or
starts at/after sunset. Data: the hourly row within 24 h, else the ECCC day/night period. All-day picks get none.

**Welcome, events (Thursday first edition)** - exactly as Thursday first.

**Your week (combined, quiet, going-only, first)** - register `both`.
- Front half: `renderWeather('both', wxData, { slot: 'week', now })` after S4 (before the fold in quiet).
  One fact, stamped "Forecast as of Monday 9 am".
- Back half: `renderWeather('both', wxData, { slot: 'weekend-row', now, labels: false })` appended inside the
  night "Looking ahead" side of the S4 blend card, under the yellow pick tiles.
- Tickets: same `pick` slot as Thursday, with register `both`.

**Welcome, safety / both** - no section. In the S2 cover caption, after the sunset fact:
`renderWeather('safety' | 'both', wxData, { slot: 'caption', now })` (escaped string; `''` keeps the old caption).
The sample below it stays weather-free.

**Instant alerts (home, held, held-resolved, emergency)** - register `stoppress`.
`renderWeather('stoppress', { ...NO_WEATHER, warnings }, { slot: 'alert' })` below the "what to do" line,
above "Why you got this". Only ECCC warnings and watches for the City of Calgary zone; advisories,
statements and no warning render nothing. Fetch warnings at send time (not from the incident list:
`selectAlerts()` drops `official` items).

**Notice emails (claim, vendor, lead, webinar, pick follow-up, verify)** - none.

## Copy rules (generated, PLAN.md 4)

Read line, first rule that fires, then up to `maxFacts - 1` callouts:
cold snap (low <= −20 or wind chill <= −25): "Coldest Wednesday night: low −24, wind chill −31." /
warm-up (high +8 or more day over day, above 0, dominant wind 225-315): "Warming to 2 on Friday, 11 degrees warmer than Thursday, with west winds." /
snow (>= 5 cm): "Most snow Saturday, about 6 cm." / wind (gusts >= 60): "Gusts to 70 km/h on Thursday." /
otherwise "Highs −7 to 4 all week, snow Saturday." Never the word "chinook".
ECCC lows are the overnight period's, so the copy says "Wednesday night" (matches the approved mock);
a day-only wind chill reads "Coldest Tuesday: wind chill −28." Wind chill is ECCC's own figure, never computed.
Precip % shown at 30 % or more; cm at 2 cm or more. Temperatures whole degrees with a real minus sign.
Source line: normals, then "Temperatures in °C. Lows are overnight. Forecast: Environment Canada. Contains
information licensed under the Open Government Licence - Canada." Stamps use ECCC's issue time.

## Open items for Aldo (from PLAN.md)

- Resolved 2027-01-01: the email forecast is ECCC (GeoMet, Datamart fallback). If both fail the
  section is omitted.
- Per-pick lines: hourly row when the start is within 24 h, otherwise the day/night period (night from
  sunset, previous night before 6 am). All-day picks get no line.
