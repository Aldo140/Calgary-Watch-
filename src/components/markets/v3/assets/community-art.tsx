/**
 * Community section art. Brief: docs/markets-v3/briefs/community.md.
 * Entry motion (mk3a-*) lives in community.css and runs once the section is
 * seen; idle motion and the art's own styles are mka-* in assets.css.
 */
import type { ReactElement } from 'react';
import type { VendorCategory } from '../../../../lib/markets';
import '../../../../styles/markets-v3/assets.css';

export type EmailRow = { id: string; day: string; date: string; title: string; place: string; near: boolean };

const INK = '#0d1b2a', NIGHT = '#0b1633', YEL = '#ffdf4f', BLUE = '#1554d1', CYAN = '#22c3e6', RED = '#e5483b', PAPER = '#f6f3ec';
const WOOD = '#c98a4b', WOOD_D = '#8a5a34', LEAF = '#3f8f5b', ORANGE = '#f08a3c';
const o = { stroke: INK, strokeWidth: 2.5, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

/** Night cover for the email: the Rockies, downtown with the Calgary Tower, a few lit windows that twinkle. */
function CoverCity() {
  const blocks: [number, number, number][] = [[150, 14, 30], [166, 18, 44], [186, 12, 26], [200, 20, 52], [222, 16, 38], [240, 22, 30], [264, 14, 46], [280, 20, 24]];
  return (
    <svg className="mka-cover" viewBox="0 0 300 70" preserveAspectRatio="xMidYMax slice" focusable="false" aria-hidden="true">
      <path d="M100 26a7 7 0 1 0 5 10.5a5.6 5.6 0 0 1-5-10.5z" fill="#fff3c4" />
      <g fill="#fff"><circle className="mka-twinkle" cx="40" cy="14" r="1.2" /><circle className="mka-twinkle" style={{ animationDelay: '-1.2s' }} cx="200" cy="8" r="1.2" /><circle cx="252" cy="16" r="1" /></g>
      <path d="M0 70V50l22-18 14 10 22-24 20 20 12-8 26 22V70z" fill="#3a63c9" />
      <path d="M58 18l-8 9 4-1 4 4 4-4 4 1zM22 32l-6 6 3 0 3 3 3-3 3 0z" fill="#dfe8ff" />
      <path d="M110 70V46c2-7 8-11 16-12l8-1V70z" fill="#0e2f86" />
      {blocks.map(([x, w, h], i) => (
        <g key={i}>
          <rect x={x} y={70 - h} width={w} height={h} fill={i % 2 ? '#0e2f86' : '#1240a8'} />
          {[0, 1, 2].map(k => (k + i) % 2 ? <rect key={k} className={k === 1 ? 'mka-twinkle' : undefined} style={{ animationDelay: `${i * -0.45}s` }} x={x + 4 + (k % 2) * 5} y={70 - h + 6 + k * 8} width="3" height="3.5" fill={YEL} /> : null)}
        </g>
      ))}
      <path d="M137 70l2-46h4l2 46z" fill="#0e2f86" />
      <rect x="132" y="18" width="18" height="8" rx="3" fill="#0e2f86" />
      <rect x="134" y="13" width="14" height="5" rx="2" fill={RED} />
      <path d="M141 13V5" stroke="#0e2f86" strokeWidth="2" />
      <rect x="135" y="21" width="12" height="2" fill={YEL} />
      <path d="M0 66q40-6 80 0t80-2t80 2t60-1V70H0z" fill={PAPER} />
    </svg>
  );
}

/** A phone showing the Thursday email, with a notification that drops in. Decorative duplicate of real data, but readable. */
export function EmailPhone({ sendLabel, heading, rows }: { sendLabel: string; heading: string; rows: EmailRow[] }) {
  return (
    <div className="mk3a-phone mka-phone" role="img" aria-label={`Email preview. ${heading}. ${rows.map(r => `${r.title}, ${r.day} ${r.date}`).join('. ') || 'No market dates listed yet'}.`}>
      <div className="mk3a-toast" aria-hidden="true">
        <i className="mka-toast-ico"><img src="/images/brand/calgarywatch-city-spark-v2.webp" alt="" width="28" height="28" loading="lazy" /></i>
        <span><b>CalgaryWatch</b>Your Thursday picks are in</span>
        <em className="mka-toast-now">now</em>
      </div>
      <div className="mk3a-screen" aria-hidden="true">
        <div className="mk3a-mast"><b>CalgaryWatch</b><span>{sendLabel}</span></div>
        <div className="mk3a-cover mka-cover-band">
          <small>Thursday picks</small>
          <strong>{heading}</strong>
          <CoverCity />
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

/* ---------- Goods: each drawn with its base centre at 0,0, about 80 wide and 52 tall ---------- */

const Apples = () => (
  <g {...o}>
    {[[-20, -26, RED], [-4, -28, '#7fd08a'], [12, -26, RED], [26, -25, ORANGE], [-12, -38, ORANGE], [6, -39, RED]].map(([x, y, c], i) => (
      <g key={i}><circle cx={x as number} cy={y as number} r="8" fill={c as string} /><path d={`M${x} ${(y as number) - 8}q1-4 4-5`} fill="none" strokeWidth="1.8" /></g>
    ))}
    <path d="M-36 0v-24h72v24z" fill={WOOD} /><path d="M-36-12h72M-18-24V0M0-24V0M18-24V0" fill="none" strokeWidth="1.5" />
  </g>
);
const Pumpkin = () => (
  <g {...o}>
    <ellipse cx="0" cy="-17" rx="32" ry="17" fill={ORANGE} />
    <path d="M-12-33q-8 16 0 33M12-33q8 16 0 33M0-34v34" fill="none" strokeWidth="1.8" />
    <path d="M0-34q0-8 6-12" fill="none" stroke={LEAF} strokeWidth="5" /><path d="M2-38q14-10 20 2q-12 4-20-2z" fill="#7fd08a" strokeWidth="2" />
  </g>
);
const Carrots = () => (
  <g {...o}>
    {[-14, 0, 14].map((x, i) => <g key={x}><path d={`M${x} -30l${(i - 1) * 6} -18M${x} -30l${(i - 1) * 2 - 4} -20M${x} -30l${(i - 1) * 2 + 4} -20`} fill="none" stroke={LEAF} strokeWidth="3.5" /><path d={`M${x - 7} -30h14l-7 30z`} fill={ORANGE} /><path d={`M${x - 4} -20h5M${x - 2} -12h4`} fill="none" strokeWidth="1.4" /></g>)}
    <path d="M-24-28h48" fill="none" stroke={RED} strokeWidth="3" />
  </g>
);
const Boule = () => (
  <g {...o}>
    <path d="M-34 0q-4-34 34-36q38 2 34 36z" fill="#d98e3f" />
    <path d="M-16-26l8 8M-2-30l8 8M12-26l8 8" fill="none" stroke="#f6d29a" strokeWidth="3.5" />
    <path d="M-38 0h76" fill="none" />
  </g>
);
const Baguettes = () => (
  <g {...o}>
    {[[-12, -14], [2, 6], [14, 18]].map(([x, r], i) => <g key={i} transform={`rotate(${r} ${x} -20)`}><rect x={x - 6} y="-54" width="12" height="40" rx="6" fill="#e0a95a" /><path d={`M${x - 3} -46l6 4M${x - 3} -36l6 4`} fill="none" strokeWidth="1.5" /></g>)}
    <path d="M-28-24h56l-6 24h-44z" fill={WOOD} /><path d="M-24-14h48M-20-6h40" fill="none" strokeWidth="1.4" />
  </g>
);
const Pie = () => (
  <g {...o}>
    <path d="M-30-18h60l-6 12h-48z" fill="#e0a95a" />
    <path d="M-28-18q28-14 56 0" fill={RED} />
    <path d="M-18-20l8-6M-4-22l10-4M10-20l8-4M-14-24l22 4" fill="none" stroke="#f6d29a" strokeWidth="3" />
    <path d="M-6-6v6M6-6v6M-16 0h32" fill="none" />
  </g>
);
const Parcel = () => (
  <g {...o}>
    <rect x="-30" y="-34" width="60" height="34" rx="4" fill="#d9b98a" />
    <path d="M-30-17h60M0-34V0" fill="none" stroke={RED} strokeWidth="2.5" />
    <path d="M0-34q-12-10-14 0zM0-34q12-10 14 0z" fill={RED} strokeWidth="2" />
  </g>
);
const Fish = () => (
  <g {...o}>
    <ellipse cx="0" cy="-6" rx="38" ry="7" fill="#dff4fb" />
    <path d="M-28-16q20-18 46 0q-26 16-46 0zM18-16l14-10v20z" fill="#8fb2e4" />
    <circle cx="-18" cy="-18" r="2" fill={INK} /><path d="M-6-24q4 8 0 16" fill="none" strokeWidth="1.6" />
  </g>
);
const Sausages = () => (
  <g {...o}>
    <rect x="-34" y="-10" width="68" height="10" rx="3" fill={WOOD} />
    <path d="M-26-10q-4-14 8-14h8q8 0 10 6q2-6 10-6h8q12 0 8 14z" fill="#c4573f" />
    <path d="M0-18v8" fill="none" strokeWidth="1.6" />
  </g>
);
const Milk = () => (
  <g {...o}>
    <path d="M-10-54h20v8q8 6 8 16v30h-36v-30q0-10 8-16z" fill="#fff" />
    <rect x="-10" y="-58" width="20" height="6" rx="2" fill={BLUE} />
    <rect x="-18" y="-26" width="36" height="14" fill={CYAN} strokeWidth="2" />
  </g>
);
const Eggs = () => (
  <g {...o}>
    {[-22, -8, 6, 20].map(x => <ellipse key={x} cx={x} cy="-16" rx="6" ry="8" fill={x % 4 ? '#f3dcc0' : '#fff'} strokeWidth="2" />)}
    <path d="M-32-12h64l-4 12h-56z" fill="#b6c4d9" />
    <path d="M-32-12l-2-20h4" fill="#b6c4d9" strokeWidth="2" />
  </g>
);
const Cheese = () => (
  <g {...o}>
    <path d="M-32 0v-20q0-10 32-10t32 10V0z" fill={YEL} />
    <path d="M-32-20q0 10 32 10t32-10" fill="none" />
    <path d="M10-10l18-20h10v30h-28z" fill="#ffe98a" strokeWidth="2" />
    <circle cx="-14" cy="-4" r="3" fill="#e8c23a" strokeWidth="1.5" /><circle cx="2" cy="-6" r="2" fill="#e8c23a" strokeWidth="1.5" />
  </g>
);
const Jar = ({ c = ORANGE }: { c?: string }) => (
  <g {...o}>
    <rect x="-17" y="-40" width="34" height="40" rx="8" fill={c} />
    <path d="M-20-46h40l-3 8h-34z" fill="#fff" /><path d="M-16-44l4 6M-6-44l4 6M4-44l4 6M14-44l2 4" fill="none" stroke={RED} strokeWidth="2" />
    <rect x="-11" y="-26" width="22" height="13" rx="2" fill={PAPER} strokeWidth="2" />
  </g>
);
const Takeout = () => (
  <g {...o}>
    <path d="M-22-36h44l-6 36h-32z" fill="#fff" />
    <path d="M-22-36l6-10h32l6 10" fill="#fff" />
    <path d="M-4-46l8 10" fill="none" />
    <circle cx="0" cy="-18" r="6" fill={RED} strokeWidth="2" />
    <path d="M8-46q-2-8 4-14" fill="none" stroke={WOOD_D} strokeWidth="3" />
  </g>
);
const Bowl = () => (
  <g {...o}>
    <path className="mka-steam-c" d="M-8-34q-5-6 0-11t0-11M8-34q-5-6 0-11t0-11" fill="none" stroke="#fff" strokeWidth="3" />
    <path d="M-32-24h64q-4 24-32 24t-32-24z" fill={BLUE} />
    <path d="M-28-24q28-8 56 0" fill={YEL} /><path d="M-22-6h44" fill="none" stroke={PAPER} strokeWidth="3" />
  </g>
);
const Bottle = ({ c = RED, tall = false }: { c?: string; tall?: boolean }) => (
  <g {...o}>
    <path d={tall ? 'M-5-58h10v14l8 10V0h-26v-34l8-10z' : 'M-5-48h10v10l10 10V0h-30v-28l10-10z'} fill={c} />
    <rect x="-6" y={tall ? -62 : -52} width="12" height="5" rx="1.5" fill={INK} />
    <rect x={tall ? -13 : -15} y="-24" width={tall ? 26 : 30} height="12" fill={PAPER} strokeWidth="2" />
  </g>
);
const Dispenser = () => (
  <g {...o}>
    <rect x="-22" y="-52" width="44" height="42" rx="8" fill="#fff6bf" />
    <circle cx="-8" cy="-30" r="6" fill={YEL} strokeWidth="2" /><circle cx="8" cy="-38" r="6" fill={YEL} strokeWidth="2" />
    <path d="M-24-56h48v6h-48z" fill={INK} />
    <path d="M-16-10h32v10h-32zM6-14h8v6" fill={WOOD} />
  </g>
);
const Vase = () => (
  <g {...o}>
    <path d="M-7-54h14v6q16 8 16 26q0 22-23 22t-23-22q0-18 16-26z" fill={BLUE} />
    <path d="M-20-24q20 8 40 0" fill="none" stroke={YEL} strokeWidth="4" /><path d="M-20-24q20 8 40 0" fill="none" strokeWidth="1.4" />
  </g>
);
const Print = () => (
  <g {...o}>
    <path d="M-18 0l8-52M18 0l-8-52" fill="none" stroke={WOOD_D} strokeWidth="3.5" />
    <rect x="-24" y="-50" width="48" height="36" fill={PAPER} />
    <rect x="-19" y="-45" width="38" height="26" fill="#9fdcf0" strokeWidth="1.6" />
    <path d="M-19-19l10-12 7 7 8-10 13 15z" fill={BLUE} strokeWidth="1.6" /><circle cx="-8" cy="-38" r="3.5" fill={YEL} strokeWidth="1.4" />
  </g>
);
const Yarn = () => (
  <g {...o}>
    <circle cx="-4" cy="-20" r="20" fill={RED} />
    <path d="M-20-28q14 4 26 24M-22-16q10 2 18 14M-10-38q16 6 24 26M2-40q10 10 10 28" fill="none" strokeWidth="1.6" />
    <path d="M6-46l18 42M18-44l4 40" fill="none" stroke={WOOD_D} strokeWidth="3" />
    <path d="M16-2q14 2 20-4" fill="none" stroke={RED} strokeWidth="2.5" />
  </g>
);
const Plant = ({ c = LEAF }: { c?: string }) => (
  <g {...o}>
    <path d="M0-22q-22-6-24-28q18 2 24 20q0-26 14-34q8 18-10 34q14-14 26-8q-6 14-26 16z" fill={c} />
    <path d="M-16-24h32l-4 24h-24z" fill="#b4533a" /><path d="M-18-24h36v6h-36z" fill="#d9734f" />
  </g>
);
const Bouquet = () => (
  <g {...o}>
    {[[-14, -50, RED], [0, -56, YEL], [14, -50, '#f2a7c8'], [-6, -44, '#b07cf0'], [8, -44, RED]].map(([x, y, c], i) => (
      <g key={i}><path d={`M${x} ${y}L0 -22`} fill="none" stroke={LEAF} strokeWidth="2.5" /><path d={`M${(x as number) - 6} ${y}q6-12 12 0q-6 8-12 0z`} fill={c as string} strokeWidth="2" /></g>
    ))}
    <path d="M-16-26h32l-4 26h-24z" fill={CYAN} /><path d="M-18-26h36" fill="none" />
  </g>
);
const Succulent = () => (
  <g {...o}>
    <path d="M0-22q-14-4-16-16q10 0 16 10q4-14 12-16q2 12-8 20q10-6 16 0q-6 6-20 2z" fill="#7fd08a" />
    <path d="M-14-22h28l-3 22h-22z" fill={PAPER} /><path d="M-14-14h28" fill="none" stroke={BLUE} strokeWidth="3" />
  </g>
);
const Soap = () => (
  <g {...o}>
    <rect x="-24" y="-14" width="48" height="14" rx="4" fill="#f2a7c8" />
    <rect x="-20" y="-28" width="40" height="14" rx="4" fill="#b07cf0" />
    <rect x="-16" y="-42" width="32" height="14" rx="4" fill="#7fd08a" />
    <path d="M0-42V0" fill="none" stroke={WOOD} strokeWidth="2.5" /><path d="M0-42q-8-8-10 0zM0-42q8-8 10 0z" fill={WOOD} strokeWidth="1.8" />
  </g>
);
const Tin = () => (
  <g {...o}>
    <path d="M-26 0v-14h52V0z" fill={YEL} />
    <ellipse cx="0" cy="-14" rx="26" ry="7" fill={CYAN} /><ellipse cx="0" cy="-15" rx="12" ry="3" fill="#fff" strokeWidth="1.5" />
  </g>
);
const Dropper = () => (
  <g {...o}>
    <path d="M-12-30h24v30h-24z" fill="#c96b2c" /><rect x="-8" y="-20" width="16" height="10" fill={PAPER} strokeWidth="1.8" />
    <path d="M-7-30v-8h14v8" fill={INK} /><path d="M-4-38q0-14 4-14t4 14" fill="#fff" />
  </g>
);
const Aframe = () => (
  <g {...o}>
    <path d="M-24 0l12-52h24l12 52" fill="none" stroke={WOOD_D} strokeWidth="4" />
    <path d="M-18-6l8-40h20l8 40z" fill={NIGHT} />
    <g fill="none" stroke={YEL} strokeWidth="2.5"><circle cx="-5" cy="-18" r="4" /><circle cx="5" cy="-18" r="4" /><path d="M-3-21l10-14M3-21l-10-14" /></g>
  </g>
);
const Toolbox = () => (
  <g {...o}>
    <path d="M-10-30v-8h20v8" fill="none" strokeWidth="3" />
    <rect x="-30" y="-30" width="60" height="30" rx="4" fill={RED} /><path d="M-30-18h60" fill="none" /><rect x="-6" y="-22" width="12" height="8" fill={YEL} strokeWidth="1.8" />
  </g>
);
const Camera = () => (
  <g {...o}>
    <rect x="-28" y="-34" width="56" height="34" rx="6" fill={INK} /><path d="M-10-34l4-8h12l4 8" fill={INK} />
    <circle cx="0" cy="-17" r="12" fill={CYAN} /><circle cx="0" cy="-17" r="5" fill={NIGHT} strokeWidth="1.5" />
    <rect x="16" y="-30" width="7" height="4" fill={YEL} strokeWidth="1" />
  </g>
);

const GOODS: Record<VendorCategory, ReactElement[]> = {
  'Produce': [<Apples />, <Pumpkin />, <Carrots />],
  'Baked goods': [<Baguettes />, <Boule />, <Pie />],
  'Meat and fish': [<Parcel />, <Fish />, <Sausages />],
  'Dairy and eggs': [<Milk />, <Cheese />, <Eggs />],
  'Prepared food': [<Jar />, <Bowl />, <Takeout />],
  'Drinks': [<Bottle c={RED} tall />, <Dispenser />, <Bottle c="#7fd08a" />],
  'Crafts and makers': [<Vase />, <Print />, <Yarn />],
  'Flowers and plants': [<Plant />, <Bouquet />, <Succulent />],
  'Health and beauty': [<Soap />, <Dropper />, <Tin />],
  'Services': [<Aframe />, <Camera />, <Toolbox />],
  'Other': [<Jar c={CYAN} />, <Plant c="#7fd08a" />, <Parcel />],
};

/** A maker's table: goods change with the category, the hanging sign with the chosen market date. */
export function MakerTable({ category, sign }: { category: VendorCategory; sign: { title: string; day: string; date: string } | null }) {
  const title = sign ? (sign.title.length > 24 ? `${sign.title.slice(0, 23)}…` : sign.title) : 'Your table';
  return (
    <svg className="mk3a-table mka-table" viewBox="0 0 360 250" role="img" aria-label={`A maker’s table with ${category.toLowerCase()}${sign ? `, and a sign for ${sign.title}, ${sign.day} ${sign.date}` : ''}`}>
      <ellipse cx="180" cy="244" rx="170" ry="6" fill={INK} opacity=".12" />
      <g {...o} strokeWidth="3">
        <path d="M30 60V236M330 60V236" fill="none" strokeWidth="5" />
        {/* awning */}
        <path d="M12 46L40 14h280l28 32z" fill="#fff" />
        {Array.from({ length: 5 }, (_, i) => <path key={i} d={`M${40 + i * 56} 14h28l${-4 + i * 2.2} 32h-${33.5 - 0.2 * i}z`} fill={BLUE} strokeWidth="2" />)}
        <path d="M12 46L40 14h280l28 32z" fill="none" />
      </g>
      <g className="mka-awn-c">
        {Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${12 + i * 33.6} 46h33.6v10a16.8 12 0 0 1-33.6 0z`} fill={i % 2 ? '#fff' : BLUE} {...o} />)}
      </g>
      {/* string lights under the awning */}
      <path d="M30 66Q180 92 330 66" fill="none" stroke={INK} strokeWidth="1.5" />
      {Array.from({ length: 9 }, (_, i) => { const t = (i + 0.5) / 9, x = 30 + 300 * t, y = 66 + 52 * t * (1 - t); return <circle key={i} className="mka-twinkle" style={{ animationDelay: `${(i % 3) * -0.8}s` }} cx={x} cy={y + 4} r="3.4" fill={[YEL, CYAN, RED][i % 3]} stroke={INK} strokeWidth="1.3" />; })}
      {/* hanging sign */}
      <g key={sign ? sign.title + sign.date : 'none'} className="mk3a-sign">
        <g className="mka-sign-swing">
          <path d="M112 56v16M248 56v16" stroke={INK} strokeWidth="2" />
          <rect x="66" y="70" width="228" height="50" rx="10" fill={WOOD_D} stroke={INK} strokeWidth="3" />
          <rect x="72" y="76" width="216" height="38" rx="6" fill={NIGHT} />
          <text x="180" y="92" textAnchor="middle" fill="#fff" fontSize="16" fontWeight="800">{title}</text>
          <text x="180" y="108" textAnchor="middle" fill={YEL} fontSize="13.5" fontWeight="700">{sign ? `${sign.day}, ${sign.date}` : 'Dates coming'}</text>
        </g>
      </g>
      {/* goods */}
      <g key={category}>
        {GOODS[category].map((g, i) => (
          <g key={i} transform={`translate(${86 + i * 94} 188) scale(1.12)`}>
            <g className="mk3a-good" style={{ ['--i' as string]: i }}><g className="mka-good">{g}</g></g>
          </g>
        ))}
      </g>
      {/* table + cloth */}
      <g {...o} strokeWidth="3">
        <path d="M10 188h340v10H10z" fill={WOOD} />
        <path d="M18 198h324v34q-13 8-27 0t-27 0t-27 0t-27 0t-27 0t-27 0t-27 0t-27 0t-27 0t-27 0t-27 0t-27 0z" fill="#fff" />
      </g>
      <path d="M18 212h324" stroke={CYAN} strokeWidth="7" />
      <path d="M18 221h324" stroke={YEL} strokeWidth="3" />
    </svg>
  );
}

/** A small stall with the organizer's clipboard. The sign takes the picked market; a verified one gets the stamp. */
export function OrganizerStall({ marketName, state }: { marketName: string | null; state: 'idle' | 'unclaimed' | 'verified' }) {
  const name = marketName ? (marketName.length > 22 ? `${marketName.slice(0, 21)}…` : marketName) : 'Your market';
  return (
    <svg className={`mk3a-stall mka-ostall is-${state}`} viewBox="0 0 300 190" aria-hidden="true" focusable="false">
      <ellipse cx="150" cy="180" rx="140" ry="6" fill="#000" opacity=".25" />
      <g {...o} strokeWidth="3">
        <path d="M34 58V178M196 58V178" fill="none" stroke={PAPER} strokeWidth="5" />
        <path d="M34 58V178M196 58V178" fill="none" strokeWidth="1.4" />
        <path d="M14 58L46 18h138l32 40z" fill={YEL} />
        {[0, 1, 2].map(i => <path key={i} d={`M${64 + i * 40} 18h20l${2 + i * 4} 40h-${24 - i * 0}z`} fill="#fff" strokeWidth="2" />)}
        <path d="M14 58L46 18h138l32 40z" fill="none" />
        {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M${14 + i * 33.6} 58h33.6v8a16.8 13 0 0 1-33.6 0z`} fill={i % 2 ? '#fff' : YEL} />)}
      </g>
      {Array.from({ length: 6 }, (_, i) => <circle key={i} className="mka-twinkle" style={{ animationDelay: `${i * -0.5}s` }} cx={44 + i * 29} cy={82 + (i % 2) * 3} r="3" fill={[YEL, CYAN, RED][i % 3]} stroke={INK} strokeWidth="1.2" />)}
      <g key={name} className="mk3a-sign">
        <rect x="42" y="96" width="146" height="36" rx="8" fill="#fff" stroke={INK} strokeWidth="3" />
        <text x="115" y="119" textAnchor="middle" fill={INK} fontSize="13" fontWeight="800">{name}</text>
      </g>
      <g {...o} strokeWidth="3">
        <path d="M22 148h188v12H22z" fill={CYAN} />
        <path d="M30 160v18M202 160v18" fill="none" />
        {/* a few goods on the counter */}
        <path d="M52 148v-10h18v10zM84 148q0-14 12-14t12 14z" fill={RED} strokeWidth="2.4" />
        <rect x="120" y="134" width="14" height="14" rx="3" fill={YEL} strokeWidth="2.4" />
        <circle cx="160" cy="140" r="8" fill="#7fd08a" strokeWidth="2.4" />
      </g>
      <g className="mk3a-clip mka-clip">
        <g {...o} strokeWidth="3">
          <rect x="216" y="74" width="68" height="94" rx="8" fill={WOOD} />
          <rect x="223" y="86" width="54" height="74" rx="3" fill="#fff" strokeWidth="2" />
          <rect x="237" y="67" width="26" height="15" rx="4" fill={INK} />
          <path d="M231 100h38M231 112h30M231 124h34" fill="none" stroke="#9aa6bd" strokeWidth="4" />
          <circle cx="250" cy="144" r="13" fill="none" stroke="#c9d0dd" strokeWidth="2" strokeDasharray="4 4" />
        </g>
        {state === 'unclaimed' ? (
          <g className="mka-pencil" {...o} strokeWidth="2">
            <path d="M262 160l22-30 7 5-22 30-9 3z" fill={YEL} /><path d="M284 130l7 5 3-4-7-5z" fill="#f2a7c8" /><path d="M260 168l2-6 5 3z" fill={INK} />
          </g>
        ) : null}
        {state === 'verified' ? (
          <g className="mk3a-stamp">
            <circle cx="250" cy="144" r="18" fill={BLUE} stroke={INK} strokeWidth="3" />
            <path d="M241 144l6 6 12-13" stroke="#fff" strokeWidth="4.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        ) : null}
      </g>
    </svg>
  );
}
