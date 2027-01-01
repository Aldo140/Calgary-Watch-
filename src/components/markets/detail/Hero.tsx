import type { MarketCtx } from './useMarketDetail';
import '../../../styles/market-page/hero.css';

/** TODO(section agent: Hero). */
export function MarketHero({ ctx }: { ctx: MarketCtx }) {
  void ctx;
  return <section className="mp-hero" aria-label="Hero" />;
}
