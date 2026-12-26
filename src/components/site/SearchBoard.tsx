import { Link } from 'react-router-dom';
import { HighwaySearchAnswer } from '../highways/HighwaySearchAnswer';
import type { HighwayAnswer } from '../../lib/highways';
import { ArrowRight, ArrowUpRight, CalendarDays, Car, Compass, Map as MapIcon, MapPin, ShieldAlert, Sparkles, Store, TrendingUp, Zap, Clock3, Heart, Mountain, BookOpen, Trophy, ShieldCheck, BadgeCheck, ExternalLink, ChevronLeft, ChevronRight, History } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { GlobalSearch, type Suggestion } from './GlobalSearch';
import { SearchAnswers, type BestAnswer } from './SearchAnswers';
import type { SearchIntent } from '../../lib/searchIntent';
import type { Business, CommunityOffer, DiscoveryEntity } from '../../types/discovery';
import type { SafetyHeadline } from '../../lib/safetyNews';
import { DISCOVERY_SECTIONS, entityPath } from '../../lib/discovery';
import { calgaryDateTimeFormat } from '../../lib/calgaryTz';
import { tryChips } from '../../lib/searchTrends';
import { PickBoard } from '../picks/PickBoard';
import type { Shelf } from '../../lib/cwPicks';
import { bestPath } from '../../lib/bestOf';
import '../../styles/brand-page.css';
import '../../styles/search-page.css';

/** One-tap searches for what people most often come looking for. */
const STARTERS: Array<{ label: string; note: string; to: string; icon: ReactNode; tone: string }> = [
  { label: 'Police and safety tonight', note: 'Community reports and police updates', to: '/search?q=police+tonight', icon: <ShieldAlert size={22} />, tone: 'navy' },
  { label: 'What happened yesterday', note: 'See reports from the previous day', to: '/search?q=yesterday', icon: <Clock3 size={22} />, tone: 'red' },
  { label: 'Crime reports this week', note: 'The last seven days, citywide', to: '/search?q=crime+this+week', icon: <MapPin size={22} />, tone: 'purple' },
  { label: 'Traffic and road closures', note: 'Collisions and closures today', to: '/search?q=traffic+today', icon: <Car size={22} />, tone: 'blue' },
  { label: 'Power outages', note: 'Where ENMAX says the power’s out', to: '/search?q=power+outage', icon: <Zap size={22} />, tone: 'yellow' },
  { label: 'Things to do this weekend', note: 'Events, day by day', to: '/events/this-weekend', icon: <Sparkles size={22} />, tone: 'green' },
];

const BROWSE: Array<{ to: string; label: string; note: string; icon: ReactNode }> = [
  { to: '/events', label: 'Events', note: 'What’s on, day by day', icon: <CalendarDays size={20} /> },
  { to: '/markets', label: 'Markets', note: 'Farmers’ and makers’', icon: <Store size={20} /> },
  { to: '/date-night', label: 'Date night', note: 'Our picks for two', icon: <Heart size={20} /> },
  { to: '/getaways', label: 'Getaways', note: 'Winter trips from Calgary', icon: <Mountain size={20} /> },
  { to: '/highways', label: 'Highways', note: 'Live road conditions out of Calgary', icon: <Car size={20} /> },
  { to: '/neighbourhoods', label: 'Neighbourhoods', note: 'Quadrant by quadrant', icon: <Compass size={20} /> },
  { to: '/guides', label: 'Guides', note: 'Self-guided days out', icon: <BookOpen size={20} /> },
  { to: '/local', label: 'Local', note: 'Places worth knowing', icon: <MapPin size={20} /> },
  { to: '/picks', label: 'Who to call', note: 'Plumbers to snow removal, checked', icon: <BadgeCheck size={20} /> },
  { to: '/best', label: 'Best of Calgary', note: 'Pho, pizza and trades, cited', icon: <Trophy size={20} /> },
  { to: '/safety', label: 'Safety news', note: 'Calgary crime headlines by topic', icon: <ShieldCheck size={20} /> },
];

const TRY = ['Beltline', '17 Ave SW', 'police yesterday', 'plumber', 'Kensington', 'free this weekend'];

const when = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', weekday: 'short', month: 'short', day: 'numeric' });
const KIND: Record<string, string> = { event: 'Event', market: 'Market', business: 'Local', guide: 'Guide', neighbourhood: 'Neighbourhood' };
const KIND_ICON: Record<string, ReactNode> = {
  event: <CalendarDays size={26} />, market: <Store size={26} />, business: <MapPin size={26} />, guide: <BookOpen size={26} />, neighbourhood: <Compass size={26} />,
};
/** Rows a group shows before "Show all", when every kind is on screen. */
const PER_GROUP = 6;

function detail(e: DiscoveryEntity) {
  const place = e.kind === 'event' || e.kind === 'market' || e.kind === 'business' ? e.neighbourhood || e.venue || e.address
    : e.kind === 'neighbourhood' ? `${e.quadrant} Calgary` : null;
  // A run that started weeks ago ("Visits with Santa", Nov 13 to Dec 24) reads as on now, not as a past date.
  const start = e.kind === 'event' && e.start ? Date.parse(e.start) : NaN;
  const end = e.kind === 'event' && e.end ? Date.parse(e.end) : NaN;
  const running = start < Date.now() && end > Date.now() && end - start > 36 * 3_600_000;
  const date = running ? `On now, until ${when.format(new Date(end))}` : Number.isFinite(start) ? when.format(new Date(start)) : null;
  return { place, date };
}

function imageOf(e: DiscoveryEntity) {
  return e.image ?? ('images' in e ? e.images?.[0] : undefined);
}

/** A run that repeats ("Frozen", eight shows) is one row, at its soonest date, with the rest counted. */
export function collapseRepeats(entities: DiscoveryEntity[]): Array<{ e: DiscoveryEntity; more: number }> {
  const out: Array<{ e: DiscoveryEntity; more: number }> = [];
  const at = new Map<string, number>();
  for (const e of entities) {
    const key = `${e.kind}:${e.title.trim().toLowerCase()}`;
    const i = at.get(key);
    if (i === undefined) { at.set(key, out.length); out.push({ e, more: 0 }); } else out[i].more++;
  }
  return out;
}

/**
 * /search: a branded front door that answers first. Before a search it shows
 * the questions people actually bring here and every section to browse; after
 * one it leads with the ready-made answer, then listings grouped by kind.
 */
export function SearchBoard({ q, intent, now, groups, resultCount, answers, partial = false, didYouMean, suggest, popular = [], nearby, best, bestLists = [], safety, pickShelf, directory = [], offers = [], highway }: {
  q: string; intent: SearchIntent; now: number; groups: Record<string, DiscoveryEntity[]>;
  resultCount: number; answers: number;
  partial?: boolean; didYouMean?: string; suggest?: (q: string) => Suggestion[];
  /** What Calgary searched for most lately (searchTrends.ts), most first. */
  popular?: Suggestion[];
  /** For a community search with no listings of its own: what's on nearby. */
  nearby?: { title: ReactNode; note?: string; items: DiscoveryEntity[] };
  /** Unclaimed listings that match: free white-pages rows, not curated picks. */
  directory?: DiscoveryEntity[];
  /** Community partner promos whose topics match this search (communityOffers.ts). */
  offers?: Array<{ partner: Business; offer: CommunityOffer }>;
  /** Listed places for a "best pho" search. */
  best?: BestAnswer;
  /** Service lists the search asks for ("plumber"): shown as the Pick and the A–Z list. */
  /** "plumber", "snow removal": the service's Pick desk, compact. */
  pickShelf?: Shelf | null;
  /** Best of Calgary lists the search asks for ("pho", "junk removal"). */
  bestLists?: Array<{ to: string; label: string; note: string; tag?: string }>;
  highway?: HighwayAnswer | null;
  /** Safety topic pages and recent headlines for "car theft", "police news Bowness". */
  safety?: { topics: Array<{ to: string; label: string; note: string }>; headlines: SafetyHeadline[] };
}) {
  const [tab, setTab] = useState<string>('all');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  // Places already ranked in the "best pho" card aren't listed twice.
  const picked = new Set(best?.picks.map(e => e.id));
  // A Best list already shown as the service's Pick desk isn't listed (or counted) twice.
  const shownBest = bestLists.filter(b => !pickShelf?.bestSlug || b.to !== bestPath({ slug: pickShelf.bestSlug }));
  const deskCount = pickShelf?.contenders.length ?? 0;
  // "day trips" → Getaways: a site section, not a Best of Calgary list.
  const onlySections = shownBest.length > 0 && shownBest.every(b => !b.to.startsWith('/best'));
  const onlyEnded = shownBest.length > 0 && shownBest.every(b => b.tag === 'Ended');
  const kinds = Object.keys(groups).filter(k => groups[k].some(e => !picked.has(e.id)));
  const collapsed = Object.fromEntries(kinds.map(k => [k, collapseRepeats(groups[k].filter(e => !picked.has(e.id)))]));
  const distinct = kinds.reduce((n, k) => n + collapsed[k].length, 0);
  // The best match gets the spotlight, unless it's only a partial match.
  const top = !partial && !intent.best && kinds.length ? collapsed[kinds[0]][0] : undefined;
  const shown = tab === 'all' ? kinds : kinds.filter(k => k === tab);
  const listings = <><b>{distinct}</b> {partial ? 'close ' : ''}{distinct === 1 ? 'listing' : 'listings'}</>;
  const answerTotal = answers + (highway ? 1 : 0) + (safety?.topics.length ?? 0) + (nearby?.items.length ? 1 : 0);
  const ready = <><b>{answerTotal}</b> {answerTotal === 1 ? 'answer' : 'answers'}</>;
  return (
    <div className={`bp sx${q ? ' sx-has-q' : ''}`} data-cw-q={q || undefined}>
      <section className="sx-hero" aria-labelledby="sx-title">
        {!q && <div className="sx-city" aria-hidden="true">
          <picture>

            <img
            src="/images/photo/calgary1.webp"
            width={910}
            height={607}
            alt=""
            fetchPriority="high"
            />
          </picture>
        </div>}
        <div className="cw-wrap sx-hero-inner">
          <div className="sx-hero-copy">

            <h1 id="sx-title">{q ? <>Results for <em>“{q}”</em></> : <>Find it <em>in Calgary.</em></>}</h1>
            {!q && <p className="sx-lead">Find a place, check what happened nearby, or make weekend plans.</p>}
            <div className="sx-search-panel">
            <div className="sx-box"><GlobalSearch initial={q} suggest={suggest} popular={popular} showSubmitText placeholder="Street, place, or event" /></div>
            {!q && <div className="sx-try">
              <span>Try</span>
              <ul aria-label="Example searches">{tryChips(popular, TRY).slice(0, 4).map(t => <li key={t.to}><Link to={t.to}>{t.label}</Link></li>)}</ul>
            </div>}
            </div>
          </div>
        </div>
      </section>

      <div className="cw-wrap sx-body">
        {q ? (
          <>
            <div className="sx-bar">
              <p className="sx-count" role="status">
                {resultCount
                  ? <>{deskCount ? <><b>{deskCount}</b> local {pickShelf!.service.label.toLowerCase()}{shownBest.length || answerTotal || distinct ? ', ' : null}</> : null}{shownBest.length ? <><b>{shownBest.length}</b> {onlyEnded ? (shownBest.length === 1 ? 'past event' : 'past events') : <>{onlySections ? 'site' : 'Best of Calgary'} {onlySections ? (shownBest.length === 1 ? 'section' : 'sections') : shownBest.length === 1 ? 'list' : 'lists'}</>}{answerTotal || distinct ? ', ' : null}</> : null}{answerTotal ? ready : null}{answerTotal > 0 && distinct > 0 ? ' and ' : null}{distinct ? listings : null}{directory.length ? <>{shownBest.length || answerTotal || distinct || deskCount ? ' and ' : null}<b>{directory.length}</b> in the white pages</> : null}{partial ? '. Nothing matched every word, so these match most of them.' : null}</>
                  : best && intent.best ? <>Nothing on CalgaryWatch for <b>“{intent.best.thing}”</b> yet. Here’s where to look.</>
                  : <>Nothing matched <b>“{q}”</b> yet. Try a neighbourhood, a street, or one of these.</>}
              </p>
              {kinds.length > 1 ? (
                <div className="sx-tabs" role="group" aria-label="Show results for">
                  <button type="button" aria-pressed={tab === 'all'} onClick={() => setTab('all')}>All <span>{distinct}</span></button>
                  {kinds.map(k => {
                    const section = DISCOVERY_SECTIONS.find(x => x.kind === k);
                    return <button type="button" key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{section?.label ?? KIND[k]} <span>{collapsed[k].length}</span></button>;
                  })}
                </div>
              ) : null}
            </div>
            {didYouMean ? <p className="sx-dym">Did you mean <Link to={`/search?q=${encodeURIComponent(didYouMean)}`}>{didYouMean}</Link>?</p> : null}
            <div key={tab} className="sx-results-enter">
            {highway && tab === 'all' ? <HighwaySearchAnswer answer={highway} /> : null}
            {tab === 'all' ? <SearchAnswers intent={intent} now={now} best={best} /> : null}
            {pickShelf && tab === 'all' ? (
              <section className="bp-section sx-group" aria-labelledby="sx-pick">
                <div className="bp-head"><h2 id="sx-pick">{pickShelf.service.label} <span>in Calgary</span></h2><Link className="bp-link" to="/picks">How Picks work <ArrowRight size={15} aria-hidden="true" /></Link></div>
                <PickBoard shelf={pickShelf} via="search" compact searchQ={q} unvetted={directory.length} />
              </section>
            ) : null}
            {shownBest.length && tab === 'all' ? (
              <section className="bp-section sx-group" aria-labelledby="sx-best">
                <div className="bp-head"><h2 id="sx-best">{onlyEnded ? <>Already <span>happened</span></> : onlySections ? <>Where <span>to look</span></> : <>Best of <span>Calgary</span></>}</h2>{onlySections ? null : <Link className="bp-link" to="/best">All lists <ArrowRight size={15} aria-hidden="true" /></Link>}</div>
                <ul className="sx-results">
                  {shownBest.map(b => (
                    <li key={b.to + b.label}>
                      <Link to={b.to} className="sx-result">
                        <span className="sx-thumb sx-thumb-best" aria-hidden="true">{b.tag === 'Ended' ? <History size={26} /> : <Trophy size={26} />}</span>
                        <span className="sx-result-copy"><span className="sx-kind sx-kind-best">{b.tag ?? (b.to.startsWith('/best') ? 'List' : 'Section')}</span><strong>{b.label}</strong><small>{b.note}</small></span>
                        <ArrowUpRight size={20} aria-hidden="true" className="sx-arrow" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {safety && (safety.topics.length || safety.headlines.length) && tab === 'all' ? (
              <section className="bp-section sx-group" aria-labelledby="sx-safety">
                <div className="bp-head"><h2 id="sx-safety">Calgary <span>safety news</span></h2><Link className="bp-link" to="/safety">All topics <ArrowRight size={15} aria-hidden="true" /></Link></div>
                {safety.topics.length ? (
                  <ul className="sx-results">
                    {safety.topics.map(t => (
                      <li key={t.to}>
                        <Link to={t.to} className="sx-result">
                          <span className="sx-thumb sx-thumb-best" aria-hidden="true"><ShieldCheck size={26} /></span>
                          <span className="sx-result-copy"><span className="sx-kind sx-kind-safety">Topic</span><strong>{t.label}</strong><small>{t.note}</small></span>
                          <ArrowUpRight size={20} aria-hidden="true" className="sx-arrow" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {safety.headlines.length ? (
                  <ul className="sx-news">
                    {safety.headlines.map(h => (
                      <li key={h.url}>
                        <a href={h.url} target="_blank" rel="noopener noreferrer">
                          <strong>{h.title}</strong>
                          <small>{h.source} · {when.format(new Date(h.publishedAt))}{h.community ? ` · ${h.community}` : ''}</small>
                          <ExternalLink size={16} aria-hidden="true" />
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ) : null}
            {top && tab === 'all' ? <TopHit e={top.e} more={top.more} /> : null}
            {offers.length && tab === 'all' ? <CommunityOffers offers={offers} /> : null}
            {shown.map(kind => {
              const section = DISCOVERY_SECTIONS.find(s => s.kind === kind);
              const rows = collapsed[kind].filter(r => !(tab === 'all' && r === top));
              if (!rows.length) return null;
              const limit = tab === 'all' && !open[kind] ? PER_GROUP : rows.length;
              return (
                <section className="bp-section sx-group" key={kind} aria-labelledby={`sx-${kind}`}>
                  <div className="bp-head">
                    <h2 id={`sx-${kind}`}>{section?.label} <small className="sx-n">{collapsed[kind].length}</small></h2>
                    {section ? <Link className="bp-link" to={section.path}>All {section.label.toLowerCase()} <ArrowRight size={15} aria-hidden="true" /></Link> : null}
                  </div>
                  <Rows rows={rows.slice(0, limit)} />
                  {rows.length > limit ? (
                    <button type="button" className="sx-more" onClick={() => setOpen(o => ({ ...o, [kind]: true }))}>
                      Show {rows.length - limit} more {(section?.label ?? '').toLowerCase()}
                    </button>
                  ) : null}
                </section>
              );
            })}
            {directory.length ? <WhitePagesRows rows={directory} /> : null}
            {nearby?.items.length ? (
              <section className="bp-section sx-group" aria-labelledby="sx-nearby">
                <div className="bp-head"><h2 id="sx-nearby">{nearby.title}</h2><p>{nearby.note ?? 'Nothing listed in this community yet, so here’s what’s closest.'}</p></div>
                <Rows rows={collapseRepeats(nearby.items)} />
              </section>
            ) : null}
            {!resultCount && !best ? <Starters title="Try one of these" /> : null}
            </div>
          </>
        ) : (
          <>
            <Starters title="Quick answers" />
            {popular.length ? <Popular items={popular} title="Popular searches" /> : null}
            <section className="bp-section" aria-labelledby="sx-browse">
              <div className="bp-head"><h2 id="sx-browse">Browse Calgary</h2></div>
              <ul className="sx-browse">
                {BROWSE.map(b => (
                  <li key={b.to}><Link to={b.to}><span className="sx-browse-icon" aria-hidden="true">{b.icon}</span><strong>{b.label}</strong><small>{b.note}</small><ArrowUpRight size={18} aria-hidden="true" className="sx-arrow" /></Link></li>
                ))}
              </ul>
            </section>
          </>
        )}

        <section className="sx-live">
          <div>
            <h2>See what’s happening now</h2>
            <p>Weather, traffic, outages and what neighbours are reporting live on one map, each pin with its source.</p>
          </div>
          <div className="bp-ctas"><Link className="sx-live-link" to="/map"><MapIcon size={18} aria-hidden="true" /> Open the live map</Link></div>
        </section>
      </div>
    </div>
  );
}

/** The picture, a date tile for an event without one, or the kind's icon. */
function Thumb({ e, big = false }: { e: DiscoveryEntity; big?: boolean }) {
  const [broken, setBroken] = useState(false);
  const img = broken ? undefined : imageOf(e);
  if (img) return <span className={`sx-thumb${big ? ' is-big' : ''}`}><img src={img.src} alt="" loading="lazy" onError={() => setBroken(true)} /></span>;
  if (e.kind === 'event' && e.start) {
    // A long run already under way shows today's date, so the tile never shows a day that's gone.
    const runningSince = Date.parse(e.start) < Date.now() && e.end && Date.parse(e.end) > Date.now();
    const parts = Object.fromEntries(when.formatToParts(runningSince ? new Date() : new Date(e.start)).map(p => [p.type, p.value]));
    return <span className={`sx-thumb sx-thumb-date${big ? ' is-big' : ''}`} aria-hidden="true"><small>{parts.weekday}</small><b>{parts.day}</b><small>{parts.month}</small></span>;
  }
  return <span className={`sx-thumb sx-thumb-${e.kind}${big ? ' is-big' : ''}`} aria-hidden="true">{KIND_ICON[e.kind]}</span>;
}

/** "From a local community partner": a promo shown only because the search is about its topic. Not an ad, not a ranking. */
function CommunityOffers({ offers }: { offers: Array<{ partner: Business; offer: CommunityOffer }> }) {
  return (
    <section className="sx-offers" aria-label="Community partner offers">
      <p className="sx-offers-eyebrow"><Heart size={14} aria-hidden="true" /> From a local community partner</p>
      <ul>
        {offers.map(({ partner, offer }) => (
          <li key={partner.id + offer.title} className="sx-offer" data-cw-entity={partner.id}>
            <span className="sx-offer-who">{partner.name}{partner.neighbourhood ? ` · ${partner.neighbourhood}` : ''}</span>
            <strong>{offer.title}</strong>
            <span className="sx-offer-detail">{offer.detail}</span>
            <span className="sx-offer-links">
              {offer.url ? <a href={offer.url} target="_blank" rel="noopener noreferrer">{offer.urlLabel || 'Details'} <ArrowUpRight size={15} aria-hidden="true" /></a> : null}
              <Link to={entityPath(partner)}>About {partner.name} <ArrowRight size={15} aria-hidden="true" /></Link>
            </span>
          </li>
        ))}
      </ul>
      <p className="sx-offers-note">Shown because of what you searched. Offers are set by the business; book and confirm details with them.</p>
    </section>
  );
}

function TopHit({ e, more }: { e: DiscoveryEntity; more: number }) {
  const { place, date } = detail(e);
  return (
    <section className="sx-top" aria-label="Best match" data-cw-entity={e.id}>
      <Link to={entityPath(e)} className="sx-top-card">
        <Thumb e={e} big />
        <span className="sx-top-copy">
          <span className="sx-top-eyebrow"><span className={`sx-kind sx-kind-${e.kind}`}>{KIND[e.kind]}</span> Best match</span>
          <strong>{e.title}</strong>
          {date || place ? <small>{[date, place].filter(Boolean).join(' · ')}{more ? ` · +${more} more ${more === 1 ? 'date' : 'dates'}` : ''}</small> : null}
          {e.summary ? <span className="sx-top-summary">{e.summary}</span> : null}
          <span className="sx-top-go">Open <ArrowRight size={18} aria-hidden="true" /></span>
        </span>
      </Link>
    </section>
  );
}

/**
 * Businesses we list for free that haven't claimed their listing: a phone-book
 * row (name, address, call, website) beside the competition, no profile page,
 * no ranking promise, and a way for the owner to claim it.
 */
function WhitePagesRows({ rows }: { rows: DiscoveryEntity[] }) {
  return (
    <section className="bp-section sx-group" aria-labelledby="sx-directory">
      <div className="bp-head">
        <h2 id="sx-directory">White pages <small className="sx-n">{rows.length}</small></h2>
        <p>Listed free and not yet claimed by the business, so check the details with them.</p>
      </div>
      <ul className="sx-results sx-directory">
        {rows.map(e => {
          const biz = e as DiscoveryEntity & { address?: string; phone?: string; website?: string };
          return (
            <li key={e.id} data-cw-entity={e.id}>
              <div className="sx-result sx-result-plain">
                <span className="sx-result-copy">
                  <span className="sx-kind">Unclaimed</span>
                  <strong>{e.title}</strong>
                  {biz.address ? <small>{biz.address.replace(/, Calgary, AB$/, '')}</small> : null}
                  <small className="sx-dir-links">
                    {biz.phone ? <a href={`tel:${biz.phone.replace(/[^+\d]/g, '')}`}>Call {biz.phone.replace(/^\+1 /, '')}</a> : null}
                    {biz.website ? <a href={biz.website} target="_blank" rel="noopener noreferrer">Website</a> : null}
                    <Link to={`/claim/${encodeURIComponent(e.id)}`}>Your business? Claim it free</Link>
                  </small>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Rows({ rows }: { rows: Array<{ e: DiscoveryEntity; more: number }> }) {
  return (
    <ul className="sx-results">
      {rows.map(({ e, more }) => {
        const { place, date } = detail(e);
        return (
          <li key={e.id} data-cw-entity={e.id}>
            <Link to={entityPath(e)} className="sx-result">
              <Thumb e={e} />
              <span className="sx-result-copy">
                <span className={`sx-kind sx-kind-${e.kind}`}>{KIND[e.kind]}</span>
                <strong>{e.title}</strong>
                {date || place ? <small>{[date, place].filter(Boolean).join(' · ')}</small> : null}
                {more ? <small className="sx-more-dates">+{more} more {more === 1 ? 'date' : 'dates'}</small> : null}
              </span>
              <ArrowUpRight size={20} aria-hidden="true" className="sx-arrow" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Popular right now: where recent searches landed, named by the site. */
function Popular({ items, title }: { items: Suggestion[]; title: ReactNode }) {
  return (
    <section className="bp-section" aria-labelledby="sx-popular">
      <div className="bp-head"><h2 id="sx-popular">{title}</h2></div>
      <ul className="sx-browse sx-popular">
        {items.map(p => (
          <li key={p.to}><Link to={p.to}><span className="sx-browse-icon" aria-hidden="true"><TrendingUp size={19} /></span><strong>{p.label}</strong><small>{p.note}</small><ArrowUpRight size={18} aria-hidden="true" className="sx-arrow" /></Link></li>
        ))}
      </ul>
    </section>
  );
}

function Starters({ title }: { title: ReactNode }) {
  const rail = useRef<HTMLUListElement>(null);
  const [position, setPosition] = useState({ start: true, end: false });
  const move = (direction: number) => {
    const list = rail.current;
    if (!list) return;
    const behaviour = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    const card = list.firstElementChild?.getBoundingClientRect().width ?? list.clientWidth;
    list.scrollBy({ left: direction * (card + parseFloat(getComputedStyle(list).columnGap)), behavior: behaviour });
  };
  return (
    <section className="bp-section sx-quick" aria-labelledby="sx-starters">
      <div className="bp-head">
        <h2 id="sx-starters">{title}</h2>
        <div className="sx-rail-controls">
          <button type="button" onClick={() => move(-1)} disabled={position.start} aria-label="Previous quick answer"><ChevronLeft size={19} /></button>
          <button type="button" onClick={() => move(1)} disabled={position.end} aria-label="Next quick answer"><ChevronRight size={19} /></button>
        </div>
      </div>
      <ul className="sx-starters" ref={rail} onScroll={event => {
        const { scrollLeft, clientWidth, scrollWidth } = event.currentTarget;
        const start = scrollLeft <= 1, end = scrollLeft + clientWidth >= scrollWidth - 1;
        setPosition(previous => previous.start === start && previous.end === end ? previous : { start, end });
      }}>
        {STARTERS.map(s => (
          <li key={s.to}>
            <Link to={s.to} className={`sx-starter bp-tone-${s.tone}`}>
              <span className="sx-starter-icon" aria-hidden="true">{s.icon}</span>
              <strong>{s.label}</strong>
              <small>{s.note}</small>
              <ArrowRight size={20} aria-hidden="true" className="sx-arrow" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
