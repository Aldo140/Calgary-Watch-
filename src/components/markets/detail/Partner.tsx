import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, ExternalLink } from 'lucide-react';
import type { Market } from '../../../types/discovery';
import type { MarketCtx } from './useMarketDetail';
import { entityPath } from '../../../lib/discovery';
import { VENDOR_CATEGORIES, type VendorCategory } from '../../../lib/markets';
import { dayNum, isOpen, monthDay, monthShort, nextOpen, shortName, weekdayShort } from '../../../lib/marketDays';
import { listingImageSrc } from '../../../lib/organizations';
import { calgaryDateTimeFormat } from '../../../lib/calgaryTz';
import { useMyClaims } from '../../../lib/myClaims';
import { useAuth } from '../../FirebaseProvider';
import { OrganizerDesk } from '../../entity/OrganizerDesk';
import { ClaimStall, MakerTable, OrganizerCrest, PartnerSeal, type ClaimStep } from './assets/partner-art';
import '../../../styles/markets.css';
import '../../../styles/market-page/partner.css';

const longDay = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', month: 'long', day: 'numeric', year: 'numeric' });
const monthYear = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', month: 'long', year: 'numeric' });

function organizerName(ctx: MarketCtx) {
  return ctx.org?.title ?? ctx.market.organizer ?? '';
}

/** The organization (or named organizer) behind the market, and what else they run. */
function WhoRunsIt({ ctx }: { ctx: MarketCtx }) {
  const { org, orgShelf, sisters, organizerSite, occurrences, now, verified } = ctx;
  const name = organizerName(ctx);
  const [all, setAll] = useState(false);
  if (!name && !organizerSite) return null;
  const image = org?.image?.src ? org.image : undefined;

  return (
    <section className="mpp-who mpp-wrap" data-reveal aria-labelledby="mpp-who-title">
      <h2 id="mpp-who-title">Who runs it</h2>
      <div className={`mpp-who-grid${sisters.length ? '' : ' is-solo'}`}>
        <article className="mpp-org">
          <OrganizerCrest name={name || 'Market organizer'} image={image ? listingImageSrc(image) : undefined} />
          <div className="mpp-org-copy">
            <h3>{name || 'The market organizer'}</h3>
            {orgShelf ? <p className="mpp-org-shelf">{orgShelf.label}{verified ? ', CalgaryWatch Partner' : ''}</p> : null}
            <p>{org?.summary ?? 'Listed as the organizer of this market. Check their site for the latest from them.'}</p>
            {image?.credit ? <p className="mpp-credit">{image.credit}</p> : null}
          </div>
          <div className="mpp-org-links">
            {org ? <Link className="mpp-btn is-ink" to={entityPath(org)}>See their profile <ArrowRight size={18} aria-hidden="true" /></Link> : null}
            {organizerSite ? <a className="mpp-btn" href={organizerSite} target="_blank" rel="noopener noreferrer">Organizer’s site <ExternalLink size={16} aria-hidden="true" /></a> : null}
          </div>
        </article>

        {sisters.length ? (
          <div className="mpp-sisters">
            <h3>Their other {sisters.length === 1 ? 'market' : 'markets'}</h3>
            <ul>
              {(all ? sisters : sisters.slice(0, 4)).map((m: Market) => {
                const n = nextOpen(m, occurrences, now);
                const d = n ? new Date(n.start) : null;
                return (
                  <li key={m.id}>
                    <Link to={entityPath(m)}>
                      <span className="mpp-day" aria-hidden="true">{d ? <><small>{weekdayShort.format(d)}</small><b>{dayNum.format(d)}</b><small>{monthShort.format(d)}</small></> : <small>Dates<br />soon</small>}</span>
                      <span className="mpp-sis-copy">
                        <strong>{shortName(m)}</strong>
                        <span>{[n ? (isOpen(n, now) ? 'Open now' : `Next ${weekdayShort.format(d!)}, ${monthDay.format(d!)}`) : 'Check their site for dates', m.neighbourhood].filter(Boolean).join(', ')}</span>
                      </span>
                      <ArrowUpRight size={18} aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
            {sisters.length > 4 ? <button type="button" className="mpp-more" aria-expanded={all} onClick={() => setAll(v => !v)}>{all ? 'Show fewer' : `Show all ${sisters.length}`}</button> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** Claimed markets only: the partner card. Every line is a fact we hold. */
function PartnerCard({ ctx }: { ctx: MarketCtx }) {
  const { market, official, claimPath } = ctx;
  const name = organizerName(ctx) || 'The organizer';
  const stamp = market.ownerVerifiedAt && Date.parse(market.ownerVerifiedAt) > 0 ? new Date(market.ownerVerifiedAt) : null;
  return (
    <section className="mpp-partnered" data-reveal aria-labelledby="mpp-partner-title">
      <div className="mpp-wrap mpp-partnered-grid">
        <PartnerSeal name={shortName(market)} since={stamp ? monthYear.format(stamp) : undefined} />
        <div className="mpp-partnered-copy">
          <h2 id="mpp-partner-title">CalgaryWatch Partner</h2>
          <p className="mpp-lead">{name} claimed this page and we checked the claim by hand. It’s a place that has to be earned.</p>
          <dl>
            <div><dt>Dates</dt><dd>{ctx.confirmed ? 'Confirmed by the organizer' : 'None coming up yet'}</dd></div>
            {stamp ? <div><dt>Partner since</dt><dd>{monthYear.format(stamp)}</dd></div> : null}
            <div><dt>Last checked</dt><dd>{longDay.format(new Date(market.verifiedAt || market.updatedAt))}</dd></div>
            {official ? <div><dt>Source</dt><dd><a href={official.url} target="_blank" rel="noopener noreferrer">{official.name} <ExternalLink size={14} aria-hidden="true" /></a></dd></div> : null}
          </dl>
          <Link className="mpp-quiet" to={claimPath}>Part of the team? Manage or request access</Link>
        </div>
      </div>
    </section>
  );
}

const PERKS: { id: ClaimStep; title: string; text: string }[] = [
  { id: 'dates', title: 'Your dates, right', text: 'Keep dates, hours and links up to date, so shoppers don’t show up on the wrong day.' },
  { id: 'badge', title: 'Partner mark', text: 'A confirmed badge beside your market’s name, and the CalgaryWatch Partner treatment on this page.' },
  { id: 'apply', title: 'Vendor applications', text: 'Makers can apply from this page, and you review their applications in one place.' },
];

/** Unclaimed markets: an invitation, never a warning. */
function ClaimInvite({ ctx }: { ctx: MarketCtx }) {
  const { market, claimPath, sisters, org, official } = ctx;
  const [step, setStep] = useState<ClaimStep>('dates');
  return (
    <section className="mpp-claim mpp-wrap" data-reveal aria-labelledby="mpp-claim-title">
      <div className="mpp-claim-card">
        <div className="mpp-claim-art"><ClaimStall marketName={shortName(market)} step={step} /></div>
        <div className="mpp-claim-copy">
          <h2 id="mpp-claim-title">Run this market? <span>Claim it free.</span></h2>
          <div className="mpp-perks" role="group" aria-label="What claiming gives you">
            {PERKS.map(p => <button key={p.id} type="button" aria-pressed={step === p.id} onClick={() => setStep(p.id)}>{p.title}</button>)}
          </div>
          <p className="mpp-perk-text" aria-live="polite">{PERKS.find(p => p.id === step)!.text}</p>
          <Link className="mpp-btn is-sun" to={claimPath}>Claim this market <ArrowRight size={18} aria-hidden="true" /></Link>
          <p className="mpp-fine">
            We check every claim by hand.{org && sisters.length ? ` One claim covers ${org.title}’s listings.` : ''}
            {official ? <> For now, these details come from <a href={official.url} target="_blank" rel="noopener noreferrer">{official.name}</a>, last checked {longDay.format(new Date(market.verifiedAt || market.updatedAt))}.</> : null}
          </p>
        </div>
      </div>
    </section>
  );
}

/** Makers: apply here, get a free vendor account, find the next one. */
function SellHere({ ctx }: { ctx: MarketCtx }) {
  const { market, next, vendorApply, verified, organizerSite } = ctx;
  const [category, setCategory] = useState<VendorCategory>('Baked goods');
  const name = shortName(market);
  const organizer = organizerName(ctx) || 'The organizer';
  const day = next ? new Date(next.start) : null;
  return (
    <section className="mpp-sell" data-reveal aria-labelledby="mpp-sell-title">
      <div className="mpp-wrap mpp-sell-grid">
        <div className="mpp-sell-head">
          <h2 id="mpp-sell-title">You make it.<br /><span>Sell it here.</span></h2>
          <p>Apply once and you also get a free CalgaryWatch vendor account. Your details are saved, and you can find other market days that fit what you sell and when you’re free.</p>
        </div>
        <div className="mpp-sell-art">
          <MakerTable category={category} sign={day ? { title: name, day: weekdayShort.format(day), date: monthDay.format(day) } : null} />
          <div className="mpp-cats" role="group" aria-label="What do you sell? Try it on the table">
            {VENDOR_CATEGORIES.filter(c => c !== 'Other').map(c => <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>)}
          </div>
        </div>
        <div className="mpp-sell-go">
          <Link className="mpp-btn is-ink" to={vendorApply}>Apply to sell at {name} <ArrowRight size={18} aria-hidden="true" /></Link>
          <Link className="mpp-btn" to="/vendor">See the vendor desk <ArrowUpRight size={18} aria-hidden="true" /></Link>
          <p>
            {verified
              ? `${organizer} decides who gets a table and replies by email.`
              : <>{organizer} decides who gets a table. They haven’t claimed this page yet, so a reply through CalgaryWatch may take longer{organizerSite ? <>. You can also <a href={organizerSite} target="_blank" rel="noopener noreferrer">check their site</a></> : ''}.</>}
          </p>
        </div>
      </div>
    </section>
  );
}

/** The existing organizer tools, shown only to an admin or someone with an approved claim on this listing. */
function OwnerTools({ ctx }: { ctx: MarketCtx }) {
  const { market, all, vendorApply } = ctx;
  const { user, isAdmin } = useAuth();
  const claims = useMyClaims(user?.uid);
  const ids = [market.id, market.organizerEntityId].filter(Boolean);
  const owns = isAdmin || !!claims?.some(c => c.status === 'approved' && (ids.includes(c.entityId) || ids.includes(c.approvedOrganizationId)));
  if (!owns) return null;
  return (
    <div className="mk mpp-desk mpp-wrap">
      <OrganizerDesk listing={market} all={all} name={shortName(market)} organizer={organizerName(ctx) || 'the organizer'} vendorApply={vendorApply} />
    </div>
  );
}

/** Who runs it, partner status, selling here, and the owner's tools. */
export function MarketPartner({ ctx }: { ctx: MarketCtx }) {
  return (
    <div className="mp-partner" key={ctx.market.id}>
      <WhoRunsIt ctx={ctx} />
      {ctx.verified ? <PartnerCard ctx={ctx} /> : <ClaimInvite ctx={ctx} />}
      <SellHere ctx={ctx} />
      <OwnerTools ctx={ctx} />
    </div>
  );
}
