# Week planner assets

File: `src/components/markets/v3/assets/week-art.tsx`. Keep the export names and props. SVG/CSS only, transform and opacity motion only. All art is decorative (`aria-hidden`), because the row text already gives the weather and hours.

Palette: night `#0b1633`, ink `#0d1b2a`, paper `#f6f3ec`, yellow `#ffdf4f`, blue `#1554d1`, cyan `#22c3e6`, red `#e5483b`. Flat, thick rounded shapes, matching the home hero sky. No emoji-style gradients or faces.

Motion hooks already in `week.css` (scoped to `.mk3-week`): `wa-spin` (24s turn around 32,32), `wa-drift` (sideways 3px), `wa-fall` (drop and fade, faster when `.wa-sky.is-active`), `wa-twinkle` (opacity). All stop under `prefers-reduced-motion`, so each drawing must read well as a still (do not rely on frame 0 being invisible).

## `WeekSkyArt({ mood, active?, size? })`
Also exports type `WeekMood`. A rounded square sky tile, viewBox 64x64, one per day. Rendered at 46px (phone), 38px (phone, day with no market), 56px (desktop). Must stay legible at 38px.

The tile sits on white, on the grey empty row `#ece8de`, and on night navy (open day, desktop board), so the `night` tile needs an edge that separates it from navy.

| mood | picture | motion |
|---|---|---|
| clear | yellow sun over a blue sky, a hint of the Calgary skyline or foothills along the bottom | rays turn slowly |
| night | moon, two or three stars, skyline silhouette with a lit window (today only, after sunset) | stars twinkle |
| partly | sun behind a drifting white cloud | cloud drifts |
| cloud | two layered clouds, grey-blue sky | clouds drift at different depths |
| fog | cloud with soft horizontal bands hiding the skyline | bands slide |
| rain | cloud with slanted cyan drops (also drizzle) | drops fall, staggered |
| snow | cloud with flakes, snow settled along the bottom edge | flakes fall and sway |
| storm | dark cloud, yellow bolt, drops | drops fall; bolt flickers rarely and gently |
| cold | high of -5 or colder and dry: pale low sun, frost in the corners, a toque or frost crystal | slow glint |
| unknown | no forecast: neutral calendar page, never a guessed sky | none |

`active` (day open or picked): a little more life, such as the sun growing slightly, a second layer of snow or rain.

## `WeekStallIcon({ size?, indoor?, live? })`
Tiny market stall with a striped yellow awning and blue counter, viewBox 32x32. 34px (phone) and 24px (desktop), on white, pale cyan `#e2f8fc` or yellow `#ffdf4f` (hover), so it needs an ink outline.
- `indoor`: a blue roof line or building shell over the stall.
- `live` (open right now): red dot or swinging "open" tag, gently pulsing.
- Nice to have: the awning gives a small flap when the parent link is hovered or pressed (`a:hover .wa-stall`).
Reduced motion: still, red dot stays.

## `WeekQuietDay({ size? })`
Only when no day this week has a listed date. A packed-up stall: rolled awning, stacked crates, maybe a magpie on the counter. 96x72 by default, on white. Motion: one small idle gesture (magpie hops or tail flicks); still under reduced motion.
