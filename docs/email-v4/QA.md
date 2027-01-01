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
