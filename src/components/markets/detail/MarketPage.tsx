import { useMarketDetail, type MarketPageInput } from './useMarketDetail';
import { useSectionReveal } from '../../discovery/ProfileSections';
import { MarketHero } from './Hero';
import { MarketVisit } from './Visit';
import { MarketStory } from './Story';
import { MarketPartner } from './Partner';
import { MarketAround } from './Around';
import '../../../styles/home.css';
import '../../../styles/market-page/base.css';

/**
 * The template for every /markets/:slug page (Jan 2027). Calgarians first:
 * is it on and when, how to get there, what it's like, who runs it, what's
 * around it. Each section has its own file and stylesheet.
 */
export function MarketPage(props: MarketPageInput) {
  const ctx = useMarketDetail(props);
  const revealRef = useSectionReveal(props.market.id);
  return (
    <div className="mp cw-home2" ref={revealRef}>
      <MarketHero ctx={ctx} />
      <MarketVisit ctx={ctx} />
      <MarketStory ctx={ctx} />
      <MarketPartner ctx={ctx} />
      <MarketAround ctx={ctx} />
    </div>
  );
}
