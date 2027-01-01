import { useMarkets, type MarketsInput } from './useMarkets';
import { useSectionReveal } from '../../discovery/ProfileSections';
import { MarketsHero } from './Hero';
import { MarketsWeek } from './Week';
import { MarketsBrowse } from './Browse';
import { MarketsMorning } from './Morning';
import { MarketsCommunity } from './Community';
import '../../../styles/home.css';
import '../../../styles/markets-v3/base.css';

/**
 * /markets and /markets/this-weekend, v3 (Jan 2027). Calgarians first: the
 * page answers what's open now or next, which days this week have a market,
 * which one is near me, how to plan the visit, then what else to do around it.
 * Each section lives in its own file and stylesheet (src/styles/markets-v3/).
 */
export function MarketsV3(props: MarketsInput) {
  const ctx = useMarkets(props);
  const revealRef = useSectionReveal(`${props.period}-${ctx.type}-${props.query}`);
  return (
    <div className="mk3 cw-home2" ref={revealRef}>
      <MarketsHero ctx={ctx} />
      <MarketsWeek ctx={ctx} />
      <MarketsBrowse ctx={ctx} />
      <MarketsMorning ctx={ctx} />
      <MarketsCommunity ctx={ctx} />
    </div>
  );
}
