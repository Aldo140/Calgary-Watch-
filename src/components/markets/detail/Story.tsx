import { useRef, useState, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Wallet, X } from 'lucide-react';
import type { MarketCtx } from './useMarketDetail';
import type { EntityImage, Market } from '../../../types/discovery';
import { entityPath } from '../../../lib/discovery';
import { shortName } from '../../../lib/marketDays';
import { listingImageSrc } from '../../../lib/organizations';
import { MarketLineup } from '../../entity/MarketLineup';
import { AmenityArt, amenityKind, PhotoFrame, QuoteMarks, type AmenityKind } from './assets/story-art';
import '../../../styles/market-page/story.css';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Split on sentence ends only, so "9 a.m. to" and "St. John's" mostly stay whole. */
const sentences = (text: string) => text.trim().split(/(?<=[.!?])\s+(?=[A-Z“"])/);
const DATEY = /^(Jan|Feb|Mar|Apr|May|June?|July?|Aug|Sep|Oct|Nov|Dec|Mon|Tue|Wed|Thu|Fri|Sat|Sun)/;

/** A strong first line, then the rest in readable paragraphs. */
function writeUp(market: Market) {
  const text = (market.description || market.summary || '').trim();
  const paras = text.split(/\n+/).map(p => p.trim()).filter(Boolean);
  const first = sentences(paras[0] ?? '')[0] ?? '';
  // A write-up that opens on a run of dates makes a poor headline: lead with the summary instead.
  if (DATEY.test(first) && market.summary && market.summary !== text) return { lead: sentences(market.summary)[0], body: paras };
  const remainder = (paras[0] ?? '').slice(first.length).trim();
  return { lead: first, body: [remainder, ...paras.slice(1)].filter(Boolean) };
}

/** Things worth a tile that the write-up or tags name outright, beyond the amenity list. */
const ALSO: [RegExp, string][] = [
  [/\bantiques\b/i, 'Antiques'], [/\bvintage\b/i, 'Vintage'], [/\bcrafts\b|\bhandmade\b/i, 'Crafts'],
  [/\bartwork\b|\blocal art\b/i, 'Art'], [/\blive music\b/i, 'Live music'], [/\bfood trucks\b/i, 'Food trucks'], [/\bcarousel\b/i, 'Carousel'], [/\bindigenous (artists|creators)\b/i, 'Indigenous creators'],
];

function finds(market: Market) {
  const words = [market.summary, market.description, ...market.tags].join(' ');
  const indoor = market.tags.includes('indoor') ? ['Indoor'] : [];
  const out: { label: string; kind: AmenityKind }[] = [];
  const seen = new Set<AmenityKind>();
  const add = (label: string, extra: boolean) => {
    const kind = amenityKind(label);
    // Listed amenities all show; additions only when they bring something new.
    if (extra && seen.has(kind)) return;
    if (out.some(o => o.label.toLowerCase() === label.toLowerCase())) return;
    seen.add(kind);
    out.push({ label: cap(label), kind });
  };
  market.amenities.forEach(a => add(a, false));
  [...ALSO.filter(([re]) => re.test(words)).map(([, label]) => label), ...indoor].forEach(label => add(label, true));
  return out;
}

/** Replay a tile's little animation on tap; pointer devices also get it on hover. */
const replay = (e: PointerEvent<HTMLLIElement>) => {
  const el = e.currentTarget;
  el.classList.remove('is-tapped');
  void el.offsetWidth;
  el.classList.add('is-tapped');
};

/** What it's like, and why go. */
export function MarketStory({ ctx }: { ctx: MarketCtx }) {
  const { market, take, photo, art, organizerSite, org } = ctx;
  /** Long names are already up in the hero; the heading stays short for them. */
  const named = market.title.length <= 28;
  const { lead, body } = writeUp(market);
  const [open, setOpen] = useState(false);
  const long = body.join(' ').length > 420;
  const tiles = finds(market);
  const pictures = [market.image, ...(market.images ?? []), photo, art]
    .filter((i): i is EntityImage & { credit: string } => !!i?.src && !!i.credit)
    .filter((i, n, list) => list.findIndex(x => x.src === i.src) === n);
  const [shown, setShown] = useState<(EntityImage & { credit: string }) | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const enlarge = (picture: EntityImage & { credit: string }) => { setShown(picture); dialog.current?.showModal(); };
  const side = !!take || pictures.length > 0;
  const who = org?.title ?? market.organizer;

  return (
    <section className="mp-story" aria-labelledby="ms-title">
      <div className="ms-wrap">
        <div className={`ms-top${side ? ' has-side' : ''}`}>
          <div className={`ms-about${body.length ? '' : ' is-short'}`} data-reveal>
            <h2 id="ms-title">{named ? <>Why go to <mark>{shortName(market)}?</mark></> : <>Why <mark>go?</mark></>}</h2>
            {lead ? <p className={`ms-lead${lead.length > 110 ? ' is-long' : ''}`}>{lead}</p> : null}
            {body.length || organizerSite ? (
              <div className="ms-body">
                {body.length ? (
                  <div id="ms-more" className={long && !open ? 'ms-text is-clipped' : 'ms-text'}>
                    {body.map((p, i) => <p key={i}>{p}</p>)}
                  </div>
                ) : null}
                {long ? <button type="button" className="ms-more" aria-expanded={open} aria-controls="ms-more" onClick={() => setOpen(v => !v)}>{open ? 'Show less' : 'Read the whole story'}</button> : null}
                {organizerSite ? <a className="ms-site" href={organizerSite} target="_blank" rel="noopener noreferrer">{who ? `Visit ${who}` : 'Visit the organizer’s site'} <ArrowUpRight size={16} aria-hidden="true" /></a> : null}
              </div>
            ) : null}
          </div>

          {side ? (
            <div className="ms-side">
              {pictures.length ? (
                <div className="ms-pictures" data-reveal>
                  <h3>From the organizer</h3>
                  <div className={pictures.length > 1 ? 'ms-gallery' : undefined}>
                    {pictures.map(p => <PhotoFrame key={p.src} src={listingImageSrc(p)} alt={p.alt || `Picture of ${market.title}`} credit={p.credit} onOpen={() => enlarge(p)} />)}
                  </div>
                </div>
              ) : null}
              {take ? (
                <figure className="ms-take" data-reveal>
                  <QuoteMarks />
                  <h3>Our take</h3>
                  <blockquote><p>{take.stop.note}</p></blockquote>
                  {take.stop.tip ? <p className="ms-tip"><Wallet size={20} aria-hidden="true" /><span><strong>Tip</strong> {take.stop.tip}</span></p> : null}
                  <figcaption><Link to={entityPath(take.guide)}>From our guide: {take.guide.title} <ArrowRight size={16} aria-hidden="true" /></Link></figcaption>
                </figure>
              ) : null}
            </div>
          ) : null}
        </div>

        {tiles.length ? (
          <div className="ms-finds" data-reveal>
            <h3>What you’ll find</h3>
            <ul className={`ms-tiles n${Math.min(tiles.length, 9)}${tiles.length % 2 ? ' is-odd' : ''}`}>
              {tiles.map((t, i) => (
                <li key={t.label} className={`t${i % 4}`} style={{ ['--i' as string]: i }} onPointerDown={replay}>
                  <AmenityArt kind={t.kind} />
                  <span>{t.label}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="ms-lineup"><MarketLineup marketId={market.id} sell={false} /></div>
      </div>

      <dialog ref={dialog} className="ms-dialog" aria-label="Enlarged picture" onClose={() => setShown(null)} onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
        {shown ? (
          <figure>
            <img src={listingImageSrc(shown)} alt={shown.alt || `Picture of ${market.title}`} />
            <figcaption>{shown.credit}</figcaption>
          </figure>
        ) : null}
        <button type="button" onClick={() => dialog.current?.close()} aria-label="Close picture"><X size={22} aria-hidden="true" /></button>
      </dialog>
    </section>
  );
}
