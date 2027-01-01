/**
 * Per-reader cover art for the weekly emails.
 *
 * Email HTML can't do much: no layered layout, no real type, no drawing. So the
 * one place a newsletter usually looks "designed" (the cover) is drawn here
 * instead, once per reader, as a PNG that travels inside the message as an
 * inline part (same cid: rules as the letterhead, see art.ts).
 *
 *   Monday   – the reader's own area: rings around home, every listed report
 *              pinned where it happened and numbered to match the list below,
 *              the count, the week-over-week change and the week's rhythm.
 *   Thursday – the CW pick as a ticket, with the listing's own photo when it
 *              has one, and the week's picks as a strip.
 *
 * Everything on the poster is also said in live text in the email, so a reader
 * with images off loses the drawing and nothing else. Any failure returns null
 * and the email falls back to its HTML cover.
 */

import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import satori from 'satori';
import type { ReactElement } from 'react';
import sharp from 'sharp';
import type { DigestSummary, ScoredIncident } from '../../src/lib/digest.js';
import { displayAreaName, formatDigestDistance, digestWeekKey } from '../../src/lib/digest.js';
import { weekDays, type DayCount } from '../../src/lib/digestInsights.js';
import { interestLabel, pickDistance, type PickItem } from '../../src/lib/eventPicks.js';
import { calgaryDateTimeFormat } from '../../src/lib/calgaryTz.js';
import type { IncidentCategory } from '../../src/types/index.js';
import type { InlineImage } from './send.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export const POSTER_CID = 'cw-poster';
/** Logical width in the email (shell 560 minus 36px gutters). Drawn at 2x. */
export const POSTER_W = 488;
const S = 2;
const W = POSTER_W * S;

export interface Poster {
  image: InlineImage;
  /** Logical size, as the <img> declares it. */
  width: number;
  height: number;
  alt: string;
}

const NAVY = '#06162F';
const BLUE = '#1554D1';
const SUN = '#FFDF4F';
const CYAN = '#87DCE8';
const CREAM = '#F2EFE8';

/** Same hues as the list's category edges, so a pin and its row match. */
export const PIN_TONE: Record<IncidentCategory, string> = {
  emergency: '#FF7A66',
  crime: '#FF7A66',
  traffic: '#FFC94D',
  infrastructure: '#4FD1C5',
  weather: '#C3D0DE',
};

type Fonts = Parameters<typeof satori>[1]['fonts'];
let fontsPromise: Promise<Fonts> | null = null;
function fonts(): Promise<Fonts> {
  if (!fontsPromise) {
    const f = (file: string) => readFile(join(ROOT, 'brand', 'fonts', file));
    fontsPromise = (async () => [
      { name: 'Bricolage', data: await f('bricolage-800.ttf'), weight: 800, style: 'normal' },
      { name: 'Bricolage', data: await f('bricolage-600.ttf'), weight: 600, style: 'normal' },
      { name: 'Condensed', data: await f('bricolage-condensed-800.ttf'), weight: 800, style: 'normal' },
      { name: 'Inter', data: await f('inter-400.ttf'), weight: 400, style: 'normal' },
      { name: 'Inter', data: await f('inter-600.ttf'), weight: 600, style: 'normal' },
      { name: 'Inter', data: await f('inter-800.ttf'), weight: 800, style: 'normal' },
    ] as Fonts)();
  }
  return fontsPromise;
}

let markPromise: Promise<string | null> | null = null;
function mark(): Promise<string | null> {
  if (!markPromise) {
    markPromise = readFile(join(ROOT, 'public/images/email/logo.png'))
      .then((b) => `data:image/png;base64,${b.toString('base64')}`)
      .catch(() => null);
  }
  return markPromise;
}

const fmt = (t: number, opts: Intl.DateTimeFormatOptions) =>
  calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', ...opts }).format(new Date(t));

const clip = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1).replace(/[\s,;:.–—-]+$/, '')}…`);

async function draw(node: ReactElement, height: number, alt: string, photo: boolean): Promise<Poster> {
  const svg = await satori(node, { width: W, height: height * S, fonts: await fonts() });
  const img = sharp(Buffer.from(svg));
  // A photo compresses terribly as PNG; flat art compresses beautifully.
  const bytes = photo
    ? await img.jpeg({ quality: 82, mozjpeg: true }).toBuffer()
    : await img.png({ compressionLevel: 9, palette: true, quality: 92 }).toBuffer();
  return {
    image: {
      cid: POSTER_CID,
      filename: photo ? 'cover.jpg' : 'cover.png',
      contentType: photo ? 'image/jpeg' : 'image/png',
      base64: bytes.toString('base64'),
    },
    width: POSTER_W,
    height,
    alt,
  };
}

/** Top row of every poster: the mark, the edition chip and the date. */
function Head({ chip, right, ink, chipBg, chipInk, logo }: { chip: string; right: string; ink: string; chipBg: string; chipInk: string; logo: string | null }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
        {logo ? <img src={logo} width={64} height={64} style={{ width: 64, height: 64, borderRadius: 32 }} /> : null}
        <div style={{ display: 'flex', background: chipBg, color: chipInk, borderRadius: 999, padding: '12px 24px', fontFamily: 'Inter', fontWeight: 800, fontSize: 26 }}>{chip}</div>
      </div>
      <div style={{ display: 'flex', fontFamily: 'Inter', fontWeight: 600, fontSize: 26, color: ink, opacity: 0.8 }}>{right}</div>
    </div>
  );
}

function titleSize(text: string, big = 150): number {
  const n = text.length;
  return n <= 8 ? big : n <= 11 ? big * 0.84 : n <= 14 ? big * 0.7 : n <= 18 ? big * 0.58 : big * 0.48;
}

// ── Monday ──────────────────────────────────────────────────────────────────

interface Pin { n: number; x: number; y: number; tone: string; old: boolean }

/** Metres east/north of home, the flat-earth way; fine inside 10 km. */
function offset(home: { lat: number; lng: number }, at: { lat: number; lng: number }) {
  const k = 111_320;
  return { east: (at.lng - home.lng) * k * Math.cos((home.lat * Math.PI) / 180), north: (at.lat - home.lat) * k };
}

/** Rings to draw and what to call them, for the ring we settled on. */
function ringMarks(ringM: number): Array<{ m: number; label: string }> {
  if (ringM <= 1_500) return [{ m: 400, label: '5 min' }, { m: 800, label: '10 min' }, { m: 1_200, label: '15 min walk' }];
  if (ringM <= 3_500) return [{ m: 1_000, label: '1 km' }, { m: 2_000, label: '2 km' }, { m: 3_000, label: '3 km' }];
  return [{ m: 2_500, label: '2.5 km' }, { m: 5_000, label: '5 km' }, { m: 10_000, label: '10 km' }];
}

/** Pins that landed on top of each other are nudged apart until readable. */
function spread(pins: Pin[], min: number, cx: number, cy: number, r: number) {
  for (let pass = 0; pass < 60; pass += 1) {
    let moved = false;
    for (let i = 0; i < pins.length; i += 1) {
      for (let j = i + 1; j < pins.length; j += 1) {
        const a = pins[i]; const b = pins[j];
        let dx = b.x - a.x; let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= min) continue;
        if (d < 0.01) { dx = 1; dy = 0.3; d = 1; }
        const push = (min - d) / 2;
        a.x -= (dx / d) * push; a.y -= (dy / d) * push;
        b.x += (dx / d) * push; b.y += (dy / d) * push;
        moved = true;
      }
    }
    for (const p of pins) {
      // Keep clear of the home dot and its label.
      const hx = p.x - cx; const hy = p.y - cy; const hd = Math.hypot(hx, hy);
      const clear = hy > 0 && Math.abs(hx) < 60 ? 80 : 50;
      if (hd < clear) {
        const ux = hd < 0.01 ? 0 : hx / hd; const uy = hd < 0.01 ? -1 : hy / hd;
        p.x = cx + ux * clear; p.y = cy + uy * clear; moved = true;
      }
      const d = Math.hypot(p.x - cx, p.y - cy);
      if (d > r) { p.x = cx + ((p.x - cx) / d) * r; p.y = cy + ((p.y - cy) / d) * r; }
    }
    if (!moved) break;
  }
}

/** Which listed reports get a pin, numbered as the list numbers them. */
export function posterPins(summary: DigestSummary): Map<string, number> {
  const out = new Map<string, number>();
  summary.highlights.forEach((item, i) => out.set(item.incident.id, i + 1));
  return out;
}

function Radar({ summary, width, height }: { summary: DigestSummary; width: number; height: number }) {
  const home = summary.home!;
  const ringM = summary.ringMetres ?? 1_200;
  const marks = ringMarks(ringM);
  const outer = marks[marks.length - 1].m;
  const cx = width / 2; const cy = height / 2;
  const R = Math.min(width, height) / 2 - 34;
  const numbers = posterPins(summary);
  const pins: Pin[] = summary.highlights
    .filter((h: ScoredIncident) => Number.isFinite(h.incident.lat) && Number.isFinite(h.incident.lng))
    .map((h) => {
      const o = offset(home, { lat: h.incident.lat, lng: h.incident.lng });
      return {
        n: numbers.get(h.incident.id) ?? 0,
        x: cx + (o.east / outer) * R,
        y: cy - (o.north / outer) * R,
        tone: PIN_TONE[h.incident.category],
        old: Boolean(h.contextOnly),
      };
    });
  spread(pins, 52, cx, cy, R + 8);

  // A loose street grid, the Calgary kind: mostly square, nothing geographic.
  const grid: ReactElement[] = [];
  for (let x = 24; x < width; x += 56) grid.push(<div key={`v${x}`} style={{ position: 'absolute', left: x, top: 0, width: 2, height, background: 'rgba(255,255,255,0.05)' }} />);
  for (let y = 20; y < height; y += 56) grid.push(<div key={`h${y}`} style={{ position: 'absolute', top: y, left: 0, height: 2, width, background: 'rgba(255,255,255,0.05)' }} />);

  return (
    <div style={{ display: 'flex', position: 'relative', width, height, borderRadius: 28, overflow: 'hidden', background: 'rgba(6,22,47,0.34)' }}>
      {grid}
      {marks.map((m, i) => {
        const r = (m.m / outer) * R;
        return (
          <div key={m.m} style={{ position: 'absolute', left: cx - r, top: cy - r, width: r * 2, height: r * 2, borderRadius: r, border: `${i === marks.length - 1 ? 3 : 2}px solid rgba(255,255,255,${i === marks.length - 1 ? 0.5 : 0.22})`, background: i === 0 ? 'rgba(255,223,79,0.08)' : 'transparent' }} />
        );
      })}
      {marks.map((m) => {
        const r = (m.m / outer) * R;
        return (
          <div key={`l${m.m}`} style={{ position: 'absolute', left: cx - 60, top: cy - r - 33, width: 120, justifyContent: 'center', display: 'flex', borderRadius: 8, padding: '4px 0', background: 'transparent', fontFamily: 'Inter', fontWeight: 600, fontSize: 19, color: 'rgba(255,255,255,0.8)' }}>{m.label}</div>
        );
      })}
      {/* home */}
      <div style={{ position: 'absolute', left: cx - 40, top: cy - 40, width: 80, height: 80, borderRadius: 40, background: 'rgba(255,223,79,0.22)' }} />
      <div style={{ position: 'absolute', left: cx - 18, top: cy - 18, width: 36, height: 36, borderRadius: 18, background: SUN, border: `5px solid ${NAVY}` }} />
      <div style={{ position: 'absolute', left: cx - 40, top: cy + 22, width: 80, justifyContent: 'center', display: 'flex', fontFamily: 'Inter', fontWeight: 800, fontSize: 20, color: SUN }}>Home</div>
      {pins.map((p) => (
        <div key={p.n} style={{
          position: 'absolute', left: p.x - 24, top: p.y - 24, width: 48, height: 48, borderRadius: 24,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: p.old ? NAVY : p.tone, border: `4px solid ${p.old ? p.tone : NAVY}`,
          fontFamily: 'Inter', fontWeight: 800, fontSize: 24, color: p.old ? p.tone : NAVY,
          boxShadow: '0 6px 16px rgba(0,0,0,0.35)',
        }}>{String(p.n)}</div>
      ))}
    </div>
  );
}

/** Seven little bars: when the week happened. */
function Rhythm({ days, ink, bar, hot }: { days: DayCount[]; ink: string; bar: string; hot: string }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  const top = days.filter((d) => d.count === max);
  const busiest = top.length === 1 && max > 1 ? top[0] : null;
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10 }}>
      {days.map((d, i) => (
        <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', width: 30, height: d.count ? Math.max(12, Math.round((d.count / max) * 84)) : 6, borderRadius: 6, background: d.count ? (d === busiest ? hot : bar) : 'rgba(255,255,255,0.18)' }} />
          <div style={{ display: 'flex', fontFamily: 'Inter', fontWeight: 800, fontSize: 18, color: ink, opacity: 0.75 }}>{d.label.slice(0, 1)}</div>
        </div>
      ))}
    </div>
  );
}

function deltaChip(summary: DigestSummary): string {
  if (summary.widenedToCity) return '';
  if (summary.previousTotal === 0 && summary.total === 0) return '';
  if (summary.delta === 0) return 'Same as last week';
  return `${summary.delta > 0 ? '+' : '−'}${Math.abs(summary.delta)} vs last week`;
}

/** Category tiles for a reader we can only place by community name. */
function Mix({ summary, width }: { summary: DigestSummary; width: number }) {
  const parts = summary.byCategory.slice(0, 4);
  return (
    <div style={{ display: 'flex', gap: 18, width }}>
      {parts.map((c) => (
        <div key={c.category} style={{ display: 'flex', flexDirection: 'column', flex: 1, borderRadius: 24, background: 'rgba(6,22,47,0.34)', padding: '26px 24px', borderTop: `10px solid ${PIN_TONE[c.category]}` }}>
          <div style={{ display: 'flex', fontFamily: 'Bricolage', fontWeight: 800, fontSize: 96, lineHeight: 1, color: CREAM }}>{String(c.count)}</div>
          <div style={{ display: 'flex', fontFamily: 'Inter', fontWeight: 800, fontSize: 24, color: CREAM, opacity: 0.85, paddingTop: 10 }}>{c.label}</div>
        </div>
      ))}
    </div>
  );
}

/** Busiest communities for a city-wide reader. */
function Areas({ summary, width }: { summary: DigestSummary; width: number }) {
  const rows = summary.topAreas.slice(0, 5);
  const max = rows[0]?.count || 1;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, width, borderRadius: 28, background: 'rgba(6,22,47,0.34)', padding: '28px 30px' }}>
      {rows.map((a, i) => (
        <div key={a.name} style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <div style={{ display: 'flex', width: 220, fontFamily: 'Inter', fontWeight: 800, fontSize: 26, color: CREAM }}>{clip(a.name, 15)}</div>
          <div style={{ display: 'flex', flex: 1, height: 30 }}>
            <div style={{ display: 'flex', width: `${Math.max(6, Math.round((a.count / max) * 100))}%`, height: 30, borderRadius: 8, background: i === 0 ? SUN : CYAN }} />
          </div>
          <div style={{ display: 'flex', width: 50, justifyContent: 'flex-end', fontFamily: 'Bricolage', fontWeight: 800, fontSize: 32, color: CREAM }}>{String(a.count)}</div>
        </div>
      ))}
    </div>
  );
}

export async function mondayPoster(summary: DigestSummary, options: { kicker?: string; ticket?: PickItem | null } = {}): Promise<Poster | null> {
  try {
    const logo = await mark();
    const kicker = options.kicker ?? 'Monday brief';
    const named = summary.areaName && summary.areaName !== 'your area';
    const area = summary.scope === 'city' ? 'Calgary' : named ? displayAreaName(summary.areaName) : 'Near home';
    const quiet = summary.quiet;
    const bg = quiet ? `linear-gradient(165deg, ${CYAN} 0%, #5FC4D4 100%)` : `linear-gradient(165deg, ${BLUE} 0%, #0F3FA8 52%, #0A2A6E 100%)`;
    const ink = quiet ? NAVY : '#FFFFFF';
    const where = summary.scope === 'city' ? 'across Calgary' : summary.ringLabel;
    const days = weekDays(summary);
    const delta = deltaChip(summary);
    const radar = summary.scope === 'home' && summary.home && (summary.highlights.length > 0 || quiet);
    const showMix = !radar && summary.scope === 'community' && summary.byCategory.length > 0;
    const showAreas = !radar && summary.scope === 'city' && summary.topAreas.length > 0;
    const visualH = radar ? 560 : showAreas ? 96 + Math.min(5, summary.topAreas.length) * 44 : showMix ? 190 : 0;
    const ticket = options.ticket ?? null;
    const innerW = W - 96;
    const height = Math.round((330 + visualH + (visualH ? 44 : 0) + 250 + (ticket ? 150 : 0)) / S);
    const titleLine = quiet ? 'A quiet week' : 'this week';
    const areaSize = titleSize(area);

    const node = (
      <div style={{ display: 'flex', flexDirection: 'column', width: W, height: height * S, background: bg, borderRadius: 40, padding: '44px 48px', fontFamily: 'Inter' }}>
        <Head chip={`${kicker} · ${fmt(summary.since, { day: 'numeric', month: 'short' })}–${fmt(summary.until, { day: 'numeric', month: 'short' })}`} right={`No. ${digestWeekKey(summary.until).split('W')[1]?.replace(/^0/, '') ?? ''}`} ink={ink} chipBg={quiet ? NAVY : SUN} chipInk={quiet ? SUN : NAVY} logo={logo} />
        <div style={{ display: 'flex', flexDirection: 'column', paddingTop: 34 }}>
          <div style={{ display: 'flex', fontFamily: 'Bricolage', fontWeight: 800, fontSize: areaSize, lineHeight: 0.9, letterSpacing: -areaSize * 0.035, color: ink }}>{area}</div>
          <div style={{ display: 'flex', fontFamily: 'Bricolage', fontWeight: 800, fontSize: 78, lineHeight: 1, letterSpacing: -2, color: quiet ? NAVY : SUN, paddingTop: 8, opacity: quiet ? 0.7 : 1 }}>{titleLine}</div>
        </div>
        {radar ? <div style={{ display: 'flex', marginTop: 44 }}><Radar summary={summary} width={innerW} height={560} /></div> : null}
        {showMix ? <div style={{ display: 'flex', marginTop: 44 }}><Mix summary={summary} width={innerW} /></div> : null}
        {showAreas ? <div style={{ display: 'flex', marginTop: 44 }}><Areas summary={summary} width={innerW} /></div> : null}
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 30 }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 26 }}>
            <div style={{ display: 'flex', fontFamily: 'Bricolage', fontWeight: 800, fontSize: 200, lineHeight: 0.78, letterSpacing: -8, color: ink }}>{String(summary.total)}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingBottom: 4 }}>
              <div style={{ display: 'flex', width: 330, fontFamily: 'Inter', fontWeight: 800, fontSize: 30, lineHeight: 1.2, color: ink }}>{`${summary.total === 1 ? 'report' : 'reports'} ${where}`.replace(/-/g, '\u2011')}</div>
              {delta ? <div style={{ display: 'flex' }}><div style={{ display: 'flex', borderRadius: 999, padding: '9px 18px', background: quiet ? 'rgba(6,22,47,0.12)' : 'rgba(255,255,255,0.16)', fontFamily: 'Inter', fontWeight: 800, fontSize: 22, color: ink }}>{delta}</div></div> : null}
            </div>
          </div>
          <Rhythm days={days} ink={ink} bar={quiet ? 'rgba(6,22,47,0.35)' : 'rgba(255,255,255,0.55)'} hot={quiet ? NAVY : SUN} />
        </div>
        {ticket ? <TicketStrip item={ticket} /> : null}
      </div>
    );
    const alt = quiet
      ? `${area}: a quiet week, nothing reported ${where}.`
      : `${area} this week: ${summary.total} ${summary.total === 1 ? 'report' : 'reports'} ${where}${radar ? ', pinned on a map around home and numbered to match the list below' : ''}.`;
    return await draw(node, height, alt, false);
  } catch (error) {
    console.error('[poster] Monday cover failed; using the HTML cover:', error);
    return null;
  }
}

/** One line at the foot of the combined cover: this week's pick. */
function TicketStrip({ item }: { item: PickItem }) {
  const start = Date.parse(item.start);
  return (
    <div style={{ display: 'flex', alignItems: 'center', marginTop: 30, borderRadius: 24, background: SUN, padding: '20px 26px', gap: 24 }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 86, paddingRight: 22, borderRight: `3px dashed rgba(6,22,47,0.35)` }}>
        <div style={{ display: 'flex', fontFamily: 'Inter', fontWeight: 800, fontSize: 20, color: NAVY }}>{fmt(start, { weekday: 'short' })}</div>
        <div style={{ display: 'flex', fontFamily: 'Bricolage', fontWeight: 800, fontSize: 56, lineHeight: 1, color: NAVY }}>{fmt(start, { day: 'numeric' })}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
        <div style={{ display: 'flex', fontFamily: 'Inter', fontWeight: 800, fontSize: 20, color: NAVY, opacity: 0.7 }}>Pick of the week</div>
        <div style={{ display: 'flex', fontFamily: 'Bricolage', fontWeight: 800, fontSize: 36, lineHeight: 1.1, color: NAVY }}>{clip(item.title, 38)}</div>
      </div>
    </div>
  );
}

// ── Thursday ────────────────────────────────────────────────────────────────

async function photoBytes(src: string): Promise<Buffer | null> {
  try {
    const own = src.match(/^https:\/\/(?:www\.)?calgarywatch\.ca(\/[^?#]*)/);
    if (own || src.startsWith('/')) return await readFile(join(ROOT, 'public', decodeURIComponent(own ? own[1] : src.split('?')[0])));
    if (!/^https:\/\//.test(src)) return null;
    const res = await fetch(src, { headers: { 'user-agent': 'CalgaryWatchBot/1.0 (+https://calgarywatch.ca)' }, signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 4_000 && buf.length < 15 * 1024 * 1024 ? buf : null;
  } catch {
    return null;
  }
}

const photoCache = new Map<string, Promise<string | null>>();
/** The listing photo, cropped to the ticket's window. One fetch per run per photo. */
function ticketPhoto(src: string | undefined, w: number, h: number): Promise<string | null> {
  if (!src) return Promise.resolve(null);
  const key = `${src}|${w}x${h}`;
  if (!photoCache.has(key)) {
    photoCache.set(key, (async () => {
      const bytes = await photoBytes(src);
      if (!bytes) return null;
      try {
        const meta = await sharp(bytes).metadata();
        if ((meta.width ?? 0) < 300 || (meta.height ?? 0) < 200) return null;
        const out = await sharp(bytes).resize(w, h, { fit: 'cover', position: sharp.strategy.attention }).jpeg({ quality: 84 }).toBuffer();
        return `data:image/jpeg;base64,${out.toString('base64')}`;
      } catch {
        return null;
      }
    })());
  }
  return photoCache.get(key)!;
}

export interface ThursdayPosterOptions {
  hero?: PickItem | null;
  label: string;
  title: string;
  sub: string;
  count: number;
  countLabel: string;
  days?: DayCount[];
  at: number;
  kicker?: string;
  /** Yellow for Thursday; the combined email never calls this. */
  tone?: 'sun' | 'cream';
}

export async function thursdayPoster(o: ThursdayPosterOptions): Promise<Poster | null> {
  try {
    const logo = await mark();
    const bg = o.tone === 'cream' ? CREAM : `linear-gradient(170deg, ${SUN} 0%, #FFD23F 100%)`;
    const innerW = W - 96;
    const photoH = 420;
    const photo = o.hero ? await ticketPhoto(o.hero.image, innerW, photoH) : null;
    const hero = o.hero ?? null;
    const ticketH = hero ? (photo ? photoH : 0) + 330 : 0;
    const titleSz = titleSize(o.title, 120);
    const lines = Math.min(2, Math.ceil((Math.min(o.title.length, 34) * 0.5 * titleSz) / innerW));
    const height = Math.round((88 + 64 + 30 + lines * titleSz * 0.92 + 16 + 40 + (hero ? 40 + ticketH : 0) + 30 + 150 + 8) / S);
    const start = hero ? Date.parse(hero.start) : 0;
    const why = hero ? hero.matched.filter((m) => m !== 'free').slice(0, 2).map((m) => interestLabel(m)) : [];
    const chips = hero ? [
      why.length ? `Because you like ${why.join(' and ').toLowerCase()}` : '',
      hero.free ? 'Free' : '',
      hero.distanceM !== null && hero.distanceM < 3000 ? 'Close to home' : '',
    ].filter(Boolean).slice(0, 2) : [];
    const where = hero ? [hero.venue || hero.neighbourhood || hero.organizer, pickDistance(hero.distanceM)].filter(Boolean).join(' · ') : '';
    const days = o.days ?? [];

    const node = (
      <div style={{ display: 'flex', flexDirection: 'column', width: W, height: height * S, background: bg, borderRadius: 40, padding: '44px 48px', fontFamily: 'Inter' }}>
        <Head chip={`${o.kicker ?? 'Thursday picks'} · ${fmt(o.at, { weekday: 'short', day: 'numeric', month: 'short' })}`} right={`No. ${digestWeekKey(o.at).split('W')[1]?.replace(/^0/, '') ?? ''}`} ink={NAVY} chipBg={NAVY} chipInk={SUN} logo={logo} />
        <div style={{ display: 'flex', flexDirection: 'column', paddingTop: 30 }}>
          <div style={{ display: 'flex', fontFamily: 'Bricolage', fontWeight: 800, fontSize: titleSz, lineHeight: 0.92, letterSpacing: -titleSz * 0.035, color: NAVY }}>{clip(o.title, 34)}</div>
          <div style={{ display: 'flex', fontFamily: 'Inter', fontWeight: 600, fontSize: 30, color: NAVY, opacity: 0.75, paddingTop: 16 }}>{o.sub}</div>
        </div>
        {hero ? (
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 40, borderRadius: 30, background: NAVY, overflow: 'hidden', boxShadow: '0 24px 50px rgba(6,22,47,0.28)' }}>
            {photo ? (
              <div style={{ display: 'flex', position: 'relative', width: innerW, height: photoH }}>
                <img src={photo} width={innerW} height={photoH} style={{ width: innerW, height: photoH, objectFit: 'cover' }} />
                <div style={{ position: 'absolute', left: 24, top: 24, display: 'flex', borderRadius: 999, padding: '10px 20px', background: SUN, fontFamily: 'Inter', fontWeight: 800, fontSize: 22, color: NAVY }}>{o.label}</div>
              </div>
            ) : null}
            <div style={{ display: 'flex', position: 'relative', height: 330 }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: 200, background: '#0E2242' }}>
                <div style={{ display: 'flex', fontFamily: 'Inter', fontWeight: 800, fontSize: 26, color: SUN }}>{fmt(start, { weekday: 'short' })}</div>
                <div style={{ display: 'flex', fontFamily: 'Bricolage', fontWeight: 800, fontSize: 120, lineHeight: 1, color: CREAM, letterSpacing: -4 }}>{fmt(start, { day: 'numeric' })}</div>
                <div style={{ display: 'flex', fontFamily: 'Inter', fontWeight: 800, fontSize: 24, color: CREAM, opacity: 0.8 }}>{fmt(start, { month: 'short' })}</div>
                <div style={{ display: 'flex', fontFamily: 'Inter', fontWeight: 600, fontSize: 22, color: CYAN, paddingTop: 10 }}>{fmt(start, { hour: 'numeric', minute: '2-digit' }).replace(':00', '').replace(/\s?([ap])\.?m\.?/i, ' $1m')}</div>
              </div>
              {/* perforation: notches at both ends and a dashed seam */}
              <div style={{ display: 'flex', width: 0, borderLeft: `4px dashed rgba(242,239,232,0.28)`, margin: '26px 0' }} />
              {!photo ? <div style={{ position: 'absolute', left: 184, top: -18, width: 36, height: 36, borderRadius: 18, background: o.tone === 'cream' ? CREAM : SUN }} /> : null}
              <div style={{ position: 'absolute', left: 184, bottom: -18, width: 36, height: 36, borderRadius: 18, background: o.tone === 'cream' ? CREAM : '#FFD23F' }} />
              <div style={{ display: 'flex', flexDirection: 'column', flex: 1, padding: '34px 36px' }}>
                {!photo ? <div style={{ display: 'flex' }}><div style={{ display: 'flex', borderRadius: 999, padding: '9px 18px', background: SUN, fontFamily: 'Inter', fontWeight: 800, fontSize: 20, color: NAVY }}>{o.label}</div></div> : null}
                <div style={{ display: 'flex', fontFamily: 'Bricolage', fontWeight: 800, fontSize: hero.title.length > 34 ? 44 : 54, lineHeight: 1.04, letterSpacing: -1.5, color: CREAM, paddingTop: photo ? 0 : 18 }}>{clip(hero.title, 60)}</div>
                {where ? <div style={{ display: 'flex', fontFamily: 'Inter', fontWeight: 600, fontSize: 24, color: '#C9D6E4', paddingTop: 12 }}>{clip(where, 48)}</div> : null}
                <div style={{ display: 'flex', gap: 12, marginTop: 'auto', flexWrap: 'wrap' }}>
                  {chips.map((c) => <div key={c} style={{ display: 'flex', borderRadius: 999, padding: '9px 18px', border: `2px solid ${CYAN}`, fontFamily: 'Inter', fontWeight: 800, fontSize: 20, color: CYAN }}>{c}</div>)}
                </div>
              </div>
            </div>
          </div>
        ) : null}
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 30 }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 24 }}>
            <div style={{ display: 'flex', fontFamily: 'Bricolage', fontWeight: 800, fontSize: 190, lineHeight: 0.78, letterSpacing: -8, color: NAVY }}>{String(o.count)}</div>
            <div style={{ display: 'flex', width: 260, fontFamily: 'Inter', fontWeight: 800, fontSize: 30, lineHeight: 1.2, color: NAVY, paddingBottom: 4 }}>{o.countLabel}</div>
          </div>
          {days.length ? <Rhythm days={days} ink={NAVY} bar="rgba(6,22,47,0.35)" hot={NAVY} /> : null}
        </div>
      </div>
    );
    const alt = hero
      ? `${o.title}. ${o.label}: ${hero.title}, ${fmt(start, { weekday: 'long', month: 'long', day: 'numeric' })}${where ? `, ${where}` : ''}.`
      : `${o.title}. ${o.count} ${o.countLabel}.`;
    return await draw(node, height, alt, Boolean(photo));
  } catch (error) {
    console.error('[poster] Thursday cover failed; using the HTML cover:', error);
    return null;
  }
}

/** The <img> tag for a poster, full column width. */
export function posterTag(poster: Poster): string {
  return `<img src="cid:${poster.image.cid}" width="${poster.width}" height="${poster.height}" alt="${poster.alt.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"`
    + ` style="display:block;width:100%;max-width:${poster.width}px;height:auto;border:0;border-radius:20px;">`;
}

export { formatDigestDistance };
