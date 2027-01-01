import type { MarketCtx } from './useMarketDetail';
import '../../../styles/market-page/around.css';

/** TODO(section agent: Around). */
export function MarketAround({ ctx }: { ctx: MarketCtx }) {
  void ctx;
  return <section className="mp-around" aria-label="Around" />;
}
