# Hero assets brief (/markets, /markets/this-weekend)

Owner: Hero section (src/components/markets/v3/Hero.tsx, styles/markets-v3/hero.css).
Stub file: src/components/markets/v3/assets/hero-art.tsx. Asset styles: src/styles/markets-v3/hero-art.css (classes `mk3a-`, imported by the stub). Keep every export name and prop; replace the drawing freely.

## The scene in one line
A Calgary market at night: navy sky with the chinook arch and the real moon phase, the Rockies, downtown (Calgary Tower, the Bow, Brookfield Place, Telus Sky, Suncor twins) with lit windows, and in front a row of market stalls under string lights. Each stall IS a real upcoming market (up to 5). The selected stall lights up and a glowing cord (tether) runs from it to the live "open now / next" card. Tap a stall and the card follows it.

Palette: sky #060e26 to #1a2d62, buildings #1f2d5e / #24336a / #2a3b74, mountains #1c2b5c / #17244f with snow #c9d6f2, plaza #0e1940, window gold #ffd36b, window cool #9fdcf0, brand yellow #ffdf4f, cyan #22c3e6, red #e5483b, blue #2f6bff, cream #fbf3dc, ink outline #0b1433 / #151515. Flat vector, 1.2 to 2px dark outlines on foreground objects only (stalls, plane, banner), no outlines on the far layers. Matches the home page's CalgarySky and tow-banner plane.

Breakpoints: phone (<900px, designed at 390px) and desk (>=900px, designed at 1440px). Components take `variant: 'phone' | 'desk'` where the composition differs.

## Exports

### `HeroNightSky({ variant, moonPhase })`
- Fills the whole hero (absolute, 100% x 100%, `preserveAspectRatio="xMidYMin slice"`). Phone viewBox crops to a tall 420x900 slice with the moon top right beside the headline; desk shows 1440x900 with the moon upper right above the card.
- Stars (seeded, ~90, about a quarter twinkle), chinook arch band (dark cloud deck with a glowing clear band under it, slow opacity breathe), moon with glow. `moonPhase` 0..1 from lib/sky moonPhase (0 new, .5 full).
- Motion: star twinkle 4s, arch breathe 14s. Hero adds parallax (pointer x -8px, scroll down +60px).
- Reduced motion: static.

### `HeroMountains({ variant })`, `HeroSkyline({ variant })`
- Bottom-anchored layers (`xMidYMax slice`). Phone: mountains 136px tall, skyline 146px, both sitting on the plaza line 30px above the scene bottom. Desk: 230px / 250px, 60px above the scene bottom. Phone viewBox centres on the Tower + Bow.
- Skyline: landmark silhouettes recognisable at 390px. Windows: ~30% lit, a few blink (7s steps). Calgary Tower beacon pulses red.
- Parallax (set by Hero via CSS vars `--px`, `--sy` on `.mk3-hero`): mountains -10px pointer / +30px scroll, skyline -18px / +16px. Stalls stay put, so depth reads clearly.
- Reduced motion: static, no blink.

### `MarketStall({ hue, goods, state, selected, snowy, steam })`
- One stall, viewBox 120x140, rendered inside a button (the Hero draws the date sign above it in HTML: "Fri 1" / "Open"). Width: phone up to 76px (5 across a 358px row), desk up to 116px.
- `hue`: 'yellow' | 'cyan' | 'red' | 'blue' (awning stripes + counter cloth).
- `goods` from the market's own tags: 'produce' (crates of fruit/veg, default), 'bakery' (loaves), 'craft' (jars/pots), 'food' (pot, steam), 'holiday' (little trees with ornaments).
- `state`: 'open' (trading now: interior glows warm, bulbs lit and gently pulsing, warm light pool on the ground), 'soon' (opens within 24h: half-lit), 'later' (shutter half down, awning dimmed), 'closed' (no dates / empty state: shutter down, dark).
- `selected`: fully lit regardless of state, bigger light pool. The Hero also lifts and scales the button and turns its sign yellow.
- `snowy`: snow cap on the awning (Nov to Mar, or when it's snowing). `steam`: 3 wisps rising off the counter (open stalls, or the selected stall in winter).
- Motion: bulb pulse 2.4s, steam 3.2s loops; glow transitions .5s when selection changes. Reduced motion: no loops, steam shown faint and still.
- Upgrade wishes: richer goods, a tiny hand-lettered awning valance, warmer interior light, lantern on a pole, a gentle awning flutter on hover (transform only).

### `StringLights({ swoops, lit, sag })`
- Festoon across the full stall row, sitting behind the stall tops. `swoops` arcs (Hero passes stalls-1, min 2), `sag` 14px phone / 22px desk. HTML bulbs on an SVG wire so bulbs stay round at any width.
- `lit`: bulbs glow in yellow / cyan / red / warm white with a soft chase (2.4s). Off (empty state): dark bulbs.
- Reduced motion: lit but still.

### `PlazaCrowd({ busy })`
- Small silhouettes (toque, tote bag, kid, dog) walking across the plaza in both directions, 15px wide phone, 18px desk. Decorative only; never a count. `busy` (a market is open right now) brings out 5, otherwise 2.
- Motion: 36 to 52s crossings with a small step bob. Reduced motion: parked at fixed spots.

### `Snowfall({ intensity })`
- Only rendered when Calgary's current weather code says snow (or `?wx=snow` on the dev server). 60 flakes max, drifting. Reduced motion: hidden.

### `MarketTowBanner({ text })`
- The home page's plane towing a cream pennant banner with the CalgaryWatch city-spark mark (public/images/brand/calgarywatch-city-spark-v2.webp) and `text` ("Market days"). Phone: inside the scene band, scaled .72, flies across above the skyline. Desk: in the sky at top 104px, flies from the right edge and fades out at the middle (mask) so it never crosses the headline.
- Motion: 50s flight, 3.2s bob, propeller blur. Reduced motion: hidden.

### `LightTether({ live })`
- The glowing cord between the selected stall and the live card. The Hero positions it (left: `--x`, the selected stall's centre as a % of the row, with a .45s springy transition) and sets its length via `--hx-tl` (26px phone, pointing up to the stall; 46px desk, pointing down to the stall). Pairs with the card's notch.
- `live` (market open now): a spark runs down the cord every 1.8s. Reduced motion: plain cord.

## Data reactions summary
- Stalls = up to 5 listed markets with dates, open ones first. Sign: "Open" (green) or weekday + day number from the organizer's date.
- Open-now count > 0: green "N open now" chip, busy crowd, green ring on the card, spark on the tether, day-progress bar.
- 0 upcoming (or no search match): 4 closed stalls, lights off, empty card with "All markets" / "Add one".
- Snow: real weather only. Winter months: snow caps.
- Real photos: if the selected market has an organizer-granted `market.image`/`images[0]`, the card shows it (76px phone / 112px desk) with its credit.
