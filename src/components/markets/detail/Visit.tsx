import type { MarketCtx } from './useMarketDetail';
import '../../../styles/market-page/visit.css';

/** TODO(section agent: Visit). */
export function MarketVisit({ ctx }: { ctx: MarketCtx }) {
  void ctx;
  return <section className="mp-visit" aria-label="Visit" />;
}
