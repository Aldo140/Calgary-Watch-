# /markets v3 plan (Jan 1 2027)

Owner ask (Aldo): Calgary residents first, maximum value for the people browsing. The current market illustrations (MarketCover/MarketArt in ListingArt.tsx) and the tilted green scrolling ribbon ("CROSSROADS · HILLHURST SUNNYSIDE · THE CORE…", ProfileRibbon) are out: do not use either. Take the vibe/branding of the home page (`/`, src/components/home/HomeHero.tsx + CalgarySky.tsx: navy night sky, live clock, skyline, yellow "Calgary.", bold tight headline, tow-banner plane) and push it MUCH further. Mobile is the bigger focus; desktop must look great too. Motion and interaction between assets and elements.

## Architecture (already in place)
- `src/pages/DiscoveryPage.tsx` renders `MarketsV3` (src/components/markets/v3/MarketsV3.tsx).
- `useMarkets.ts` computes every fact once and passes `ctx` to sections. Read it. If you need a new derived value, compute it inside your own section file (don't edit useMarkets.ts unless you are the Browse agent and it's about the list/day state).
- One file + one stylesheet per section. You own ONLY your files:
  | Section | Component file | Stylesheet | Asset stub file |
  |---|---|---|---|
  | Hero (top, desktop+mobile) | v3/Hero.tsx | styles/markets-v3/hero.css | v3/assets/hero-art.tsx |
  | Week planner | v3/Week.tsx | styles/markets-v3/week.css | v3/assets/week-art.tsx |
  | Browse (filters, list, map, dock) | v3/Browse.tsx | styles/markets-v3/browse.css | v3/assets/browse-art.tsx |
  | Plan your morning (visit planning + around the market) | v3/Morning.tsx | styles/markets-v3/morning.css | v3/assets/morning-art.tsx |
  | Community (email band, sellers/organizers, owner desk) | v3/Community.tsx | styles/markets-v3/community.css | v3/assets/community-art.tsx |
- Shared tokens in styles/markets-v3/base.css (`.mk3` root). Scope every CSS rule under your section's root class (`.mk3-hero`, `.mk3-week`, ...). Phone rules mobile-first; desktop at `@media (min-width: 900px)`.
- You may import existing helpers (lib/marketDays.ts, MarketMap, MarketsPhone pieces, MarketsDesk SellBoard/OrganizerPanel, MarketsOwnerDesk, SkyGlyph, CalgarySky) but restyle them for v3. Never import MarketCover/MarketArt/ProfileRibbon.

## Assets process
Each section agent:
1. Writes `docs/markets-v3/briefs/<section>.md`: a detailed description of every custom asset it needs (what it depicts, size per breakpoint, palette, states, motion, how it reacts to scroll/hover/tap/data, reduced-motion fallback), plus the exact exported component name(s) and props.
2. Creates its asset stub file with those exports working as simple, honest placeholders (simple SVG shapes) so the build passes. Use the component from the section.
Then the asset agent replaces each stub's implementation with the real art, keeping the exported names + props.

## Rules (hard)
- Real data only. Never invent vendors, reviews, crowd sizes, or numbers. Every date comes from the organizer feed.
- No "AI tells": no short accent dash/line before labels, no "01 /" numbered eyebrows, no decorative rules, no wide-tracked tiny mono uppercase labels everywhere. Use solid chips (yellow #ffdf4f) or plain Inter text.
- Plain, friendly Canadian English copy (neighbour, centre). No em dashes in copy.
- Accessible: real headings, focus states, 44px tap targets, `prefers-reduced-motion` respected, good contrast.
- Perf: SVG/CSS motion, no heavy libraries, no new npm packages. Transform/opacity animations only.
- Don't touch other sections' files, the old MarketsBoard.tsx, or shared components outside v3 (copy a piece into your file if you must change it).

## Check your work
- Dev server already runs at http://localhost:3000 (don't start another). Screenshot script: `node /home/user/shots/shot.cjs <url> <outprefix> phone|desk` writes `<outprefix>-top.png` and `-full.png`. Look at 390px phone AND 1440px desktop.
- Local data: 29 markets but the committed feed is from October, so only a few show upcoming dates locally. Design for 0-30 upcoming markets and 0-10 open now.
- `npx tsc --noEmit -p .` must pass for your files.
- Don't commit or push; the lead does.

## Use our own assets (owner ask, Jan 1)
- Organizer-granted photos: `market.image` / `market.images` (EntityImage {src, alt, credit}); always print the credit. Currently Dalhousie Harvest + MAG Holiday (public/images/markets/). Show the real photo where a market has one; fall back to the custom generated identity art.
- Organizer logos/images: public/images/orgs/ (115 files; match via market.organizerEntityId -> organization entity images/logo in discovery data).
- Brand: public/images/brand/ (city-spark mark, plane marks, logo), public/images/illustration/ (calgarywatch-start-market-v1.webp, skyline rule, bow emblem), public/images/photo/calgary*.webp, CalgarySky component.
- Vendor account: applying to any market also creates a free vendor account with a /vendor desk (browse markets that fit your category/dates, one-tap apply). Link "Become a vendor" to /vendor.
