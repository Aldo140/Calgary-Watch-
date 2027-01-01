# Around section art brief (closes every /markets/:slug page)

File: `src/components/markets/detail/assets/around-art.tsx`. Replace the placeholder drawings; keep every export name, prop and type. Used by `detail/Around.tsx`; CSS in `styles/market-page/around.css`.

## Shared rules
- Home-page vibe, matching markets v3 art: flat fills, ink outline `#0d1b2a` (about 4 units at the given viewBox), rounded joins.
- Palette: navy `#0b1633`, ink `#0d1b2a`, yellow `#ffdf4f`, blue `#1554d1`, cyan `#22c3e6`, red `#e5483b`, paper `#f6f3ec`.
- Decorative only (`aria-hidden`, `focusable="false"`). No lettering, numbers, vendors, brands, City or Transit logos.
- Inline SVG, transform/opacity motion only. CSS goes in `around.css`, classes `mpa-*`, scoped under `.mp-around`. No npm packages.
- Reduced motion switches all animation off, so the resting frame must be complete.

## `AroundDayOut({ quiet?: boolean, className? })`
Day-out illustration beside "Make a day of it". viewBox `0 0 200 140`; 118px wide on phone, 180px desktop, on paper. Soft ground shadow, sun, a tote, an event ticket, something that says "then go somewhere after" (a path, a coffee). States: default (events listed) and `quiet` (nothing listed that day: calmer, paper ticket, never sad). Motion: sun bob (`mpa-sun`, 5s), ticket tilt (`mpa-ticket`, 6s).

## `AroundHoodFragment({ quadrant?: AroundQuadrant | null, className? })`
`AroundQuadrant = 'NW' | 'NE' | 'SW' | 'SE'`. Neighbourhood map fragment topping a navy card. viewBox `0 0 320 170`, `preserveAspectRatio="xMidYMid slice"`; full width, 170px tall phone, 210px desktop. Navy ground, muted streets, parks, the Bow as a cyan ribbon, dashed Centre Street. A yellow pin sits in the given quadrant only (never implies an exact spot) with `mpa-bob` and an `mpa-ping` ring; no pin when null. Keep the bottom-left 180x40 quiet: a place-name chip sits there. Keep pins inside x 70 to 250 so slicing never cuts them.

## `AroundCompass({ className? })`
viewBox `0 0 48 48`, shown at 40px on the live map row. Needle group `mpa-needle` rotates about (24, 24): rests at 38deg, swings to north on link hover or focus.

## `AroundDirectionsIcon()`, `AroundSaveIcon()`, `AroundShareIcon({ done?: boolean })`
Phone dock icons. viewBox `0 0 24 24`, 20px, `currentColor` only (Directions is yellow on navy, others ink on white), stroke about 2.4. Class `mpa-i`. `done` shows a tick (link copied) with class `is-done`, which pops in.
