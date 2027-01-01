/**
 * Kit gallery: one sample email per register, written to dist-preview/paper/.
 *
 *   npx tsx scripts/digest/paper/gallery.ts
 *
 * SAMPLE DATA ONLY. Every name, place and number below is a fixture for
 * looking at the kit; none of it is sent. It doubles as worked examples of
 * composing the components for each register.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  button, closestCard, conditionsCard, cover, coverFor, ctaRow, fold, footer, footerLinks, headline, inlineForPreview,
  masthead, noticeCard, paperDocument, paperImages, raw, distance, registerFor, reportList, sectionHead, sectionRow,
  signoff, statTiles, stopPressBand, ticketHero, ticketRow, weekendPlanner, factChips, keyValues, type Branding,
} from './index.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const OUT = join(ROOT, 'dist-preview', 'paper');
const ORIGIN = 'https://calgarywatch.ca';
const BRAND: Branding = { senderName: 'Calgary Watch', mailingAddress: 'Sample address, Calgary, AB', supportEmail: 'hello@calgarywatch.ca', origin: ORIGIN };
const u = (p: string) => `${ORIGIN}${p}`;

function write(name: string, html: string): void {
  mkdirSync(OUT, { recursive: true });
  paperImages(html); // throws on any cid the kit cannot attach
  // Preview only: fonts from the repo so screenshots match what Apple Mail shows.
  const F = `file://${ROOT}/brand/fonts`;
  const localFonts = `<style>@font-face{font-family:'Bricolage Grotesque';src:url(${F}/bricolage-800.ttf);font-weight:800}@font-face{font-family:Inter;src:url(${F}/inter-400.ttf);font-weight:400}@font-face{font-family:Inter;src:url(${F}/inter-600.ttf);font-weight:500 600}@font-face{font-family:Inter;src:url(${F}/inter-800.ttf);font-weight:700 900}</style>`;
  const preview = inlineForPreview(html).replace(`${ORIGIN}/fonts/email/`, `file://${ROOT}/public/fonts/email/`).replace('</head>', `${localFonts}</head>`);
  writeFileSync(join(OUT, `${name}.html`), preview);
  console.log(`${name}.html  ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB`);
}

const slipMonday = { name: 'The Monday brief', on: true, desc: 'Mondays · Beltline, within 1 km of home', links: [{ label: 'Change', href: u('/plans#emails'), ariaLabel: 'Change the Monday brief' }, { label: 'Stop', href: u('/unsubscribe?list=monday'), ariaLabel: 'Stop the Monday brief' }] };
const slipThursdayOff = { name: 'Thursday picks', on: false, desc: 'Weekend plans picked for what you like, near home first.', links: [{ label: 'Turn on', href: u('/plans?email=thursday#emails'), yellow: true, ariaLabel: 'Turn on Thursday picks' }] };

// ---- safety (record): Monday home
{
  const register = registerFor('digest');
  write('safety-monday', paperDocument({
    title: 'Five reports near home, none before Friday', preheader: 'Five reports near home, none before Friday. The closest was about a 3-minute walk.', register, fontsOrigin: ORIGIN,
    body: [
      masthead({ register: 'safety', date: 'Monday, January 11', edition: 'Beltline edition', issue: 'No. 21', chip: 'The Monday brief', ears: { left: { figure: '5', label: 'reports near home this week' }, right: { figure: 'Free', label: 'one email a week' } } }),
      headline({ register, salutation: 'Good morning, Vicky.', text: 'Five reports near home, and none before Friday.', highlight: 'Five reports', deck: 'Three more than last week, but still inside your usual range.', byline: { line1: 'By your neighbours at CalgaryWatch', line2: '2 min read · From Calgary Police, 511 Alberta, 311 and your neighbours' } }),
      cover({ register: 'safety', cover: coverFor('digest', { month: 0 })!, caption: { lead: 'Sunset tonight 4:53 pm.', rest: '8 h 17 min of daylight.' } }),
      sectionRow({ register, id: 'glance', inner: sectionHead({ register, title: 'The week at a glance', meta: raw(`Mon, Jan 4 to Sun, Jan 10 · within ${distance(1000).html} of home`) })
        + '<div style="height:18px"></div>'
        + statTiles(register, [{ figure: '5', label: 'reports near home', tone: 'navy' }, { figure: '+3', label: 'on last week', tone: 'card' }, { figure: '240', unit: 'm', label: 'to the closest one', tone: 'tint' }])
        + '<div style="height:14px"></div>'
        + conditionsCard({ label: 'Conditions near home · past 7 days, not a forecast', word: 'Busier', sentence: 'Quiet until Friday, then something every day.', days: [['Mon', 0], ['Tue', 0], ['Wed', 0], ['Thu', 0], ['Fri', 1], ['Sat', 2], ['Sun', 2]].map(([label, count]) => ({ label: label as string, count: count as number, level: count as 0 | 1 | 2 })) }) }),
      sectionRow({ register, id: 'closest', top: 40, inner: sectionHead({ register, title: 'Closest to home', meta: 'Nearest first.' })
        + '<div style="height:16px"></div>'
        + closestCard({ category: 'crime', title: 'Garage entered overnight on the 200 block of 13 Ave SW', href: u('/map?i=1'), body: 'A detached garage was entered overnight Thursday.', metres: 240, walk: 'About a 3-minute walk.', source: 'Calgary Police Service release · came in Fri, Jan 8' })
        + '<div style="height:16px"></div>'
        + reportList([{ category: 'crime', title: 'Bike taken from the rack at Haultain Park', href: u('/map?i=2'), meta: 'You and 3 neighbours · came in Sat night', metres: 400 }, { category: 'traffic', title: 'Lane closed on 14 St SW at 12 Ave', href: u('/map?i=3'), meta: '511 Alberta · came in Sun', metres: 650 }]) }),
      ctaRow({ register, label: 'See your week on the map', href: u('/map'), tone: 'record', aside: raw(`Something happen on your block? <a href="${u('/map?add=report')}" class="cw-lnk" style="color:#1554D1;font-weight:800;text-decoration:underline">Add a report</a>`) }),
      signoff({ register, head: 'See you next Monday.', body: 'Next edition Monday, January 18. Hit reply, a real person reads it.' }),
      footer({ register, branding: BRAND, why: "You're getting the Monday brief because you turned it on at calgarywatch.ca. It's built from your saved area and public reports on the map, nothing else.", links: footerLinks({ origin: ORIGIN, unsubscribeUrl: u('/unsubscribe?list=monday') }), recipient: 'v•••@example.com', slip: { since: 'Reader since March 2026', rows: [slipMonday, slipThursdayOff] } }),
    ],
  }));
}

// ---- events (weekend): Thursday picks
{
  const register = registerFor('events');
  write('events-thursday', paperDocument({
    title: 'Five picks near Beltline this weekend', preheader: 'Five picks near Beltline, one of them free. Saturday starts at 10 am.', register, fontsOrigin: ORIGIN,
    body: [
      masthead({ register: 'events', date: 'Thursday, January 7', place: 'Beltline', chip: 'Thursday picks' }),
      cover({ register: 'events', cover: 'thursday', headline: 'What’s on near Beltline this weekend.', highlight: 'Beltline', deck: 'Five picks for live music and family days, near home first.' }),
      headline({ register, salutation: 'Hi Vicky.', deck: 'Six picks, one of them free, near home first.' }),
      sectionRow({ register, id: 'glance', inner: sectionHead({ register, title: 'Your weekend at a glance', meta: 'The sun sets before 5 all weekend.' })
        + '<div style="height:16px"></div>' + factChips([{ label: '5 picks for you' }, { label: '1 free' }, { label: 'You’re going to 2', going: true }])
        + '<div style="height:10px"></div>'
        + weekendPlanner([
          { day: 'Fri', date: 'Jan 8', sunset: '4:45 pm', horizon: 'horizon-fri', entries: [{ time: '7:30 pm', title: 'Cirque Alice with the Phil', going: true }, { time: '8 pm', title: 'The Legendary Life of Tom Petty', note: 'From $49' }], footnote: 'A night out' },
          { day: 'Sat', date: 'Jan 9', sunset: '4:46 pm', horizon: 'horizon-sat', entries: [{ time: '10 am', title: 'Held. Together.', note: 'Free' }, { time: '7:30 pm', title: 'YAMATO: Tamayura' }] },
          { day: 'Sun', date: 'Jan 10', sunset: '4:48 pm', horizon: 'horizon-sun', entries: [{ time: '10 am', title: 'YYC Flea at Crossroads' }] },
        ]) }),
      sectionRow({ register, top: 40, inner: sectionHead({ register, title: 'Our pick of the week' }) + '<div style="height:16px"></div>'
        + ticketHero({ title: 'YAMATO: Tamayura', venue: 'Jack Singer Concert Hall', metres: 1400, stamp: true, body: 'A stage full of wadaiko drums.', reasons: ['Because you like live music'], verified: true, stub: { day: 'Saturday', when: 'January 9, 7:30 pm', extra: 'Doors 6:45 pm · All ages' }, rsvpHref: u('/e/yamato?rsvp=1'), note: 'One tap saves it.' })
        + '<div style="height:40px"></div>' + sectionHead({ register, title: 'Free this weekend' }) + '<div style="height:16px"></div>'
        + ticketRow({ register, tone: 'tint', stub: { big: 'Free', bottom: 'Fri and Sat' }, title: 'Held. Together.', body: 'Grassland species and the people who know them.', meta: raw(`Nickle Galleries · ${distance(7600).html}`), action: { label: 'I’m going', href: u('/e/held?rsvp=1'), ariaLabel: 'I’m going to Held. Together.' } }) }),
      ctaRow({ register, label: 'See all your plans', href: u('/plans#going'), tone: 'weekend' }),
      signoff({ register, head: 'Have a good weekend.', body: 'See you next Thursday, January 14. Hit reply and tell us what you ended up going to.' }),
      footer({ register, branding: BRAND, why: "You're getting Thursday picks because you asked for them on your CalgaryWatch plans page.", links: footerLinks({ origin: ORIGIN, unsubscribeUrl: u('/unsubscribe?list=events') }) }),
    ],
  }));
}

// ---- both (blend): Your week
{
  const register = registerFor('combined');
  write('both-your-week', paperDocument({
    title: 'Your week: 4 reports near home, and six good reasons to go out', preheader: '4 reports near home, and six good reasons to go out.', register, fontsOrigin: ORIGIN,
    body: [
      masthead({ register: 'both', date: 'Monday, January 11', edition: 'Beltline edition', issue: 'No. 21', chip: 'Your week', tabs: [{ label: 'Near home', href: '#near-home', shape: 'record' }, { label: 'Out and about', href: '#out-and-about', shape: 'weekend' }, { label: 'Your plans', href: '#your-plans', shape: 'plans' }] }),
      headline({ register, salutation: 'Good morning, Vicky.', text: '4 reports near home, and six good reasons to go out.', highlight: '4 reports' }),
      cover({ register: 'both', cover: 'your-week', caption: { lead: 'Sunset tonight 4:53 pm.' } }),
      sectionRow({ register, id: 'near-home', inner: sectionHead({ register, title: 'Near home' }) + '<div style="height:16px"></div>' + reportList([{ category: 'crime', title: 'Bike taken from the rack at Haultain Park', href: u('/map?i=2'), meta: 'came in Sat night', community: 'Beltline' }]), bottom: 40 }),
      fold({ deck: 'Five picks near Beltline, Friday to Sunday.' }),
      sectionRow({ register, half: 'back', inner: ticketRow({ register: 'events', tone: 'yellow', stub: { top: 'Sat', big: '9', bottom: '7:30 pm' }, title: 'YAMATO: Tamayura', meta: 'Jack Singer Concert Hall', action: { label: 'I’m going', href: u('/e/yamato?rsvp=1') } }) }),
      ctaRow({ register, label: 'See your week on the map', href: u('/map'), tone: 'record' }),
      signoff({ register, head: 'See you next Monday.', body: 'Have a good weekend in between. Hit reply, a real person reads it.' }),
      footer({ register, branding: BRAND, why: "You're getting Your week because you're on both the Monday brief and Thursday picks.", links: footerLinks({ origin: ORIGIN, unsubscribeUrl: u('/unsubscribe?list=all'), unsubscribeLabel: 'Unsubscribe from both' }) }),
    ],
  }));
}

// ---- notice: account verify
{
  const register = registerFor('verify');
  write('notice-verify', paperDocument({
    title: 'Confirm your email to save your corner of Calgary', preheader: 'One tap and your saved area, alerts and Monday brief are tied to this address.', register,
    body: [
      masthead({ register: 'notice', desk: 'Your account', date: 'Friday, January 1' }),
      sectionRow({ register, inner: noticeCard({ status: 'action', stamp: 'Friday, January 1 · 9:36 am', cover: coverFor('verify', { month: 0 })!, title: 'Confirm your email to save your corner of Calgary.', body: 'One tap and your saved area, alerts and Monday brief are tied to this address.', pairs: [['Email', 'p•••@gmail.com'], ['Asked for', 'Friday, January 1 at 9:36 am']], cta: { label: 'Confirm my email', href: u('/verify?code=SAMPLE') }, smallPrint: ["Didn't ask for this? Ignore this email. Nothing happens until the button is tapped."] }) }),
      signoff({ register, head: 'Questions? Just reply.', body: 'A real person reads every reply, usually within a working day.' }),
      footer({ register, branding: BRAND, why: "This is a service email about your CalgaryWatch account. You get it whether or not you're on any of our lists.", links: footerLinks({ origin: ORIGIN }), recipient: 'p•••@gmail.com' }),
    ],
  }));
}

// ---- stoppress: alert
{
  const register = registerFor('alert');
  write('stoppress-alert', paperDocument({
    title: 'Avoid 17 Ave at 8 St SW, 400 m from home', preheader: 'Reported 12 minutes ago, 400 m from home.', register,
    body: [
      stopPressBand({ time: 'Fri 9:41 pm', ago: raw(`12 minutes ago · ${distance(400).html} from home`), headline: 'Police are asking people to avoid 17 Ave at 8 St SW.', safety: 'Give the area room and follow officers’ directions. In danger right now? Call 911.' }),
      sectionRow({ register, top: 12, inner: keyValues([['Where', '17 Ave SW at 8 St SW'], ['Reported', '9:29 pm']]) + '<div style="height:20px"></div>' + button({ label: 'Open the map', href: u('/map'), tone: 'stop' }) }),
      signoff({ register, head: 'These are reports, not police confirmations.' }),
      footer({ register, branding: BRAND, why: 'You get instant alerts for home.', links: footerLinks({ origin: ORIGIN, alertsOffUrl: u('/plans?alerts=off#alerts') }) }),
    ],
  }));
}
