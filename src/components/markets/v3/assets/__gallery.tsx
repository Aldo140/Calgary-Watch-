// TEMP asset gallery (asset agent). Delete before handing back.
import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { discoveryRepository } from '../../../../data/discovery';
import type { Market } from '../../../../types/discovery';
import { MarketEmblem, emblemKind, BrowseEmpty, BrowseStatus, FortnightStrip } from './browse-art';
import { WeekSkyArt, WeekStallIcon, WeekQuietDay, type WeekMood } from './week-art';
import { EmailPhone, MakerTable, OrganizerStall } from './community-art';
import { MorningScene, MorningSky, MorningTote, MorningHoodMap } from './morning-art';
import { VENDOR_CATEGORIES } from '../../../../lib/markets';
import '../../../../styles/markets-v3/base.css';
import '../../../../styles/markets-v3/browse.css';
import '../../../../styles/markets-v3/week.css';
import '../../../../styles/markets-v3/community.css';
import '../../../../styles/markets-v3/morning.css';

const markets = discoveryRepository.list().filter(e => e.kind === 'market') as Market[];
const which = new URLSearchParams(location.hash.slice(1)).get('g') ?? 'browse';
const MOODS: WeekMood[] = ['clear', 'night', 'partly', 'cloud', 'fog', 'rain', 'snow', 'storm', 'cold', 'unknown'];

function G() {
  const [hot] = useState('');
  if (which === 'browse') return (
    <div className="mk3 mk3-browse" style={{ padding: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px,1fr))', gap: 10 }}>
      {markets.map((m, i) => (
        <div key={m.id} style={{ background: '#fff', border: '2px solid #0d1b2a', borderRadius: 16, overflow: 'hidden' }}>
          <div className="bc-art" style={{ position: 'relative' }}><MarketEmblem market={m} open={i % 4 === 0} hot={hot === m.id || i % 7 === 3} /></div>
          <div style={{ display: 'flex', gap: 8, padding: 6, alignItems: 'center', font: '12px Inter' }}>
            <div style={{ width: 84, height: 84, borderRadius: 16, overflow: 'hidden', flex: 'none' }}><MarketEmblem market={m} variant="thumb" /></div>
            <div style={{ width: 72, height: 72, borderRadius: 14, overflow: 'hidden', flex: 'none' }}><MarketEmblem market={m} variant="thumb" open /></div>
            <span>{m.title}<br /><b>{emblemKind(m)}</b></span>
          </div>
        </div>
      ))}
    </div>
  );
  if (which === 'browse2') return (
    <div className="mk3 mk3-browse" style={{ padding: 12, display: 'flex', flexWrap: 'wrap', gap: 12, background: '#f6f3ec' }}>
      <BrowseEmpty reason="search" /><BrowseEmpty reason="day" /><BrowseEmpty reason="filter" />
      <BrowseStatus state="open" label="Open, closes in 2 h" progress={0.4} /><BrowseStatus state="today" label="Opens in 1 h" /><BrowseStatus state="later" label="In 6 days" /><BrowseStatus state="done" label="Finished" />
      <div style={{ width: 340 }}><FortnightStrip days={Array.from({ length: 14 }, (_, i) => ({ key: '' + i, letter: 'SMTWTFS'[i % 7], num: '' + (i + 1), on: i % 3 === 0, today: i === 0, weekend: i % 7 === 0 || i % 7 === 6 }))} /></div>
    </div>
  );
  if (which === 'week') return (
    <div className="mk3 mk3-week" style={{ padding: 12 }}>
      {[['#fff', 46], ['#ece8de', 38], ['#0b1633', 56], ['#fff', 92]].map(([bg, s], k) => (
        <div key={k} style={{ background: bg as string, display: 'flex', flexWrap: 'wrap', gap: 10, padding: 10 }}>
          {MOODS.map(m => <WeekSkyArt key={m} mood={m} size={s as number} active={k === 2} />)}
        </div>
      ))}
      <div style={{ display: 'flex', gap: 12, padding: 10, background: '#e2f8fc', alignItems: 'center' }}>
        <WeekStallIcon size={34} /><WeekStallIcon size={34} indoor /><WeekStallIcon size={34} live /><WeekStallIcon size={24} indoor live />
        <span style={{ background: '#ffdf4f', padding: 6 }}><WeekStallIcon size={68} live indoor /></span><WeekStallIcon size={68} />
        <WeekQuietDay /><WeekQuietDay size={192} />
      </div>
    </div>
  );
  if (which === 'community') {
    const rows = markets.slice(0, 3).map((m, i) => ({ id: m.id, day: 'Sat', date: 'Jan ' + (i + 2), title: m.title, place: m.neighbourhood ?? 'Calgary', near: i === 1 }));
    return (
      <div className="mk3 mk3-community" style={{ background: '#0b1633', padding: 20 }}>
        <div data-seen="" style={{ display: 'flex', flexWrap: 'wrap', gap: 30, alignItems: 'start' }}>
          <div style={{ width: 360, marginTop: 20 }}><EmailPhone sendLabel="Thu, Jan 7" heading="Three markets this weekend" rows={rows} /></div>
          <div style={{ width: 360, marginTop: 20 }}><EmailPhone sendLabel="Thu, Jan 7" heading="Quiet weekend" rows={[]} /></div>
          <div style={{ display: 'grid', gap: 10, background: '#ffdf4f', padding: 10 }}>
            {VENDOR_CATEGORIES.map((c, i) => <div key={c} style={{ width: 360 }}><MakerTable category={c} sign={i % 3 ? { title: markets[i].title, day: 'Sat', date: 'Jan 9' } : null} /></div>)}
          </div>
          <div style={{ display: 'grid', gap: 10, width: 320 }}>
            <OrganizerStall marketName={null} state="idle" /><OrganizerStall marketName="Crossroads Market" state="unclaimed" /><OrganizerStall marketName="Hillhurst Sunnyside Farmers Market" state="verified" />
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="mk3 mk3-morning" style={{ padding: 12, display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, background: '#fff' }}>
        {(['cold', 'dog', 'nocar', 'parking', 'kids', 'free'] as const).map(m => <MorningScene key={m} mode={m} className="mk3m-scene" />)}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, background: '#0b1633', padding: 8 }}>
        {(['sun', 'cloud', 'rain', 'snow', 'cold', 'unknown'] as const).map(k => <MorningSky key={k} kind={k} className="mk3m-sky" />)}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, background: '#d9f3fa' }}>
        <MorningTote packed={[]} className="mk3m-tote" /><MorningTote packed={['cash', 'coffee']} className="mk3m-tote" /><MorningTote packed={['cash', 'coffee', 'cooler', 'layers', 'water', 'dogkit']} className="mk3m-tote" /><MorningTote packed={['cash', 'coffee', 'cooler', 'layers', 'water', 'fare']} className="mk3m-tote" />
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ width: 350 }}><MorningHoodMap quadrants={['NW', 'SE']} className="mk3m-map" /></div>
        <div style={{ width: 370 }}><MorningHoodMap quadrants={['NW', 'NE', 'SW', 'SE']} className="mk3m-map" /></div>
      </div>
    </div>
  );
}
document.body.innerHTML = '<div id="gal"></div>';
document.body.style.background = '#ddd';
createRoot(document.getElementById('gal')!).render(<G />);
