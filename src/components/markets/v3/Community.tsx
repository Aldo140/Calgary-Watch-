import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, BadgeCheck, Store } from 'lucide-react';
import type { Market, MarketOccurrence } from '../../../types/discovery';
import type { MarketsCtx } from './useMarkets';
import { entityPath } from '../../../lib/discovery';
import { organizationClaimPath } from '../../../lib/claimOrganization';
import { isOwnerVerified } from '../../../lib/verified';
import { nextSend } from '../../../lib/memberHome';
import { VENDOR_CATEGORIES, type VendorCategory } from '../../../lib/markets';
import { dayNum, monthDay, monthShort, quadrantOf, shortName, upcoming, weekdayShort } from '../../../lib/marketDays';
import { MarketsOwnerDesk } from '../MarketsOwnerDesk';
import { EmailPhone, MakerTable, OrganizerStall, type EmailRow } from './assets/community-art';
import '../../../styles/markets.css';
import '../../../styles/markets-v3/community.css';

const DAY_MS = 86_400_000;
const QUADRANTS = ['NW', 'NE', 'SW', 'SE'] as const;
type Quadrant = typeof QUADRANTS[number];
/** Rows that fit the email preview, and vendor rows shown before "See all". */
const PREVIEW_ROWS = 3;
const CALLS_SHOWN = 4;

/** The next Thursday email, drawn from real dates; tapping a quadrant puts those markets first. */
function ThursdayEmail({ ctx }: { ctx: MarketsCtx }) {
  const { everyMarket, occurrences, now } = ctx;
  const [quad, setQuad] = useState<Quadrant | ''>('');
  const send = useMemo(() => new Date(nextSend(now.getTime(), 4, 8)), [now]);

  const { picks, inWindow } = useMemo(() => {
    const from = (after: number) => everyMarket
      .map(m => ({ m, o: upcoming(m, occurrences, now).find(o => !o.cancelled && Date.parse(o.end) > after) }))
      .filter((x): x is { m: Market; o: MarketOccurrence } => !!x.o)
      .sort((a, b) => Date.parse(a.o.start) - Date.parse(b.o.start));
    // The real email looks from Thursday to the Sunday after next.
    const soon = from(send.getTime()).filter(x => Date.parse(x.o.start) < send.getTime() + 11 * DAY_MS);
    return soon.length ? { picks: soon, inWindow: true } : { picks: from(now.getTime()), inWindow: false };
  }, [everyMarket, occurrences, now, send]);

  const rows: EmailRow[] = [...picks]
    .sort((a, b) => Number(quadrantOf(b.m) === quad) - Number(quadrantOf(a.m) === quad))
    .slice(0, PREVIEW_ROWS)
    .map(({ m, o }) => {
      const at = new Date(o.start);
      const q = quadrantOf(m);
      return { id: m.id, day: weekdayShort.format(at), date: dayNum.format(at), title: shortName(m), place: [m.neighbourhood, q].filter(Boolean).join(' '), near: !!quad && q === quad };
    });
  const noneNear = !!quad && rows.length > 0 && !rows.some(r => r.near);

  return (
    <section className="mk3c-mail" data-reveal aria-labelledby="mk3c-mail-title">
      <div className="mk3c-wrap mk3c-mail-grid">
        <div className="mk3c-mail-head">
          <h2 id="mk3c-mail-title">Get a Thursday email with this weekend’s markets <span>near home.</span></h2>
          <p>Free, on Thursdays at 8 a.m. Pick Markets as an interest, add your neighbourhood, and the closest ones count for more.</p>
        </div>
        <div className="mk3c-quads" role="group" aria-label="Preview the email for a part of the city">
          <span>Where’s home? Try it:</span>
          <div>
            {QUADRANTS.map(q => (
              <button key={q} type="button" className="mk3c-chip" aria-pressed={quad === q} onClick={() => setQuad(v => (v === q ? '' : q))}>{q}</button>
            ))}
          </div>
          <p aria-live="polite">{noneNear ? `No ${quad} market dates listed for this email yet.` : quad ? `${quad} markets moved to the top.` : ''}</p>
        </div>
        <div className="mk3c-mail-art">
          <EmailPhone
            sendLabel={`${weekdayShort.format(send)}, ${monthDay.format(send)}`}
            heading={quad ? `What’s on near ${quad} Calgary` : 'What’s on near home'}
            rows={rows}
          />
          <p className="mk3c-note">{!rows.length ? 'A preview. Market days appear once organizers publish them.' : inWindow ? 'A preview using real market dates. Your picks depend on your interests and area.' : 'A preview using the next listed market dates. Your picks depend on your interests and area.'}</p>
        </div>
        <div className="mk3c-mail-cta">
          <Link className="mk3c-btn is-sun" to="/plans?email=thursday">Get the Thursday email <ArrowRight size={18} aria-hidden="true" /></Link>
          <p>One-click unsubscribe, any time.</p>
        </div>
      </div>
    </section>
  );
}

/** For local makers: one application starts a free vendor account, and each market keeps its own Apply. */
function Vendors({ ctx }: { ctx: MarketsCtx }) {
  const { everyMarket, occurrences, now } = ctx;
  const [category, setCategory] = useState<VendorCategory>('Crafts and makers');
  const [picked, setPicked] = useState('');
  const [all, setAll] = useState(false);
  const calls = useMemo(() => everyMarket
    .map(m => ({ m, dates: upcoming(m, occurrences, now).filter(o => !o.cancelled) }))
    .filter(x => x.dates.length)
    .sort((a, b) => Date.parse(a.dates[0].start) - Date.parse(b.dates[0].start)), [everyMarket, occurrences, now]);
  const active = calls.find(c => c.m.id === picked) ?? calls[0];
  const first = active ? new Date(active.dates[0].start) : null;

  return (
    <section className="mk3c-vendor" data-reveal aria-labelledby="mk3c-vendor-title">
      <div className="mk3c-wrap">
        <div className="mk3c-vendor-hero">
          <div className="mk3c-vendor-head">
            <h2 id="mk3c-vendor-title">You make it.<br /><span>Get a table.</span></h2>
            <p>Apply to a Calgary market and you also get a free CalgaryWatch vendor account. Find market days that suit what you sell and when you’re free, then apply to more with your saved details.</p>
          </div>
          <div className="mk3c-vendor-art">
            <MakerTable category={category} sign={active && first ? { title: shortName(active.m), day: weekdayShort.format(first), date: monthDay.format(first) } : null} />
            <div className="mk3c-cats" role="group" aria-label="What do you sell? Try it on the table">
              {VENDOR_CATEGORIES.filter(c => c !== 'Other').map(c => (
                <button key={c} type="button" className="mk3c-chip" aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>
              ))}
            </div>
          </div>
          <div className="mk3c-vendor-go">
            <ol className="mk3c-steps">
              <li><strong>Apply once</strong><span>Tell the organizer what you make.</span></li>
              <li><strong>Get your account</strong><span>Free, made when you send it.</span></li>
              <li><strong>Find your next one</strong><span>Browse dates and apply again.</span></li>
            </ol>
            <Link className="mk3c-btn is-ink" to="/vendor">Become a vendor <ArrowRight size={18} aria-hidden="true" /></Link>
          </div>
        </div>

        {calls.length ? (
          <div className="mk3c-calls">
            <h3>Upcoming market days you could apply for</h3>
            <p>Organizers decide who gets a table and reply by email.</p>
            <ul>
              {(all ? calls : calls.slice(0, CALLS_SHOWN)).map(({ m, dates }, i) => {
                const at = new Date(dates[0].start);
                const on = active?.m.id === m.id;
                return (
                  <li key={m.id} className={on ? 'is-on' : undefined} style={{ ['--i' as string]: Math.min(i, 8) }} onPointerEnter={e => { if (e.pointerType === 'mouse') setPicked(m.id); }} onFocus={() => setPicked(m.id)}>
                    <button type="button" className="mk3c-date" aria-pressed={on} aria-label={`Show ${m.title}, ${monthDay.format(at)}, on the table sign`} onClick={() => setPicked(m.id)}>
                      <small>{weekdayShort.format(at)}</small><b>{dayNum.format(at)}</b><small>{monthShort.format(at)}</small>
                    </button>
                    <div className="mk3c-call">
                      <Link to={entityPath(m)}>{shortName(m)}</Link>
                      <span>{[m.neighbourhood || 'Calgary', dates.length === 1 ? 'one date' : `${dates.length} dates`].join(', ')}</span>
                      {isOwnerVerified(m) ? <em><BadgeCheck size={14} aria-hidden="true" /> Organizer verified</em> : null}
                    </div>
                    <Link className="mk3c-apply" to={`/apply/${encodeURIComponent(m.id)}`} aria-label={`Apply to sell at ${m.title}`}>Apply <ArrowUpRight size={16} aria-hidden="true" /></Link>
                  </li>
                );
              })}
            </ul>
            {calls.length > CALLS_SHOWN ? <button type="button" className="mk3c-more" aria-expanded={all} onClick={() => setAll(v => !v)}>{all ? 'Show fewer' : `See all ${calls.length} markets`}</button> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** Organizers: claim the listing or add a missing market. Kept small on purpose. */
function Organizers({ ctx }: { ctx: MarketsCtx }) {
  const { everyMarket, all } = ctx;
  const sorted = useMemo(() => [...everyMarket].sort((a, b) => a.title.localeCompare(b.title)), [everyMarket]);
  const [id, setId] = useState('');
  const market = sorted.find(m => m.id === id);
  const verified = !!market && isOwnerVerified(market);

  return (
    <section className="mk3c-org" data-reveal aria-labelledby="mk3c-org-title">
      <div className="mk3c-wrap">
        <div className="mk3c-org-card">
          <div className="mk3c-org-art"><OrganizerStall marketName={market ? shortName(market) : null} state={!market ? 'idle' : verified ? 'verified' : 'unclaimed'} /></div>
          <div className="mk3c-org-body">
            <h2 id="mk3c-org-title">Run a market?</h2>
            <p>Claim your listing for free so shoppers know the dates come from you.</p>
            <label htmlFor="mk3c-org-pick">Which market is yours?</label>
            <select id="mk3c-org-pick" value={id} onChange={e => setId(e.target.value)}>
              <option value="">Pick your market</option>
              {sorted.map(m => <option key={m.id} value={m.id}>{m.title}{isOwnerVerified(m) ? ' (verified)' : ''}</option>)}
            </select>
            {market ? (
              verified
                ? <Link className="mk3c-btn is-ink" to={`/organizer/${encodeURIComponent(market.id)}`}><Store size={17} aria-hidden="true" /> Open Market HQ</Link>
                : <Link className="mk3c-btn is-ink" to={organizationClaimPath(market, all)}><BadgeCheck size={17} aria-hidden="true" /> Claim this market</Link>
            ) : null}
            <p className="mk3c-org-links"><Link to="/submit?type=market">Add a missing market</Link><Link to="/for-markets">For organizers</Link></p>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Closes /markets, ordered by value to Calgarians: the weekly email, makers, organizers, then the admin desk. */
export function MarketsCommunity({ ctx }: { ctx: MarketsCtx }) {
  return (
    <div className="mk3-community">
      <ThursdayEmail ctx={ctx} />
      <Vendors ctx={ctx} />
      <Organizers ctx={ctx} />
      {/* Admin only; renders nothing for everyone else. Uses the existing .mk-owner styles. */}
      <div className="mk mk3c-owner"><MarketsOwnerDesk markets={ctx.everyMarket} all={ctx.all} occurrences={ctx.occurrences} now={ctx.now} /></div>
    </div>
  );
}
