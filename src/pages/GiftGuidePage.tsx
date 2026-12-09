import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Gift, Mail, MapPin, Tag } from 'lucide-react';
import { SiteLayout } from '../components/site/SiteLayout';
import { GIFT_KINDS, type GiftKind, type GiftPick } from '../content/giftGuide';
import { giftGuideState, livePicks } from '../lib/giftGuide';
import '../styles/giftGuide.css';

const CONTACT = 'aldo@calgarywatch.ca';
type Filter = GiftKind | 'All';

/** A wrapped box with a tag, ribbon drawn in the site's yellow. */
function GiftBox() {
  return (
    <svg className="gg-art" viewBox="0 0 320 300" role="img" aria-label="A wrapped gift box with a tag that says made in Calgary">
      <rect width="320" height="300" rx="28" className="gg-art-bg" />
      {[[40, 40], [270, 60], [60, 250], [250, 240], [160, 30], [292, 160]].map(([x, y], i) => (
        <path key={i} className="gg-flake" style={{ animationDelay: `${i * .5}s` }} d={`M${x},${y - 7}V${y + 7}M${x - 7},${y}H${x + 7}M${x - 5},${y - 5}L${x + 5},${y + 5}M${x + 5},${y - 5}L${x - 5},${y + 5}`} />
      ))}
      <g className="gg-box">
        <rect x="78" y="128" width="164" height="124" rx="6" className="gg-box-body" />
        <rect x="66" y="100" width="188" height="38" rx="6" className="gg-box-lid" />
        <rect x="148" y="100" width="24" height="152" className="gg-ribbon" />
        <path className="gg-bow" d="M160,100C130,60 96,72 112,96C120,106 146,102 160,100ZM160,100C190,60 224,72 208,96C200,106 174,102 160,100Z" />
        <circle cx="160" cy="100" r="9" className="gg-ribbon" />
      </g>
      <g className="gg-tag" transform="translate(212 150) rotate(12)">
        <path d="M0,10L14,0H84V52H14L0,42Z" className="gg-tag-face" />
        <circle cx="12" cy="26" r="4" className="gg-art-bg" />
        <text x="24" y="24">MADE IN</text>
        <text x="24" y="40">CALGARY</text>
      </g>
    </svg>
  );
}

function PickCard({ pick }: { pick: GiftPick }) {
  return (
    <li className={`gg-pick${pick.editorsPick ? ' gg-pick-ed' : ''}`} id={pick.id}>
      {pick.image ? <img src={pick.image.src} alt={pick.image.alt} loading="lazy" width={450} height={450} /> : <div className="gg-noimg" aria-hidden="true"><Gift size={42} /></div>}
      <div className="gg-pick-body">
        <p className="gg-pick-top">
          <span className="gg-kind">{pick.kind}</span>
          {pick.editorsPick ? <span className="gg-ed">Editor’s Pick · partner</span> : null}
        </p>
        <h3>{pick.gift}</h3>
        <p className="gg-shop">{pick.shop}</p>
        {pick.price ? <p className="gg-price">{pick.price}</p> : null}
        <p className="gg-line">{pick.line}</p>
        {pick.also?.length ? <ul className="gg-also">{pick.also.map(a => <li key={a}>{a}</li>)}</ul> : null}
        {pick.code ? <p className="gg-code"><Tag size={15} aria-hidden="true" /> Code <b>{pick.code.code}</b> · {pick.code.detail}</p> : null}
        <p className="gg-where"><MapPin size={14} aria-hidden="true" /> {pick.where}</p>
        <a className="gg-go" href={pick.url} target="_blank" rel="noopener noreferrer">Get it from {pick.shop} <ArrowUpRight size={15} aria-hidden="true" /></a>
      </div>
    </li>
  );
}

/**
 * /gift-guide: the Last-Minute Gift Guide. One gift per local business,
 * picked and priced by the business; Editor's Picks are partner placements and labelled.
 */
export default function GiftGuidePage() {
  const [params] = useSearchParams();
  const preview = params.get('preview') === '1';
  const state = giftGuideState(new Date());
  const picks = useMemo(() => livePicks(), []);
  const [filter, setFilter] = useState<Filter>('All');
  const shown = filter === 'All' ? picks : picks.filter(p => p.kind === filter);
  const open = state !== 'upcoming' || preview;

  return (
    <SiteLayout>
      <div className="gg">
        <section className="gg-hero" aria-labelledby="gg-title">
          <div className="cw-wrap gg-hero-grid">
            <div>
              <p className="gg-kicker">{state === 'over' ? 'Gift guide · Christmas 2026 (over)' : 'Last-Minute Gift Guide · December 2026'}</p>
              <h1 id="gg-title">Gifts from <mark>Calgary</mark> shops.</h1>
              <p className="gg-lead">One gift from each local business, picked and priced by the people who make or sell it. Nothing chain or big-box. Being in the guide is free; Editor’s Picks are partner placements and say so.</p>
              {state === 'upcoming' ? <p className="gg-soon">{preview ? 'Preview: this guide goes live Saturday, December 12.' : 'The guide goes live Saturday, December 12. Check back then.'}</p> : null}
              {state === 'over' ? <p className="gg-soon">Christmas has come and gone. The shops are still here all year.</p> : null}
            </div>
            <GiftBox />
          </div>
        </section>

        {open ? (
          <section className="cw-wrap gg-sec" aria-labelledby="gg-picks-title">
            <div className="gg-head">
              <h2 id="gg-picks-title">{picks.length} gifts, <mark>all local.</mark></h2>
              <p>Prices are what each business told us; check with them before you go.</p>
            </div>
            <div className="gg-filters" role="group" aria-label="Filter gifts">
              {(['All', ...GIFT_KINDS] as Filter[]).filter(f => f === 'All' || picks.some(p => p.kind === f)).map(f => (
                <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>
              ))}
            </div>
            <ul className="gg-picks">{shown.map(p => <PickCard key={p.id} pick={p} />)}</ul>
          </section>
        ) : null}

        <section className="cw-wrap gg-sec">
          <div className="gg-biz">
            <div>
              <p className="gg-biz-kicker">Run a Calgary shop?</p>
              <h2>Add your gift to the guide, free.</h2>
              <p>Send us one gift you’d recommend, its price and a photo. A $49 Editor’s Pick puts it at the top with a bigger photo through Christmas Eve, plus an Instagram graphic, always labelled as paid.</p>
            </div>
            <div className="gg-biz-actions">
              <a href={`mailto:${CONTACT}?subject=${encodeURIComponent('Gift guide')}`}><Mail size={17} aria-hidden="true" /> Send your gift</a>
              <Link to="/partners">How we work with businesses <ArrowUpRight size={15} aria-hidden="true" /></Link>
            </div>
          </div>
        </section>

        <section className="cw-wrap gg-sec gg-how">
          <p><strong>How this works.</strong> Each business chose its own gift and price. We didn’t try every gift, so we don’t review them; we just tell you where to find them. Looking for something to do instead? <Link to="/date-night">Date night ideas</Link> or <Link to="/getaways">getaways from Calgary</Link>.</p>
        </section>
      </div>
    </SiteLayout>
  );
}
