/**
 * Opt-in leads for paid Feature pages. When a feature has `leads`, its main
 * call to action ("Request a free trial") opens a short form instead of going
 * straight to the business's site. The reader types their own name and email
 * (phone optional), ticks a consent box that names the business, and the page
 * writes one doc to FEATURE_LEADS. scripts/features/leads.ts then emails the
 * lead to the business (Reply-To the reader), sends the reader a receipt, and
 * marks the doc 'sent'. Admin counts per feature in Partners > Feature leads.
 *
 * Kept legal and honest (PIPEDA: knowledgeable, express consent for a named
 * purpose and recipient; CASL: no marketing to the reader, the receipt is a
 * transactional message they asked for): nothing is collected silently, the
 * box starts unticked, and the business can only use it to answer the request.
 */
import { subjectLine } from './emailSubject';
import type { Feature, FeatureLeads } from '../content/features';
import { noticeDate, noticeStamp } from './claimApprovalEmail';
import type { NoticeSpec, Rich } from '../../scripts/digest/paper/notices';

export const FEATURE_LEADS = 'feature_leads';
export const FEATURE_LEAD_CONSENT = 'feature-lead-v1';

export type FeatureLead = {
  feature: string;
  business: string;
  name: string;
  email: string;
  phone: string;
  note: string;
  consent: typeof FEATURE_LEAD_CONSENT;
  consentText: string;
  at: string;
  createdAt: number;
  status: 'new';
};

const clean = (s: string, max: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
export const isLeadEmail = (s: string) => /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(s);

/** Digits, spaces and + ( ) - only; '' when it doesn't look like a phone number. */
export function cleanPhone(raw: string): string {
  const s = clean(raw, 30);
  if (!s) return '';
  if (!/^[+()\d\s.-]+$/.test(s)) return '';
  const digits = s.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15 ? s : '';
}

/** The exact words beside the box. Stored with each lead as the record of what the reader agreed to. */
export function leadConsentText(f: Pick<Feature, 'name'>, leads: Pick<FeatureLeads, 'purpose'>): string {
  return `Send my name, email and phone (if given) to ${f.name} so they can contact me about ${leads.purpose}. CalgaryWatch keeps a copy as a record and won’t add me to any mailing list.`;
}

export function buildFeatureLead(f: Feature, input: { name: string; email: string; phone: string; note: string; at: string }, now = Date.now()): FeatureLead {
  if (!f.leads) throw new Error(`${f.slug} has no lead form`);
  return {
    feature: f.slug,
    business: f.name.slice(0, 120),
    name: clean(input.name, 80),
    email: clean(input.email, 254).toLowerCase(),
    phone: cleanPhone(input.phone),
    note: clean(input.note, 400),
    consent: FEATURE_LEAD_CONSENT,
    consentText: leadConsentText(f, f.leads),
    at: clean(input.at, 32).replace(/[^a-z0-9_-]/gi, ''),
    createdAt: now,
    status: 'new',
  };
}

/** The form's validation, kept here so tests cover it. */
export function featureLeadProblem(l: Pick<FeatureLead, 'name' | 'email'>, raw: { phone: string }, agreed: boolean): string {
  if (l.name.length < 2) return 'Add your name.';
  if (!isLeadEmail(l.email)) return 'That email does not look right.';
  if (raw.phone.trim() && !cleanPhone(raw.phone)) return 'That phone number does not look right. Leave it blank if you like.';
  if (!agreed) return 'Tick the box so we can pass this on.';
  return '';
}

const SITE = 'https://calgarywatch.ca';
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "p•••@gmail.com": the receipt never prints the reader's full address. */
const mask = (email: string) => { const [u, d] = email.split('@'); return d ? `${u.slice(0, 1)}•••@${d}` : '•••'; };
const whenCalgary = (ms: number) => new Date(ms).toLocaleString('en-CA', { timeZone: 'America/Edmonton', dateStyle: 'medium', timeStyle: 'short' });

/**
 * The email the business gets: a notice (Action needed: answer the request),
 * Reply-To the reader. Rendered by scripts/digest/paper/notices.ts.
 */
export function leadEmailForBusiness(f: Feature, l: FeatureLead, opts: { now?: number } = {}): { subject: string; spec: NoticeSpec } {
  const leads = f.leads!;
  const first = l.name.split(' ')[0];
  const subject = subjectLine(`${leads.subjectLead ?? 'New request'} from ${l.name} (via CalgaryWatch)`);
  const spec: NoticeSpec = {
    kind: 'feature-lead',
    subject,
    preheader: `${l.name} asked about ${leads.purpose}. Reply to this email to answer ${first} directly.`,
    desk: 'Features',
    date: noticeDate(opts.now ?? Date.now()),
    status: 'action',
    stamp: noticeStamp(l.createdAt),
    title: `${l.name} asked about ${leads.purpose}.`,
    body: [`Hi ${leads.greeting ?? f.name}. ${l.name} asked about ${leads.purpose} on your CalgaryWatch feature page, and agreed to us sending you their details.`],
    pairs: [
      ['Name', l.name],
      ['Email', [{ a: l.email, href: `mailto:${l.email}` }]],
      ...(l.phone ? [['Phone', l.phone] as [string, Rich]] : []),
      ...(l.note ? [['Their note', l.note] as [string, Rich]] : []),
      ['When', `${whenCalgary(l.createdAt)} (Calgary time)`],
    ],
    cta: { label: `Reply to ${first}`, href: `mailto:${l.email}?subject=${encodeURIComponent(`Re: ${cap(leads.purpose)}`)}` },
    ctaNote: [`Or just hit reply to answer ${first} directly. A quick reply works best: most people book with whoever answers first.`],
    smallPrint: [`Please only use these details to answer this request, and delete them if ${first} asks you to.`],
    footer: {
      why: `You get this because ${l.name} asked to be put in touch through your feature page, ${SITE.replace('https://', '')}/feature/${f.slug}.`,
      links: 'privacy',
      recipient: leads.to,
    },
  };
  return { subject, spec };
}

/** The receipt the reader gets: transactional, no marketing. */
export function leadReceiptForReader(f: Feature, l: FeatureLead, opts: { now?: number } = {}): { subject: string; spec: NoticeSpec } {
  const leads = f.leads!;
  const reply = leads.replyTime ? `, ${leads.replyTime}` : '';
  const subject = subjectLine(`Your request went to ${f.name}`);
  const spec: NoticeSpec = {
    kind: 'feature-lead',
    subject,
    preheader: `They’ll reply directly to you${reply}.`,
    desk: 'Features',
    date: noticeDate(opts.now ?? Date.now()),
    status: 'received',
    stamp: noticeStamp(l.createdAt),
    title: `Your request went to ${f.name}.`,
    body: [`Thanks for using CalgaryWatch, ${l.name.split(' ')[0]}. We sent your request to ${f.name}, and they’ll get back to you directly${reply}.`],
    pairs: [
      ['Sent to', f.name],
      ['About', cap(leads.purpose)],
      ['With', `Your name${l.phone ? ', phone' : ''} and ${mask(l.email)}`],
      ['They reply', `Directly to you${reply}`],
    ],
    blocks: leads.then ? [{ type: 'para', text: ['In the meantime: ', { a: leads.then.label, href: leads.then.url }, '.'] }] : undefined,
    smallPrint: ['This is a one-time message about your request. We didn’t add you to any mailing list. If you want us to delete our copy, just reply and say so.'],
    footer: {
      why: `This is a service email about your request to ${f.name}. You get it whether or not you're on any of our lists.`,
      links: 'service',
      recipient: mask(l.email),
    },
  };
  return { subject, spec };
}
