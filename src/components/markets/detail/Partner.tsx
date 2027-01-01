import type { MarketCtx } from './useMarketDetail';
import '../../../styles/market-page/partner.css';

/** TODO(section agent: Partner). */
export function MarketPartner({ ctx }: { ctx: MarketCtx }) {
  void ctx;
  return <section className="mp-partner" aria-label="Partner" />;
}
