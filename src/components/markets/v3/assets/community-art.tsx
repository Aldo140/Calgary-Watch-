/**
 * Community section art. Working placeholders: the asset agent may replace the
 * drawings but must keep these export names and props.
 * Brief: docs/markets-v3/briefs/community.md. Styles: .mk3a-* in community.css.
 */
import type { ReactElement } from 'react';
import type { VendorCategory } from '../../../../lib/markets';

export type EmailRow = { id: string; day: string; date: string; title: string; place: string; near: boolean };

/** A phone showing the Thursday email, with a notification that drops in. Decorative duplicate of real data, but readable. */
export function EmailPhone({ sendLabel, heading, rows }: { sendLabel: string; heading: string; rows: EmailRow[] }) {
  return (
    <div className="mk3a-phone" role="img" aria-label={`Email preview. ${heading}. ${rows.map(r => `${r.title}, ${r.day} ${r.date}`).join('. ') || 'No market dates listed yet'}.`}>
      <div className="mk3a-toast" aria-hidden="true"><i /><span><b>CalgaryWatch</b>Your Thursday picks are in</span></div>
      <div className="mk3a-screen" aria-hidden="true">
        <div className="mk3a-mast"><b>CalgaryWatch</b><span>{sendLabel}</span></div>
        <div className="mk3a-cover">
          <small>Thursday picks</small>
          <strong>{heading}</strong>
          <svg viewBox="0 0 300 44" preserveAspectRatio="none" focusable="false"><path d="M0 44V30h22v-9h18v13h16V14h20v18h18v-8h14V4h3V0h2v4h3v20h16v8h20V12h22v22h18v-9h22v13h16V18h18v14h18v-6h34v18z" /></svg>
        </div>
        <ul key={rows.map(r => r.id).join()}>
          {rows.length ? rows.map((r, i) => (
            <li key={r.id} style={{ ['--i' as string]: i }} className={r.near ? 'is-near' : undefined}>
              <span className="mk3a-when"><small>{r.day}</small><b>{r.date}</b></span>
              <span className="mk3a-what"><strong>{r.title}</strong><span>{r.place}</span></span>
              {r.near ? <em>Near you</em> : null}
            </li>
          )) : <li className="is-empty">No market dates listed yet.</li>}
        </ul>
      </div>
    </div>
  );
}

const Loaf = () => <><path d="M0 0c0-22 46-22 46 0v8H0z" fill="#d98e3f" /><path d="M10-12l6 10m8-12l6 10" stroke="#8a4f1c" strokeWidth="3" fill="none" /></>;
const Jar = ({ c }: { c: string }) => <><rect x="4" y="-28" width="28" height="36" rx="6" fill={c} /><rect x="7" y="-36" width="22" height="9" rx="2" fill="#0d1b2a" /><rect x="9" y="-16" width="18" height="12" fill="#fff" /></>;
const Bottle = ({ c }: { c: string }) => <><path d="M12-42h10v14l8 10v26H4v-26l8-10z" fill={c} /><rect x="8" y="-10" width="18" height="10" fill="#fff" /></>;
const Fruit = ({ c }: { c: string }) => <><circle cx="12" cy="0" r="10" fill={c} /><circle cx="32" cy="0" r="10" fill={c} /><circle cx="22" cy="-14" r="10" fill={c} /></>;
const Pot = ({ c }: { c: string }) => <><path d="M8-8h30l-5 16H13z" fill="#b5553a" /><path d="M23-8V-28" stroke="#2f8f5b" strokeWidth="4" /><circle cx="23" cy="-32" r="9" fill={c} /></>;
const Box = ({ c }: { c: string }) => <><rect x="3" y="-22" width="40" height="30" rx="4" fill={c} /><path d="M3-12h40M23-22v30" stroke="#fff" strokeWidth="4" /></>;

const GOODS: Record<VendorCategory, ReactElement[]> = {
  'Produce': [<Fruit c="#e5483b" />, <Fruit c="#f29b30" />, <Fruit c="#4caf6a" />],
  'Baked goods': [<Loaf />, <Loaf />, <Loaf />],
  'Meat and fish': [<Box c="#e5483b" />, <Box c="#22c3e6" />, <Box c="#b5553a" />],
  'Dairy and eggs': [<Bottle c="#dbe8ff" />, <Box c="#d9b98a" />, <Bottle c="#dbe8ff" />],
  'Prepared food': [<Jar c="#f29b30" />, <Box c="#2f8f5b" />, <Jar c="#e5483b" />],
  'Drinks': [<Bottle c="#e5483b" />, <Bottle c="#f29b30" />, <Bottle c="#22c3e6" />],
  'Crafts and makers': [<Jar c="#1554d1" />, <Pot c="#ffdf4f" />, <Box c="#22c3e6" />],
  'Flowers and plants': [<Pot c="#e5483b" />, <Pot c="#ffdf4f" />, <Pot c="#b07cf0" />],
  'Health and beauty': [<Bottle c="#b07cf0" />, <Jar c="#22c3e6" />, <Box c="#f2a7b5" />],
  'Services': [<Box c="#1554d1" />, <Box c="#ffdf4f" />, <Box c="#0d1b2a" />],
  'Other': [<Box c="#1554d1" />, <Jar c="#f29b30" />, <Pot c="#e5483b" />],
};

/** A maker's table: goods change with the category, the standing sign with the chosen market date. */
export function MakerTable({ category, sign }: { category: VendorCategory; sign: { title: string; day: string; date: string } | null }) {
  return (
    <svg className="mk3a-table" viewBox="0 0 360 250" role="img" aria-label={`A maker’s table with ${category.toLowerCase()}${sign ? `, and a sign for ${sign.title}, ${sign.day} ${sign.date}` : ''}`}>
      <path d="M24 70V206M336 70V206" stroke="#0d1b2a" strokeWidth="5" />
      <path d="M10 42L38 14h284l28 28z" fill="#1554d1" />
      {Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${10 + i * 34} 42h34v18a17 14 0 0 1-34 0z`} fill={i % 2 ? '#fff' : '#1554d1'} />)}
      <g key={sign ? sign.title + sign.date : 'none'} className="mk3a-sign">
        <rect x="62" y="76" width="236" height="58" rx="10" fill="#0b1633" />
        <text x="180" y="101" textAnchor="middle" fill="#fff" fontSize="17" fontWeight="800">{sign ? (sign.title.length > 24 ? `${sign.title.slice(0, 23)}…` : sign.title) : 'Your table'}</text>
        <text x="180" y="122" textAnchor="middle" fill="#ffdf4f" fontSize="14" fontWeight="700">{sign ? `${sign.day}, ${sign.date}` : 'Dates coming'}</text>
      </g>
      <g key={category}>
        {GOODS[category].map((g, i) => <g key={i} transform={`translate(${72 + i * 88} 170)`}><g className="mk3a-good" style={{ ['--i' as string]: i }}>{g}</g></g>)}
      </g>
      <path d="M12 178h336v14H12z" fill="#0d1b2a" />
      <path d="M22 192h316l8 48q-22 12-44 0t-44 0t-44 0t-44 0t-44 0t-44 0t-44 0t-28 0z" fill="#fff" />
      <path d="M22 206h318" stroke="#22c3e6" strokeWidth="6" />
    </svg>
  );
}

/** A small stall with the organizer's clipboard. The sign takes the picked market; a verified one gets the stamp. */
export function OrganizerStall({ marketName, state }: { marketName: string | null; state: 'idle' | 'unclaimed' | 'verified' }) {
  const name = marketName ? (marketName.length > 22 ? `${marketName.slice(0, 21)}…` : marketName) : 'Your market';
  return (
    <svg className={`mk3a-stall is-${state}`} viewBox="0 0 300 190" aria-hidden="true" focusable="false">
      <path d="M34 60V176M196 60V176" stroke="#fff" strokeWidth="5" />
      <path d="M16 60L48 18h134l32 42z" fill="#ffdf4f" />
      {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M${16 + i * 33} 60h33v8a16.5 14 0 0 1-33 0z`} fill={i % 2 ? '#fff' : '#ffdf4f'} />)}
      <g key={name} className="mk3a-sign"><rect x="44" y="92" width="142" height="34" rx="8" fill="#fff" /><text x="115" y="114" textAnchor="middle" fill="#0d1b2a" fontSize="12.5" fontWeight="800">{name}</text></g>
      <rect x="24" y="146" width="182" height="12" rx="3" fill="#22c3e6" />
      <g className="mk3a-clip">
        <rect x="216" y="74" width="66" height="90" rx="8" fill="#d9b98a" />
        <rect x="223" y="86" width="52" height="70" rx="3" fill="#fff" />
        <rect x="237" y="68" width="24" height="14" rx="4" fill="#0d1b2a" />
        <path d="M230 100h38M230 112h30M230 124h34" stroke="#0b1633" strokeWidth="4" strokeLinecap="round" />
        {state === 'verified' ? <g className="mk3a-stamp"><circle cx="249" cy="144" r="17" fill="#1554d1" /><path d="M241 144l6 6 11-12" stroke="#fff" strokeWidth="4" fill="none" /></g> : null}
      </g>
    </svg>
  );
}
