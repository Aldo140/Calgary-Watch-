# Asset brief: Partner section (`detail/assets/partner-art.tsx`)

Feel: being a CalgaryWatch partner is earned. Night sky and gold for partners, bright and friendly for everyone else. Same hand as markets v3 (2.5px ink outline #0d1b2a, flat fills, rounded joins).

Palette: ink #0d1b2a, night #0b1633, yellow #ffdf4f (gold gradient #fff3b0 to #d9a514), blue #1554d1, cyan #22c3e6, red #e5483b, paper #f6f3ec.

Rules: real data only in any art text; no invented logos, crowds or numbers; no wide-tracked uppercase, no "No. 07" numbering. Motion is transform/opacity only; the resting state is fully visible; `prefers-reduced-motion` stops everything (handled in partner.css, class prefix `mppa-`). Keep export names and props.

| Export | Props | Size | States | Motion |
|---|---|---|---|---|
| `PartnerSeal` | `{ name: string; since?: string }` | viewBox 260x286, shown 270px phone / 340px desktop, on night | rest, hover, tapped. `since` is in the accessible name only | stamps in on reveal, slow light sweep (`mppa-shine`), star twinkle, tap turns it once (`is-turning`) |
| `OrganizerCrest` | `{ name: string; image?: string }` | 92x104 | `image` (organizer entity's own image, section prints its credit) else initials (up to 3) in a shield with awning, colour picked from the name | none |
| `ClaimStall` | `{ marketName: string; step: 'dates' \| 'badge' \| 'apply' }` | viewBox 320x240, up to 440px wide, on #e4eefc | dates: calendar; badge: rosette with check; apply: envelope. Sign shows the market name (clipped at 26) | counter object pops on change (`mppa-pop`, keyed by step) |
| `MakerTable` | re-export of markets v3 `{ category, sign }` | viewBox 360x250, up to 520px, on yellow | goods per vendor category; sign shows next date or "Dates coming" | goods pop on reveal and category change |

Wanted from the asset agent: richer seal (engraved rim, real depth, Calgary Tower and Rockies), a crest family with a few shield and awning variants, a claim stall with more character (an empty stool, a "your name here" feel without shaming).
