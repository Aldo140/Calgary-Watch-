import type { MarketsCtx } from './useMarkets';
import '../../../styles/markets-v3/week.css';

/** TODO(section agent: Week). */
export function MarketsWeek({ ctx }: { ctx: MarketsCtx }) {
  void ctx;
  return <section className="mk3-week" aria-label="Week" />;
}
