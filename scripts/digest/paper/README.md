# Paper kit (`scripts/digest/paper/`)

Shared building blocks for every CalgaryWatch email, built from the approved v4 redesign
(`emailv4/DIRECTION.md`, `A11Y.md`, the mockups in `emailv4/emails/`). One import:

```ts
import * as paper from './paper/index.js';          // from scripts/digest/*
import * as paper from '../../scripts/digest/paper/index.js'; // from src/lib/*
```

| File | What it holds |
|---|---|
| `register.ts` | `Register`, `EmailKind`, `Lists`, `registerFor`, `registerForLists` |
| `tokens.ts` | colours (light `INK`, dark `NIGHT`), `FONT`, `CATEGORY`, `CHIP`, `HEAT`, `tokensFor`, `groundFor`, `CONTRAST_PAIRS`, `contrastRatio` |
| `assets.ts` | `COVERS`, `MARKS`, `coverFor`, `envelopeCover`, `paperImages`, `toResendAttachments`, `inlineForPreview`, `jpegSize` |
| `html.ts` | `esc`, `raw`, `t`, `href`, `img`, `twin`, `markImg`, `distance`, `distanceWords`, `highlight`, `table`, `spacer`, `font` |
| `css.ts` | `paperCss` (dark mode x3, forced colours, mobile, 200% zoom reflow, reduced motion), `DARK_RULES` |
| `components.ts` | every section component (below) |
| `document.ts` | `paperDocument`, `htmlBytes`, `GMAIL_CLIP_BYTES` |
| `text.ts` | plain-text part helpers |
| `build-assets.ts` | rebuilds `brand/email-covers/` and `brand/email-marks/` (never run by a sender) |
| `gallery.ts` | sample email per register to `dist-preview/paper/` (sample data only) |

Tests: `node --import tsx --test tests/emailPaper.test.ts`.

## Registers

What the reader signed up for decides how the email looks. The register only changes how facts are
set, never which facts are shown.

| `Register` | DIRECTION name | Used by | Look |
|---|---|---|---|
| `safety` | record | Monday brief (every scope), Monday welcome | cool paper #FAF8F3, condensed headlines, navy button, seal sign-off, radius 14, no yellow slabs or photos |
| `events` | weekend | Thursday picks (every variant), Thursday first | warm paper #F7F2E8, yellow flag nameplate, night cover with the h1, tickets, blue button, plane slab, radius 24, no red |
| `both` | blend | "Your week", welcome for readers on both lists | record masthead + tabs, record front half, `fold()`, weekend back half, plane sign-off |
| `notice` | notice | verify, claim, vendor, feature lead, webinar, pick follow-up | compact lockup + desk, one notice card with its own cover, seal |
| `stoppress` | stop | instant alerts | `stopPressBand`, no cover, safety line instead of a sign-off |

```ts
registerFor(kind: EmailKind, lists?: Partial<Lists>): Register
registerForLists(lists: { safety: boolean; events: boolean }): Register
// EmailKind = 'digest' | 'welcome' | 'events' | 'events-welcome' | 'combined' | 'alert'
//           | 'verify' | 'claim' | 'vendor' | 'feature-lead' | 'webinar' | 'pick-followup'
```

Kind wins: the Monday brief is always `safety` and Thursday always `events` even for a reader on both
lists (they get the list they are reading). Only `welcome` follows the lists.

## Document

```ts
paperDocument({ title, preheader, register, body: string[], fontsOrigin?, googleFonts? }): string
htmlBytes(html): number   // must stay under GMAIL_CLIP_BYTES (100 KB)
```

`lang="en-CA"`, `<title>` = subject, colour-scheme metas, Outlook settings, the kit stylesheet,
hidden preheader with padding, the 600px sheet. `body` is rows, in reading order.
Pass `fontsOrigin: branding.origin` so Apple Mail gets the condensed headline face from
`public/fonts/email/bricolage-condensed-800.ttf` (deployed with the site); every other client
falls back to Arial Narrow/Arial.

## Images (cid only)

```ts
paperImages(html: string, extra?: InlineImage[]): InlineImage[]
```

Returns exactly the inline parts the HTML references: kit covers/marks from disk (cached per run)
plus any of `extra` it uses (listing photos, legacy letterhead). It throws on a `cid:` it cannot
supply. The result always passes `validateImages(html, result)`. Put it straight on
`OutgoingEmail.inline` (send.ts). `toResendAttachments(images)` gives the Resend shape for senders
that call Resend directly (scripts/ops/lib/resend.ts). `inlineForPreview(html)` swaps cids for data
URIs, for dist-preview pages only.

Covers (`CoverKey`, 1056x704 JPEG, <=110 KB, shown at 528x352):
`envelope-{winter,spring,summer,autumn,bright}`, `monday-quiet`, `monday-city`, `thursday`,
`your-week`, `welcome-safety`, `welcome-events`, `claim-approved`, `vendor-receipt`, `lead-receipt`,
`pick-followup`, `webinar`, `account-verify`.

```ts
coverFor(kind, { month, quiet?, cityEdition?, lists? }): CoverKey | null   // null for alerts
```

Marks (`MarkKey`, PNG, light + `-night` twins): `lockup-record`, `lockup-h`, `flag-weekend`,
`byline-{record,weekend,blend}`, `seal-desk`, `plane-weekend`, `skyline-footer`, `stamp-cw-pick`,
`stub-skyline`, `stamp-{record,weekend,both}`, `badge-seal`, `seal-approved`, `postmark-cw-pick`,
`horizon-{fri,sat,sun}`, `stop-emblem-white`, `stop-band-skyline`, `stop-siren`.
Use `twin(key, width, opts)` for a mark with its night twin, `markImg(key, width, opts)` for one image,
`img({ cid, width, height, alt })` for listing photos.

## Components

Rows (go straight into `body`):

```ts
masthead(o: { register: 'safety'|'both', date, edition, issue?, chip, ears?: { left?, right? }, tabs?: Tab[] }
          | { register: 'events', date, place, chip, section? }
          | { register: 'notice', desk, date }): string
cover(o: { register: 'safety'|'both', cover: CoverKey, caption?: { lead, rest? }, credit? }
       | { register: 'events', cover: CoverKey, headline, highlight?, deck? }): string   // events cover holds the h1
fold(o?: { title?, deck?, chipLabel?, id? }): string            // blend: record -> weekend; id 'out-and-about'
frontPage(o: { headline, highlight?, facts: {figure,label}[] }): string  // city edition, typographic cover + h1
headline(o: { register, salutation?, text?, highlight?, deck?, byline?: { line1, line2? }, half? }): string  // the h1
sectionRow(o: { register, inner: string, half?: 'front'|'back', top?, bottom?, id? }): string
ctaRow(o: ButtonOptions & { register, aside?: Text, top? }): string
stopPressBand(o: { time?, ago: Text, headline, safety, emergency? }): string   // the alert h1
signoff(o: { register, head, body?, sig? }): string            // seal / weekend slab / plane / stop line
footer(o: { register, branding, why: Text, links: FooterLink[], recipient?, slip?: { title?, since?, rows: SlipRow[] } }): string
```

Fragments (go in `sectionRow({ inner })`):

```ts
sectionHead({ register, title, meta?: Text, half?, level? })
statTiles(register, tiles: { figure, unit?, label, tone: 'navy'|'card'|'tint' }[])   // max 3
factChips(facts: { label, going? }[])                              // weekend facts
conditionsCard({ label, word: 'Calm'|'Quiet'|'Steady'|'Busier'|'Busy', sentence, days: { label, count, level: 0|1|2|3 }[] })
weekendPlanner(days: { day, date, sunset?, horizon?, entries: { time, title, note?, going? }[], footnote? }[])
closestCard({ category, categoryLabel?, title, href, body?, metres?, community?, walk?, source })
reportRow({ category, categoryLabel?, title, href, meta, metres?, community? })
reportList(rows: ReportRowOptions[], { intro? })
distanceStamp({ metres?, community? })
ticketHero({ title, venue, metres?, photo?: { cid, width, height, alt }, stamp?, body?, reasons?, verified?, social?, credit?, stub: { day, when, extra? }, rsvpHref, note? })
ticketRow({ stub: { top?, big, bottom? }, tone: 'navy'|'tint'|'yellow', title, body?, meta?: Text, action?: { label, href, ariaLabel? }, register? })
noticeCard({ status: 'action'|'received'|'approved'|'reminder'|'replay', stamp?, title, level?, body?, cover?, pairs?, monoKeys?, cta?, smallPrint?, extra?, register?, id? })
keyValues(pairs: [string, Text][], { mono? })
stepRows(steps: { title, body?, href?, linkLabel? }[])
chip(label: Text, tone?: ChipTone)
categoryChip(category, label?)
button({ label, href, tone: 'record'|'weekend'|'night'|'stop', full?, ariaLabel?, arrow? })   // with VML
textLink(label, url, { ariaLabel?, block? })
footerLinks({ origin, unsubscribeUrl?, unsubscribeLabel?, plainUrl?, alertsOffUrl?, plansUrl? }): FooterLink[]
subscriptionCard({ title?, since?, rows: SlipRow[] })
preheader(text)
maskEmail(email)
```

`category` is the app's `IncidentCategory` (`crime | traffic | infrastructure | weather | emergency`);
the chip prints a word (Crime, Road, Water, Weather, Emergency).

## Rules the kit enforces

- Plain strings are always escaped. Only `raw()` fragments pass through; use `raw()` only for kit
  output such as `distance(m).html`, never for data.
- `href()` refuses anything but http(s), mailto, tel, `#` and site-relative links.
- An `aria-label` must start with the visible label (buttons, footer links).
- `footer()` runs `assertPaperBranding` (same rule as render.ts `assertBrandingComplete`): missing or
  placeholder sender, address or support email refuses to render.
- One h1 per email: `headline({ text })`, the events `cover`, `frontPage`, `stopPressBand` or a
  `noticeCard` (level 1). Use exactly one of them.
- Distances read as words (`240 metres`); never print metres for centroid rows (`community` instead).
- No accent dashes, numbered eyebrows, rules, tracked uppercase, gradients or shadows: the test
  scans every register's output for them.
- Images: cid only, width/height/alt on every one, covers <120 KB. Keep the whole HTML under 100 KB.

## Plain text

```ts
textMasthead(parts: string[])        // "CALGARYWATCH · The Monday brief · Monday, January 11 · Beltline edition"
textHeading(title) · textItem(text) · textLinkLine(label, url) · wrapText(text, width?)
textFooter({ why, links, branding }) · textDocument(blocks) · longTextLines(text)  // [] when every line <= 72
```

## Headers, unsubscribe, replies

The kit renders HTML only. `List-Unsubscribe`, reply routing, segmentation and kill switches stay in
send.ts and the senders, unchanged. The footer prints whatever unsubscribe URL the sender passes
(the list this email belongs to; the all-URL for the combined email; alerts-off for alerts).

## Lifecycle notices (`notices.ts`)

Claim approved, vendor receipt, feature lead (business copy and reader receipt), CW pick follow-up and
ads webinar 1-4 all render through `notices.ts` in the notice register (mockups:
`emailv4/emails/lifecycle/`).

- The copy stays in `src/lib` (`claimApprovalEmail`, `vendorAccount`, `featureLeads`, `cwPicks`,
  `adsWebinar`). Those modules are in the web bundle too, so they import this kit **as types only**
  and return a `NoticeSpec` (plain data: status word, filed line, outcome sentence, key/value rows,
  blocks, CTA, small print, footer). `tests/lifecycle-notices.test.ts` fails on a runtime import.
- `renderNotice(spec, branding)` gives `{ subject, html, text, inline }`; `inline` is exactly the cid
  images the HTML references (cover, lockup, seals, skyline). `noticeMail(spec, noticeBranding(process.env, ...))`
  is what the senders use: without `DIGEST_MAILING_ADDRESS` it returns the plain-text part alone
  (the kit footer refuses to render without the CASL address), so a sender keeps working as it did
  before the redesign.
- Blocks the kit did not have: `calendar` (webinar ticket), `track` (vendor Done / Now / Next),
  `answers` (pick follow-up), `preview` (claim "How neighbours see it now"), `stats` (each figure
  only at 5 or more, the panel hides otherwise), `kv`, `steps`, `heading`, `para`, `small`, `cta`.
- Webinar 4 uses the chip word **Follow-up**: the session is not recorded, so there is no Replay
  email until `WEBINAR` gets a real replay URL.

## Account verify (Firebase template)

Firebase Authentication sends the verification email itself, so it cannot carry cid attachments.
`brand/email-templates/account-verify.html` is the same notice, rendered by this kit, with hosted
image URLs (the only email allowed to use them) and Firebase's placeholders (`%LINK%` three times,
`%EMAIL%` twice).

1. Copy these files into `public/email-assets/` and deploy the site, so they are served from
   `https://calgarywatch.ca/email-assets/`: from `brand/email-covers/` `account-verify.jpg`; from
   `brand/email-marks/` `lockup-h.png`, `lockup-h-night.png`, `seal-desk.png`, `seal-desk-night.png`,
   `skyline-footer.png`, `skyline-footer-night.png`. Open one URL in a browser to check.
2. In the template, replace both `{{MAILING_ADDRESS}}` with the value of `DIGEST_MAILING_ADDRESS`.
3. Firebase console > Authentication > Templates > Email address verification > edit (pencil):
   - Sender name: `CalgaryWatch`; reply-to: `aldo@calgarywatch.ca`.
   - Subject: `Confirm your email for CalgaryWatch`.
   - Message: paste the whole file (from `<!DOCTYPE html>` to `</html>`). Keep `%LINK%` and
     `%EMAIL%` exactly as written.
4. Save, then create a test account with an address you read and check the email in Gmail (web and
   phone), Apple Mail and Outlook: the button and the printed link both open the verification page,
   images load, and dark mode reads.

If the console shows the message as not editable for this template, leave it as is and tell the
desk: the fallback is sending the link ourselves with the Admin SDK's `generateEmailVerificationLink`
through Resend, where the normal cid pipeline applies.
