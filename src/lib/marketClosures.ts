import { calgaryDateTimeFormat } from './calgaryTz';
import type { DiscoveryEntity, MarketOccurrence } from '../types/discovery';

const FIRST_CLOSED = '2026-12-24';
const LAST_CLOSED = '2027-01-01';
const REOPENS = '2027-01-02';
const CLOSED_MARKET_IDS = new Set([
  '2a55ade6e02d4308cc4f09f59f02',
  'f100f20bace6917b47385f90a0d2',
]);
const CLOSED_SOURCE_IDS = new Set([
  'calgary-farmers-market-south',
  'calgary-farmers-market-west',
]);
// https://calgaryfarmersmarket.ca/cfm-south/ (the notice covers both locations).
const NOTICE = 'Holiday hours: Closed December 24, 2026 through January 1, 2027. Reopens Saturday, January 2, at regular hours.';
const dateKey = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', year: 'numeric', month: '2-digit', day: '2-digit' });

export function isMarketSourceClosed(sourceId: string, localDate: string): boolean {
  return CLOSED_SOURCE_IDS.has(sourceId) && localDate >= FIRST_CLOSED && localDate <= LAST_CLOSED;
}

/** A missing feed occurrence does not remove a previously stored copy. */
export function isMarketOccurrenceClosed(o: Pick<MarketOccurrence, 'marketId' | 'start'>): boolean {
  if (!CLOSED_MARKET_IDS.has(o.marketId)) return false;
  const start = new Date(o.start);
  if (!Number.isFinite(start.getTime())) return false;
  const date = dateKey.format(start);
  return date >= FIRST_CLOSED && date <= LAST_CLOSED;
}

export function withMarketClosureNotice(entity: DiscoveryEntity, now = new Date()): DiscoveryEntity {
  if (entity.kind !== 'market' || !CLOSED_MARKET_IDS.has(entity.id) || dateKey.format(now) >= REOPENS) return entity;
  return { ...entity, description: [NOTICE, entity.description].filter(Boolean).join('\n\n') };
}
