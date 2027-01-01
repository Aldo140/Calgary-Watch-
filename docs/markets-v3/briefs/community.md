# /markets v3: Community assets

File: `src/components/markets/v3/assets/community-art.tsx`. Working placeholders are in place. Keep the export names and props. Styles are the `.mk3a-*` rules in `styles/markets-v3/community.css`; scope new rules under `.mk3-community`.

Rules for all three: SVG/CSS only, animate transform and opacity only, no invented vendors, shoppers, crowds or numbers. Animations start when an ancestor has `[data-seen]`. Everything must be complete and readable with motion off.

Palette: night `#0b1633`, ink `#0d1b2a`, paper `#f6f3ec`, yellow `#ffdf4f`, blue `#1554d1`, cyan `#22c3e6`, red `#e5483b`.

## 1. `EmailPhone({ sendLabel, heading, rows })`
`rows: EmailRow[]` = `{ id, day, date, title, place, near }`, 0 to 3 items. `EmailRow` is exported.

- What: a phone holding the Thursday email. Masthead (CalgaryWatch + send date), blue cover with `heading` and a Calgary skyline (Calgary Tower, the Bow), then one row per market with a yellow date block. A lock-screen style notification overlaps the top edge.
- Size: width 100% of its parent, max 360px on phone and desktop. Height about 480px; must not jump much between 0 and 3 rows.
- Surroundings: navy night sky section. Upgrade ideas: a paper envelope that folds open into the email, a few twinkling window lights in the cover skyline, gentle scroll parallax between phone and toast, slight pointer tilt on desktop only.
- States: `near: true` rows get an ink border, pale yellow fill and a "Near you" chip. Empty: "No market dates listed yet." When the row order changes (quadrant tapped), rows replay their stagger (the list is keyed on ids).
- Motion: phone rises (0.7s), toast drops with a small overshoot (0.45s delay), rows stagger 120ms.
- Reduced motion: final static frame, toast in place.
- A11y: one `role="img"` with a label listing the heading and rows.

## 2. `MakerTable({ category, sign })`
`category: VendorCategory` (11 values in `lib/markets`), `sign: { title, day, date } | null`.

- What: a maker's market table: striped blue and white awning, two poles, table with a cloth, three goods on top, and a hanging chalkboard sign with the market name and date. The hands or person are optional and must stay faceless and generic.
- Size: viewBox about 360x250; full width on phone (about 358px), up to 520px on desktop. Sits on solid yellow.
- Goods: a distinct set of three per category (produce crates, loaves, wrapped meat and fish, milk and eggs, jars and takeaway boxes, bottles, pottery and prints, flower pots, soap and balm, a service sign board, a mixed set).
- Interaction: tapping a category chip swaps the goods; picking a market row below (tap, hover, focus) changes the sign. Upgrade ideas: goods drop with a squash, the cloth and awning sway slightly, the sign swings once on change, tapping a good makes it hop.
- States: `sign === null` shows "Your table / Dates coming". Truncate long names (up to about 24 characters).
- Reduced motion: instant swaps.
- A11y: `role="img"` with a label naming the category and sign.

## 3. `OrganizerStall({ marketName, state })`
`marketName: string | null`, `state: 'idle' | 'unclaimed' | 'verified'`.

- What: a small stall with a yellow awning, a name board, and an organizer's clipboard beside it.
- Size: viewBox 300x190; max 300px wide on phone, 420px on desktop. Sits on night navy.
- States: idle shows "Your market"; unclaimed shows the name with an empty stamp space (an upgrade may add a waiting pencil); verified stamps a blue check on the clipboard (never shown for unverified markets).
- Motion: name board rises on change; stamp thumps in (scale 1.9 to 1, slight rotate).
- Reduced motion: static.
- Decorative (`aria-hidden`); the select and buttons carry the meaning.
