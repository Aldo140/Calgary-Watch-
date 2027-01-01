// TEMPORARY asset gallery for screenshots. Delete before handing back.
import { createRoot } from 'react-dom/client';
import '../../../../styles/market-page/base.css';
import '../../../../styles/market-page/partner.css';
import '../../../../styles/market-page/story.css';
import '../../../../styles/market-page/visit.css';
import '../../../../styles/market-page/around.css';
import { PartnerSeal, OrganizerCrest, ClaimStall } from './partner-art';
import { AmenityArt, type AmenityKind } from './story-art';
import { CalendarPageArt, TravelArt, VisitWeatherArt } from './visit-art';
import { AroundDayOut, AroundHoodFragment, AroundCompass, AroundDirectionsIcon, AroundSaveIcon, AroundShareIcon } from './around-art';

const KINDS: AmenityKind[] = ['produce', 'bakery', 'food', 'trucks', 'coffee', 'crafts', 'antiques', 'vintage', 'art', 'makers', 'music', 'fun', 'kids', 'family', 'accessible', 'indoor', 'outdoor', 'huts', 'parking', 'dogs', 'free', 'ticket', 'charity', 'floors', 'alberta', 'shop', 'spark'];
const row = { display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', padding: 16 } as const;

function G({ which }: { which: string }) {
  if (which === 'partner') return (
    <div className="mp mp-partner">
      <div data-seen style={{ ...row, background: '#0b1633' }}><PartnerSeal name="Festive Foothills Art" /><PartnerSeal name="Hillhurst Sunnyside Farmers' Market" /></div>
      <div style={{ ...row, background: '#fff' }}>
        {['Leighton Art Centre', 'Calgary Farmers Market', 'YYC Flea', 'Crossroads Market Ltd', 'Inglewood BIA', 'Spruce Meadows', 'Kensington Makers Co', 'Dalhousie Community Association', 'Granary Road'].map(n => <OrganizerCrest key={n} name={n} />)}
      </div>
      <div style={{ ...row, background: '#e4eefc' }}>{(['dates', 'badge', 'apply'] as const).map(s => <div key={s} style={{ width: 360 }}><ClaimStall marketName="Crossroads Market" step={s} /></div>)}</div>
    </div>
  );
  if (which === 'story') return (
    <div className="mp mp-story">
      {['#ffdf4f', '#fff', '#c9eef8', '#0b1633'].map(bg => (
        <div key={bg} style={{ ...row, background: bg, gap: 10 }}>
          {KINDS.map(k => <span key={k} style={{ background: bg === '#0b1633' ? '#fff' : undefined, borderRadius: 14, padding: bg === '#0b1633' ? 5 : 0, display: 'inline-grid' }}><AmenityArt kind={k} size={bg === '#fff' ? 80 : 56} /></span>)}
        </div>
      ))}
    </div>
  );
  if (which === 'visit') return (
    <div className="mp mp-visit">
      <div style={{ ...row, background: '#0b1633' }}>
        <CalendarPageArt weekday="Fri" day="1" month="Jan" state="next" size={92} />
        <CalendarPageArt weekday="Sat" day="2" month="Jan" state="open" size={92} />
        <CalendarPageArt weekday="Sun" day="17" month="Jan" state="later" size={92} />
        <CalendarPageArt weekday="Sat" day="23" month="Jan" state="cancelled" size={92} />
      </div>
      <div style={{ ...row, background: '#fff' }}><CalendarPageArt state="none" size={104} /></div>
      <div style={{ ...row, background: '#fff' }}>{(['driving', 'transit', 'walking', 'bicycling'] as const).map(m => <TravelArt key={m} mode={m} active size={220} />)}</div>
      <div style={{ ...row, background: '#0b1633' }}>{(['clear', 'night', 'partly', 'cloud', 'fog', 'rain', 'snow', 'storm', 'cold', 'unknown'] as const).map(m => <VisitWeatherArt key={m} mood={m} size={68} />)}</div>
    </div>
  );
  return (
    <div className="mp mp-around">
      <div style={{ ...row, background: '#f6f3ec' }}><AroundDayOut className="mpa-day-art" /><AroundDayOut quiet className="mpa-day-art" /><div style={{ width: 180 }}><AroundDayOut /></div></div>
      <div style={{ ...row, background: '#f6f3ec' }}>{(['NW', 'NE', 'SW', 'SE', null] as const).map(q => <div key={String(q)} className="mpa-hoodcard" style={{ width: 340 }}><div className="mpa-map"><AroundHoodFragment quadrant={q} /><span className="mpa-place">Ramsay, SE</span></div></div>)}</div>
      <div style={{ ...row, background: '#0b1633', color: '#ffdf4f' }}><AroundCompass /><AroundDirectionsIcon /><span style={{ color: '#fff' }}><AroundSaveIcon /><AroundShareIcon /><AroundShareIcon done /></span></div>
    </div>
  );
}

export function mount(el: HTMLElement, which: string) { createRoot(el).render(<G which={which} />); }
