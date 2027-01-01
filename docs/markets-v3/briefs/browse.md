# Browse assets (v3/assets/browse-art.tsx)

Keep export names and props. Placeholders work today; replace the insides only.
Palette: night #0b1633, ink #0d1b2a, paper #f6f3ec, yellow #ffdf4f, blue #1554d1, cyan #22c3e6, red #e5483b, plus warm accents (brick #b4533a, leaf #3f8f5b, plum #5b3a78).
Rules: inline SVG + CSS (styles live in browse.css or in the SVG classes), transform/opacity motion only, every animation off under `prefers-reduced-motion: reduce`, decorative SVGs are `aria-hidden`. No text drawn as data, no invented vendors or crowds.

## 1. `MarketEmblem({ market: Market; open?: boolean; hot?: boolean; variant?: 'banner' | 'thumb' })`
The per-market identity that replaces MarketCover. It is the fallback only: a market with a credited organizer photo (`market.image`/`images`) shows that photo and credit instead (done in Browse.tsx, not an asset). Deterministic: same market, same picture (seeded by `market.id`). Two markets of one type must still look different (sky, colours, arrangement, mirrored layout).
- Banner: card width x 128px (phone, about 358 wide), about 360x128 on desktop. viewBox 360x132, `xMidYMid slice`. Keep the key subject inside the middle 200 units so `thumb` (72x72, sheet card) still reads.
- Top left (approx 150x44) and top right (44x44) are covered by the status badge and pin number: keep them calm.
- Scene by kind (exported `emblemKind(market)`): `lights` (holiday/christmas: string lights, spruce, market hut, falling snow), `vintage` (flea/vintage: turntable, lamp, gilt frame, suitcase), `craft` (makers/artists: pottery, yarn, print blocks, jars), `produce` (farmers: slatted crates of squash, apples, greens under a striped awning), `hall` (food hall: arched windows, pendant lamps, steaming bowls), `stall` (anything else: striped stall and lantern).
- Indoors (`isIndoor`): interior wall, window panes, pendant lamps. Otherwise Calgary night sky with moon, stars, faint skyline / Rockies.
- Season: Holiday adds snow; Seasonal adds bunting flags.
- States: `open` = warm lit windows and a brighter awning; `hot` (card hovered or pin hovered/selected) = subject lifts 3px, lights brighten, steam rises.
- Motion: slow twinkle (2-4s, staggered), lamp sway 2 deg, snow drift 8s. Reduced motion: static, lights all on.

## 2. `BrowseStatus({ state: 'open' | 'today' | 'later' | 'done' | 'none'; label: string; progress?: number })`
Solid pill, 30px tall, 2px ink border. open: red-to-white pulsing dot, yellow fill, thin 3px progress bar along the bottom = `progress` (0..1 of the market day gone). today: cyan fill. later: white. done/none: paper, muted. The label is the real live text; render it as text. Pulse off under reduced motion.

## 3. `FortnightStrip({ days: FortnightDay[] })`
`FortnightDay = { key; letter; num; on; today; weekend }`. 14 equal cells on one line (no scrolling), 40px tall, fits 320px. `on` = ink fill with yellow number; today = 2px blue ring; weekend letters bolder. Parent supplies the aria-label. Optional: on days pop in one after another (transform scale), off under reduced motion.

## 4. `BrowseMap({ markets, openIds?, hotId?, onPick: (id) => void, onHover?: (id: string) => void })`
Hand-drawn Calgary, 300x400 viewBox: Bow and Elbow, four quadrants, downtown marker, one numbered pin per market with coordinates (number = position in `markets`, matching cards). Wraps the existing MarketMap. A nicer version: night-city map (navy land, cyan rivers, faint yellow street lights, ring roads), downtown as a tiny skyline with the tower.
Pin states: resting (white teardrop, ink number); `is-open` (yellow, soft pulsing ring); `is-hot` (red, white number, scale 1.3, transform-origin at the tip, spring). Keyboard focusable, Enter picks. Pins drop in staggered on mount. Reduced motion: no drop, pulse or spring. Any node with `data-pin={id}` is treated as a pin for hover. Do not reorder pin nodes when hot changes (it restarts the drop animation).

## 5. `BrowseEmpty({ reason: 'search' | 'day' | 'filter' })`
200x130 illustration: a closed market stall at night, awning rolled, one lantern still glowing and swaying (static under reduced motion). search adds a magnifier, day adds a torn calendar leaf, filter adds a sieve or empty crate.
