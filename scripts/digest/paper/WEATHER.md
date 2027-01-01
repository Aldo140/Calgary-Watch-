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
| Open-Meteo | `api.open-meteo.com/v1/forecast`, `timezone=America/Edmonton`, `forecast_days=8`, daily + hourly | all numbers, sky words |
| ECCC alerts | `api.weather.gc.ca/collections/weather-alerts/items?feature_id=fea1-1961` (City of Calgary zone only) | warning / watch / advisory rows |
| ECCC city page | `api.weather.gc.ca/collections/citypageweather-realtime/items/ab-52` | normals line |

Verified live with curl on 2027-01-01 (offset `-21600`, 7+ daily rows, 168+ hourly rows;
`feature_id` filter really filters). Validation: HTTP 200 + JSON content type, `utc_offset_seconds === -21600`
(else one retry with `Etc/GMT+6`), consecutive dates starting on the Calgary date, known WMO codes,
temps -55..45, low <= high, % 0..100. Bad single days are dropped; under 5 days is `null`.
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
- The city point (51.0447, -114.0719) is the default and what every email uses (PLAN.md section 3).
  `weather.forecast(homePoint)` exists for a later per-area version: it snaps to a ~5 km cell
  (`snapToGrid`, 0.05 deg lat x 0.07 deg lng) so a raw home never reaches a URL and neighbours share
  one request. Do not use per-reader points in v1: the section is labelled "Calgary".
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
   The kit's `ticketHero` has no raw slot in the stub yet: needs `stub.weather?: RawHtml` after `stub.extra`.
3. Going stubs / day tickets: `style: 'line'` (add `onYellow: true` on a yellow stub). `ticketRow({ meta })`
   already takes a raw `Text`, so `meta: paper.join(metaText, paper.raw(line))` works today.
4. Indoor chip: `renderWeather('events', null, { slot: 'indoor-chip', tags })`, only tag `indoor`.
Pick facts: `tags` from the listing; markets `outdoorMarket: !isIndoor(market)`; `outsideCity` for
Cochrane, Okotoks, Canmore and the like. The line shows only for outdoor-tagged, outdoor markets, or
starts at/after sunset, and only when hourly data covers the start.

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
cold snap (low <= −20 or feels <= −25): "Coldest Wednesday: low −24, feels like −31." /
warm-up (high +8 or more day over day, above 0, dominant wind 225-315): "Warming to 2 on Friday, 11 degrees up on Thursday, with west winds." /
snow (>= 5 cm): "Most snow Saturday, about 6 cm." / wind (gusts >= 60): "Gusts to 70 km/h on Thursday." /
otherwise "Highs −7 to 4 all week, snow Saturday." Never the word "chinook".
Note: the approved mock said "Coldest Wednesday night"; Open-Meteo's daily low is the calendar day's minimum
(usually early morning), so the copy says "Coldest Wednesday".
Precip % shown at 30 % or more; cm at 2 cm or more. Temperatures whole degrees with a real minus sign.
Source line credits only what was fetched ("Forecast: Open-Meteo", ECCC for warnings / normals).

## Open items for Aldo (from PLAN.md)

- Open-Meteo's free tier is non-commercial. Either take the paid plan (switch `OPEN_METEO_URL` to
  `customer-api.open-meteo.com` with the key) or move the forecast to ECCC. Not decided here.
- ECCC whole-section fallback when Open-Meteo fails is not built (v1 simply omits the section).
