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
import type { Feature, FeatureLeads } from '../content/features';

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

/** The email the business gets. Plain text; Reply-To is the reader. */
export function leadEmailForBusiness(f: Feature, l: FeatureLead): { subject: string; text: string } {
  const leads = f.leads!;
  const when = new Date(l.createdAt).toLocaleString('en-CA', { timeZone: 'America/Edmonton', dateStyle: 'medium', timeStyle: 'short' });
  const first = l.name.split(' ')[0];
  return {
    subject: `${leads.subjectLead ?? 'New request'} from ${l.name} (via CalgaryWatch)`,
    text: [
      `Hi ${leads.greeting ?? f.name},`,
      '',
      `${l.name} asked about ${leads.purpose} on your CalgaryWatch feature page, and agreed to us sending you their details.`,
      '',
      `Name: ${l.name}`,
      `Email: ${l.email}`,
      l.phone ? `Phone: ${l.phone}` : '',
      l.note ? `Their note: ${l.note}` : '',
      `When: ${when} (Calgary time)`,
      '',
      `Just hit reply to answer ${first} directly. A quick reply works best: most people book with whoever answers first.`,
      '',
      `Please only use these details to answer this request, and delete them if ${first} asks you to.`,
      '',
      'CalgaryWatch',
      `calgarywatch.ca/feature/${f.slug}`,
    ].filter((x) => x !== '').join('\n'),
  };
}

/** The receipt the reader gets: transactional, no marketing. */
export function leadReceiptForReader(f: Feature, l: FeatureLead): { subject: string; text: string } {
  const leads = f.leads!;
  return {
    subject: `Your request went to ${f.name}`,
    text: [
      `Hi ${l.name.split(' ')[0]},`,
      '',
      `Thanks for using CalgaryWatch. We sent your request about ${leads.purpose} to ${f.name}, with the name, email${l.phone ? ' and phone' : ''} you gave us. They’ll get back to you directly${leads.replyTime ? `, ${leads.replyTime}` : ''}.`,
      '',
      leads.then ? `In the meantime: ${leads.then.label}, ${leads.then.url}` : '',
      '',
      'This is a one-time message about your request. We didn’t add you to any mailing list. If you want us to delete our copy, just reply and say so.',
      '',
      'CalgaryWatch',
      'calgarywatch.ca/privacy',
    ].filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n'),
  };
}
