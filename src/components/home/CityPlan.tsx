import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ArrowUpRight, Bookmark, Check, MapPin, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { AgendaDay } from '../../lib/discoveryCalendar';

type Pick = { key?: string; to: string; title: string; note: string; end?: string };
type Sheet = 'plan' | 'area' | '';
const storageKey = 'calgarywatch.city-plan.v1';
function readPlan(): { area: string; picks: Pick[] } {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey) || '{}');
    if (typeof parsed.area === 'string' && Array.isArray(parsed.picks)) {
      return { area: parsed.area, picks: parsed.picks.filter((i: Pick) =>
        typeof i?.to === 'string' && /^\/[a-z]/.test(i.to) && (!i.end || Date.parse(i.end) > Date.now())) };
    }
  } catch { /* Private browsing can restrict storage. */ }
  return { area: '', picks: [] };
}

const Plan = createContext<{
  area: string; picks: Pick[]; day: string; open: (sheet: Sheet) => void;
  toggle: (item: Pick) => void;
} | null>(null);
export const useCityPlan = () => useContext(Plan)!;

export function CityPlan({ children, day, areas }: { children: ReactNode; day: AgendaDay; areas: string[] }) {
  const [state, update] = useState(readPlan);
  const [sheet, open] = useState<Sheet>('');
  const [volatile, setVolatile] = useState(false);
  const [filter, setFilter] = useState('');
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(state)); }
    catch { setVolatile(true); }
  }, [state]);
  useEffect(() => {
    if (!sheet) return;
    const dialog = document.querySelector<HTMLDialogElement>('#city-sheet')!;
    dialog.showModal();
    return () => dialog.close();
  }, [sheet]);
  const toggle = (item: Pick) => update(s => ({ ...s, picks: s.picks.some(p => (p.key ?? p.to) === (item.key ?? item.to))
    ? s.picks.filter(p => (p.key ?? p.to) !== (item.key ?? item.to)) : [...s.picks, item] }));
  const choices = areas.filter(n => n.toLowerCase().includes(filter.trim().toLowerCase()));
  const choose = (area: string) => {
    try { sessionStorage.removeItem('cw-home-spotlight'); } catch { /* storage disabled */ }
    update(s => ({ ...s, area }));
    open('');
    setFilter('');
  };
  return (
    <Plan.Provider value={{...state, day: day.date, open, toggle}}>
      {children}
      {sheet && (
        <dialog key={sheet} id="city-sheet" aria-labelledby="city-sheet-title" onCancel={() => open('')}
          onClick={e => { if (e.target === e.currentTarget) open(''); }}>
          <div>
            <div className="city-line">
              <h2 id="city-sheet-title">{sheet === 'plan' ? 'My plan' : 'My neighbourhood'}</h2>
              <button className="city-round" aria-label="Close" onClick={() => open('')}><X size={20}/></button>
            </div>
            {sheet === 'area' ? <>
              <p>Choose a starting point for the neighbourhood card.</p>
              <input aria-label="Find a neighbourhood" placeholder="Find a neighbourhood" value={filter}
                onChange={e => setFilter(e.target.value)} type="search" />
              <button className="city-choice" onClick={() => choose('')}>All Calgary{!state.area && <Check size={16}/>}</button>
              {choices.map(name => <button key={name} className="city-choice" onClick={() => choose(name)}>
                <MapPin size={16}/>{name}{state.area === name && <Check size={16}/>}</button>)}
              {!choices.length && <p>No matches. Try another area or explore all Calgary.</p>}
            </> : <>
              <p>{state.picks.length ? (volatile ? 'Saved for this session.' : 'Saved on this device.') : 'Use the bookmark on a show, market or local spot to save it here.'}</p>
              {state.picks.map(p => <div className="city-saved" key={p.key ?? p.to}>
                <Link to={p.to} onClick={() => open('')}><strong>{p.title}</strong><small>{p.note}</small></Link>
                <SavePick item={p}/>
              </div>)}
              <button className="city-button" onClick={() => { open(''); requestAnimationFrame(() =>
                document.getElementById('week')?.scrollIntoView()); }}>Browse the week <ArrowUpRight size={18}/></button>
            </>}
          </div>
        </dialog>
      )}
    </Plan.Provider>
  );
}

export function SavePick({ item }: { item: Pick }) {
  const { picks, toggle } = useCityPlan();
  const active = picks.some(p => (p.key ?? p.to) === (item.key ?? item.to));
  return <button className="city-round" aria-label={active ? 'Remove ' + item.title : 'Save ' + item.title}
    aria-pressed={active} onClick={() => toggle(item)}><Bookmark size={17} fill={active ? 'currentColor' : 'none'}/></button>;
}

const stops = [['explore','Explore'], ['week','Week'], ['watch','Live'], ['local','Local'], ['guides','Guides']];
export function CityRail() {
  const { picks, open } = useCityPlan();
  const [active, select] = useState('explore');
  useEffect(() => {
    function track() {
      const current = stops.filter(([id]) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= 180);
      select(current.at(-1)?.[0] ?? 'explore');
    }
    track();
    window.addEventListener('scroll', track, { passive: true });
    return () => window.removeEventListener('scroll', track);
  }, []);
  return <nav aria-label="On this page" className="city-rail"><div className="cw-wrap">
    {stops.map(([id, title]) => <a key={id} href={'#'+id} aria-current={id === active ? 'location' : undefined}>{title}</a>)}
    <button onClick={() => open('plan')} aria-label={'My plan, '+picks.length+' saved'}><Bookmark size={15}/>{picks.length}</button>
  </div></nav>;
}
