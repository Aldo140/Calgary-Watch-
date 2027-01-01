/**
 * The words.
 *
 * Kept apart from the markup because the copy decides whether this reads like a
 * neighbour wrote it or like a system generated it, and it should be editable
 * without touching a single table cell.
 *
 * ── Voice ──────────────────────────────────────────────────────────────────
 * A neighbour who happens to run the thing. Warm, direct, a little dry, never
 * pleased with itself. Short sentences, contractions, no exclamation marks, no
 * "we're thrilled", no "community" used as a verb. The test is whether it can
 * be read out loud without wincing.
 *
 * Three rules keep it honest:
 *   - Say the number, then say what it means. Never dress a quiet week up.
 *   - Small counts are spelled out: "Four things were reported" is how a person
 *     says it, "4 things were reported" is how a dashboard says it.
 *   - Never thank somebody for their attention or apologise for the email.
 *     They asked for it.
 */

import { displayAreaName, type DigestSummary } from '../../src/lib/digest.js';
import { calgaryDateTimeFormat } from '../../src/lib/calgaryTz.js';
import { subjectLine } from '../../src/lib/emailSubject.js';
import { DIGEST_SUBJECT_MAX, englishList, subjectTitle } from '../../src/lib/eventsDigest.js';

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** "four" up to ten, "23" past it — the way people actually write numbers. */
export function spell(n: number): string {
  return n >= 0 && n <= 10 ? WORDS[n] : String(n);
}

/** Sentence-initial version of the same. */
export function spellCap(n: number): string {
  const w = spell(n);
  return w.charAt(0).toUpperCase() + w.slice(1);
}

/** The job lands at 09:00 Calgary, but a resend at any hour should still fit. */
export function greeting(at: number): string {
  const hour = Number(calgaryDateTimeFormat('en-CA', {
    timeZone: 'America/Edmonton', hour: 'numeric', hour12: false,
  }).format(new Date(at)));
  if (hour < 12) return 'Morning';
  if (hour < 17) return 'Afternoon';
  return 'Evening';
}

/**
 * The lead paragraph — the whole message in two sentences.
 *
 * The count sits inside a sentence rather than standing alone as a numeral. A
 * number on its own is a metric; a number in a sentence is somebody telling you
 * something, and this only works if it reads like the second one.
 */
export function leadParagraph(summary: DigestSummary): string {
  const count = summary.total;
  const verb = count === 1 ? 'thing was' : 'things were';

  // Nothing at all, anywhere we looked. Only reachable when the city itself was
  // silent for a week, which is close to impossible — but an email that renders
  // a blank page because the ingest broke is worse than one that says so.
  if (summary.quiet) {
    return summary.scope === 'city'
      ? `No public reports came in anywhere in Calgary this week. That is unusual `
        + `enough that it may be us rather than the city, and we're looking.`
      : `Nothing was reported ${summary.ringLabel} this week. `
        + `Quiet weeks get sent too. It's worth knowing when nothing happened.`;
  }

  const lead = (() => {
    switch (summary.scope) {
      case 'home':
      case 'community':
        return `${spellCap(count)} ${verb} reported ${summary.ringLabel} this week.`;
      case 'city': {
        // Never phrased as "near you": we either do not know where they are, or
        // their own area was empty, and claiming proximity would be false.
        //
        // The count is stated but not led with. A city-wide week is around 160
        // reports, and opening on that number reads as an alarm rather than a
        // digest — it is a fact about Calgary, not about the reader. So the
        // sentence leads with the shape of the week and puts the total second.
        const shown = Math.min(summary.highlights.length, count);
        if (summary.widenedToCity) {
          return `Your own area was quiet this week, so this one covers the whole `
            + `city: ${count} ${count === 1 ? 'report' : 'reports'} in all, `
            + `with the ${shown} most useful safety reports below.`;
        }
        return `Calgary saw ${count} public ${count === 1 ? 'report' : 'reports'} this `
        + `week. Here is where they landed, and the ${shown} most useful safety reports.`;
      }
    }
  })();

  // The week-over-week line is only meaningful against a like-for-like
  // baseline, and a digest that just widened its own scope has none.
  if (summary.widenedToCity) return lead;
  if (summary.delta === 0 && summary.previousTotal === 0) return lead;
  if (summary.delta === 0) return `${lead} Same as last week.`;
  const n = Math.abs(summary.delta);
  return summary.delta > 0
    ? `${lead} ${spellCap(n)} more than last week.`
    : `${lead} ${spellCap(n)} fewer than last week.`;
}

/**
 * The nudge for somebody we cannot place.
 *
 * Shown only when there is genuinely no location on the account — never to
 * somebody whose neighbourhood simply had a quiet week, who would rightly read
 * it as being blamed for our empty list. It asks once, explains what it buys
 * them, and does not repeat.
 */
export function locationPrompt(summary: DigestSummary): string | null {
  if (!summary.needsLocation) return null;
  return `This one covers the whole city, because your account doesn't have a `
    + `neighbourhood on it yet. Add one and next Monday's will be about your `
    + `blocks instead: how close each report was, and whether your week was `
    + `busier than usual.`;
}

/** The line above the list. Says how the list is ordered, because it is. */
export function listHeading(summary: DigestSummary): string {
  if (summary.contextHighlightCount > 0) return 'Crime and safety worth knowing';
  if (summary.total === 1) return 'What happened';
  // Only claim an ordering the list actually has. Without distances the list is
  // newest-first, and saying "closest first" would be a small, checkable lie.
  return summary.scope === 'home' ? 'What happened, closest first' : 'What happened';
}

/** The heading over the busiest-communities list. */
export function areasHeading(summary: DigestSummary): string {
  return summary.topAreas.length === 1 ? 'Where it happened' : 'Busiest this week';
}

export const CTA_LABEL = 'See these on the map';
export const CTA_LABEL_QUIET = 'Have a look at the map';

/**
 * The first email anybody gets.
 *
 * It exists because a digest arriving cold from a name you half-remember
 * signing up to is indistinguishable from spam. So the first one says who this
 * is, what the map is for, and what will arrive how often — then asks a real
 * question, because the fastest way to learn what belongs in this email is to
 * ask the people getting it.
 *
 * First person and signed, because it is from a person. The reply goes to a
 * mailbox that is actually read; inviting a reply nobody answers is worse than
 * not inviting one.
 */
export const WELCOME = {
  subject: 'Welcome to your Monday brief from CalgaryWatch',
  /**
   * Why this landed in their inbox, said up top (the byline under the
   * headline) rather than buried in the footer. Somebody who does not remember
   * signing up reaches for the spam button long before the small print.
   */
  reason: `You're getting this because you asked for the Monday brief on CalgaryWatch.`,
  /** The deck under the welcome headline, one paragraph per entry. */
  paragraphs: [
    `Every Monday: what happened near home, how close it was, and whether the week was busier than usual. `
      + `Quiet weeks get sent too.`,
  ],
  /** Where the map's reports come from, said once in the setup notice. */
  sources: 'Built from Calgary Police, 311 and 511 Alberta releases, and reports from your neighbours.',
  /** Heads the sample below the setup notice. */
  sampleIntro: `From last week, near you. This is what Mondays look like.`,
  askHeading: 'One thing before you go',
  ask: `What would make this worth opening on a Monday? Reply to this one, it comes straight to us, not a support queue.`,
  /** Signed by the desk, not by one person: a growing list cannot promise one pair of hands. */
  signOff: 'The CalgaryWatch desk',
  signOffRole: 'calgarywatch.ca',
} as const;

/**
 * The second line of the greeting, in brand yellow: whose week this is.
 * Possessive area names read as the reader's own place ("Beltline's week"),
 * which is the whole promise of the Monday email.
 */
export function mondaySubline(summary: DigestSummary): string {
  const area = summary.areaName && summary.areaName !== 'your area' ? summary.areaName : '';
  const possessive = (name: string) => (/s$/i.test(name) ? `${name}’` : `${name}’s`);
  if (summary.scope === 'city') return summary.widenedToCity ? 'Here’s the city’s week.' : 'Here’s Calgary’s week.';
  if (summary.quiet) return area ? `A quiet one in ${area}.` : 'A quiet one near you.';
  return area ? `Here’s ${possessive(area)} week.` : 'Here’s your week.';
}

/** For readers who narrowed the Monday email to some topics. */
export function categoriesNote(labels: string[]): string | null {
  if (!labels.length) return null;
  const list = labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
  return `Showing ${list.toLowerCase()} only, as you chose.`;
}

// ── The combined "your week" email ─────────────────────────────────────────
//
// For readers on both lists: one Monday email with two chapters, what happened
// near home and what's worth leaving the house for, instead of a Monday and a
// Thursday email that half-overlap.

export interface CombinedFacts {
  summary: DigestSummary;
  /** Titles of things they said they're going to this week, soonest first. */
  going: string[];
  /** How many picks (or "what else is on" items in fallback) are listed. */
  listed: number;
  fallback: boolean;
}

function areaOf(summary: DigestSummary): string {
  if (summary.scope === 'city') return '';
  const area = summary.areaName && summary.areaName !== 'your area' ? displayAreaName(summary.areaName) : '';
  return area;
}

/** Subject: both halves, the most personal thing first. */
export function combinedSubject(f: CombinedFacts): string {
  return subjectLine(combinedSubjectRaw(f), DIGEST_SUBJECT_MAX);
}

function combinedSubjectRaw(f: CombinedFacts): string {
  const area = areaOf(f.summary);
  const head = area ? `Your week in ${area}` : f.summary.scope === 'city' ? 'Your Calgary week' : 'Your week';
  const n = f.summary.total;
  const crime = f.summary.quiet ? 'all quiet' : `${n} ${n === 1 ? 'report' : 'reports'}${f.summary.scope === 'city' ? '' : ' nearby'}`;
  if (f.going.length) {
    return f.summary.quiet
      ? `${head}: all quiet, and you’re going to ${subjectTitle(f.going[0])}`
      : `${head}: you’re going to ${subjectTitle(f.going[0])}, plus ${crime}`;
  }
  const events = f.listed
    ? `${f.listed} ${f.fallback ? (f.listed === 1 ? 'thing' : 'things') + ' on' : f.listed === 1 ? 'pick for you' : 'picks for you'}`
    : 'your plans';
  return `${head}: ${crime}, ${f.summary.quiet ? 'and ' : ''}${events}`;
}

/** The yellow second line of the greeting. */
export function combinedSubline(f: CombinedFacts): string {
  const area = areaOf(f.summary);
  const possessive = (name: string) => (/s$/i.test(name) ? `${name}’` : `${name}’s`);
  if (f.summary.quiet && f.listed) return 'Quiet streets. Plenty on.';
  return area ? `Here’s ${possessive(area)} whole week.` : 'Here’s your whole week.';
}

/** One line under the greeting that explains the shape of the email. */
export function combinedLead(f: CombinedFacts): string {
  const n = f.summary.total;
  const crime = f.summary.quiet
    ? 'A quiet week near home'
    : `${spell(n).replace(/^./, (c) => c.toUpperCase())} ${n === 1 ? 'thing was' : 'things were'} reported near home`;
  const more = f.listed ? `${spell(f.listed)} ${f.listed === 1 ? 'thing is' : 'things are'}` : '';
  if (f.going.length) {
    const extra = f.listed ? `${spell(f.listed)} more ${f.listed === 1 ? 'thing is' : 'things are'} worth a look` : '';
    return `${crime}. You’ve got plans this week${extra ? `, and ${extra}` : ''}. Both halves of your week, in one email.`;
  }
  const events = more ? `${more} worth leaving the house for` : 'your plans are below';
  return `${crime}, and ${events}. Both halves of your week, in one email.`;
}

/** Shown once, the first time somebody's two emails become one. */
export const COMBINED_HELLO = 'New: because you get both, your event picks now come inside this Monday email. One email a week instead of two. Nothing else changes.';
export const COMBINED_FALLBACK = 'Nothing we’ve checked with an organizer matches your interests this week, so here’s what else is on.';
export const COMBINED_GOING_ONLY = 'No new picks matched this week, but here’s what you said you’re going to.';
export const COMBINED_REASON = 'You’re getting this because you turned on both the Monday brief and event picks on CalgaryWatch, '
  + 'so they arrive together. It’s built from your saved area, your interests and public reports on the map, nothing else.';

// ── v4 paper: headlines, decks and the generated lines ─────────────────────
//
// Every line below is built from real fields only (counts, days, ring, area,
// pick titles and times). When a fact is missing the clause is dropped, never
// estimated.

/** "Good morning, Vicky." */
export function salutation(at: number, name: string): string {
  return `Good ${greeting(at).toLowerCase()}, ${name}.`;
}

const areaWord = (summary: DigestSummary): string =>
  summary.areaName && summary.areaName !== 'your area' ? displayAreaName(summary.areaName) : '';

/** Where the count happened, as the headline says it. */
export function whereWords(summary: DigestSummary): string {
  if (summary.scope === 'city') return 'across Calgary';
  if (summary.scope === 'community') return `in ${areaWord(summary) || 'your community'}`;
  return 'near home';
}

export interface DayLike { label: string; count: number }

/** Longest run of days with nothing, and where it sits. */
export function quietRun(days: readonly DayLike[]): { length: number; from: number; to: number } {
  let best = { length: 0, from: -1, to: -1 };
  let run = 0;
  days.forEach((d, i) => {
    run = d.count === 0 ? run + 1 : 0;
    if (run > best.length) best = { length: run, from: i - run + 1, to: i };
  });
  return best;
}

const LONG_DAY: Record<string, string> = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };
export const longDayName = (label: string): string => LONG_DAY[label] ?? label;

/** The h1 of the Monday brief and the fact in the highlighter (the grammatical subject). */
export function mondayHeadline(summary: DigestSummary, days: readonly DayLike[]): { text: string; highlight: string } {
  const area = areaWord(summary);
  if (summary.quiet) {
    const where = summary.scope === 'city' ? 'across Calgary' : area ? `in ${area}` : 'near home';
    return { text: `A quiet week ${where}.`, highlight: 'quiet week' };
  }
  const n = summary.total;
  const count = `${summary.scope === 'city' ? String(n) : spellCap(n)} ${n === 1 ? 'report' : 'reports'}`;
  const run = quietRun(days);
  const firstActive = days.findIndex((d) => d.count > 0);
  // "and none before Friday" only when the quiet stretch really opened the week.
  const tail = summary.scope !== 'city' && run.from === 0 && run.length >= 3 && firstActive > 0
    ? `, and none before ${longDayName(days[firstActive].label)}.`
    : '.';
  return { text: `${count} ${whereWords(summary)}${tail}`, highlight: count };
}

/** The deck: how it compares, the closest one, and when. Real clauses only. */
export function mondayDeck(summary: DigestSummary, facts: { closestWalkMin?: number | null }): string {
  if (summary.quiet) {
    return summary.scope === 'city'
      ? leadParagraph(summary)
      : `Nothing was reported ${summary.ringLabel}. Quiet weeks get sent too, because it’s worth knowing when nothing happened.`;
  }
  const parts: string[] = [];
  if (summary.widenedToCity) parts.push('Your own area was quiet this week, so this one covers the whole city.');
  else if (summary.scope === 'city' && summary.needsLocation) parts.push('Your account doesn’t have a neighbourhood yet, so this is the Calgary edition.');
  else if (!(summary.previousTotal === 0 && summary.delta === 0)) {
    const d = Math.abs(summary.delta);
    parts.push(summary.delta === 0 ? 'The same as last week.' : `${spellCap(d)} ${summary.delta > 0 ? 'more' : 'fewer'} than last week.`);
  }
  if (facts.closestWalkMin != null) {
    parts.push(`The closest was about a ${facts.closestWalkMin}-minute walk from home.`);
  }
  return parts.join(' ') || leadParagraph(summary);
}

export type ConditionWordValue = 'Calm' | 'Quiet' | 'Steady' | 'Busier' | 'Busy';

/**
 * One word for the week's shape. Calm: nothing. Quiet: something on two days
 * or fewer. Busier: more than last week. Busy: something nearly every day and
 * not down on last week. Otherwise Steady. Always printed with the numbers.
 */
export function conditionsWord(summary: DigestSummary, days: readonly DayLike[]): ConditionWordValue {
  const active = days.filter((d) => d.count > 0).length;
  const baseline = !(summary.previousTotal === 0 && summary.delta === 0) && !summary.widenedToCity;
  if (summary.total === 0) return 'Calm';
  if (active <= 2) return 'Quiet';
  if (baseline && summary.delta > 0) return 'Busier';
  if (active >= 6 && (!baseline || summary.delta >= 0)) return 'Busy';
  return 'Steady';
}

/** The generated sentence beside the condition word. */
export function conditionsSentence(summary: DigestSummary, days: readonly DayLike[]): string {
  const where = summary.scope === 'city' ? 'across Calgary' : summary.scope === 'community' ? `in ${areaWord(summary) || 'your community'}` : 'near home';
  if (summary.total === 0) return `${spellCap(days.length)} days, nothing reported ${where}.`;
  const firstActive = days.findIndex((d) => d.count > 0);
  const tailAllActive = firstActive > 0 && days.slice(firstActive).every((d) => d.count > 0);
  if (firstActive >= 2 && tailAllActive) return `Quiet until ${longDayName(days[firstActive].label)}, then something every day.`;
  const max = Math.max(...days.map((d) => d.count));
  const busiest = days.filter((d) => d.count === max);
  const run = quietRun(days);
  if (run.length >= 3) return `Nothing from ${longDayName(days[run.from].label)} to ${longDayName(days[run.to].label)}.`;
  if (busiest.length === 1) return `Busiest on ${longDayName(busiest[0].label)}, with ${spell(max)}.`;
  return `Something on ${spell(days.filter((d) => d.count > 0).length)} of ${spell(days.length)} days.`;
}

/** "4 days, nothing" / "All 7 days, nothing"; null under two quiet days. */
export function quietRunLabel(days: readonly DayLike[]): string | null {
  const run = quietRun(days);
  if (run.length === days.length && days.length) return `All ${days.length} days, nothing`;
  return run.length >= 2 ? `${run.length} days, nothing` : null;
}

/** "This week: 5. Inside your usual, near the top of it." */
export function usualSentence(total: number, low: number, high: number, city = false): string {
  const your = city ? 'the city’s usual' : 'your usual';
  if (total > high) return `This week: ${total}. Above ${your}.`;
  if (total < low) return `This week: ${total}. Below ${your}.`;
  const span = high - low;
  const near = span >= 2 && total >= high - Math.floor(span / 4) ? ', near the top of it' : span >= 2 && total <= low + Math.floor(span / 4) ? ', near the bottom of it' : '';
  return `This week: ${total}. Inside ${your}${near}.`;
}

/** Thursday h1 on the night cover; the place (or count) goes in yellow. */
export function thursdayHeadline(o: { area: string; mode: 'picks' | 'fallback' | 'going-only' | 'skip'; weekendOnly: boolean }): { text: string; highlight?: string } {
  if (o.mode === 'going-only') return { text: 'Your weekend, as planned.', highlight: 'as planned' };
  const when = o.weekendOnly ? 'this weekend' : 'in the next ten days';
  if (o.mode === 'fallback') return { text: `Something different ${when}.`, highlight: 'Something different' };
  return o.area
    ? { text: `What’s on near ${o.area} ${when}.`, highlight: o.area }
    : { text: `What’s on in Calgary ${when}.`, highlight: 'Calgary' };
}

/** "Five picks, one of them free, near home first." */
export function picksDeck(o: { count: number; free: number; interests: string[]; area: string; mode: string }): string {
  if (o.mode === 'going-only') return 'No new picks matched this week, so here is what you said you’re going to.';
  if (o.mode === 'fallback') return `Nothing we’ve checked matched your interests, so here ${o.count === 1 ? 'is one thing' : `are ${spell(o.count)} things`} on anyway.`;
  const what = o.interests.length ? ` for ${englishList(o.interests.slice(0, 3)).toLowerCase()}` : '';
  const free = o.free ? `, ${o.free === o.count ? (o.count === 1 ? 'and it’s free' : 'all of them free') : `${spell(o.free)} of them free`}` : '';
  return `${spellCap(o.count)} ${o.count === 1 ? 'pick' : 'picks'}${what}${free}${o.area ? ', near home first' : ''}.`;
}

/** "Five reports near home, and five good reasons to go out." */
export function combinedHeadline(summary: DigestSummary, listed: number, going: number): { text: string; highlight: string } {
  const n = summary.total;
  const safety = summary.quiet ? `A quiet week ${whereWords(summary)}` : `${summary.scope === 'city' ? String(n) : spellCap(n)} ${n === 1 ? 'report' : 'reports'} ${whereWords(summary)}`;
  const out = listed ? `${spell(listed)} good ${listed === 1 ? 'reason' : 'reasons'} to go out` : going ? 'your plans for the week' : 'a look at what’s on';
  return { text: `${safety}, and ${out}.`, highlight: summary.quiet ? 'quiet week' : safety };
}
