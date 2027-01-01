import type { MarketsCtx } from './useMarkets';
import '../../../styles/markets-v3/hero.css';

/** TODO(section agent: Hero). */
export function MarketsHero({ ctx }: { ctx: MarketsCtx }) {
  void ctx;
  return <section className="mk3-hero" aria-label="Hero" />;
}
