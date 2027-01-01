/**
 * Partner section art. Brief: docs/market-page/briefs/partner.md.
 * Hooks driven by styles/market-page/partner.css (mppa-*); extra art and motion
 * in styles/market-page/assets.css (mpa-pt-*). Every drawing is complete at rest.
 */
import { useId, useState } from 'react';
import '../../../../styles/market-page/assets.css';
export { MakerTable } from '../../v3/assets/community-art';

const INK = '#0d1b2a', NIGHT = '#0b1633', YEL = '#ffdf4f', BLUE = '#1554d1', CYAN = '#22c3e6', RED = '#e5483b', PAPER = '#f6f3ec', WOOD = '#c98a4b', LEAF = '#3f8f5b';
const line = { stroke: INK, strokeWidth: 2.5, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const polar = (cx: number, cy: number, r: number, deg: number) => { const a = (deg * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const; };
const f = (n: number) => +n.toFixed(1);
const star = (cx: number, cy: number, r: number, inner = 0.45, pts = 5) =>
  `M${Array.from({ length: pts * 2 }, (_, i) => { const [x, y] = polar(cx, cy, i % 2 ? r * inner : r, -90 + (i * 180) / pts); return `${f(x)} ${f(y)}`; }).join('L')}Z`;

/* Seal geometry: centre (130, 128). */
const CX = 130, CY = 128;
const RIM = `M${Array.from({ length: 128 }, (_, i) => { const [x, y] = polar(CX, CY, i % 2 ? 114 : 121, (i * 360) / 128); return `${f(x)} ${f(y)}`; }).join('L')}Z`;
const BEADS = Array.from({ length: 56 }, (_, i) => polar(CX, CY, 106, (i * 360) / 56));
const FULL_RING = f(2 * Math.PI * 93 - 4);
const WINDOWS: [number, number][] = [[68, 160], [74, 170], [86, 150], [92, 164], [160, 146], [166, 158], [178, 166], [186, 152], [194, 172], [104, 176], [152, 178]];

/**
 * The medallion itself (shared with the hero's PartnerSeal so the partner mark is the same everywhere):
 * milled gold rim, bevel, engraved band, a Calgary night with the Tower, the Rockies and the Bow.
 * Drawn in a 260 x 256 box around ({CX}, {CY}). `ring` sets full-circle ring text instead of the top arc.
 */
export function SealCore({ ring, ringClass, shineClass = 'mppa-shine' }: { ring?: string; ringClass?: string; shineClass?: string }) {
  const id = useId().replace(/:/g, '');
  const g = (k: string) => `mpa-pt-${k}-${id}`;
  return (
    <g className="mpa-pt-core">
      <defs>
      <linearGradient id={g('gold')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff6c2" /><stop offset=".38" stopColor={YEL} /><stop offset=".72" stopColor="#f0c232" /><stop offset="1" stopColor="#c8920c" /></linearGradient>
      <linearGradient id={g('bevel')} x1="1" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#fff3b0" /><stop offset=".5" stopColor="#f2c73a" /><stop offset="1" stopColor="#b98408" /></linearGradient>
      <linearGradient id={g('sky')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#081230" /><stop offset=".65" stopColor="#15307a" /><stop offset="1" stopColor="#2a56b8" /></linearGradient>
      <clipPath id={g('face')}><circle cx={CX} cy={CY} r="80" /></clipPath>
      <clipPath id={g('coin')}><path d={RIM} /></clipPath>
      <path id={g('arc')} d={`M${CX - 93} ${CY}a93 93 0 0 1 186 0`} />
      <path id={g('ring')} d={`M${CX - 93} ${CY}a93 93 0 1 1 186 0a93 93 0 1 1-186 0`} />
      </defs>
        {/* milled rim, bevel and engraved band */}
        <path d={RIM} fill={`url(#${g('gold')})`} {...line} />
        <circle cx={CX} cy={CY} r="111" fill={`url(#${g('bevel')})`} stroke="#8a6206" strokeWidth="1.2" />
        <circle cx={CX} cy={CY} r="108" fill={`url(#${g('gold')})`} />
        <g fill="#a87a0a" opacity=".55">{BEADS.map(([x, y], i) => <circle key={i} cx={f(x)} cy={f(y)} r="1.25" />)}</g>
        <circle cx={CX} cy={CY} r="84" fill="none" stroke="#8a6206" strokeWidth="1.2" opacity=".6" />
        {ring ? (
          <g className={ringClass} style={{ transformOrigin: `${CX}px ${CY}px` }}>
            <text fill="#2a1d00" fontSize="15.5" fontWeight="800" textLength={FULL_RING} lengthAdjust="spacing"><textPath href={`#${g('ring')}`}>{ring}</textPath></text>
          </g>
        ) : (
          <>
            <text className="mpa-pt-engrave" fill="#fff8d6" fontSize="16.5" fontWeight="800" textAnchor="middle" letterSpacing=".4" transform="translate(0 1)"><textPath href={`#${g('arc')}`} startOffset="50%">CalgaryWatch Partner</textPath></text>
            <text fill="#2a1d00" fontSize="16.5" fontWeight="800" textAnchor="middle" letterSpacing=".4"><textPath href={`#${g('arc')}`} startOffset="50%">CalgaryWatch Partner</textPath></text>
            {[198, 342].map(a => { const [x, y] = polar(CX, CY, 94, a); return <path key={a} d={star(x, y, 6)} fill={NIGHT} />; })}
          </>
        )}

        {/* the night face */}
        <circle cx={CX} cy={CY} r="80" fill={`url(#${g('sky')})`} />
        <g clipPath={`url(#${g('face')})`}>
          <circle cx="92" cy="80" r="26" fill="#fff3c4" opacity=".07" />
          <path d="M96 66a14 14 0 1 0 10 22a11.5 11.5 0 0 1-10-22z" fill="#fff3c4" />
          <g fill="#fff">
            <path className="mppa-twinkle" d={star(160, 72, 4.2, 0.35, 4)} />
            <path className="mppa-twinkle" style={{ animationDelay: '-1.2s' }} d={star(186, 100, 3, 0.35, 4)} />
            <circle className="mppa-twinkle" style={{ animationDelay: '-2.1s' }} cx="128" cy="62" r="1.4" />
            <circle cx="70" cy="110" r="1.2" opacity=".7" /><circle cx="176" cy="60" r="1" opacity=".7" /><circle cx="116" cy="90" r="1" opacity=".6" />
          </g>
          {/* Rockies */}
          <path d="M40 176l30-44 14 14 24-34 22 28 16-16 30 30 14-10 30 32v40H40z" fill="#3a63c9" />
          <path d="M70 132l-8 12 6-2 4 5 4-6zM108 112l-10 14 7-2 4 5 5-5 6 2zM146 126l-7 7 5 0 3 4 4-3z" fill="#eaf1ff" />
          <path d="M40 188l26-22 16 10 22-18 26 20 24-16 26 18 20-10 20 18v40H40z" fill="#2a4fae" />
          {/* skyline */}
          <path d="M56 212v-52h14v-10h12v62zM86 212v-40h16v40zM150 212v-58h14v-8h14v66zM180 212v-44h18v44zM198 212v-28h12v28z" fill="#0f2766" />
          <g fill={YEL}>{WINDOWS.map(([x, y], i) => <rect key={i} className={i % 4 === 1 ? 'mpa-pt-win' : undefined} style={{ animationDelay: `${-i * 0.7}s` }} x={x} y={y} width="3.4" height="4.4" rx=".6" />)}</g>
          {/* the Calgary Tower */}
          <g stroke={INK} strokeWidth="2" strokeLinejoin="round">
            <path d="M124 214l3.2-96h5.6l3.2 96z" fill={PAPER} />
            <path d="M116 104h28l-3 14h-22z" fill={PAPER} />
            <rect x="118" y="96" width="24" height="9" rx="3.5" fill={RED} />
          </g>
          <rect x="120" y="108" width="20" height="3.2" rx="1" fill={YEL} />
          <path d="M130 96V80" stroke={PAPER} strokeWidth="2.6" strokeLinecap="round" />
          <circle className="mpa-pt-beacon" cx="130" cy="78" r="3.2" fill={RED} />
          <circle className="mpa-pt-beacon" cx="130" cy="78" r="8" fill={RED} opacity=".25" />
          {/* the Bow */}
          <path d="M40 206c34-8 56 6 90 0s58-10 90 0v20H40z" fill={CYAN} opacity=".85" />
        </g>
        <circle cx={CX} cy={CY} r="80" fill="none" stroke={INK} strokeWidth="3" />
        <circle cx={CX} cy={CY} r="75.5" fill="none" stroke={YEL} strokeWidth="1" opacity=".35" />

        {/* polish: rim highlight, moving sheen, glint */}
        <path d={`M${f(polar(CX, CY, 116, 200)[0])} ${f(polar(CX, CY, 116, 200)[1])}A116 116 0 0 1 ${f(polar(CX, CY, 116, 250)[0])} ${f(polar(CX, CY, 116, 250)[1])}`} fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".6" />
        <g clipPath={`url(#${g('coin')})`}><rect className={shineClass} x="-64" y="0" width="40" height="260" fill="#fff" opacity=".28" /></g>
        <path className="mpa-pt-glint" d={star(214, 44, 9, 0.22, 4)} fill="#fff" />
    </g>
  );
}

/** The partner medallion: milled gold rim, engraved band, a Calgary night with the Tower and the Rockies, and a ribbon with the market's name. Tap it to turn it. */
export function PartnerSeal({ name, since }: { name: string; since?: string }) {
  const [turn, setTurn] = useState(0);
  const id = useId().replace(/:/g, '');
  const g = (k: string) => `mpa-pt-${k}-${id}`;
  return (
    <button type="button" className="mppa-seal" onClick={() => setTurn(t => t + 1)} aria-label={`CalgaryWatch Partner seal for ${name}${since ? `, since ${since}` : ''}`}>
      <svg key={turn} className={`mpa-pt-seal${turn ? ' is-turning' : ''}`} viewBox="0 0 260 286" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={g('ribbon')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2e6cf0" /><stop offset="1" stopColor="#0f3fa8" /></linearGradient>
          <path id={g('name')} d="M30 217Q130 249 230 217" />
        </defs>

        {/* ribbon tails */}
        <g {...line}>
          <path d="M86 206L56 280l18-7 12 13 26-68z" fill={`url(#${g('ribbon')})`} />
          <path d="M174 206l30 74-18-7-12 13-26-68z" fill={`url(#${g('ribbon')})`} />
        </g>
        <path d="M86 206l-12 30 14 2 10-26zM174 206l12 30-14 2-10-26z" fill={NIGHT} opacity=".28" />

        <SealCore />

        {/* name ribbon */}
        <g {...line}>
          <path d="M34 196l-24 4 10 17-8 16 28-2z" fill="#d9a514" />
          <path d="M226 196l24 4-10 17 8 16-28-2z" fill="#d9a514" />
          <path d="M26 194Q130 226 234 194l0 34Q130 260 26 228z" fill="#fffdf4" />
        </g>
        <path d="M26 228l14-6M234 228l-14-6" stroke={INK} strokeWidth="2" strokeLinecap="round" opacity=".5" />
        <text fill={INK} fontSize={name.length > 20 ? 14 : 16} fontWeight="800" textAnchor="middle" letterSpacing="-.2"><textPath href={`#${g('name')}`} startOffset="50%">{clip(name, 26)}</textPath></text>
      </svg>
    </button>
  );
}

/* Crest family: shield shape, awning cut and colours are picked from the name, so each organizer keeps theirs. */
const CREST_TONES: [bg: string, fg: string, awn: string][] = [[BLUE, '#fff', YEL], [NIGHT, YEL, CYAN], [RED, '#fff', YEL], [YEL, INK, BLUE], [CYAN, INK, '#fff'], ['#2f7a4c', '#fff', YEL]];
const SHIELDS = [
  'M8 8h80v48c0 26-18 40-40 48C26 96 8 82 8 56z',
  'M8 44C8 22 26 8 48 8s40 14 40 36v56H8z',
  'M8 8h80v66l-40 28-40-28z',
];
const hash = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

/** The organizer's own image if we hold one; otherwise a crest made from their name. Never a real logo we don't have. */
export function OrganizerCrest({ name, image }: { name: string; image?: string }) {
  const id = useId().replace(/:/g, '');
  if (image) return <img className="mppa-crest is-photo" src={image} alt="" width="96" height="108" loading="lazy" />;
  const words = name.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(w => w && !/^(the|and|of|at)$/i.test(w));
  const initials = words.slice(0, 3).map(w => w[0].toUpperCase()).join('') || 'M';
  const h = hash(name);
  const [bg, fg, awn] = CREST_TONES[h % CREST_TONES.length];
  const shape = SHIELDS[(h >>> 3) % SHIELDS.length];
  const cut = (h >>> 6) % 3;
  const top = shape === SHIELDS[1] ? 20 : 8;
  return (
    <svg className="mppa-crest mpa-pt-crest" viewBox="0 0 96 108" aria-hidden="true" focusable="false">
      <defs><clipPath id={`cr${id}`}><path d={shape} /></clipPath></defs>
      <path d={shape} transform="translate(3 4)" fill={INK} />
      <path d={shape} fill={bg} />
      <g clipPath={`url(#cr${id})`}>
        {cut === 0 ? (
          <g {...line} strokeWidth="2">
            <rect x="0" y="0" width="96" height={top + 10} fill={awn} />
            {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M${8 + i * 13.33} ${top + 10}h13.33v4a6.67 6.67 0 0 1-13.33 0z`} fill={i % 2 ? '#fff' : awn} />)}
          </g>
        ) : cut === 1 ? (
          <g {...line} strokeWidth="2">
            {Array.from({ length: 8 }, (_, i) => <rect key={i} x={i * 12} y="0" width="12" height={top + 16} fill={i % 2 ? '#fff' : awn} />)}
          </g>
        ) : (
          <path d={`M0 0h96v${top + 10}${Array.from({ length: 6 }, () => 'l-8 8l-8-8').join('')}z`} fill={awn} {...line} strokeWidth="2" />
        )}
        <path d={`M14 ${top + 78}l12-12 8 7 10-13 12 14 7-6 17 14`} fill="none" stroke={fg} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" opacity=".55" />
      </g>
      <path d={shape} transform="translate(48 56) scale(.86) translate(-48 -56)" fill="none" stroke={fg} strokeWidth="1.6" opacity=".35" vectorEffect="non-scaling-stroke" />
      <path d={shape} fill="none" {...line} strokeWidth="3" />
      <text x="48" y={top + 54} textAnchor="middle" fill={fg} fontSize={initials.length > 2 ? 25 : 31} fontWeight="800" letterSpacing="-.5">{initials}</text>
    </svg>
  );
}

export type ClaimStep = 'dates' | 'badge' | 'apply';

const FLAGS = [YEL, BLUE, RED, CYAN, YEL, BLUE, RED, CYAN, YEL];

/** A stall waiting for its organizer: the market's name on the board, a key on the hook, an empty stool. What sits on the counter follows the benefit picked. */
export function ClaimStall({ marketName, step }: { marketName: string; step: ClaimStep }) {
  return (
    <svg className="mppa-stall mpa-pt-stall" viewBox="0 0 320 240" aria-hidden="true" focusable="false">
      {/* Calgary behind, soft */}
      <path d="M0 222v-48h22v-18h18v66zM44 222v-34h20v34zM250 222v-62h18v-12h16v74zM286 222v-40h20v40z" fill="#cbdcf7" />
      <path d="M300 222l2-64h5l2 64zM294 150h20v9h-20z" fill="#cbdcf7" />
      <path d="M0 222h320" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="160" cy="224" rx="118" ry="5" fill={INK} opacity=".14" />

      {/* plant */}
      <g {...line}>
        <path d="M16 194c-8-14 0-30 10-34M28 194c-2-18 8-28 18-30M22 194c0-16-10-24-18-22" fill="none" stroke={LEAF} strokeWidth="3" />
        <path d="M14 194h24l-3 28H17z" fill={RED} />
      </g>

      {/* booth */}
      <g {...line} strokeWidth="3">
        <path d="M66 74v148M254 74v148" stroke={INK} strokeWidth="9" />
        <path d="M66 74v148M254 74v148" stroke={WOOD} strokeWidth="4" />
        <rect x="50" y="30" width="220" height="46" rx="10" fill={NIGHT} />
      </g>
      <rect x="71" y="76" width="178" height="84" fill="#fff" opacity=".75" />
      <path d="M71 100h178M71 124h178M71 148h178" stroke="#cbdcf7" strokeWidth="1.5" />
      <rect x="58" y="37" width="204" height="32" rx="6" fill="none" stroke={YEL} strokeWidth="1.2" opacity=".5" />
      <text x="160" y="59" textAnchor="middle" fill="#fff" fontSize={marketName.length > 20 ? 14 : 16} fontWeight="800">{clip(marketName, 26)}</text>

      {/* bunting */}
      <path d="M66 82Q160 98 254 82" fill="none" stroke={INK} strokeWidth="2" />
      {FLAGS.map((c, i) => {
        const t = (i + 0.5) / FLAGS.length, x = 66 + 188 * t, y = 82 + 32 * t * (1 - t);
        return <path key={i} className="mpa-pt-flag" style={{ animationDelay: `${i * 0.12}s` }} d={`M${f(x - 7)} ${f(y)}h14l-7 12z`} fill={c} {...line} strokeWidth="1.8" />;
      })}

      {/* key on a hook: the keys are waiting */}
      <g className="mpa-pt-key">
        <path d="M228 76v22" stroke={INK} strokeWidth="1.8" />
        <g {...line} strokeWidth="2.2">
          <circle cx="228" cy="104" r="7" fill={YEL} /><circle cx="228" cy="104" r="2.4" fill={NIGHT} />
          <path d="M228 111v16M228 121h5M228 126h4" fill="none" />
        </g>
      </g>

      {/* counter */}
      <g {...line} strokeWidth="3">
        <rect x="52" y="160" width="216" height="12" rx="4" fill={WOOD} />
        <path d="M60 172h200v50H60z" fill={YEL} />
      </g>
      <path d="M92 176v42M124 176v42M156 176v42M188 176v42M220 176v42" stroke={INK} strokeWidth="1.6" opacity=".25" />

      {/* the empty stool */}
      <g {...line} strokeWidth="2.6">
        <path d="M284 188l-8 34M304 188l8 34M280 208h28" fill="none" stroke={INK} />
        <rect x="274" y="182" width="40" height="8" rx="4" fill={BLUE} />
      </g>

      <g key={step} className="mppa-pop">
        {step === 'dates' ? (
          <g {...line}>
            <path d="M118 160l6-10h72l6 10z" fill={INK} />
            <rect x="120" y="102" width="80" height="52" rx="8" fill="#fff" />
            <path d="M120 120v-10q0-8 8-8h64q8 0 8 8v10z" fill={BLUE} />
            {[0, 1, 2, 3].map(x => [0, 1].map(y => <rect key={`${x}${y}`} x={128 + x * 17} y={126 + y * 13} width="12" height="9" rx="2" fill={x === 2 && y === 0 ? YEL : PAPER} strokeWidth="1.5" />))}
            <path d="M140 98v8M180 98v8" strokeWidth="4" />
            <path d="M166 129l3 3 5-6" fill="none" strokeWidth="2" />
          </g>
        ) : step === 'badge' ? (
          <g {...line}>
            <path d="M146 136l-10 24 12-4 7 10 7-22zM174 136l10 24-12-4-7 10-7-22z" fill={BLUE} />
            <path d={`M${Array.from({ length: 28 }, (_, i) => { const [x, y] = polar(160, 124, i % 2 ? 26 : 30, (i * 360) / 28); return `${f(x)} ${f(y)}`; }).join('L')}Z`} fill={YEL} />
            <circle cx="160" cy="124" r="19" fill={NIGHT} />
            <path d="M151 124l6 6 12-13" fill="none" stroke="#fff" strokeWidth="4.5" />
          </g>
        ) : (
          <g {...line}>
            <rect x="116" y="106" width="88" height="54" rx="6" fill={PAPER} transform="rotate(-7 160 133)" />
            <rect x="120" y="96" width="66" height="40" rx="3" fill="#fff" strokeWidth="2" />
            <path d="M130 108h36M130 116h44M130 124h28" stroke={INK} strokeWidth="2" opacity=".35" />
            <rect x="112" y="112" width="96" height="48" rx="6" fill="#fff" />
            <path d="M112 116l48 26 48-26" fill="none" />
            <circle cx="204" cy="112" r="11" fill={RED} /><path d="M204 107v10M199 112h10" stroke="#fff" strokeWidth="3" />
          </g>
        )}
      </g>
    </svg>
  );
}
