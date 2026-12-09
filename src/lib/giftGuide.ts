import { GIFT_GUIDE_ENDS, GIFT_GUIDE_PUBLISH, GIFT_PICKS, type GiftPick } from '../content/giftGuide';

export type GiftGuideState = 'upcoming' | 'live' | 'over';

export function giftGuideState(now = new Date()): GiftGuideState {
  const t = now.getTime();
  if (t < Date.parse(GIFT_GUIDE_PUBLISH)) return 'upcoming';
  if (t >= Date.parse(GIFT_GUIDE_ENDS)) return 'over';
  return 'live';
}

/** Confirmed picks only: Editor's Picks first, then by shop name. */
export function livePicks(picks: GiftPick[] = GIFT_PICKS): GiftPick[] {
  return picks
    .filter(p => p.ready && p.price)
    .sort((a, b) => Number(!!b.editorsPick) - Number(!!a.editorsPick) || a.shop.localeCompare(b.shop));
}
