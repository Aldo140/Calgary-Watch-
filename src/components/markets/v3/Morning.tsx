import type { MarketsCtx } from './useMarkets';
import '../../../styles/markets-v3/morning.css';

/** TODO(section agent: Morning). */
export function MarketsMorning({ ctx }: { ctx: MarketsCtx }) {
  void ctx;
  return <section className="mk3-morning" aria-label="Morning" />;
}
