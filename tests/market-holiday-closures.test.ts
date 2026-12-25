import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { RecurringMarketProvider, type SourceConfig } from '../scripts/discovery/providers';
import { weekAgenda } from '../src/lib/discoveryCalendar';
import { createDiscoveryRepository } from '../src/lib/discovery';
import { withMarketClosureNotice } from '../src/lib/marketClosures';
import { nextOpen } from '../src/lib/marketDays';
import type { DiscoveryEntity, Market, MarketOccurrence, MarketSubmissionInput } from '../src/types/discovery';

const dates = ['2026-12-24', '2026-12-26', '2027-01-01', '2027-01-02'];
const fixture = JSON.parse(readFileSync('src/generated/discovery-index.json', 'utf8')) as { entities: DiscoveryEntity[] };
const markets = fixture.entities.filter((e): e is Market => e.kind === 'market' && /^calgary-farmers-market-(south|west)-/.test(e.slug));
const now = new Date('2026-12-26T16:00:00Z');

test('the recurring source skips the holiday and keeps each market’s Jan 2 hours', async () => {
  const sources = JSON.parse(readFileSync('scripts/discovery/automatic-sources.json', 'utf8')) as { source: SourceConfig }[];
  const source = sources.find(({source}) => source.id === 'recurring-markets-calgary')!.source;
  const records = await new RecurringMarketProvider(source, new Date('2026-12-24T15:00:00Z')).fetch();
  for (const [location, closing] of [['south', '17'], ['west', '19']]) {
    const {input} = records.find(r => r.id === 'calgary-farmers-market-' + location)!;
    const openings = (input as MarketSubmissionInput).occurrences;
    assert.equal(openings.length, 12);
    assert.equal(openings[0].start, '2027-01-02T09:00:00-06:00');
    assert.equal(openings[0].end, `2027-01-02T${closing}:00:00-06:00`);
  }
});

test('stale rows are filtered for site and picks without suppressing other venues', () => {
  assert.equal(markets.length, 2);
  const other = {...markets[0], id: 'other-market', slug: 'other-market', title: 'Independent Market'};
  const rows: MarketOccurrence[] = [...markets, other].flatMap((m) => dates.map(date => ({
    id: m.id + date, marketId: m.id, start: date + 'T15:00:00Z', end: date + 'T23:00:00Z', cancelled: false,
    timezone: 'America/Edmonton', source: m.sources[0],
  })));
  const repo = createDiscoveryRepository([...markets, other], rows, true);
  assert.equal(repo.occurrences().filter(o => o.marketId === other.id).length, 4);
  const agenda = weekAgenda(repo.list(), repo.occurrences(), 8, now);
  assert.equal(agenda.find(d => d.date === '2026-12-26')?.items.length, 1);
  assert.equal(agenda.find(d => d.date === '2027-01-02')?.items.length, 3);
  for (const market of markets) {
    assert.equal(repo.find('market', market.slug)?.id, market.id);
    assert.deepEqual(repo.occurrences().filter(o => o.marketId === market.id).map(o => o.start.slice(0, 10)), ['2027-01-02']);
    assert.equal(nextOpen(market, repo.occurrences(), now)?.start, '2027-01-02T15:00:00Z');
    assert.match(withMarketClosureNotice(market, now).description ?? '', /Reopens Saturday, January 2/);
    assert.equal(withMarketClosureNotice(market, new Date('2027-01-02T06:00:00Z')), market);
  }
});
