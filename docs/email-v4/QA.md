# Email v4 redesign: QA report

Run on 2027-01-01, branch `claude/email-morning-paper`, working tree uncommitted. Nothing was
committed, pushed or sent. No Resend key was present or used. All copy shown in previews is sample
data.

Screenshots, sheets and the QA harness are in
`/mnt/project-files/weekly-emails-redesign/v4/qa/`:
- `qa-sheet.png` is the overview: every variant at 390 px in light, dark, forced colours and images off.
- `qa-<family>.png` shows each family at 390 and 680 px in all five modes.
- `shots/` holds 360 full-page JPEGs: 36 emails x 2 widths x 5 modes.
- `qa-report.json` has the raw numbers for every check.
- `tools/` has the harness, screenshot and sheet scripts.

## Summary

| Check | Result |
|---|---|
| Full test suite (`node --import tsx --test tests/*.test.ts`) | PASS: 2279/2279 after the review fixes (2235/2235 in the first pass, after fixing 3 stale assertions in `tests/plans.test.ts`) |
| `npx tsc --noEmit` | PASS: 0 errors. The only error before was the gitignored `src/generated/home-inventory.json`, which `npm run discovery:home` generates. |
| `npm run digest:contrast` | PASS: 1718 text nodes across 16 situation/email pairs, all legible |
| Preview build (`scripts/digest/preview.ts`, `digest:publish-previews`) | PASS: 38 files, raw (cid) and browser versions |
| Web bundle (`vite build`) | PASS: built in 22 s, no `node:fs` in the client bundle. The full `npm run build` was not run because prerender and OG cards are outside this change. |
| Images are only `cid:`, and every cid has an attachment | PASS for all 36 sent emails (`validateImages` is empty, and `paperImages` threw on none). The Firebase verify template uses hosted images by design (see Open items). |
| No unused attachments, all images have dimensions and are undistorted | PASS |
| HTML under 100 KB (Gmail clip) | PASS: largest is 68.7 KB (combined); alerts 29 to 32 KB; notices 21 to 34 KB |
| Attachment weight | Monday/welcome 207 to 220 KB (10 parts), Thursday 215 to 244 KB (13 to 15), combined 209 to 233 KB (10 to 12), alerts 84 to 107 KB (4 to 5), notices 197 to 213 KB (7 to 9) |
| Plain-text part | PASS: present for every variant, no line over 72 characters (except URLs), `Label: URL` links, no ASCII rules |
| Unsubscribe, mailing address, List-Unsubscribe | PASS. Digest, Thursday and combined carry Unsubscribe plus the address in HTML and text, and combined carries all three stop links. Alerts carry "Turn alerts off" plus the address, and `unsubscribeUrl` (settings) still feeds List-Unsubscribe. Notices are service emails (no list), with the address in HTML and text; webinar mails keep the "Reply stop" line and the Arctos address. `scripts/digest/send.ts` (the List-Unsubscribe header) is unchanged. |
| Banned patterns | PASS: 0 `text-transform:uppercase`, 0 `::before/::after`, 0 positive letter-spacing, no numbered eyebrows, no accent dash before labels |
| `lang`, `role="presentation"`, alt | PASS: `lang="en"` and `<title>` on all; every `<table>` has `role="presentation"`; every `<img>` has alt |
| Dark-mode CSS | PASS: `prefers-color-scheme`, `[data-ogsc]` and `forced-colors` rules and `color-scheme` meta on all. One visual bug found and fixed (see Fixes). |
| Screenshots at 390 and 680 (light, dark, grayscale, forced colours, images off) | PASS: no horizontal overflow and no broken images in any of the 360 shots |
| Compared to `/tmp/emailv4/out` sheets | PASS with small fidelity gaps (see Open items) |
| Sender dry runs | PARTIAL: weekly, events and alerts with `DIGEST_DRY_RUN=1` get through config and branding and then stop at `FIREBASE_SERVICE_ACCOUNT` (no credentials here). Claims, picks, vendor and webinar senders say "No Firebase credentials; nothing to do". The feature-leads sender needs a project id. So no full dry run was possible. The send path itself is covered by tests (`alertOutgoingEmail`, `digestImages(html)` in weekly/events, `noticeMail`). |
| Alert CASL guard | PASS: with no branding env, `scripts/alerts/send.ts` refuses to start with a clear message |

## Fixes made during QA (minimal)

1. `tests/plans.test.ts`: 3 stale assertions updated to the approved copy and kit rules:
   - the Title Case plain-text heading "Also On in Calgary";
   - the kit now refuses the fake link `u`, so that test now uses a real unsubscribe URL;
   - "Out and about" replaces "Out &amp; about".
2. `scripts/digest/paper/digest.ts`: in dark mode, the "This week" bar of "Your usual" was navy on a
   navy card and disappeared. It now gets `cw-heat3`, which turns it light in dark mode; light mode
   is unchanged. A test was added in `tests/digest-paper.test.ts`.
3. `.github/workflows/incident-alerts.yml`: added `DIGEST_SENDER_NAME` and `DIGEST_MAILING_ADDRESS`,
   the same repo vars the digest workflows use. Without them the rewritten alert sender refuses to
   start, which was the blocker the alerts build reported.
4. `.github/workflows/ads-webinar-emails.yml`: the feature-leads step now gets `DIGEST_MAILING_ADDRESS`.
   Without it the redesigned lead emails silently fall back to plain text.
5. `scripts/digest/preview.ts`: the admin-gallery `alert.html` was rendered with the old three-argument
   call, so it had no legal footer. It now renders with branding, as the real sender does.

## Review fixes (second pass, 2027-01-01)

Both review findings were checked against the code first, and both were correct.

6. **The New Year "new look" hello was missing** (weekly.ts:572). Nothing like it was in the code;
   the only way it could have appeared was a planner note, and welcome readers never get those.
   Fixed with the copy and placement in `emailv4/newyear/NOTE.md`:
   - `scripts/digest/newLook.ts` holds the copy ("Happy new year. New year, new look." / "Hey there. ...
     Tell us what you think by replying right to this email. A real person on our team reads every
     reply." / "The CalgaryWatch team"), a card per register (white on record, warm yellow on
     weekend, white with the yellow highlighter on "new look" in the blend) and a plain-text version.
     There are no chips, rules or capitals, and the card has a transparent border so it shows in
     forced colours.
   - The gate is the send's `digestWeekKey`, not the clock at render time: `2027-W01`, which is Mon
     Jan 4 and Thu Jan 7 in Calgary time. Re-running that week still shows it; the next week never
     does. `DIGEST_NEW_LOOK_WEEK=2027-W02` moves it if the launch slips, and `DIGEST_NEW_LOOK_WEEK=off`
     turns it off. A badly formed value stops the run before any send.
   - It sits right after the masthead, before the h1 and the cover, in the Monday brief, "Your week"
     (combined) and Thursday picks, in both HTML and text. It shows above a planner note if both run
     that week.
   - Once a week per reader: Monday writes `newLook: true` on the `digest_sends` row, and Thursday
     skips the card if Monday already showed it. A reader on both lists who got the combined email is
     skipped on Thursday anyway.
   - **Not shown to welcome readers** (first Monday email or first Thursday email), on purpose. Their
     first email is already a hello, and "the new look" means nothing to someone who never saw the
     old one. This is a product call and easy to change: drop the `!isFirstEmail` in weekly.ts.
   - Reply handling is unchanged. Monday replies go to the tokenised reply route; Thursday replies go
     to `DIGEST_REPLY_TO` or the support address, as before.
   - Previews: `digest-new-look`, `thursday-new-look` and `combined-new-look` (.html/.txt). Tests are
     in `tests/new-look.test.ts` (24).
7. **Weather was built but no sender used it** (paper/weather.ts). It is now wired in, following
   `paper/WEATHER.md` / `emailv4/weather/PLAN.md`:
   - `scripts/digest/runWeather.ts` fetches once per run, before the reader loop, for the Calgary
     city point only. No reader data goes into any weather URL. Every source fails soft, the whole
     fetch is capped at 20 s, and `DIGEST_WEATHER=off` is the kill switch. Dry runs do fetch, because
     it is a read-only public call and it rehearses the real path.
   - Monday brief: the "The week ahead" row goes straight after the week at a glance, including in
     quiet weeks. "Your week": the blend version goes after the glance, before Near home. Thursday:
     each weekend planner day shows its high, low and sky word, with "Weather for Calgary, in °C.
     Forecast: Open-Meteo." under the planner. All three have plain-text versions.
   - With no data (the fetch failed or the switch is off), each email is byte-for-byte what it was
     before. This is tested.
   - Weather glyphs go out as inline cid parts: `digestImages()` in art.ts now passes
     `weatherImages(html)` to the kit, so `validateImages` stays clean. The section CSS is added only
     when a `wx-` section is present.
   - Size: the worst case (combined + weather + new look + first-combined notice + a long planner
     note) is 89 KB, under the clip. With weather, raw Monday is about 86 KB and combined about 93 KB
     by `wc -c`. Weather adds up to 14 small glyph parts (under 1.4 KB each).
   - `digest:contrast` now also audits the new-look and weather variants (22 email/situation pairs,
     2529 text nodes, all legible). Previews: `digest-weather`, `thursday-weather` and
     `combined-weather`, using the SAMPLE forecast fixture for the week of Jan 11 2027. Tests are in
     `tests/email-weather-wiring.test.ts` (20).
   - Not wired yet (smaller slots in the plan): the per-pick weather lines and the indoor chip on
     tickets, the Fri to Sun row on the night half of "Your week", the welcome cover caption, and
     the ECCC warning line in instant alerts (`scripts/alerts/*` belongs to another workstream).
     Going-only Thursdays show weather on all three planner days, not just the days with a going
     ticket.
   - Screenshots were checked at 390 and 680 px (headless Chrome) for the new-look card in all three
     registers and the weather row and planner.

Re-run after these fixes: full suite **2279/2279 pass**, `npx tsc --noEmit` **0 errors**,
`npm run digest:contrast` **all legible**, and previews rebuilt (`dist-preview/`, 28 described
emails in the manifest, 6 of them new).

## Open items (not fixed)

- **Open-Meteo licence (decision for Aldo).** The free Open-Meteo API is for non-commercial use.
  The website already uses it, and the emails now do too. Either take the paid plan (an API key on
  `customer-api.open-meteo.com`) or switch the forecast to ECCC. Until that is decided,
  `DIGEST_WEATHER=off` removes weather from every email with no other change.
- **Weather needs outbound network from the Actions runner** to `api.open-meteo.com` and
  `api.weather.gc.ca`. If it cannot reach them, the emails go out without weather, as designed.

- **Hosted assets must be deployed before send.** `public/fonts/email/bricolage-condensed-800.ttf`
  (the condensed headline face, referenced from `https://calgarywatch.ca/fonts/email/`) is new and
  untracked, and the URL currently returns 404. Until it is committed and deployed, headlines fall back
  to Helvetica/Arial: readable, but less condensed than the mockups.
- **Firebase verify template.** `brand/email-templates/account-verify.html` uses 7 hosted images under
  `https://calgarywatch.ca/email-assets/` (Firebase cannot send cid parts). `public/email-assets/` does
  not exist yet and the URLs return 404. Follow `scripts/digest/paper/README.md` "Account verify"
  steps 1 to 3 (copy assets, fill `{{MAILING_ADDRESS}}`, paste into the Firebase console). The
  screenshots here use the local files.
- **Repo vars.** The workflow fixes only work if `DIGEST_SENDER_NAME` and `DIGEST_MAILING_ADDRESS` are
  set as repo variables. The weekly digest already relies on them.
- **Alert admin gallery.** It still shows a single `alert.html`. The 5 stop-press variants from
  `scripts/alerts/previews.ts` (home, held, held-resolved, emergency, multi) are not written into
  `dist-preview` or the gallery. Its gallery note ("Red 'Heads up' cover") describes the old design.
- **Small differences from the approved sheets** (design polish, not bugs):
  - Monday "Your usual" draws the usual range as a side label, not a band behind the bars.
  - The "Worth knowing" time tiles are all navy, not yellow where the count is non-zero.
  - The headline face differs while the condensed font is not deployed.
- **Sample-data observation.** The Monday sample lists five rows under "Closest to home" while the deck
  says four. The fifth is explicitly labelled "came in Aug 8, before this week", which is existing
  digest context behaviour (`src/lib/digest.ts`, unchanged).
- **No end-to-end dry run against Firestore** was possible here. Run one with credentials before the
  first live send: `DIGEST_DRY_RUN=1` for weekly, events and alerts, plus `DIGEST_TEST_EMAIL` for a
  real inbox check in Gmail, Apple Mail and Outlook.

## QA round 2 (2027-01-01, before the Jan 4 and Jan 7 sends)

Six specialist passes (segmentation, edge data, compliance, client rendering, workflows,
copy and brand) each added a test file that pins what they found as `todo` tests. Every finding
below was reproduced from its test before it was fixed. After each fix the `todo` was removed, so the
test now guards it. No test was weakened. Four older tests that recorded the old buggy behaviour
were updated to expect the fixed behaviour; they are listed under "Tests changed". Nothing was pushed,
no email was sent, and nothing was written to production Firestore.

New test files: `tests/email-v4-e2e.test.ts` (real send scripts against an in-memory Firestore,
`tests/fixtures/email-v4-e2e/`), `tests/email-v4-fuzz.test.ts`, `tests/email-deliverability.test.ts`,
`tests/email-client-rendering.test.ts` (headless Chrome), `tests/email-runtime-workflows.test.ts`,
`tests/email-copy-brand-qa.test.ts`.

### Segmentation (end-to-end senders)

| # | Finding | Status |
|---|---|---|
| F1 major | A reader on both lists got "Your week" on Monday, then turned Monday off, and got Thursday picks and a second new-look note | Fixed: `events.ts` always reads Monday's send record (not only while Monday is on) |
| F3 major | An unset `DIGEST_LIMIT` arrives as `""`, which gave a cap of 0, so Thursday and alerts mailed nobody | Fixed: `send.ts` `positiveInt()` treats blank, 0 or junk as 50. An unset `DIGEST_FROM` now uses the default From instead of `""` |
| F6 major | The alert run cap counted readers with nothing to send, so reader 51 onwards never got an alert | Fixed: `alerts/send.ts` counts emails, not accounts, and logs the readers the cap held back |
| F5 minor | Demo (sample) reports were emailed as real alerts | Fixed: `selectAlerts` drops `data_source: 'demo'`, the same rule the digest uses |
| F4 | An emergency sent during quiet hours moved the cursor past the reports quiet hours were holding, so those were never sent | Fixed: a new `alertHeldSince` keeps the older cursor for non-emergency reports until a send outside quiet hours. `selectAlerts({ reportsSince })` |
| F7 | A first-time alert reader (no cursor yet) lost quiet-night reports older than 6 h | Fixed: a reader with no cursor gets one started on a live run, even when nothing is sent |
| F2, F8 | Subjects read "1 things are on" and "1 things to do" | Fixed: `eventsSubject` pluralises correctly |
| F9 | An address-only reader's subject ended "— Your Area" | Fixed: the placeholder area is left out ("A quiet week near home" / "N reports near you this week") |
| F10 | A reader who had just left Thursday was offered "Add Thursdays" again | Fixed: `weekly.ts` does not offer it once `eventsDigestUnsubscribedAt` is set |

### Edge data (fuzz)

| # | Finding | Status |
|---|---|---|
| F1 **blocker** | A report with the legacy category `gas` (allowed by `firestore.rules`), or with no category, crashed the Monday brief, welcome and "Your week" for everyone near it | Fixed: `tokens.ts` `categoryTokens()` falls back to a neutral "Report" tile. It is used by `chip`, `categoryChip`, `reportRow` and `categoryWord`. The rules are unchanged on purpose: `gas` is a legacy category pinned by `tests/rules-contract.test.ts` |
| F9, F10 major | With weather, "Your week" reached 100.5 to 114.6 KB and Thursday with 20 going reached 108.7 KB, past the Gmail clip | Fixed. (1) At most 4 going stubs on Thursday and 3 in "Your week", then one "And N more plans saved" link. (2) "Your week" fits itself under the clip (`fitToClip`, `COMBINED_FITS`). In order, it drops the weekend forecast card (which repeats days 5 to 7), then the extra picks, then one report row, and only then the week forecast. (3) Listing titles are cut at 120 characters and venues at 80. (4) `warnIfClipped` logs any send that is still over. Plausible Jan 4 weeks now measure 96 to 98.5 KB, and Thursday with 20 going measures 80 KB |
| F2 major | 3 reports from 02:00 on the send Monday were reported as "Seven days in a row with nothing… from all week" | Fixed: `glanceWeekDays()` in `digestInsights.ts` is the one seven-column week. The streak and busiest-day angles use it too. When both partial Mondays have reports, they fold into one column |
| F3 to F8 minor | Newlines and bidi characters from form fields reached subjects. Unbounded going titles in subjects. A midnight show was labelled "all day". `NaN` distances or usual counts printed "NaN". The alert renderer was not capped | Fixed: `src/lib/emailSubject.ts` `subjectLine()` is used by the claim, vendor, lead, pick and Thursday/combined subjects. `sanitizeSubject` strips U+202A-202E and related characters. Going titles in a subject stop at 40 characters, and the subject at 100. "All day" now means date-only, or a midnight start lasting 20 h or more. `pickDistance` guards non-finite values, and so does the plain-text "usual" line. `renderAlertEmail` shows at most 5 reports |

### Compliance and deliverability

| # | Finding | Status |
|---|---|---|
| 1 major | "Your week" could be clipped by Gmail, which hides the CASL footer | Fixed (see edge F9 above). The 3-going plus opening-note case the pass flagged (106.6 KB) now passes |
| 2 major | Replies to the Thursday new-look note never reached the reply inbox | Fixed: Thursday's Reply-To is `sender.replyTo` (the inbound inbox first), and `events-digest.yml` now passes `DIGEST_INBOUND_ADDRESS` |
| 3 major | `sync-replies.ts` opened the default Firestore database, while `weekly.ts` writes `replyToken` to `VITE_FIRESTORE_DATABASE_ID` | Fixed: it now opens the same database, and `sync-email-replies.yml` passes the secret. The alert sender was aligned the same way, because it reads the same `users` |
| minor | Subject length with real event titles (122 characters) | Fixed (max 100) |
| setup | `DIGEST_FROM` must be the verified @calgarywatch.ca sender, not Resend's temporary one | Not checkable here (repo variables API returned 403). **Check in repo settings before Monday** |

### Client rendering

| # | Finding | Status |
|---|---|---|
| 2 major | Words split mid-word at 360 and 320: the pick-of-the-week headline ("Bridgelan/d"), the alert "CalgaryWatch" wordmark, report-row titles, planner columns, weather day cells and notices | Fixed with phone-only rules. At 480 px or less: hero headline 28 px with a smaller stamp, alert wordmark 20 px. At 360 px or less: report tile 56 px with 16 px titles, tighter planner cells, wordmark 17 px with a smaller siren, a narrower weather bar, smaller notice aside, calendar stub and URL bar. The test now passes at 320 and 360 in every email |
| 1 major | With no `<style>` (Gmail app with a non-Google account), Monday and combined rendered 533 px wide | Mostly fixed. The main cause was the conditions strip, which held the sheet at 533 px. It is now a fluid-hybrid pair (inline blocks, and a ghost table for Outlook) that stacks with no media query. Fixed-width images also get `max-width:100%`. Sideways scroll at 390 went from 143 px to at most 29 px. A new test guards the 30 px ceiling. **Still open (todo kept):** the 64 px welcome headline word, the pick stub with "Saturday" next to its button, and the emergency alert's 48 px headline (50 px) still need their media queries. Fixing them means smaller desktop type or a layout rewrite, which is too risky three days before launch |
| minor | Images off: the 40 px nameplate alt text overflowed at 320 | Fixed: the alt text is 34 px and `.cw-lock` is fluid (`width:100%;max-width:280px`) |
| minor | Outlook: the cell behind the VML pill had a `bgcolor`, which squares off the corners | Fixed: the colour lives only on the roundrect and the link. `contrast.ts` now reads VML `fillcolor`, so the audit still judges the Outlook label against its real fill |
| open | Whether Gmail web rejects the whole head stylesheet over `[data-ogsc]` or `a[x-apple-data-detectors]` | Not verifiable offline. Check with one `DIGEST_TEST_EMAIL` send to a Gmail web inbox |

### Workflows and runtime

| # | Finding | Status |
|---|---|---|
| 1 major | No workflow passed `DIGEST_WEATHER`, so the kill switch could not be flipped from repo settings | Fixed in `weekly-digest.yml`, `events-digest.yml` and `incident-alerts.yml` |
| 2 major | The Monday cron has started 5 to 21 h late. On a Tuesday, "The week ahead" looked at next week and disappeared | Partly fixed: `weekAheadDays` treats Tuesday as a late Monday (this week, from today), with a test. The lateness itself is GitHub's and cannot be fixed in code. If 9:00 matters, trigger from an external scheduler (`workflow_dispatch`) or start the cron earlier |
| 3 major | The 20 s weather budget threw away warnings that had already arrived | Fixed: `loadRunWeather` keeps each part as it lands |
| minor | Just after 00:00 UTC the Datamart fallback had only one empty hour folder to try | Fixed: the fallback wraps to the previous day's 23 and 22 folders |
| open | `incident-alerts.yml` is **manual-only** (its schedule is commented out). "Alerts hourly" is not true until a maintainer enables it | Not changed (a deliberate gate in the workflow) |

### Copy, brand and facts

| # | Finding | Status |
|---|---|---|
| 1, 2 major | "Nearest first." and "Newest first." were not true of the rows | Fixed: `orderedHighlights()` sorts home by distance and community by time, with context rows last |
| 3 major | "came in in Beltline" | Fixed ("Four reports in Beltline, …") |
| 4 major | The plain text listed different reports, in a different order, from the HTML | Fixed: both use `orderedHighlights()` |
| 5 major | Combined "Near home" said four and showed three, with no "more" line | Fixed: `moreThanShown()` counts the rows actually shown |
| 6 major | A 5 am report was "came in Sat morning" in its row but Overnight in the tile. The copy said "6 p.m. and 6 a.m.". Porch-light advice appeared for a water main break | Fixed: the tiles use the rows' hours (overnight before 5, evening from 5 pm), "5 pm and 5 am", the advice only shows when most after-dark reports are crime, and a tie is never called "mostly" |
| 7 major | The welcome for both lists promised picks "folded into this email" | Copy fixed ("folded in from next Monday", and the footer slip says the same). **Product decision for Aldo:** by design (`coversEvents`, pinned in `plans.test.ts`) a new both-lists reader gets no picks in week 1. Thursday skips them |
| 8 major | The warm-up callout said "11 degrees up on Thursday" | Fixed: "11 degrees warmer than Thursday" (WEATHER.md and `emailWeather.test.ts` updated to the new copy) |
| minor | "Dr.." in the greeting, or an email address used as the name | Fixed in `firstName()` |
| minor | ", In your area" mid-line | Fixed |
| minor | Interest lists had no "and" | Fixed: `englishList()`. The pass's regex also rejected its own good example, so it was corrected to flag only the missing "and" |
| minor | Em dashes in quiet and city body copy | Fixed |
| minor | An emergency alert was signed off "These are reports, not police confirmations." | Fixed: official alerts close with "This one is an official alert, quoted as issued." |
| open | The Monday subject keeps its em dash ("… this week — Beltline") | Not fixed (todo kept). It is the approved subject format, pinned by `tests/digest.test.ts`, and no written rule bans em dashes in subjects. Aldo's call |

### Tests changed (they recorded the old behaviour)

- `email-deliverability.test.ts`: `DIGEST_FROM=""` and `DIGEST_LIMIT=""` now expect the defaults. The Thursday Reply-To mirror follows `events.ts`.
- `email-weather-wiring.test.ts`: the "all-day fair" fixture is now a date-only listing (`schedulePrecision: 'date'`). A bare 00:00 start with a 2 h end is a real midnight show.
- `emailWeather.test.ts`: the new warm-up wording.
- `email-copy-brand-qa.test.ts`: the interest-list regex (see above).

### Final checks (round 2)

- `npm test`: **2835 tests, 2833 pass, 0 fail, 2 todo** (the no-`<style>` residual and the Monday subject em dash, both above)
- `npx tsc --noEmit`: 0 errors
- `npm run digest:contrast`: 2561 text nodes, all legible, exit 0
- `npm run build`: exit 0 (28 described previews in `dist/email-previews/`)
- `scripts/digest/preview.ts`: 28 previews. The largest raw HTML is `combined-weather.html` at 99,476 bytes, under the 102,400-byte clip
