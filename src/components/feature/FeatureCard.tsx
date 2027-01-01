import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { Feature } from '../../content/features';
import { featurePath, trackFeatureCard, trackFeatureSeen, upcomingShows, type FeaturePlacement } from '../../lib/features';
import { NudgePill, useFeatureNudge } from './LiveNudge';
import '../../styles/feature-card.css';

/** The teaser for a paid holiday Feature. Always says "Featured partner". */
export function FeatureCard({ feature: f, at }: { feature: Feature; at: Exclude<FeaturePlacement, 'page'> }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { trackFeatureSeen(f, at); io.disconnect(); } }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, [f, at]);
  const next = upcomingShows(f)[0];
  const live = useFeatureNudge(f);
  return (
    <aside ref={ref} className="fcard" aria-labelledby={`fcard-${at}`}>
      <Link to={featurePath(f)} className="fcard-link" onClick={() => trackFeatureCard(f, at, live?.n.tone)}>
        <span className="fcard-beam" aria-hidden="true" />
        <img className="fcard-logo" src={f.brand.badge} alt="" width={96} height={96} loading="lazy" />
        <span className="fcard-copy">
          <span className="fcard-label">{f.label} · {f.season ?? 'Holiday 2026'}</span>
          <span className="fcard-title" id={`fcard-${at}`}>{f.title}</span>
          {live ? <NudgePill n={live.n} when={live.when} /> : <span className="fcard-line">{next ? `${next.when}: ${next.act}` : f.card?.line ?? f.nye?.title ?? f.dek}</span>}
          <span className="fcard-cta">{f.card?.cta ?? 'See the holiday lineup'} <ArrowRight size={16} aria-hidden="true" /></span>
        </span>
      </Link>
    </aside>
  );
}
