# Asset brief: Visit section

File: `src/components/markets/detail/assets/visit-art.tsx` (working placeholders are in place; keep export names and props).
Used by `detail/Visit.tsx`; styles in `styles/market-page/visit.css` (`mpv-` prefix).

## Style
Match /markets v3 (browse-art, week-art): flat SVG, 2 to 3 px ink outlines, rounded joins, small Calgary cues. No gradients beyond the sky tiles, no awning-and-crates motif, no invented signage or text.
Palette: ink #0d1b2a, night #0b1633, yellow #ffdf4f, blue #1554d1, cyan #22c3e6, red #e5483b, white, paper #f6f3ec.
Motion: SVG/CSS only, transform and opacity. One-shot on change, no loops except where noted. Every drawing must read as a still; under `prefers-reduced-motion: reduce` all motion stops (visit.css already does this). All art is `aria-hidden`; the text beside it carries the meaning.

## 1. `CalendarPageArt`
Props: `weekday?: string` ("Fri"), `day?: string` ("1"), `month?: string` ("Jan"), `state?: 'next' | 'open' | 'later' | 'cancelled' | 'none'`, `size?: number` (width, default 96; height = size x 1.08). Type export `CalendarPageState`.
Sits on navy (day card, size 92) and white (no-dates state, size 104).
- Tear-off page with binder rings and a hard ink shadow; month in the header band; big day number; weekday below.
- Header band: yellow for next/open (open may add a small lit market-lantern detail), cyan for later, red for cancelled, grey for none.
- cancelled: red strike across the page. none: "?" and "Soon", perhaps a magpie peeking over the top.
- Motion: group `.mpv-art-leaf` does a page flip/settle when the date changes (0.45 s, origin at the rings).

## 2. `TravelArt`
Props: `mode: 'driving' | 'transit' | 'walking' | 'bicycling'`, `active?: boolean`, `size?: number` (width, default 120; height = size x 0.6; shown at 168 phone, 220 desktop). Type export `TravelMode`.
Sits on white.
- driving: compact car with a P parking sign (the letter P only).
- transit: Calgary CTrain car (white with red band) with overhead wire.
- walking: person with a market tote, a hint of sidewalk.
- bicycling: city bike with a basket.
- Shared thin skyline behind with the Calgary Tower.
- Motion: group `.mpv-art-move` slides in from the left on mode change (0.6 s). Optional one-time wheel turn when `active`.

## 3. `VisitWeatherArt`
Props: `mood: VisitMood` (same set as week-art `WeekMood`), `size?: number` (default 72, shown at 68).
Placeholder reuses `WeekSkyArt`. Final may add a dressed figure or accessory per mood (toque and mitts for cold/snow, umbrella for rain, sunglasses for clear) while keeping the same frame.
