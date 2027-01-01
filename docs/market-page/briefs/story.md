# Story section: asset brief

Owner files: `detail/Story.tsx`, `styles/market-page/story.css`, `detail/assets/story-art.tsx`.
Working placeholders are in story-art.tsx. Redraw inside the same exports; keep names, props and `msa-*` class hooks.

## Palette and line
ink #0d1b2a, yellow #ffdf4f, blue #1554d1, cyan #22c3e6, red #e5483b, white, leaf #3f8f5b, wood #c98a4b, orange #f08a3c, night #0b1633.
2.5 ink stroke, round joins, flat fills, no gradients, no text inside art. Match the v3 /markets illustration (browse-art.tsx).

## 1. Amenity icon set
`AmenityArt({ kind, size = 56 })`, `amenityKind(label): AmenityKind`, type `AmenityKind`.
ViewBox 64 x 64, shown at 48 to 80 px. Must read on yellow, white, pale cyan #c9eef8, and on a white plate inside night tiles. Decorative (aria-hidden); the tile prints the label.

| kind | subject | motion hook |
|---|---|---|
| produce | crate, tomato, carrot | veg bob |
| bakery | loaf | steam |
| food | bowl and chopsticks | steam, sticks swing |
| trucks | food truck | bob, wheels spin |
| coffee | mug | steam |
| crafts | yarn and needle | needle swing |
| antiques | table lamp and mantel clock | lamp glow, clock hand swing |
| vintage | record and arm | record spin |
| art | easel painting | sun pulse |
| makers | stall with scalloped awning (local vendors) | scallops flap |
| music | notes | bob, spark pulse |
| fun | carousel | horses bob |
| kids | child with balloon | float |
| family | two adults, one child | child bob |
| accessible | wheelchair symbol | wheel swing |
| indoor | house with lit window | window glow |
| outdoor | sun over hills | sun spin |
| huts | winter market hut | bulbs glow |
| parking | P sign | sign pulse |
| dogs | dog | tail swing |
| free | price tag with check | swing |
| ticket | admission ticket | pulse |
| charity | heart over hand | heart pulse |
| floors | two floors and arrow | arrow bob |
| alberta | Alberta outline, heart, peaks | heart pulse |
| shop | shopping bag | swing |
| spark | fallback star | pulse |

States: rest (complete drawing), reveal (scale in, then hooks play twice, staggered 70 ms by tile), hover or tap (hooks loop).
Reduced motion: static rest frame, no tile lift. Animate transform and opacity only.

## 2. Quote art
`QuoteMarks()`: 88 x 60 viewBox, about 66 x 45 px, yellow with ink outline, overlaps the top right of the night "Our take" card. Drops in once on reveal; static under reduced motion. Used only for a real guide quote.

## 3. Photo frame
`PhotoFrame({ src, alt, credit, onOpen })`: white mount, 2px ink, two yellow tape corners, slight tilt that straightens on hover. Posters are never cropped (contain, max 520 px tall). Credit always printed below. The whole picture is a button that opens the dialog in Story.tsx. No tilt transition under reduced motion.
