import { useMemo, useState } from 'react';
import { SiteLayout } from '../components/site/SiteLayout';
import { HomeHero } from '../components/home/HomeHero';
import { WeekPlanner } from '../components/home/WeekPlanner';
import { LiveNow } from '../components/home/LiveNow';
import { WhatsHere } from '../components/home/WhatsHere';
import { useLivePulse, type LivePulse } from '../hooks/useLivePulse';
import type { IncidentCategory } from '../types';
import { WatchPromo } from '../components/home/WatchPromo';
import { HomeYours } from '../components/home/HomeYours';
import { SlowerPlans, MondayDigest } from '../components/home/SlowerPlans';
import { CalgaryDailyStrip } from '../components/home/CalgaryDailyStrip';
import { useCalgaryWeather } from '../hooks/useCalgaryWeather';
import { weekAgenda } from '../lib/discoveryCalendar';
import inventory from '../generated/home-inventory.json';
import { useOrganizationLiveState } from '../lib/organizationLiveState';
import { createDiscoveryRepository } from '../lib/discovery';
import { mergeOrganizationContent, mergeOrganizationOccurrences } from '../lib/organizationWorkspace';
import type { DiscoveryEntity, MarketOccurrence } from '../types/discovery';
import { SpotlightCard } from '../components/spotlight/SpotlightCard';
import { activeSpotlight } from '../lib/spotlights';
import '../styles/home.css';
import '../styles/home-board.css';
import '../styles/home-v3.css';
import '../styles/home-calm.css';
import '../styles/city-home.css';
import { CityPlan, CityRail } from '../components/home/CityPlan';

/**
 * Development only: `/?demo=live` fills the live pulse with sample pins so the
 * Community Watch radar can be previewed without Firestore. Never in a build.
 */
function withDemoPulse(pulse: LivePulse): LivePulse {
  if (!import.meta.env.DEV || typeof window === 'undefined' || new URLSearchParams(window.location.search).get('demo') !== 'live') return pulse;
  const now = Date.now();
  const spots: [string, number, number, IncidentCategory][] = [
    ['Beltline', 51.039, -114.078, 'crime'], ['Kensington', 51.053, -114.091, 'traffic'], ['Forest Lawn', 51.042, -113.964, 'crime'],
    ['Bowness', 51.09, -114.208, 'infrastructure'], ['Marda Loop', 51.023, -114.106, 'crime'], ['Shawnessy', 50.909, -114.072, 'traffic'],
    ['Inglewood', 51.037, -114.019, 'weather'], ['Tuscany', 51.125, -114.25, 'crime'], ['Airport', 51.12, -114.0, 'traffic'], ['Chinook', 50.998, -114.073, 'infrastructure'],
  ];
  const recent = spots.map(([n, lat, lng, category], i) => ({ id: `demo-${i}`, title: `Sample report in ${n}`, neighborhood: n, category, timestamp: now - i * 41 * 60000, lat, lng }));
  return { ...pulse, reports: { status: 'ready', total: recent.length, capped: false, byCategory: { crime: 4, traffic: 3, infrastructure: 2, weather: 1 }, checkedAt: now, example: recent[0], recent } };
}

/**
 * The homepage answers one question — what's happening in Calgary — in the
 * order a person asks it: this week (planner), right now (Live), then where
 * and how to spend a slower day. Inventory is organized by *time*, not by
 * entity type, so recurring markets fill the week instead of repeating across
 * three type-based sections.
 */
export default function DiscoveryHomePage() {
  const { rows } = useOrganizationLiveState(inventory.generatedAt);
  const repository = useMemo(() => createDiscoveryRepository(
    mergeOrganizationContent(inventory.entities as DiscoveryEntity[], rows),
    mergeOrganizationOccurrences(inventory.occurrences as MarketOccurrence[], rows),
  ), [rows]);
  const entities = repository.list();
  const days = useMemo(() => weekAgenda(repository.list(), repository.occurrences()), [repository]);
  const weather = useCalgaryWeather();
  const pulse = withDemoPulse(useLivePulse(true));
  const spotlight = activeSpotlight();
  const [selected, setSelected] = useState(() => Math.max(0, days.findIndex(d => d.items.length)));

  const areas = entities.filter(e => e.kind === 'neighbourhood').map(e => e.title).sort();

  return (
    <SiteLayout>
      <CityPlan day={days[selected]} areas={areas}>
        <div className="cw-home2 city-home">
          <HomeHero entities={entities} weather={weather} />
          <div className="cw-wrap h-yours-wrap"><HomeYours pulse={pulse} /></div>
          <CityRail />
          <div className="cw-wrap h-ways-wrap" id="explore">
            <WhatsHere days={days} entities={entities} pulse={pulse} />
          </div>
          {spotlight ? <div className="cw-wrap h-spot-wrap"><SpotlightCard spotlight={spotlight} at="home" entities={entities} /></div> : null}
          <div className="cw-wrap h-week-wrap">
            <WeekPlanner entities={entities} days={days} forecast={weather.daily} selected={selected} onSelect={setSelected} />
          </div>
          <LiveNow weather={weather} pulse={pulse} />
          <div className="cw-wrap h-body">
            <SlowerPlans entities={entities} />
            <CalgaryDailyStrip />
            <MondayDigest />
          </div>
        </div>
      </CityPlan>
      <WatchPromo pulse={pulse} />
    </SiteLayout>
  );
}
