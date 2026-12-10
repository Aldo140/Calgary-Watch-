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

/** Bump when the look changes: queued posts in an older design are re-rendered before they publish.
 *  Left at 4 on purpose for the Dec 2026 rebrand: a bump would re-render queued partner posts whose
 *  images were approved by the client. New drafts pick up the new look as they are drafted. */
export const DAILY_DESIGN_VERSION = 4;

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

/** The series label: small, yellow, square-cornered, always top left. */
function Chip({ text, bg = DAILY.yellow, ink = DAILY.black }: { text: string; bg?: string; ink?: string }) {
  return text ? (
    <div style={{ display: 'flex', fontFamily: 'Inter', fontWeight: 800, fontSize: 26, letterSpacing: 2.5, textTransform: 'uppercase', color: ink, background: bg, padding: '10px 18px', borderRadius: 6 }}>
      {text}
    </div>
  ) : <div style={{ display: 'flex' }} />;
}

function Top({ tag, chipBg, chipInk, markColor, markGround }: { tag: string; chipBg?: string; chipInk?: string; markColor?: string; markGround?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '56px 64px 0' }}>
      <Chip text={tag} bg={chipBg} ink={chipInk} />
      <Mark color={markColor} ground={markGround} />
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

// ── Listing posts: "a local's notes" ──────────────────────────────────────────
// The same black ground, a numbered list, sentence case, the event's own name and
// one plain line of context. Tonight and the weekend look the same on purpose:
// the chip says which is which.

/** "Name|meta" lines; older queued posts use "time · name". */
function splitLine(line: string): [string, string] {
  if (line.includes('|')) { const [a, b] = line.split('|'); return [a, b ?? '']; }
  const [when, ...rest] = line.split(' · ');
  return rest.length ? [rest.join(' · '), when] : [line, ''];
}

/** "SAT, SEP 26" → "Sat, Sep 26". */
function titleCaseDate(s: string): string {
  return s.toLowerCase().replace(/\b([a-z])/g, c => c.toUpperCase());
}

const notesHeadlineSize = (t: string) => (t.length <= 14 ? 124 : t.length <= 24 ? 104 : t.length <= 40 ? 86 : 72);

function Blurb({ text, size = 38 }: { text?: string | null; size?: number }) {
  return text ? <div style={{ display: 'flex', marginTop: 22, fontFamily: 'Inter', fontWeight: 400, fontSize: size, lineHeight: 1.32, color: '#CFCFCF', maxWidth: 900 }}>{text}</div> : null;
}

function NotesRoundup({ text }: { text: PostImageText }) {
  const lines = text.details.map(splitLine);
  return (
    <Card tag={titleCaseDate(text.eyebrow)} footer={text.footer || 'Full list on calgarywatch.ca'} center={!lines.length}>
      <Headline text={text.headline} size={notesHeadlineSize(text.headline)} />
      <Blurb text={text.blurb} />
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: lines.length ? 44 : 0 }}>
        {lines.map(([name, meta], i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 26, padding: '20px 0', borderTop: `2px solid ${DAILY.rule}` }}>
            <div style={{ display: 'flex', width: 52, flexShrink: 0, fontFamily: 'Bricolage', fontWeight: 800, fontSize: 48, lineHeight: 1, color: DAILY.yellow }}>{String(i + 1)}</div>
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
              <div style={{ display: 'flex', fontFamily: 'Inter', fontWeight: 800, fontSize: lines.length > 4 ? 34 : 38, lineHeight: 1.15, color: DAILY.white }}>{name}</div>
              {meta ? <div style={{ display: 'flex', marginTop: 6, fontFamily: 'Inter', fontWeight: 400, fontSize: 28, color: DAILY.muted }}>{meta}</div> : null}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function NotesSpotlight({ text }: { text: PostImageText }) {
  return (
    <Card tag={text.eyebrow} footer={text.footer || 'Details on calgarywatch.ca'}>
      <Headline text={text.headline} size={notesHeadlineSize(text.headline)} />
      <Blurb text={text.blurb} size={36} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 40 }}>
        {text.details.map((d, i) => (
          <div key={i} style={{ display: 'flex', fontFamily: 'Inter', fontWeight: i === 0 ? 800 : 600, fontSize: i === 0 ? 38 : 34, color: i === 0 ? DAILY.yellow : DAILY.white }}>{d}</div>
        ))}
      </div>
    </Card>
  );
}

export function DailyPost({ template, text }: { template: PostTemplate; text: PostImageText }) {
  if (text.photo) return <PhotoCard text={text} />;
  switch (template) {
    case 'roundup': return <NotesRoundup text={text} />;
    case 'news': return <NewsCard text={text} />;
    case 'slide': return <SlideCard text={text} />;
    case 'take': return <TakeCard text={text} />;
    case 'event': return <NotesSpotlight text={text} />;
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
