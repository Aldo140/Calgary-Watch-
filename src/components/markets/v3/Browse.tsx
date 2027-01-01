import type { MarketsCtx } from './useMarkets';
import '../../../styles/markets-v3/browse.css';

/** TODO(section agent: Browse). */
export function MarketsBrowse({ ctx }: { ctx: MarketsCtx }) {
  void ctx;
  return <section className="mk3-browse" aria-label="Browse" />;
}
