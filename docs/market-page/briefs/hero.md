# Hero asset brief (market page template, every /markets/:slug)

Owner: Hero section. File: `src/components/markets/detail/assets/hero-art.tsx`, styles `src/styles/market-page/hero-art.css` (classes `mpa-`). Used by `src/components/markets/detail/Hero.tsx`.
The asset agent may rewrite any implementation. Keep every export name, prop name and prop meaning, the class hooks listed here, and the viewBox sizes (Hero.tsx positions the seal and photo by percentages of the front's box).

Brand: night navy of the /markets hero (#060e26 to #1a2d62), sign-up yellow #ffdf4f, brand blue #1554d1 / #2f6bff, cyan #22c3e6, red #e5483b, green #2fd67b (open), paper #f6f3ec / #fffdf6, outline ink #0b1433 at 2 to 3 px, flat fills, no gradients except light (glow, window light, sky). Same hand as `src/components/markets/v3/assets/hero-art.tsx` (stalls, skyline) so /markets and a market page feel like one place.

Global rules: SVG + CSS only, transform and opacity motion only, no new packages. Decorative: every asset is `aria-hidden`; all facts are in real text in Hero.tsx. Under `prefers-reduced-motion: reduce` every loop stops and the final lit state shows (bulbs on, beams still at rest angles, seal shown without the stamp). Never draw invented facts: no prices, vendor names, crowds as a claim, or numbers.

Shared data the hero computes and passes in:
- `state: LightState` = `'open'` (trading now) | `'soon'` (opens within 24 h) | `'later'` (a date further off) | `'none'` (no date on file, or all cancelled). Ticks live with the page clock (`ctx.tick`, once a minute).
- `phase: HeroPhase` = `'day'` | `'dusk'` | `'night'`, from Calgary's clock and a month table of sunrise and sunset (Hero.tsx `phaseAt`).
- `variant: HeroVariant` = `'phone'` (< 900 px) | `'desk'`.
- Front style and goods come from the market's own tags, venue and title (Hero.tsx `frontOf`, built on `emblemKind` from markets v3 browse-art).
- Hue: one of five per market, stable, from a hash of the market id.

---

## 1. `HeroSky({ phase, variant, moonPhase })`
Depicts: the whole hero backdrop, Calgary's sky right now. Night: navy gradient, ~80 stars (a third twinkle), the real moon phase (`moonPhase` 0 to 1 from `lib/sky`). Dusk: navy to violet to rose, fewer stars, a low orange sun. Day: deep brand blue with a yellow sun (slowly turning rays) and two drifting clouds. All three carry the chinook arch (a clear band under a darker cloud deck).
Sizes: fills the hero (absolute, inset 0). viewBox `0 0 1440 900` desk, `0 0 390 900` phone, `xMidYMin slice`. Phone orb sits right of the marquee (about x 356, y 318) so it never sits behind the status text.
Contrast: white 800-weight type must read on every phase (check the day bottom stop #3f7fdc).
Motion: twinkle 4 s, arch breathing 14 s, rays 60 s turn, clouds 40 to 55 s drift. Parallax is applied by Hero.tsx on the wrapper (`--px`, `--sy`).
Upgrade ideas: richer chinook arch, northern lights on clear winter nights, smoke-haze tint (only if a real data flag is added later).

## 2. `HeroHorizon({ phase, variant })`
Depicts: the Rockies (far and near ridges with snowcaps), downtown towers, the Calgary Tower with its beacon and the Bow's crescent. Lit windows at dusk and night.
Sizes: viewBox `0 0 1440 240` desk, `420 0 600 240` phone, `xMidYMax slice`. Phone band 110 px tall sitting 38 px above the hero's bottom; desk 270 px tall, 84 px above the bottom, full bleed.
Palette by phase through CSS vars on `.mpa-horizon.is-{phase}`: `--far --near --cap --tw-a --tw-b --ct --win`.
Motion: a few windows blink (7 s steps), beacon pulse 1.6 s.

## 3. `MarketFront({ style, goods, hue, name, state, chalk, snowy, seed })` (the identity piece)
Depicts: THIS market's front standing on the plaza, with its name up in marquee lights.
- `style: FrontStyle`
  - `quonset`: corrugated arched end wall (venue or title says Quonset, e.g. YYC Flea at Crossroads).
  - `hall`: brick public-market hall with a gable parapet and cornice (public markets, food halls, flea markets not in a Quonset, indoor general markets; Crossroads).
  - `barn`: red gambrel barn with white trim (indoor farmers' markets; Dalhousie Harvest).
  - `gallery`: flat stepped parapet (makers and artisan markets indoors).
  - `chalet`: steep snowy wooden roof (indoor holiday and winter markets; Holiday Market Collective, craft fairs).
  - `gate`: open-air gateway arch (two posts, hue-coloured arch) with three striped booths behind (outdoor farmers', holiday, night and general markets; Hillhurst Sunnyside, Chinook Blast, Spruce Meadows).
- `goods: FrontGoods` = `produce | vintage | craft | holiday | food | general`: window and booth goods colours plus props out front (crates and a pumpkin, clothes rack and lamp, easel, decorated tree, café umbrella and table, potted shrub).
- `hue: FrontHue` = `yellow | cyan | red | blue | green`: awnings, marquee trim, gate arch.
- `name`: the sign name (Hero.tsx `signName`: "Crossroads", "Chinook Blast", "Festive Foothills"). Split onto two balanced lines over 15 characters; font shrinks to fit; `textLength` squeezes anything still too wide. Must stay legible at 300 px wide.
- `chalk`: one or two short lines on the sidewalk A-frame: `['Open','now']`, `['Today','9 a.m.']`, `['Sat','Jan 9']`; omitted when there is no date.
- `snowy`: a snow drift along the base (December to February, holiday markets, or real snow). The plaza strip itself is turned snowy by Hero CSS (`.is-snowy`).
- `seed`: stable per market (hash of id), for goods placement and unique clipPath ids.
Sizes: viewBox `0 0 600 380`, ground line y 352, sidewalk to 380. Phone: 300 px wide (about 190 px tall), centred (left 61% when a photo print shares the scene). Desk: `min(680px, 47vw)` wide in the right column, foot 58 px above the hero bottom. The marquee's top-right corner is near (80%, 12 to 30%) of the box: the Partner seal is pinned there.
States (class `is-{state}` on the svg, and on `.mpa-marquee`):
- open: window and door light on (short flicker-on at load), goods full colour, warm light pool on the ground, marquee bulbs switch on one after another (28 ms stagger) then chase, festoon bulbs pop on then chase, neon "Open" in the door glows green with an occasional flicker, holiday ornaments twinkle.
- soon: half light, bulbs amber and still, festoons dim, neon "Closed" dark.
- later: dark, bulbs off, neon "Closed" dark, goods muted; the sign text stays readable cream.
- none: as later, no neon, no chalkboard.
Interaction: awnings flutter on hover (desk). Parallax on the wrapper from Hero.tsx.
Class hooks used by CSS: `mpa-front`, `mpa-pool`, `mpa-window-lit`, `mpa-booth-glow`, `mpa-window-goods`, `mpa-marquee`, `mpa-marquee-text`, `mpa-marquee-glow`, `mpa-bulb` (style `--i`), `mpa-fbulb` (`--c`, `--i`), `mpa-neon`, `mpa-chalk-text`, `mpa-flag`, `mpa-awning`, `mpa-orn`.
Upgrade ideas: more detail per style (Quonset ribs and end doors, brick arches, barn hayloft, chalet carvings), per-kind interiors through the windows, a subtle shadow under the marquee, vendors' silhouettes only as generic decoration.

## 4. `MarqueeSign({ name, state, hue, cx, y, maxW })`
Exported for reuse (used inside MarketFront). Ink board with a hue inner trim, bulbs every ~19 units round the edge, Bricolage 800 name. Same states as above. Keep `cx`, `y` (top of the board) and `maxW` in MarketFront coordinates.

## 5. `FrontGlow({ state, phase })`
Depicts: light behind the front. A warm halo (dim when later/none, brighter soon, full open; white haze by day). When open after dark (`phase !== 'day'`), two searchlight beams fade in and sweep slowly (9 s and 11 s).
Sizes: absolutely fills its parent with bleed (`inset: -30% -20% 0`), z-index -1, placed first inside the `.mph-front` box.
Reduced motion: beams shown still at about -16 and +14 degrees.

## 6. `PartnerSeal({ size, ring })`
Depicts: the CalgaryWatch Partner seal for claimed markets only (`ctx.verified`). A 24-petal yellow foil rosette with an ink outline, ring text on a circular path (default "CalgaryWatch Partner ✦ Confirmed by the organizer ✦", sentence case, Bricolage 700, never tracked-out mono caps), an ink centre disc with the city-spark mark (`/images/brand/calgarywatch-city-spark-v2.webp`) and the word "Partner" in yellow, blue and cyan ribbon tails.
Sizes: `size` is the rosette width; height is `size * 1.18` (tails). Phone 84, desk 150. viewBox `0 0 200 236`.
Motion: stamps in once at load (scale 1.6 and -24 degrees to rest, springy, 0.7 s after 0.4 s), ring text turns once per 40 s, a foil glint sweeps every 6 s.
Must feel earned: crisp, heavy, premium. Upgrade ideas: embossed rim, a second fine ring, a gentle tilt toward the pointer.

---

## Reused pieces (not ours; do not edit)
- `PlazaCrowd({ busy })` and `Snowfall({ intensity })` from `src/components/markets/v3/assets/hero-art.tsx`: walkers cross the plaza (more when open), snow only when Calgary's weather says snow (or `?wx=snow` on the dev server).

## Photo (not an asset, for reference)
If the organizer granted a photo or poster (`ctx.photo`, else `ctx.art` with a credit), Hero.tsx shows it as a taped print in the scene (phone: 148 px at the left, desk: 300 px over the front's left side), contain-fit over a blurred fill, tap to open a lightbox. The credit is always printed ("Photo: Dalhousie Community Association").

## Review on the dev server
`?now=2027-01-01T13:10:00-07:00` (open, day), `?now=...T16:40...` (dusk), no param at night; `?partner=1` or `0` forces the seal; `?wx=snow`. Markets to check: crossroads-market-3e4833 (hall), yyc-flea-at-crossroads-2027-4b5047 (quonset), dalhousie-harvest-farmers-market-b3bbb0 (barn + photo), hillhurst-sunnyside-farmers-market-d6d447 (gate, produce), holiday-market-collective-27e5a7 (chalet), festive-foothills-art-market-f013d2 (claimed, gate, holiday), chinook-blast-weekend-market-by-market-collective-38d049 (long name).
