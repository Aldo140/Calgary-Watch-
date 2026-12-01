import { outreachDeliveryId, claimOutreachDelivery } from '../lib/outreachDelivery';
// Partner outreach jobs. With autoSend on (brand/outreach.json) first emails and
// the one follow-up are approved automatically once every CASL check passes;
// otherwise a reviewer approves each message in the admin Partners workspace.
// Replies to businesses always wait for a person. "Stop" replies are honoured
// automatically and permanently through the suppression list.

import { createHash } from 'node:crypto';
import { resolveMx } from 'node:dns/promises';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { LeadEvent, PartnerLead, ReplyClass } from '../../../src/types/ops';
import { ROOT, outreachConfig } from '../lib/brand';
import { claudeConfigured, classifyReply, writePitch } from '../lib/claude';
import { COLLECTIONS } from '../lib/firebase';
import {
  LEAD_KINDS, organizerLeads, prospectLeads, type Prospect, checkPitch, consentBasisFor, emailDomain, extractEmails, hasNoSolicitationNotice, hostOf,
  inSendWindow, isStopRequest, leadIdFor, normalizeEmail, parseBounce, sendBlocker, signature, websiteFor, type Bounce,
} from '../lib/leads';
import { inboxSince, lastOwnMessageAt, outlookConfigured, replyInThread, sendNew } from '../lib/outlook';
import { reportOutreach } from '../lib/hqOutreach';
import { resendConfigured, sendViaResend } from '../lib/resend';
import type { DiscoveryIndex, Entity } from '../lib/posts';
import { calgaryDate } from '../lib/time';
import { serviceById } from '../../../src/data/localServices';
import { claimFactsFor, claimLanguageProblems, claimLine, guaranteeProblems, type ClaimFacts } from '../lib/claimFacts';

type Log = (m: string) => void;
const DAY = 86_400_000;
const cfg = outreachConfig();
const event = (type: LeadEvent['type'], summary: string): LeadEvent => ({ at: Date.now(), type, summary });
const push = (e: LeadEvent) => FieldValue.arrayUnion(e);
// With autoSend on (brand/outreach.json), a draft that passes every rule is approved here;
// it can still be cancelled in the admin until the next send window.
const autoApproved = () => event('status', 'Approved automatically (outreach rules); sends in the next window.');
export const suppressionId = (email: string) => createHash('sha256').update(normalizeEmail(email)).digest('hex').slice(0, 32);

function mailingAddress(): string {
  const a = process.env.DIGEST_MAILING_ADDRESS ?? '';
  if (!a || /street|postal code|your/i.test(a)) throw new Error('DIGEST_MAILING_ADDRESS must be a real mailing address (CASL).');
  return a;
}

function factsFor(e: Entity): string {
  return [
    `Listing: ${e.title} (${e.kind}) — https://calgarywatch.ca/${e.kind === 'market' ? 'markets' : e.kind === 'event' ? 'events' : 'local'}/${e.slug}`,
    e.summary && `Summary: ${e.summary}`,
    e.address && `Address: ${e.address}`,
    e.neighbourhood && `Neighbourhood: ${e.neighbourhood}`,
    e.schedule && `Schedule: ${typeof e.schedule === 'string' ? e.schedule : JSON.stringify(e.schedule)}`,
    e.sources?.[0]?.url && `Official source we link to: ${e.sources[0].url}`,
  ].filter(Boolean).join('\n');
}

/** What we tell the writer about a service business we'd like to add to Local's services directory. */
export function serviceFacts(lead: Pick<PartnerLead, 'businessName' | 'category' | 'neighbourhood'>): string | null {
  const s = serviceById(lead.category);
  if (!s) return null;
  return [
    `Business: ${lead.businessName}`,
    `Service: ${s.label} (${s.trades.join(', ')})`,
    lead.neighbourhood && `Neighbourhood: ${lead.neighbourhood}`,
    `Not listed yet. It would go in CalgaryWatch Local's services directory: https://calgarywatch.ca/local/services#svc-${s.id}`,
    'We list a business only after checking its details against its own website.',
  ].filter(Boolean).join('\n');
}

export function templatePitch(lead: PartnerLead, facts: string, sig: string): { subject: string; body: string; reasonRelevant: string } {
  const service = !facts.startsWith('Listing: ') ? serviceById(lead.category) : undefined;
  if (service) {
    // A Calgary trade or service business (plumber, furnace tech, snow removal...): an invitation to the services directory.
    return {
      subject: `Adding ${lead.businessName} to CalgaryWatch's Calgary services list`,
      body: `Hello ${lead.businessName} team,\n\nI'm Aldo, and I run CalgaryWatch, a free Calgary guide that now includes a short list of local services people ask us about, starting with ${service.label.toLowerCase()}. I'd like to add ${lead.businessName}, built from the details on your own website and linking straight back to you.\n\nWhich parts of the city do you serve, and is there anything you'd like us to mention?\n\nThe listing is free and always will be.\n\n${sig}`,
      reasonRelevant: `The message is about listing ${lead.businessName}'s ${service.trades[0]} business in CalgaryWatch's Calgary services directory.`,
    };
  }
  if (!facts.startsWith('Listing: ')) {
    // An organization we haven't listed yet (brand/partner-prospects.json): an invitation, not a "we listed you".
    return {
      subject: `Listing ${lead.businessName}'s events on CalgaryWatch`,
      body: `Hello ${lead.businessName} team,\n\nI'm Aldo, and I run CalgaryWatch, a free Calgary guide to events, markets and local businesses, with a sister Instagram account, @calgarydaily. I'd like to list ${lead.businessName}'s public events, built from the details on your own website and linking straight back to you.\n\nIs there a calendar page or feed you'd like us to use, and someone I should send questions to?\n\nThe listing is free and always will be.\n\n${sig}`,
      reasonRelevant: `The message is about listing ${lead.businessName}'s public events on CalgaryWatch.`,
    };
  }
  const listing = facts.split('\n')[0].replace(/^Listing: /, '');
  const eventListing = /\(event\)/.test(listing);
  const listingUrl = listing.match(/https:\/\/\S+/)?.[0];
  return {
    subject: eventListing ? `Your event on CalgaryWatch: ${listing.split(' (')[0]}` : `CalgaryWatch has listed ${lead.businessName}`,
    body: `Hello ${lead.businessName} team,\n\nI'm Aldo, and I run CalgaryWatch, a free Calgary guide to events, markets and local businesses. We've added ${eventListing ? 'the event ' : ''}${listing.split(' (')[0]} using the details on your own website, and the listing links straight back to you${listingUrl ? `: ${listingUrl}` : '.'}\n\nCould you take a quick look and tell me if anything is wrong or missing? You're also welcome to send schedule changes, cancellations or photos you'd like us to use.\n\nThe listing is free and always will be.\n\n${sig}`,
    reasonRelevant: `The message is about ${lead.businessName}'s own listing on CalgaryWatch.`,
  };
}

/**
 * Every claimable listed organization gets the self-serve route: a claim link,
 * placed just above the signature. Partner replies kept asking for "a direct
 * line to update our listings" and "a form for dates and production photos";
 * this is that, with a verified sender attached. Where the listing is the
 * organization itself, the line also says what verification brings (a
 * "Verified" mark and more weight in relevant listings), worded a few ways.
 * Nothing is added for a listing that isn't claimable or is already verified.
 */
export function withClaimLink(body: string, facts: ClaimFacts, sig: string, seed = ''): string {
  if (body.includes('/claim/')) return body;
  const line = claimLine(facts, seed);
  if (!line) return body;
  const at = body.lastIndexOf(sig);
  return at > 0 ? `${body.slice(0, at)}${line}\n\n${body.slice(at)}` : `${body}\n\n${line}`;
}

/** The template follow-up. Only a lead with a published listing hears about "your listing". */
export function followUpTemplate(lead: Pick<PartnerLead, 'businessName'>, claim: ClaimFacts, sig: string): string {
  const about = !claim.hasPublishedEntity
    ? `listing ${lead.businessName} on CalgaryWatch. If you'd like that, a one-line reply is plenty.`
    : claim.entityKind === 'event'
      ? `the CalgaryWatch event listing for ${lead.businessName}. If anything needs changing, a one-line reply is plenty.`
      : `${lead.businessName}'s listing on CalgaryWatch. If anything needs changing, a one-line reply is plenty.`;
  return `Hello again,\n\nJust following up on my note about ${about}\n\n${sig}`;
}

/**
 * Prospects we wrote to before they were listed get their listing once it
 * exists: the lead whose website matches takes the new entity, so its replies
 * carry the claim link and nobody is pitched twice.
 */
export function adoptListings(leads: ReadonlyArray<Pick<PartnerLead, 'id' | 'entityId' | 'website'>>, entities: readonly Entity[]): Map<string, Entity> {
  const unlisted = new Map<string, string>();
  for (const l of leads) { const h = !l.entityId && l.website ? hostOf(l.website) : ''; if (h && !unlisted.has(h)) unlisted.set(h, l.id); }
  const out = new Map<string, Entity>();
  for (const e of entities) {
    if (!LEAD_KINDS.has(e.kind) || e.status !== 'published' || e.fixture) continue;
    const site = websiteFor(e);
    const id = site ? unlisted.get(hostOf(site)) : undefined;
    if (id && !out.has(id)) { out.set(id, e); unlisted.delete(hostOf(site!)); }
  }
  return out;
}

/** Whether the address's domain has a mail server; an address without one can only bounce. */
async function hasMailServer(email: string): Promise<boolean> {
  try { return (await resolveMx(emailDomain(email))).some(r => r.exchange); } catch { return false; }
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { headers: { 'user-agent': 'CalgaryWatchBot/1.0 (+https://calgarywatch.ca)' }, signal: AbortSignal.timeout(15_000), redirect: 'follow' });
    if (!res.ok || !/text\/html/.test(res.headers.get('content-type') ?? '')) return null;
    return (await res.text()).slice(0, 2_000_000);
  } catch { return null; }
}

/**
 * Listings with an approved claim: the build's stamp plus approvals since the
 * last build. Only approved claims count (src/lib/verified.ts).
 */
export async function loadVerifiedIds(db: Firestore, index: DiscoveryIndex): Promise<Set<string>> {
  const ids = new Set(index.entities.filter(e => e.ownerVerifiedAt).map(e => e.id));
  for (const d of (await db.collection('listing_claims').where('status', '==', 'approved').select('entityId').get()).docs) {
    const id = d.get('entityId');
    if (typeof id === 'string' && id) ids.add(id);
  }
  return ids;
}

async function loadSuppression(db: Firestore): Promise<{ emails: Set<string>; domains: Set<string> }> {
  const emails = new Set<string>(), domains = new Set<string>();
  (await db.collection(COLLECTIONS.suppression).get()).forEach(d => {
    if (d.get('email')) emails.add(normalizeEmail(d.get('email')));
    if (d.get('domain')) domains.add(String(d.get('domain')).toLowerCase());
  });
  return { emails, domains };
}

/** New leads come only from businesses and markets already listed on the site. */
export async function findLeads(db: Firestore, index: DiscoveryIndex, now: number, log: Log): Promise<void> {
  const existing = new Set((await db.collection(COLLECTIONS.leads).select().get()).docs.map(d => d.id));
  // A listing its organization already claimed and verified is never pitched.
  const verified = await loadVerifiedIds(db, index);
  // A prospect that now has a listing keeps its lead and takes the listing.
  const prospects = (await db.collection(COLLECTIONS.leads).where('entityId', '==', null).select('website').get()).docs
    .map(d => ({ id: d.id, entityId: null, website: (d.get('website') as string | null) ?? null }));
  const adopted = new Set<string>();
  for (const [leadId, e] of adoptListings(prospects, index.entities.filter(x => !existing.has(leadIdFor(x))))) {
    await db.collection(COLLECTIONS.leads).doc(leadId).update({ entityId: e.id, entityKind: e.kind, updatedAt: now, history: push(event('status', `Now listed on CalgaryWatch as a ${e.kind} (${e.id}).`)) });
    adopted.add(e.id);
    log(`prospect now listed: ${leadId} → ${e.id}`);
  }
  for (const e of index.entities) {
    if (!LEAD_KINDS.has(e.kind) || e.status !== 'published' || e.fixture || existing.has(leadIdFor(e)) || verified.has(e.id) || adopted.has(e.id)) continue;
    const lead: PartnerLead = {
      id: leadIdFor(e), entityId: e.id, entityKind: e.kind, businessName: e.name ?? e.title,
      category: e.categories?.[0] ?? e.kind, neighbourhood: e.neighbourhood ?? '', website: websiteFor(e),
      contactName: null, contactRole: null, contactEmail: null, emailSourceUrl: null, emailFoundAt: null,
      consentBasis: null, noSolicitationNotice: false, reasonRelevant: '', status: 'new', draftSubject: '', draftBody: '',
      followUps: 0, lastContactAt: null, nextFollowUpAt: null, conversationId: null, lastReply: null,
      doNotContact: false, notes: '', history: [event('found', `Listed on CalgaryWatch as a ${e.kind}.`)],
      createdAt: now, updatedAt: now,
    };
    await db.collection(COLLECTIONS.leads).doc(lead.id).create(lead).catch(() => undefined);
    log(`lead found: ${lead.businessName}`);
  }
  // Event organizers and venues, once each.
  for (const o of organizerLeads(index.entities, now)) {
    if (existing.has(o.id) || verified.has(o.entity.id)) continue;
    const lead: PartnerLead = {
      id: o.id, entityId: o.entity.id, entityKind: 'organizer', businessName: o.name,
      category: o.entity.categories?.[0] ?? 'events', neighbourhood: o.entity.neighbourhood ?? '', website: o.website,
      contactName: null, contactRole: null, contactEmail: null, emailSourceUrl: null, emailFoundAt: null,
      consentBasis: null, noSolicitationNotice: false, reasonRelevant: '', status: 'new', draftSubject: '', draftBody: '',
      followUps: 0, lastContactAt: null, nextFollowUpAt: null, conversationId: null, lastReply: null,
      doNotContact: false, notes: '', history: [event('found', `Organizer of "${o.entity.title}", listed on CalgaryWatch.`)],
      createdAt: now, updatedAt: now,
    };
    await db.collection(COLLECTIONS.leads).doc(lead.id).create(lead).catch(() => undefined);
    log(`organizer lead found: ${lead.businessName}`);
  }
  // Hand-picked Calgary arts, music and festival organizations (brand/partner-prospects.json).
  const all = (await db.collection(COLLECTIONS.leads).select('website').get()).docs;
  const taken = new Set(all.map(d => hostOf(String(d.get('website') ?? ''))).filter(Boolean));
  const file = JSON.parse(await readFile(join(ROOT, 'brand', 'partner-prospects.json'), 'utf8').catch(() => '{"prospects":[]}')) as { prospects: Prospect[] };
  for (const p of prospectLeads(file.prospects, taken)) {
    if (existing.has(p.id)) continue;
    const lead: PartnerLead = {
      id: p.id, entityId: null, entityKind: 'prospect', businessName: p.name, category: p.category, neighbourhood: '', website: p.website,
      contactName: null, contactRole: null, contactEmail: null, emailSourceUrl: null, emailFoundAt: null,
      consentBasis: null, noSolicitationNotice: false, reasonRelevant: p.why, status: 'new', draftSubject: '', draftBody: '',
      followUps: 0, lastContactAt: null, nextFollowUpAt: null, conversationId: null, lastReply: null,
      doNotContact: false, notes: '', history: [event('found', 'Added from brand/partner-prospects.json.')],
      createdAt: now, updatedAt: now,
    };
    await db.collection(COLLECTIONS.leads).doc(lead.id).create(lead).catch(() => undefined);
    log(`prospect lead added: ${lead.businessName}`);
  }
}

/** Research new leads and draft first emails and follow-ups for review. */
export async function draftPitches(db: Firestore, index: DiscoveryIndex, now: number, log: Log): Promise<void> {
  const address = mailingAddress();
  const sig = signature(cfg, address);
  const sup = await loadSuppression(db);
  const byId = new Map(index.entities.map(e => [e.id, e]));
  const verified = await loadVerifiedIds(db, index);
  const factsOf = (lead: PartnerLead) => claimFactsFor(lead, lead.entityId ? byId.get(lead.entityId) : undefined, verified);
  // Every rule a pitch must pass, including what it says about claiming.
  const problemsWith = (body: string, claim?: ClaimFacts) => [...checkPitch(body, cfg, address), ...(claim ? claimLanguageProblems(body, claim) : guaranteeProblems(body))];
  const claimedNow = (why: string) => ({ status: 'claimed', nextFollowUpAt: null, updatedAt: now, history: push(event('status', why)) });

  // Anyone already contacted under another lead (including imported history) is never pitched twice.
  const contactedBy = new Map<string, string>();
  (await db.collection(COLLECTIONS.leads).where('status', 'not-in', ['new', 'no-email']).get()).forEach(d => {
    const e = d.get('contactEmail');
    if (e) { contactedBy.set(normalizeEmail(e), d.id); contactedBy.set(`@${emailDomain(e)}`, d.id); }
  });
  const alreadyContacted = (id: string, email: string) => {
    const other = contactedBy.get(normalizeEmail(email)) ?? (/gmail|outlook|hotmail|yahoo|icloud|shaw|telus/.test(emailDomain(email)) ? undefined : contactedBy.get(`@${emailDomain(email)}`));
    return other && other !== id ? other : null;
  };

  // Drafts written before autoSend was switched on go out the same way, if they still pass.
  // A lead a person has touched in the admin (edited, or cancelled a send) waits for that person.
  if (cfg.autoSend) {
    for (const doc of (await db.collection(COLLECTIONS.leads).where('status', 'in', ['ready', 'follow-up-ready']).get()).docs) {
      const lead = doc.data() as PartnerLead;
      if (lead.reviewedByEmail || problemsWith(lead.draftBody, factsOf(lead)).length || sendBlocker(lead, sup.emails, sup.domains)) continue;
      if (factsOf(lead).verified) { await doc.ref.update(claimedNow('Listing already verified; not pitching.')); continue; }
      await doc.ref.update({ status: 'approved', updatedAt: now, history: push(autoApproved()) });
      log(`queued to send: ${lead.businessName}`);
    }
  }

  const fresh = (await db.collection(COLLECTIONS.leads).where('status', '==', 'new').limit(10).get()).docs;
  for (const doc of fresh) {
    const lead = doc.data() as PartnerLead;
    const entity = lead.entityId ? byId.get(lead.entityId) : undefined;
    const claim = factsOf(lead);
    if (claim.verified) {
      await doc.ref.update(claimedNow('Listing already claimed and verified; not pitching.'));
      log(`already verified: ${lead.businessName}`);
      continue;
    }
    let found: { email: string; url: string } | null = null, notice = false;
    if (lead.contactEmail && lead.emailSourceUrl) {
      // Entered by hand in the admin: still confirm the address is on that page and there's no notice.
      const email = normalizeEmail(lead.contactEmail);
      const html = await fetchText(lead.emailSourceUrl);
      if (html && hasNoSolicitationNotice(html.replace(/<[^>]+>/g, ' '), cfg)) notice = true;
      else if (sup.emails.has(email) || sup.domains.has(emailDomain(email))) {
        await doc.ref.update({ status: 'do-not-contact', doNotContact: true, updatedAt: now, history: push(event('status', 'Address is on the suppression list.')) });
        continue;
      } else if (!(await hasMailServer(email))) {
        await doc.ref.update({ status: 'no-email', notes: `${emailDomain(email)} has no mail server, so ${email} can't receive email.`, updatedAt: now });
        continue;
      } else if (html && extractEmails(html, hostOf(lead.emailSourceUrl)).includes(email)) found = { email, url: lead.emailSourceUrl };
      else {
        await doc.ref.update({ status: 'no-email', notes: `${email} was not found on ${lead.emailSourceUrl}; CASL implied consent needs the address to be published there.`, updatedAt: now });
        continue;
      }
    } else {
      if (!lead.website) { await doc.ref.update({ status: 'no-email', notes: 'No website on file.', updatedAt: now }); continue; }
      const host = hostOf(lead.website);
      const pages = [lead.website, ...['contact', 'contact-us', 'about', 'about-us'].map(p => new URL(p, lead.website!).href)];
      for (const url of pages) {
        const html = await fetchText(url);
        if (!html) continue;
        const text = html.replace(/<[^>]+>/g, ' ');
        if (hasNoSolicitationNotice(text, cfg)) { notice = true; break; }
        if (found) continue;
        for (const email of extractEmails(html, host).filter(e => !sup.emails.has(e) && !sup.domains.has(emailDomain(e)))) {
          if (await hasMailServer(email)) { found = { email, url }; break; }
        }
      }
    }
    const host = hostOf(lead.website ?? found?.url ?? '');
    if (notice) {
      await doc.ref.update({ status: 'blocked', noSolicitationNotice: true, updatedAt: now, history: push(event('status', 'Blocked: the website asks not to be solicited.')) });
      log(`blocked (no-solicitation notice): ${lead.businessName}`);
      continue;
    }
    if (!found) {
      await doc.ref.update({ status: 'no-email', notes: `No published address found on ${host}. Try the site's contact form by hand.`, updatedAt: now });
      log(`no email: ${lead.businessName}`);
      continue;
    }

    const dup = alreadyContacted(lead.id, found.email);
    if (dup) {
      await doc.ref.update({ status: 'blocked', contactEmail: found.email, notes: `Already contacted under ${dup}; not pitching twice.`, updatedAt: now });
      log(`already contacted: ${lead.businessName} (${dup})`);
      continue;
    }

    const facts = entity ? factsFor(entity) : serviceFacts(lead) ?? `Business: ${lead.businessName}`;
    const withEmail: PartnerLead = { ...lead, contactEmail: found.email };
    let pitch = templatePitch(withEmail, facts, sig);
    const warnings: string[] = [];
    if (claudeConfigured()) {
      try {
        const w = await writePitch(cfg, { businessName: lead.businessName, category: serviceById(lead.category)?.label ?? lead.category, neighbourhood: lead.neighbourhood, facts, followUp: false, claim }, sig);
        const problems = problemsWith(withClaimLink(w.body, claim, sig, lead.id), claim);
        if (problems.length) warnings.push(`Claude's draft was replaced by the template: ${problems.join(' ')}`); else pitch = w;
      } catch (e) { warnings.push(`Template draft; Claude failed: ${e instanceof Error ? e.message : e}`); }
    }
    pitch = { ...pitch, body: withClaimLink(pitch.body, claim, sig, lead.id) };
    const problems = problemsWith(pitch.body, claim);
    const status = problems.length ? 'blocked' : cfg.autoSend ? 'approved' : 'ready';
    await doc.ref.update({
      contactEmail: found.email, emailSourceUrl: found.url, emailFoundAt: now, consentBasis: consentBasisFor(found.url),
      reasonRelevant: pitch.reasonRelevant, draftSubject: pitch.subject, draftBody: pitch.body,
      status, notes: [...warnings, ...problems].join(' '), updatedAt: now,
      history: FieldValue.arrayUnion(
        event('drafted', `First email drafted to ${found.email} (address found at ${found.url}).`),
        ...(status === 'approved' ? [autoApproved()] : []),
      ),
    });
    // Two listings can share one organization (e.g. two locations): pitch it once.
    contactedBy.set(normalizeEmail(found.email), lead.id);
    contactedBy.set(`@${emailDomain(found.email)}`, lead.id);
    log(`pitch ${status === 'approved' ? 'queued to send' : status}: ${lead.businessName} → ${found.email}`);
  }

  // Follow-ups: one, after the configured wait, only if they never answered.
  const contacted = (await db.collection(COLLECTIONS.leads).where('status', '==', 'contacted').get()).docs;
  for (const doc of contacted) {
    const lead = doc.data() as PartnerLead;
    if (!lead.nextFollowUpAt || lead.nextFollowUpAt > now) continue;
    const claim = factsOf(lead);
    // They claimed it since the first email: that's the answer; no follow-up.
    if (claim.verified) { await doc.ref.update(claimedNow('Listing claimed and verified; no follow-up.')); continue; }
    if (lead.followUps >= cfg.limits.maxFollowUps) {
      await doc.ref.update({ status: 'no-response', nextFollowUpAt: null, updatedAt: now, history: push(event('status', 'No reply after follow-up; closed.')) });
      continue;
    }
    let body = followUpTemplate(lead, claim, sig);
    if (claudeConfigured()) {
      try {
        const w = await writePitch(cfg, { businessName: lead.businessName, category: lead.category, neighbourhood: lead.neighbourhood, facts: '', followUp: true, previous: lead.draftBody, claim }, sig);
        if (!problemsWith(withClaimLink(w.body, claim, sig, lead.id), claim).length) body = w.body;
      } catch { /* keep the template follow-up */ }
    }
    body = withClaimLink(body, claim, sig, lead.id);
    const ok = !problemsWith(body, claim).length;
    const status = ok && cfg.autoSend ? 'approved' : 'follow-up-ready';
    await doc.ref.update({
      status, draftSubject: `Re: ${lead.draftSubject.replace(/^Re:\s*/i, '')}`, draftBody: body, updatedAt: now,
      history: FieldValue.arrayUnion(event('drafted', 'Follow-up drafted.'), ...(status === 'approved' ? [autoApproved()] : [])),
    });
    log(`follow-up ${status === 'approved' ? 'queued to send' : 'ready'}: ${lead.businessName}`);
  }
}

// How long the inbox may go unread before sending stops: opt-outs must be seen before we write again.
const INBOX_STALE_AFTER = 6 * 60 * 60_000;

/** Send approved first emails and follow-ups (within the send window), and approved replies (any time). */
export async function sendApproved(db: Firestore, now: number, log: Log): Promise<void> {
  if (!outlookConfigured()) { log('Outlook is not connected (MS_TENANT_ID / MS_CLIENT_ID / MS_CLIENT_SECRET); nothing sent.'); return; }
  const viaResend = cfg.transport === 'resend';
  if (viaResend) {
    if (!resendConfigured()) { log('transport is "resend" but RESEND_API_KEY is missing; nothing sent.'); return; }
    // Replies arrive in Outlook either way; never send while that inbox isn't being read.
    const checked = (await db.collection(COLLECTIONS.health).doc('outreach_inbox').get()).get('lastCheckedAt') as number | undefined;
    if (!checked || now - checked > INBOX_STALE_AFTER) { log('Outlook inbox has not synced in 6 hours; nothing sent until replies and opt-outs are being read.'); return; }
  }
  const send = (to: string, subject: string, text: string, key: string) => viaResend ? sendViaResend(cfg.sender, to, subject, text, key) : sendNew(to, subject, text);
  const sup = await loadSuppression(db);
  // Resolve factual authority again immediately before every send, including edited drafts and replies.
  const current = JSON.parse(await readFile(join(ROOT, 'src', 'generated', 'discovery-index.json'), 'utf8')) as DiscoveryIndex;
  const verifiedNow = await loadVerifiedIds(db, current);
  const currentById = new Map(current.entities.map(e => [e.id, e]));
  const languageProblems = (lead: PartnerLead, subject: string, body: string) => claimLanguageProblems(`${subject}\n${body}`, claimFactsFor(lead, lead.entityId ? currentById.get(lead.entityId) : undefined, verifiedNow));


  // Replies the reviewer approved. Resend addresses the reply to whoever wrote, so it
  // needs no Outlook thread; one failed reply never stops the others or the first emails.
  for (const doc of (await db.collection(COLLECTIONS.leads).where('lastReply.approved', '==', true).get()).docs) {
    const lead = doc.data() as PartnerLead;
    if (!lead.lastReply || lead.lastReply.sent || lead.doNotContact) continue;
    if (!viaResend && !lead.conversationId) { log(`reply not sent to ${lead.businessName}: no Outlook thread to reply in`); continue; }
    if (sup.emails.has(normalizeEmail(lead.lastReply.from))) continue;
    const factualErrors = languageProblems(lead, lead.lastReply.suggestedSubject, lead.lastReply.suggestedBody);
    if (factualErrors.length) { log(`Reply blocked for ${lead.businessName}: ${factualErrors.join(' ')}`); continue; }
    const deliveryId = outreachDeliveryId('reply', lead.lastReply.at);
    const delivery = await claimOutreachDelivery(doc.ref, deliveryId, now, current =>
      !current.doNotContact && current.lastReply?.approved && !current.lastReply.sent
      && current.lastReply.at === lead.lastReply?.at && current.lastReply.from === lead.lastReply?.from
      && current.lastReply.suggestedBody === lead.lastReply?.suggestedBody
      && current.lastReply.suggestedSubject === lead.lastReply?.suggestedSubject);
    if (!delivery) { log("Reply claim skipped for " + lead.businessName + "; reconcile in the sender mailbox before retrying."); continue; }
    try {
      if (viaResend) await send(lead.lastReply.from, lead.lastReply.suggestedSubject || `Re: ${lead.lastReply.subject}`, lead.lastReply.suggestedBody, doc.id + "-" + deliveryId);
      else await replyInThread(lead.conversationId!, lead.lastReply.suggestedBody);
      await delivery.complete({ 'lastReply.sent': true, lastContactAt: now, updatedAt: now, history: push(event('reply-sent', `Approved reply sent to ${lead.lastReply.from}.`)) });
      log(`reply sent: ${lead.businessName}`);
    } catch (e) {
      await doc.ref.update({ notes: `Reply delivery needs reconciliation before retry: ${e instanceof Error ? e.message : e}`, updatedAt: now });
      log(`reply failed for ${lead.businessName}: ${e instanceof Error ? e.message : e}`);
    }
  }

  if (!inSendWindow(now, cfg)) { log('Outside the outreach send window; first emails wait.'); return; }
  const sentToday = (await db.collection(COLLECTIONS.leads).where('lastContactAt', '>=', now - DAY).get()).docs
    .filter(d => calgaryDate(d.get('lastContactAt')) === calgaryDate(now)).length;
  // GitHub runs the "every 15 minutes" schedule only a few times a day in practice, so the
  // per-run cap is sized for that: it still spreads the day's sends over several runs.
  let budget = Math.min(cfg.limits.sendsPerDay - sentToday, cfg.limits.sendsPerRun ?? Infinity);
  const approved = (await db.collection(COLLECTIONS.leads).where('status', '==', 'approved').get()).docs;
  const sendable: typeof approved = [];
  for (const doc of approved) {
    const lead = doc.data() as PartnerLead;
    const blocker = sendBlocker(lead, sup.emails, sup.domains) || languageProblems(lead, lead.draftSubject, lead.draftBody).join(' ');
    if (blocker) {
      await doc.ref.update({ status: 'blocked', notes: blocker, updatedAt: now, history: push(event('status', `Not sent: ${blocker}`)) });
      log(`not sent to ${lead.businessName}: ${blocker}`);
    } else {
      sendable.push(doc);
    }
  }
  // Text Aldo when a run has email to send, and again with how it went.
  const planned = Math.max(0, Math.min(budget, sendable.length));
  const sentNames: string[] = [];
  let failed: { business: string; error: string } | null = null;
  if (planned) await reportOutreach({ event: 'start', planned }, log);
  for (const doc of sendable) {
    if (budget <= 0) { log('Send limit for this run or today reached.'); break; }
    const lead = doc.data() as PartnerLead;
    const deliveryId = outreachDeliveryId('outreach', lead.followUps + (lead.conversationId ? 1 : 0));
    const delivery = await claimOutreachDelivery(doc.ref, deliveryId, now, current =>
      current.status === 'approved' && !current.doNotContact && current.contactEmail === lead.contactEmail
      && current.draftSubject === lead.draftSubject && current.draftBody === lead.draftBody
      && current.followUps === lead.followUps && current.conversationId === lead.conversationId);
    if (!delivery) { log("Delivery claim skipped for " + lead.businessName + "; reconcile in the sender mailbox before retrying."); continue; }
    budget--;
    try {
      // A follow-up goes out as its own "Re:" message; the first conversation id is kept for matching replies.
      const isFollowUp = Boolean(lead.conversationId);
      const sent = await send(lead.contactEmail!, lead.draftSubject, lead.draftBody, doc.id + "-" + deliveryId);
      if (isFollowUp) sent.conversationId = lead.conversationId!;
      await delivery.complete({
        status: 'contacted', conversationId: sent.conversationId, lastContactAt: now,
        nextFollowUpAt: now + cfg.limits.followUpAfterDays * DAY, followUps: isFollowUp ? lead.followUps + 1 : lead.followUps,
        updatedAt: now, history: push(event('sent', `${isFollowUp ? 'Follow-up' : 'First email'} sent to ${lead.contactEmail}: "${lead.draftSubject}"`)),
      });
      sentNames.push(lead.businessName);
      log(`sent: ${lead.businessName} (${lead.contactEmail})`);
    } catch (e) {
      await doc.ref.update({ notes: `Delivery needs reconciliation before retry: ${e instanceof Error ? e.message : e}`, updatedAt: now });
      failed ??= { business: lead.businessName, error: String(e instanceof Error ? e.message : e).slice(0, 300) };
      log(`send failed for ${lead.businessName}: ${e instanceof Error ? e.message : e}`);
    }
  }
  if (planned) {
    await reportOutreach({ event: 'done', sent: sentNames, failed, sentToday: sentToday + sentNames.length, cap: cfg.limits.sendsPerDay, left: Math.max(0, sendable.length - sentNames.length) }, log);
  }
}

/**
 * A reply that bounced goes back to HQ's Replies list, unapproved, with the reason,
 * so one tap sends it again through Resend. Each notice is handled once.
 */
async function recordBounce(b: Bounce, noticeId: string, byEmail: Map<string, FirebaseFirestore.QueryDocumentSnapshot>, now: number, log: Log): Promise<void> {
  for (const to of b.recipients) {
    const doc = byEmail.get(to);
    if (!doc) continue;
    const lead = doc.data() as PartnerLead;
    if (lead.replyIds?.includes(noticeId)) continue;
    const summary = `An email to ${to} did not go out (${b.reason}).`;
    const update: Record<string, unknown> = {
      notes: `${summary} Resend it from HQ; HQ sends through Resend, which Microsoft's block does not affect.`,
      replyIds: FieldValue.arrayUnion(noticeId), updatedAt: now, history: push(event('status', summary)),
    };
    if (lead.lastReply?.sent) Object.assign(update, { 'lastReply.sent': false, 'lastReply.approved': false });
    await doc.ref.update(update);
    log(`bounce: ${lead.businessName} (${to}): ${b.reason}`);
  }
}

/** Match inbox replies to leads, honour opt-outs immediately, and draft suggested responses. */
export async function syncReplies(db: Firestore, now: number, log: Log, index: DiscoveryIndex = { entities: [], occurrences: [] }): Promise<void> {
  if (!outlookConfigured()) return;
  const byId = new Map(index.entities.map(e => [e.id, e]));
  const verified = await loadVerifiedIds(db, index);
  const stateRef = db.collection(COLLECTIONS.health).doc('outreach_inbox');
  const since = ((await stateRef.get()).get('lastCheckedAt') as number | undefined) ?? now - 14 * DAY;
  const leads = (await db.collection(COLLECTIONS.leads).where('conversationId', '!=', null).get()).docs;
  const byConversation = new Map(leads.map(d => [d.get('conversationId') as string, d]));
  const byEmail = new Map(leads.filter(d => d.get('contactEmail')).map(d => [normalizeEmail(d.get('contactEmail')), d]));
  // A bounced reply was addressed to whoever wrote to us, who may not be the address we pitched.
  const byRecipient = new Map([...leads.filter(d => d.get('lastReply.from')).map(d => [normalizeEmail(d.get('lastReply.from')), d] as const), ...byEmail]);
  const address = mailingAddress();
  const sig = signature(cfg, address);
  const own = normalizeEmail(cfg.sender.mailbox);

  for (const m of await inboxSince(since - 60 * 60_000)) {
    if (m.from === own) continue;
    const bounce = parseBounce(m);
    if (bounce) { await recordBounce(bounce, m.id, byRecipient, now, log); continue; }
    const doc = byConversation.get(m.conversationId) ?? byEmail.get(m.from);
    if (!doc) continue;
    const lead = doc.data() as PartnerLead;
    if (lead.replyIds?.includes(m.id)) continue;
    const claim = claimFactsFor(lead, lead.entityId ? byId.get(lead.entityId) : undefined, verified);

    let classification: ReplyClass | null = isStopRequest(m.text) ? 'stop' : null;
    let suggested = { suggestedSubject: `Re: ${m.subject}`, suggestedBody: '', summary: m.text.slice(0, 200) };
    if (!classification && claudeConfigured()) {
      try {
        const c = await classifyReply(cfg, { businessName: lead.businessName, ourEmail: lead.draftBody, theirReply: m.text, claim }, sig);
        classification = c.classification; suggested = c;
      } catch (e) { log(`classify failed for ${lead.businessName}: ${e instanceof Error ? e.message : e}`); }
    }
    classification ??= 'other';
    // Every human reply gets the self-serve route, so "send us the direct line"
    // and "can I send a photo" are answered with the claim page itself.
    if (suggested.suggestedBody) suggested = { ...suggested, suggestedBody: withClaimLink(suggested.suggestedBody, claim, sig, lead.id) };
    // A suggestion that says more about claiming than is true is dropped; a person writes that reply.
    const wrong = suggested.suggestedBody ? claimLanguageProblems(suggested.suggestedBody, claim) : [];
    if (wrong.length) {
      log(`suggested reply dropped for ${lead.businessName}: ${wrong.join(' ')}`);
      suggested = { ...suggested, suggestedBody: '' };
    }

    if (classification === 'stop') {
      await db.collection(COLLECTIONS.suppression).doc(suppressionId(m.from)).set({ email: m.from, reason: 'Asked to stop', leadId: lead.id, at: now });
      if (lead.contactEmail && normalizeEmail(lead.contactEmail) !== m.from) {
        await db.collection(COLLECTIONS.suppression).doc(suppressionId(lead.contactEmail)).set({ email: normalizeEmail(lead.contactEmail), reason: 'Asked to stop (reply from colleague)', leadId: lead.id, at: now });
      }
      await doc.ref.update({ status: 'do-not-contact', doNotContact: true, nextFollowUpAt: null, replyIds: FieldValue.arrayUnion(m.id), updatedAt: now, history: push(event('reply', `Asked not to be contacted (${m.from}). Suppressed.`)) });
      log(`opt-out honoured: ${lead.businessName}`);
      continue;
    }
    if (classification === 'auto-reply') {
      await doc.ref.update({ replyIds: FieldValue.arrayUnion(m.id), updatedAt: now, history: push(event('reply', 'Auto-reply received.')) });
      continue;
    }
    await doc.ref.update({
      status: classification === 'interested' ? 'interested' : 'replied', nextFollowUpAt: null,
      lastReply: { at: m.receivedAt, from: m.from, subject: m.subject, text: m.text.slice(0, 8000), classification, suggestedSubject: suggested.suggestedSubject, suggestedBody: suggested.suggestedBody, approved: false, sent: false },
      replyIds: FieldValue.arrayUnion(m.id), updatedAt: now,
      history: push(event('reply', `${classification}: ${suggested.summary}`)),
    });
    log(`reply (${classification}): ${lead.businessName}`);
  }
  await stateRef.set({ lastCheckedAt: now }, { merge: true });
  await markAnsweredInOutlook(db, now, log);
}

/**
 * Replies Aldo answered straight from Outlook used to stay "waiting" in HQ and in the
 * morning digest ("2 business replies need you") until he also tapped "I answered myself".
 * If the mailbox wrote in the thread after the business's reply, the reply is handled.
 */
async function markAnsweredInOutlook(db: Firestore, now: number, log: Log): Promise<void> {
  const waiting = (await db.collection(COLLECTIONS.leads).where('lastReply.sent', '==', false).get()).docs
    .filter(d => !d.get('lastReply.approved') && d.get('conversationId'));
  for (const doc of waiting.slice(0, 40)) {
    const lead = doc.data() as PartnerLead;
    try {
      const at = await lastOwnMessageAt(lead.conversationId!);
      if (!at || !lead.lastReply || at <= lead.lastReply.at) continue;
      await doc.ref.update({ 'lastReply.sent': true, lastContactAt: Math.max(at, lead.lastContactAt ?? 0), updatedAt: now, history: push(event('reply-sent', 'Answered directly in Outlook.')) });
      log(`answered in Outlook: ${lead.businessName}`);
    } catch (e) {
      log(`couldn't check Outlook for ${lead.businessName}: ${e instanceof Error ? e.message : e}`);
    }
  }
}
