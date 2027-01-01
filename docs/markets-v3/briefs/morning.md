# Morning section art brief ("Make a good morning of it")

File: `src/components/markets/v3/assets/morning-art.tsx`. Replace the drawings; keep every export name, prop and type.

## Shared rules
- Home-page vibe: flat fills, chunky ink outline `#0d1b2a` (about 4 units at the given viewBox), rounded joins. Palette: navy `#0b1633`, yellow `#ffdf4f`, blue `#1554d1`, cyan `#22c3e6`, red `#e5483b`, paper `#f6f3ec`, plus natural browns for the dog.
- All art is decorative (`aria-hidden`, `focusable="false"`). Never draw text that states a fact, a vendor, a brand or a number. The only lettering allowed is NW/NE/SW/SE on the map. No Calgary Transit or City logos.
- Inline SVG, transform/opacity animation only, CSS lives in `morning.css` (classes prefixed `mk3a-`, scoped under `.mk3-morning`). Every SVG accepts `className`; CSS sets its size.
- Reduced motion: `morning.css` switches off all animation, so the resting frame of every drawing must be complete and correct (nothing may depend on animation to appear).

## 1. `MorningScene({ mode, className })`
`mode: MorningMode = 'cold' | 'dog' | 'nocar' | 'parking' | 'kids' | 'free'`. ViewBox `0 0 200 160`. Shown about 132px wide on phone, 200px on desktop, on white, beside the planner heading. One spot drawing per chip, all on the same soft ground shadow.
- cold: red toque with a yellow pom, mitts, a mug with steam rising. Pom wobbles.
- dog: friendly sitting dog, leash looped, small tote beside it. Tail wags, one ear flicks.
- nocar: generic CTrain car (white, red band, cyan windows) at a platform edge. Rolls in from the side on entry; window glint.
- parking: small yellow hatchback with a tote on the passenger seat and a blank "P" shape sign without lettering. Gentle idle bounce.
- kids: two balloons (red, cyan) and a paper cone of berries. Balloons sway.
- free: yellow admission stub with notched sides and a star, no text. Tilts once on entry.
Each change of `mode` remounts the inner group (keyed) with the `mk3a-pop` entry (scale 0.6 to 1, 450ms, overshoot). Keep that wrapper. Idle loops 3 to 6s, small amplitude.

## 2. `MorningSky({ kind, className })`
`kind: MorningSkyKind = 'sun' | 'cloud' | 'rain' | 'snow' | 'cold' | 'unknown'`. ViewBox `0 0 160 110`, about 112px wide, on the navy weather card. Same drawing language as the home hero sky.
- sun: sun with slow bob (`mk3a-bob`); cloud: sun behind drifting cloud (`mk3a-drift`); rain / snow: moon or dim disc, cloud, falling drops or flakes (`mk3a-fall`, staggered); cold: cloud with sparse ice glints and a tiny toque on the cloud; unknown: neutral blue cloud with a sun peeking, no weather implied.

## 3. `MorningTote({ packed, className })`
`packed: readonly PackId[]`, `PackId = 'cash' | 'coffee' | 'cooler' | 'layers' | 'water' | 'dogkit' | 'fare'`. ViewBox `0 0 200 190`; 210 to 230px wide, on pale cyan `#d9f3fa`. The key interaction: the reader ticks a checklist and the item drops into the bag.
- Yellow canvas tote, ink handles, a navy round badge with a simple skyline.
- Each item is drawn behind the front panel, so only its top shows (about 50 units above the rim). Items: folded bills and coins; takeaway cup; small cyan cooler bag; toque and mitts; water bottle; leash and bag roll; blank transit card.
- Up to 6 items are visible at once (dogkit and fare only appear in their modes), and any combination must stay readable: give each a distinct x slot and silhouette.
- Entry: `mk3a-drop` (from 40 units above, slight rotation, 500ms, overshoot). Optional squash of the bag on each add, keyed on `packed.length` (`data-count` is on the root). All packed: a small sparkle above the bag (static under reduced motion). Empty bag looks intentionally empty, not broken.

## 4. `MorningHoodMap({ quadrants, className })`
`quadrants: readonly string[]` (values from `'NW' | 'NE' | 'SW' | 'SE'`). ViewBox `0 24 300 152` (aspect 300:152), full width of the neighbourhood card, about 350px on phone and 370px on desktop.
- Hand-drawn map fragment: pale blue ground, white streets, the Bow as a cyan ribbon, dashed Centre Street, the four quadrant labels large and legible.
- A red pin with ink outline only in quadrants listed in `quadrants`; pins bob gently (`mk3a-bob`, staggered). Pins are not exact locations, so keep them centred in the quadrant. No other landmarks that would imply precision; a tiny tower silhouette near the middle is fine.
