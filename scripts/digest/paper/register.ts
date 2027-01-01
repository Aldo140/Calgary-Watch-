/**
 * Which section of the paper an email is printed in.
 *
 * What a reader signed up for decides how their email looks (DIRECTION.md,
 * section 2). A safety-map-only reader gets the paper of record: quiet,
 * exact, ink and navy, no yellow slabs or photos. An events-only reader gets
 * the weekend section: warm, yellow, tickets and photographs. A reader on both
 * lists gets the whole paper with a fold between the halves. Account and
 * business mail is a public notice from the same publisher; alerts are stop
 * press.
 *
 * The register is a rendering input only. It never changes which facts are
 * shown, only how they are set.
 */

export type Register = 'safety' | 'events' | 'both' | 'notice' | 'stoppress';

export const REGISTERS: readonly Register[] = ['safety', 'events', 'both', 'notice', 'stoppress'];

/** The DIRECTION.md name of each register, for notes and test names. */
export const REGISTER_SECTION: Record<Register, 'record' | 'weekend' | 'blend' | 'notice' | 'stop'> = {
  safety: 'record',
  events: 'weekend',
  both: 'blend',
  notice: 'notice',
  stoppress: 'stop',
};

/** Every email CalgaryWatch sends. */
export type EmailKind =
  | 'digest'          // Monday brief, any scope or variant (weekly.ts renderDigestHtml)
  | 'welcome'         // first Monday email (renderWelcomeHtml)
  | 'events'          // Thursday picks, any variant (events.ts renderEventsHtml)
  | 'events-welcome'  // first Thursday picks
  | 'combined'        // "Your week", both lists (renderCombinedHtml)
  | 'alert'           // instant alerts (scripts/alerts/send.ts)
  | 'verify'          // account email confirmation
  | 'claim'           // claim approved (src/lib/claimApprovalEmail.ts)
  | 'vendor'          // vendor account / application receipt (src/lib/vendorAccount.ts)
  | 'feature-lead'    // feature lead receipt (src/lib/featureLeads.ts)
  | 'webinar'         // ads webinar series (src/lib/adsWebinar.ts)
  | 'pick-followup';  // CW pick follow-up (src/lib/cwPicks.ts)

export const EMAIL_KINDS: readonly EmailKind[] = [
  'digest', 'welcome', 'events', 'events-welcome', 'combined', 'alert',
  'verify', 'claim', 'vendor', 'feature-lead', 'webinar', 'pick-followup',
];

/** The reader's lists, as the senders already compute them. */
export interface Lists {
  /** Monday brief: `users/{uid}.weeklyDigestOptIn`. */
  safety: boolean;
  /** Thursday picks: `eventsDigestOptIn` with consent (`_eventsOn && _eventsConsentOk`). */
  events: boolean;
}

/** From the lists alone: both → blend, events only → weekend, otherwise the record. */
export function registerForLists(lists: Lists): Register {
  if (lists.safety && lists.events) return 'both';
  if (lists.events) return 'events';
  return 'safety';
}

/**
 * The register for an email. Kind first, lists second:
 *
 * - alerts are always stop press, account and business mail always a notice;
 * - the Monday brief is always the record and Thursday picks always the
 *   weekend section, whatever else the reader is on (the list they are reading
 *   decides the section, not the lists they are not reading);
 * - "Your week" is always the blend;
 * - the welcome follows the lists: on both, the blend; events only, the
 *   weekend; otherwise the record.
 */
export function registerFor(kind: EmailKind, lists?: Partial<Lists>): Register {
  switch (kind) {
    case 'alert': return 'stoppress';
    case 'verify': case 'claim': case 'vendor': case 'feature-lead': case 'webinar': case 'pick-followup':
      return 'notice';
    case 'combined': return 'both';
    case 'digest': return 'safety';
    case 'events': case 'events-welcome': return 'events';
    case 'welcome':
      return registerForLists({ safety: lists?.safety ?? true, events: lists?.events ?? false });
  }
}

/** Record-shaped registers: condensed headlines, radius 14, navy button. */
export const isRecord = (register: Register): boolean =>
  register === 'safety' || register === 'notice' || register === 'stoppress';
