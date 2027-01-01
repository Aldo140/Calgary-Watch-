# Market page template v2 (Jan 1 2027): every /markets/:slug

Owner ask (Aldo): redo the market listing TEMPLATE (example: /markets/crossroads-market-3e4833) so it's much more professional, bold and creative. Being listed here, and above all being a CalgaryWatch partner, should feel like a privilege. Mobile first. Calgary residents first: maximum value for the person deciding whether and when to go. Same process as the /markets v3 redesign (see docs/markets-v3/PLAN.md and the live /markets page, src/components/markets/v3/): one agent per section, hero on the top model, section agents write asset briefs, a separate asset agent builds the art.

Current template being replaced: src/components/markets/MarketDetail.tsx (read it for every feature it has; keep the useful ones). Current problems: the old generic awning-and-crates illustration (MarketCover/MarketArt, banned), wide-tracked mono uppercase labels, a generic feel. Live screenshots: /home/user/shots/cx-p-top.png, cx-p-full.png, cx-d-top.png, cx-d-full.png.

## Architecture (in place)
- DiscoveryPage renders `MarketPage` (src/components/markets/detail/MarketPage.tsx). `useMarketDetail.ts` computes every fact once into `ctx` (read it). Compute extra derived values inside your own section.
- You own only your files:
  | Section | Component | Stylesheet | Asset file |
  |---|---|---|---|
  | Hero (status, when, where, actions, identity art/photo) | detail/Hero.tsx | styles/market-page/hero.css | detail/assets/hero-art.tsx |
  | Visit (dates calendar, hours, getting there: map, parking, transit, good-for, weather for the next date, add to calendar) | detail/Visit.tsx | visit.css | detail/assets/visit-art.tsx |
  | Story (about, what's there/amenities, guide take, vendor lineup via MarketLineup, organizer photo gallery with credit) | detail/Story.tsx | story.css | detail/assets/story-art.tsx |
  | Partner (who runs it, CalgaryWatch Partner status for claimed markets, organizer's other markets, claim CTA for unclaimed, sell-here CTA to vendor account /vendor + per-market apply ctx.vendorApply, OrganizerDesk for owners) | detail/Partner.tsx | partner.css | detail/assets/partner-art.tsx |
  | Around (also that day, neighbourhood + community check, live map, other markets coming up, sources/last checked/correction, phone action dock) | detail/Around.tsx | around.css | detail/assets/around-art.tsx |
- Root classes `.mp-hero`, `.mp-visit`, ... Tokens in styles/market-page/base.css (`.mp`). Mobile-first CSS; desktop at `@media (min-width: 900px)`.
- Reuse freely for brand consistency: markets v3 assets (src/components/markets/v3/assets/browse-art.tsx MarketEmblem/emblemKind etc., hero-art.tsx pieces) and existing helpers (lib/marketDays, MarketMap, MarketLineup, OrganizerDesk, VerifiedMark, SourceBadge, SkyGlyph, useCalgaryWeather). Don't edit files outside your own; copy if you must change one.
- The template must work for EVERY market: 0 dates, cancelled dates, no organizer entity, unclaimed vs claimed (partner), indoor/outdoor, holiday one-offs, with or without a photo. Check several: /markets/crossroads-market-3e4833, Hillhurst Sunnyside, Dalhousie Harvest (has an organizer photo + claimed), a Christmas one-off, YYC Flea. Find slugs in src/generated/discovery-index.json.

## Partner positioning
Claimed markets are CalgaryWatch Partners: give them a premium, earned-looking treatment (partner seal, "dates confirmed by the organizer", richer layout) without inventing anything. Unclaimed markets still look professional, with a tasteful "Run this market? Claim it free" invitation, never shaming.

## Rules (hard)
- Real data only; never invent vendors, reviews, crowds or numbers. Print image credits.
- No AI tells: no short accent dash before labels, no "01 /" numbered eyebrows or "No. 07" numbering, no decorative rules, no wide-tracked tiny mono uppercase labels. Solid yellow chips (#ffdf4f) or plain Inter text instead.
- Canadian English, friendly, no em dashes in copy. Crime/311 framed as community awareness.
- Accessible (headings, focus, 44px targets, reduced motion). SVG/CSS motion only, transform/opacity, no new npm packages.

## Check your work
Dev server: http://localhost:3000 (don't start another). `node /home/user/shots/shot.cjs <url> /home/user/shots/mp-<section>-<name> phone|desk` then view PNGs (390 phone + 1440 desktop). `npx tsc --noEmit -p .` must pass. Don't commit.
