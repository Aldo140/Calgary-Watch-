// CalgaryDaily's post designs (rebrand, Dec 2026): near-black ground, one yellow,
// white sentence-case headlines in Bricolage, and the "C + tower" mark (a yellow C
// with the Calgary Tower inside it) in the top-right corner of every post.
// Every post reads the same way, like the big Calgary pages: one small yellow
// series chip top left, the mark top right, a short headline, little else.
// OUR TAKE flips to a yellow ground so opinion never reads as news; photo posts
// put a credited, openly licensed photo full bleed.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PostImageText, PostTemplate } from '../../../src/types/ops';
import { ROOT } from './brand';
import { photoData } from './photos';

/** Bump when the look changes: queued program-drafted posts in an older design are redrawn before they
 *  publish. Hand-built, partner and custom posts (fingerprint partner|, custom| or |draft|) are never
 *  re-rendered, so client-approved images stay exactly as approved. 5 = Dec 26 2026 listing redesign. */
export const DAILY_DESIGN_VERSION = 5;

export const DAILY = {
  black: '#0D0D0D',
  panel: '#1A1A1A',
  yellow: '#FFD23F',
  white: '#FFFFFF',
  muted: '#A3A3A3',
  rule: '#FFFFFF24',
} as const;

const cache = new Map<string, string>();
function dataUri(relPath: string, type: string): string {
  if (!cache.has(relPath)) cache.set(relPath, `data:${type};base64,${readFileSync(join(ROOT, relPath)).toString('base64')}`);
  return cache.get(relPath)!;
}
const photo = (p: NonNullable<PostImageText['photo']>) =>
  p.file ? dataUri(p.file, p.file.endsWith('.png') ? 'image/png' : 'image/jpeg') : photoData(p.url ?? '') ?? '';

/** The mark: a yellow C with the Calgary Tower standing inside it. `ground` fills the square behind it. */
export function markSvg(c: string = DAILY.yellow, ground: string | null = DAILY.black): string {
  const bg = ground ? `<rect width="100" height="100" fill="${ground}"/>` : '';
  const cut = ground ?? DAILY.black;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">${bg}`
    + `<path d="M71 30 A27 27 0 1 0 71 70" stroke="${c}" stroke-width="13" fill="none"/>`
    + `<path d="M55.75 72 L57 51 L59 51 L60.25 72 Z" fill="${c}"/>`
    + `<path d="M52.5 47 Q58 44.5 63.5 47 L62.5 51 L53.5 51 Z" fill="${c}"/>`
    + `<rect x="54" y="48.2" width="8" height="0.8" fill="${cut}"/>`
    + `<rect x="57.5" y="41" width="1" height="4.5" fill="${c}"/></svg>`;
}
const svgUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

function Mark({ size = 84, color = DAILY.yellow, ground = DAILY.black as string }: { size?: number; color?: string; ground?: string }) {
  return <img src={svgUri(markSvg(color, ground))} width={size} height={size} style={{ borderRadius: size }} />;
}

function Top({ tag, chipBg, chipInk, markColor }: { tag: string; chipBg?: string; chipInk?: string; markColor?: string; markGround?: string }) {
  // Same corner layout as every other post: the lockup top left, the series chip top right.
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '48px 52px 0' }}>
      <Lockup ink={markColor === DAILY.black ? DAILY.black : DAILY.white} />
      <YChip text={tag} bg={chipBg} ink={chipInk} />
    </div>
  );
}

function Bottom({ left, right, ink = DAILY.muted, accent = DAILY.yellow }: { left: string; right?: string; ink?: string; accent?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 24, padding: '0 64px 52px' }}>
      <div style={{ display: 'flex', flex: 1, fontFamily: 'Inter', fontWeight: 600, fontSize: 24, lineHeight: 1.3, color: ink }}>{left}</div>
      <div style={{ display: 'flex', fontFamily: 'Inter', fontWeight: 800, fontSize: 26, color: accent }}>{right ?? '@calgarydaily'}</div>
    </div>
  );
}

const headlineSize = (t: string, big = 118) => (t.length <= 20 ? big : t.length <= 36 ? 96 : t.length <= 56 ? 80 : 66);

function Headline({ text, color = DAILY.white, size }: { text: string; color?: string; size?: number }) {
  return (
    <div style={{ display: 'flex', fontFamily: 'Bricolage', fontWeight: 800, fontSize: size ?? headlineSize(text), lineHeight: 1.0, letterSpacing: -2.5, color }}>
      {text}
    </div>
  );
}

function Stats({ lines, value, label, rule }: { lines: string[]; value: string; label: string; rule: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', marginTop: 40 }}>
      {lines.map((line, i) => {
        const [v, l] = line.split('|');
        return (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 28, borderTop: `2px solid ${rule}`, padding: '18px 0' }}>
            <div style={{ display: 'flex', width: 330, flexShrink: 0, fontFamily: 'Bricolage', fontWeight: 800, fontSize: v.length > 7 ? 60 : 78, letterSpacing: -2, color: value }}>{v}</div>
            <div style={{ display: 'flex', flex: 1, fontFamily: 'Inter', fontWeight: 600, fontSize: 33, lineHeight: 1.2, color: label }}>{l ?? ''}</div>
          </div>
        );
      })}
    </div>
  );
}

/** The black card every news, event and slide post sits on. */
function Card({ tag, children, footer, right, center = true }: { tag: string; children: React.ReactNode; footer: string; right?: string; center?: boolean }) {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: DAILY.black }}>
      <Top tag={tag} />
      <div style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, justifyContent: center ? 'center' : 'flex-start', padding: center ? '0 64px' : '72px 64px 0' }}>
        {children}
      </div>
      <Bottom left={footer} right={right} />
    </div>
  );
}

function EventCard({ text }: { text: PostImageText }) {
  return (
    <Card tag={text.eyebrow} footer={text.footer || 'Dates checked with the organizer'}>
      <Headline text={text.headline} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 44 }}>
        {text.details.map((line, i) => (
          <div key={i} style={{ display: 'flex', fontFamily: 'Inter', fontWeight: i === 0 ? 800 : 600, fontSize: i === 0 ? 44 : 36, color: i === 0 ? DAILY.yellow : DAILY.white }}>
            {line}
          </div>
        ))}
      </div>
    </Card>
  );
}

function NewsCard({ text }: { text: PostImageText }) {
  return (
    <Card tag={text.eyebrow} footer={text.footer}>
      <Headline text={text.headline} size={text.headline.length > 48 ? 76 : 92} />
      <Stats lines={text.details} value={DAILY.yellow} label={DAILY.white} rule={DAILY.rule} />
    </Card>
  );
}

function SlideCard({ text }: { text: PostImageText }) {
  const [source, counter] = text.footer.split('||');
  const stats = text.details.some(d => d.includes('|'));
  const huge = text.headline.length <= 6;
  return (
    <Card tag={text.eyebrow} footer={source} right={counter}>
      <Headline text={text.headline} color={huge ? DAILY.yellow : DAILY.white} size={huge ? 280 : text.headline.length > 30 ? 84 : 120} />
      {stats
        ? <Stats lines={text.details} value={DAILY.yellow} label={DAILY.white} rule={DAILY.rule} />
        : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22, marginTop: 36 }}>
            {text.details.map((p, i) => (
              <div key={i} style={{ display: 'flex', fontFamily: 'Inter', fontWeight: i === 0 ? 800 : 400, fontSize: p.length > 150 ? 36 : 40, lineHeight: 1.32, color: i === 0 ? DAILY.white : '#D9D9D9' }}>{p}</div>
            ))}
          </div>
        )}
    </Card>
  );
}

/** Opinion: yellow ground, black type, black chip. Unmistakably not news. */
function TakeCard({ text }: { text: PostImageText }) {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: DAILY.yellow }}>
      <Top tag={text.eyebrow} chipBg={DAILY.black} chipInk={DAILY.yellow} markColor={DAILY.black} markGround={DAILY.yellow} />
      <div style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, justifyContent: 'center', padding: '0 64px' }}>
        <Headline text={text.headline} color={DAILY.black} size={text.headline.length > 60 ? 76 : 90} />
        <Stats lines={text.details} value={DAILY.black} label={DAILY.black} rule="#0D0D0D2E" />
      </div>
      <Bottom left={text.footer} ink="#0D0D0DB3" accent={DAILY.black} />
    </div>
  );
}

/** Full-bleed photo, fading to black at the foot, the story over the fade. */
function PhotoCard({ text }: { text: PostImageText }) {
  const p = text.photo!;
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: DAILY.black, position: 'relative' }}>
      <img src={photo(p)} width={1080} height={1350} style={{ position: 'absolute', left: 0, top: 0, objectFit: 'cover', objectPosition: p.focus ?? 'center' }} />
      <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, width: 1080, height: 1350, backgroundImage: 'linear-gradient(180deg, #0000008C 0%, #00000000 20%, #00000000 42%, #0D0D0DCC 68%, #0D0D0D 88%)' }} />
      <div style={{ display: 'flex', position: 'absolute', right: 64, top: 160, fontFamily: 'Inter', fontWeight: 600, fontSize: 19, color: '#FFFFFFCC' }}>{p.credit}</div>
      <Top tag={text.eyebrow} />
      <div style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, justifyContent: 'flex-end', padding: '0 64px 40px' }}>
        <Headline text={text.headline} size={text.headline.length > 34 ? 80 : 100} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 24 }}>
          {text.details.map((line, i) => (
            <div key={i} style={{ display: 'flex', fontFamily: 'Inter', fontWeight: i === 0 ? 800 : 600, fontSize: i === 0 ? 40 : 34, color: i === 0 ? DAILY.yellow : DAILY.white }}>{line}</div>
          ))}
        </div>
      </div>
      <Bottom left={text.footer} />
    </div>
  );
}

// ── Listing posts (Dec 26 2026 redesign) ──────────────────────────────────────
// The automatic posts now share the look of the hand-built @calgarydaily series
// (Dec 15 headline system): the C + tower lockup with the wordmark top left, a
// solid yellow chip top right, condensed caps headlines with one yellow word,
// a real photo wherever there is one, and the solid yellow band at the foot that
// says where to go next. No thin rules, no mono labels, no empty black squares.

/** "Name|meta" lines; older queued posts use "time · name". */
function splitLine(line: string): [string, string] {
  if (line.includes('|')) { const [a, b] = line.split('|'); return [a, b ?? '']; }
  const [when, ...rest] = line.split(' · ');
  return rest.length ? [rest.join(' · '), when] : [line, ''];
}

const COND = 'BricolageCondensed';

/** The C + tower mark with the two-line wordmark beside it. */
export function Lockup({ ink = DAILY.white, size = 74 }: { ink?: string; size?: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <img src={svgUri(markSvg())} width={size} height={size} style={{ borderRadius: Math.round(size / 4) }} />
      <div style={{ display: 'flex', flexDirection: 'column', fontFamily: COND, fontWeight: 800, fontSize: Math.round(size * 0.54), lineHeight: 0.88, textShadow: '0 2px 12px rgba(0,0,0,0.55)' }}>
        <span style={{ color: ink }}>CALGARY</span>
        <span style={{ color: DAILY.yellow }}>DAILY</span>
      </div>
    </div>
  );
}

/** Solid yellow series chip, top right; the square bottom-left corner points at the story. */
function YChip({ text, bg = DAILY.yellow, ink = DAILY.black }: { text: string; bg?: string; ink?: string }) {
  return text ? (
    <div style={{ display: 'flex', fontFamily: COND, fontWeight: 800, fontSize: 36, lineHeight: 1, textTransform: 'uppercase', color: ink, background: bg, padding: '14px 22px 12px', borderRadius: '12px 12px 12px 0' }}>{text}</div>
  ) : <div style={{ display: 'flex' }} />;
}

function TopBar({ chip }: { chip: string }) {
  return (
    <div style={{ display: 'flex', position: 'absolute', left: 52, right: 52, top: 48, justifyContent: 'space-between', alignItems: 'center' }}>
      <Lockup />
      <YChip text={chip} />
    </div>
  );
}

const ARROW = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><path d="M20 7 V31 M10 22 L20 32 L30 22" stroke="${DAILY.yellow}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** The solid yellow band: where to go next on the left, who listed it on the right. */
function Band({ title, sub, label, value }: { title: string; sub: string; label?: string; value?: string }) {
  return (
    <div style={{ display: 'flex', position: 'absolute', left: 0, right: 0, bottom: 0, height: 136, background: DAILY.yellow, alignItems: 'center', justifyContent: 'space-between', padding: '0 52px', gap: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        <div style={{ display: 'flex', width: 76, height: 76, borderRadius: 76, background: DAILY.black, alignItems: 'center', justifyContent: 'center' }}>
          <img src={svgUri(ARROW)} width={40} height={40} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontFamily: COND, fontWeight: 800, fontSize: 44, lineHeight: 0.92, color: DAILY.black, textTransform: 'uppercase' }}>{title}</div>
          <div style={{ display: 'flex', marginTop: 6, fontFamily: 'Inter', fontWeight: 600, fontSize: 21, color: '#0D0D0DB8' }}>{sub}</div>
        </div>
      </div>
      {value ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', maxWidth: 380 }}>
          {label ? <div style={{ display: 'flex', fontFamily: 'Inter', fontWeight: 600, fontSize: 19, color: '#0D0D0D9E' }}>{label}</div> : null}
          <div style={{ display: 'flex', marginTop: 4, fontFamily: COND, fontWeight: 800, fontSize: 30, lineHeight: 1.02, color: DAILY.black, textTransform: 'uppercase', textAlign: 'right' }}>{value}</div>
        </div>
      ) : null}
    </div>
  );
}

/** Condensed caps headline; the words in `accent` (or the first word when accent is true) go yellow. */
function CapsHeadline({ text, size, accent = false, color = DAILY.white }: { text: string; size: number; accent?: boolean | string; color?: string }) {
  const words = text.toUpperCase().split(/\s+/).filter(Boolean);
  const hit = typeof accent === 'string' ? new Set(accent.toUpperCase().split(/\s+/)) : null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', fontFamily: COND, fontWeight: 800, fontSize: size, lineHeight: 0.9, color }}>
      {words.map((w, i) => (
        <span key={i} style={{ color: (accent === true && i === 0) || hit?.has(w) ? DAILY.yellow : color, marginRight: i < words.length - 1 ? size * 0.22 : 0 }}>{w}</span>
      ))}
    </div>
  );
}

const capsSize = (t: string, big = 128) => (t.length <= 14 ? big : t.length <= 22 ? Math.round(big * 0.86) : t.length <= 34 ? Math.round(big * 0.74) : t.length <= 48 ? Math.round(big * 0.64) : Math.round(big * 0.56));

/** A credited photo with the house fade: dark at the top for the lockup, black at the foot for the type. */
function PhotoLayer({ p, height }: { p: NonNullable<PostImageText['photo']>; height: number }) {
  return (
    <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, width: 1080, height }}>
      <img src={photo(p)} width={1080} height={height} style={{ position: 'absolute', left: 0, top: 0, objectFit: 'cover', objectPosition: p.focus ?? 'center' }} />
      <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, width: 1080, height: height + 2, backgroundImage: 'linear-gradient(180deg, #000000B8 0%, #00000000 24%, #00000000 46%, #0D0D0DD1 78%, #0D0D0D 100%)' }} />
    </div>
  );
}

function Credit({ text, bottom }: { text?: string; bottom: number }) {
  return text ? <div style={{ display: 'flex', position: 'absolute', right: 52, bottom, fontFamily: 'Inter', fontWeight: 600, fontSize: 16, color: '#FFFFFF80' }}>{text}</div> : null;
}

/** "7:30 pm · Southern Alberta Jubilee · free" → ["7:30 PM", "Southern Alberta Jubilee · free"]. */
function whenAndWhere(meta: string): [string, string] {
  const [first, ...rest] = meta.split(' · ');
  return /\d|today|tonight|mon|tue|wed|thu|fri|sat|sun|all day/i.test(first) ? [first, rest.join(' · ')] : ['', meta];
}

/** The listing roundup (Today, Tonight, This weekend, Date night): a photo header and a clean timetable. */
function NotesRoundup({ text }: { text: PostImageText }) {
  const lines = text.details.map(splitLine).slice(0, 5);
  const many = lines.length > 4;
  const headerH = lines.length ? (many ? 520 : 600) : 1214;
  const rowName = many ? 34 : 38;
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: DAILY.black }}>
      {text.photo ? <PhotoLayer p={text.photo} height={headerH} /> : null}
      <TopBar chip={text.eyebrow} />
      <div style={{ display: 'flex', flexDirection: 'column', position: 'absolute', left: 52, right: 52, top: lines.length ? headerH - (many ? 150 : 170) : 760 }}>
        <CapsHeadline text={text.headline} size={capsSize(text.headline, lines.length ? (many ? 128 : 140) : 170)} accent />
        {!lines.length && text.blurb ? <div style={{ display: 'flex', marginTop: 24, fontFamily: 'Inter', fontWeight: 600, fontSize: 40, color: '#E6E6E6' }}>{text.blurb}</div> : null}
      </div>
      {lines.length ? (
        <div style={{ display: 'flex', flexDirection: 'column', position: 'absolute', left: 52, right: 52, top: headerH + 26, gap: many ? 16 : 22 }}>
          {lines.map(([name, meta], i) => {
            const [when, where] = whenAndWhere(meta);
            return (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 26, background: '#171717', borderRadius: 18, padding: many ? '14px 24px' : '18px 26px' }}>
                <div style={{ display: 'flex', width: 200, flexShrink: 0, fontFamily: COND, fontWeight: 800, fontSize: when.length > 11 ? 32 : when.length > 8 ? 40 : 50, lineHeight: 0.95, color: DAILY.yellow, textTransform: 'uppercase' }}>{when || String(i + 1)}</div>
                <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                  <div style={{ display: 'flex', fontFamily: 'Inter', fontWeight: 800, fontSize: rowName, lineHeight: 1.12, color: DAILY.white }}>{name}</div>
                  {where ? <div style={{ display: 'flex', marginTop: 4, fontFamily: 'Inter', fontWeight: 600, fontSize: 25, color: DAILY.muted }}>{where}</div> : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
      {text.photo ? <Credit text={text.photo.credit} bottom={lines.length ? 1350 - headerH + 18 : 156} /> : null}
      <Band title={text.footer && /calgarywatch/i.test(text.footer) ? 'Full list on CalgaryWatch' : 'Full list on CalgaryWatch'} sub="Link in bio · times checked with each organizer" value="@calgarydaily" />
    </div>
  );
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** "Fri, Dec 11 · 7 pm" → { day: "11", month: "DEC" }, when the first detail carries a date. */
function dateOf(line: string | undefined): { day: string; month: string } | null {
  const m = line?.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})\b/i);
  if (!m) return null;
  const month = MONTHS.find(x => m[1].toUpperCase().startsWith(x)) ?? m[1].toUpperCase();
  return { day: m[2], month };
}

/** "7:30 pm" → { day: "7:30", month: "PM" }: Tonight slides carry a time, not a date. */
function timeOf(line: string | undefined): { day: string; month: string } | null {
  const m = line?.match(/\b(\d{1,2}(?::\d{2})?)\s*(am|pm)\b/i);
  return m ? { day: m[1], month: m[2].toUpperCase() } : null;
}

/** The logo's open C as a big ring (opening on the right, tower in the gap), for a date or a number. */
function RingBadge({ big, small, size = 360 }: { big: string; small: string; size?: number }) {
  const ring = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="${DAILY.black}"/><path d="M80 26 A40 40 0 1 0 80 74" stroke="${DAILY.yellow}" stroke-width="9" fill="none"/><path d="M88.6 62 L89.2 46 L90.4 46 L91 62 Z" fill="${DAILY.yellow}"/><path d="M86.8 43.5 Q89.8 42 92.8 43.5 L92.2 46 L87.4 46 Z" fill="${DAILY.yellow}"/><rect x="89.6" y="38.5" width="0.6" height="3.2" fill="${DAILY.yellow}"/></svg>`;
  return (
    <div style={{ display: 'flex', position: 'relative', width: size, height: size }}>
      <img src={svgUri(ring)} width={size} height={size} style={{ position: 'absolute', left: 0, top: 0 }} />
      <div style={{ display: 'flex', flexDirection: 'column', position: 'absolute', left: 0, top: 0, width: size * 0.92, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ display: 'flex', fontFamily: COND, fontWeight: 800, fontSize: size * (big.length > 3 ? 0.28 : 0.42), lineHeight: 0.9, color: DAILY.yellow }}>{big}</div>
        <div style={{ display: 'flex', marginTop: 6, fontFamily: COND, fontWeight: 800, fontSize: size * 0.12, color: DAILY.white }}>{small}</div>
      </div>
    </div>
  );
}

/** One listing: full-bleed photo when it has one, otherwise the date in the logo's ring. */
function NotesSpotlight({ text }: { text: PostImageText }) {
  const [when, ...rest] = text.details;
  const date = dateOf(when) ?? timeOf(when);
  const listedBy = text.footer?.replace(/^Listed by\s*/i, '');
  const hasPhoto = Boolean(text.photo);
  const size = capsSize(text.headline, hasPhoto ? 124 : 132);
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: DAILY.black }}>
      {hasPhoto ? <PhotoLayer p={text.photo!} height={1214} /> : null}
      {!hasPhoto && date ? <div style={{ display: 'flex', position: 'absolute', right: 30, top: 200 }}><RingBadge big={date.day} small={date.month} size={470} /></div> : null}
      <TopBar chip={text.eyebrow} />
      <div style={{ display: 'flex', flexDirection: 'column', position: 'absolute', left: 52, right: 52, bottom: 186 }}>
        <CapsHeadline text={text.headline} size={size} />
        {!hasPhoto && text.blurb ? <div style={{ display: 'flex', marginTop: 22, fontFamily: 'Inter', fontWeight: 400, fontSize: 32, lineHeight: 1.3, color: '#D6D6D6', maxWidth: 940 }}>{text.blurb}</div> : null}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 26 }}>
          {when ? <div style={{ display: 'flex', fontFamily: COND, fontWeight: 800, fontSize: 52, lineHeight: 1, color: DAILY.yellow, textTransform: 'uppercase' }}>{when}</div> : null}
          {rest.map((d, i) => <div key={i} style={{ display: 'flex', fontFamily: 'Inter', fontWeight: 600, fontSize: 32, color: DAILY.white }}>{d}</div>)}
        </div>
      </div>
      {hasPhoto ? <Credit text={text.photo!.credit} bottom={152} /> : null}
      <Band title="Details on CalgaryWatch" sub="Link in bio" label={listedBy ? 'Listed by' : undefined} value={listedBy ? (listedBy.length > 30 ? `${listedBy.slice(0, 29)}…` : listedBy) : '@calgarydaily'} />
    </div>
  );
}

/** The Reel's last card: yellow ground, the mark, one line, the handle. */
function FollowCard({ text }: { text: PostImageText }) {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: DAILY.yellow, padding: '0 72px', justifyContent: 'center' }}>
      <img src={svgUri(markSvg(DAILY.yellow, DAILY.black))} width={200} height={200} style={{ borderRadius: 50 }} />
      <div style={{ display: 'flex', marginTop: 56 }}><CapsHeadline text={text.headline} size={150} color={DAILY.black} /></div>
      {text.details[0] ? <div style={{ display: 'flex', marginTop: 30, fontFamily: 'Inter', fontWeight: 600, fontSize: 38, lineHeight: 1.3, color: '#0D0D0DCC', maxWidth: 900 }}>{text.details[0]}</div> : null}
      <div style={{ display: 'flex', marginTop: 56 }}>
        <div style={{ display: 'flex', fontFamily: COND, fontWeight: 800, fontSize: 52, color: DAILY.yellow, background: DAILY.black, padding: '18px 34px 14px', borderRadius: '16px 16px 16px 0' }}>FOLLOW @CALGARYDAILY</div>
      </div>
    </div>
  );
}

export function DailyPost({ template, text }: { template: PostTemplate; text: PostImageText }) {
  if (template === 'roundup') return <NotesRoundup text={text} />;
  if (template === 'event') return <NotesSpotlight text={text} />;
  if (template === 'slide' && text.eyebrow === 'FOLLOW') return <FollowCard text={text} />;
  if (text.photo) return <PhotoCard text={text} />;
  switch (template) {
    case 'news': return <NewsCard text={text} />;
    case 'slide': return <SlideCard text={text} />;
    case 'take': return <TakeCard text={text} />;
    default: return <EventCard text={text} />;
  }
}

/** Profile image: the mark, full frame, so the circle crop shows the C and the tower. */
export function DailyProfile() {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', background: DAILY.black }}>
      <img src={svgUri(markSvg())} width={1080} height={1080} />
    </div>
  );
}

/** 9:16 backdrop for Reels: black, the mark and the line; the slides sit on top. */
export function DailyReelBackdrop() {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', background: DAILY.black }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginTop: 130 }}>
        <Mark size={72} />
        <div style={{ display: 'flex', fontFamily: 'Bricolage', fontWeight: 800, fontSize: 40, letterSpacing: -1, color: DAILY.white }}>Calgary, every day.</div>
      </div>
    </div>
  );
}
