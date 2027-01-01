import type { MarketCtx } from './useMarketDetail';
import '../../../styles/market-page/story.css';

/** TODO(section agent: Story). */
export function MarketStory({ ctx }: { ctx: MarketCtx }) {
  void ctx;
  return <section className="mp-story" aria-label="Story" />;
}
