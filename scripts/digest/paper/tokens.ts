/**
 * Design tokens for the paper kit (DIRECTION.md section 7, A11Y.md rule 4).
 *
 * Every colour pair used by components.ts is listed in CONTRAST_PAIRS and
 * checked by tests/emailPaper.test.ts, so a token change that breaks AA fails
 * the suite rather than an inbox.
 */

import type { Register } from './register.js';

/** Light palette. */
export const INK = {
  ink: '#151515',      // record headlines on paper
  navy: '#13213B',     // blocks, numbers, weekend headlines
  night: '#06162F',    // night cover, the fold
  body: '#34425A',     // running text
  muted: '#5D6678',    // meta, captions
  blue: '#1554D1',     // links; weekend button
  yellow: '#FFDF4F',   // highlighter, weekend slabs; never text on paper
  cyan: '#87DCE8',     // accents on navy only
  red: '#C8372D',      // stop press, the one distance stamp
  redInk: '#A32A21',   // "Stop press" chip text on white
  card: '#FFFFFF',
  tint: '#F3EEE3',     // key/value panels, empty tiles
  table: '#EFE7D8',    // outside the sheet
  paperRecord: '#FAF8F3',
  paperWeekend: '#F7F2E8',
  slip: '#1B2D4F',     // footer subscription rows
  onNavy: '#C9D6E4',
  onNavyMuted: '#9DB2C9',
  paper: '#F2EFE8',
} as const;

/** Designed dark (prefers-color-scheme, [data-ogsc]/[data-ogsb]). */
export const NIGHT = {
  table: '#060E1B',
  ground: '#0B1526',
  card: '#13213B',
  block: '#1B2D4F',
  tint: '#1B2D4F',
  ink: '#F2EFE8',
  body: '#C9D6E4',
  muted: '#9DB2C9',
  link: '#87DCE8',
} as const;

export const FONT = {
  display: "'Bricolage Grotesque','Helvetica Neue',Helvetica,Arial,sans-serif",
  /** Record XL/L and stop press. Arial Narrow keeps the line breaks when the web font is missing. */
  condensed: "'Bricolage Grotesque Condensed','Arial Narrow',Arial,sans-serif",
  body: "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,Helvetica,sans-serif",
  /** Reference codes only (vendor receipt). */
  mono: "'IBM Plex Mono',Menlo,Consolas,monospace",
} as const;

/** Category chips: tint background / ink text, all at least 7:1. */
export const CATEGORY = {
  crime: { bg: '#F8D3CB', fg: '#7C2A1C', label: 'Crime' },
  traffic: { bg: '#FFE7A1', fg: '#5A4600', label: 'Road' },
  infrastructure: { bg: '#C9EEF3', fg: '#0D4B55', label: 'Water' },
  weather: { bg: '#DCE3EE', fg: '#2A3A55', label: 'Weather' },
  emergency: { bg: '#C8372D', fg: '#FFFFFF', label: 'Emergency' },
} as const;
export type CategoryKey = keyof typeof CATEGORY;

/** A neutral tile for a category the kit does not know (legacy `gas`, a missing field). */
const CATEGORY_FALLBACK = { bg: '#DCE3EE', fg: '#2A3A55', label: 'Report' } as const;

/** Category tokens with a fallback: report data is user-written and can carry legacy or missing categories. */
export function categoryTokens(category: string | null | undefined): { bg: string; fg: string; label: string } {
  return (category && Object.prototype.hasOwnProperty.call(CATEGORY, category) ? CATEGORY[category as CategoryKey] : null) ?? CATEGORY_FALLBACK;
}

/** Other chips. */
export const CHIP = {
  interest: { bg: '#E6EEFB', fg: '#1554D1' },
  ok: { bg: '#DFF3E6', fg: '#1F5A34' },
  going: { bg: '#FFDF4F', fg: '#13213B' },
  action: { bg: '#FFDF4F', fg: '#13213B' },
  received: { bg: '#13213B', fg: '#FFFFFF' },
  approved: { bg: '#DFF3E6', fg: '#1F5A34' },
  reminder: { bg: '#E6EEFB', fg: '#1554D1' },
  replay: { bg: '#13213B', fg: '#FFFFFF' },
  editionRecord: { bg: '#13213B', fg: '#FAF8F3' },
  editionWeekend: { bg: '#13213B', fg: '#FFDF4F' },
} as const;

/** Conditions heat: one hue, four luminance steps (grayscale L* ~94/87/61/14). */
export const HEAT = [
  { bg: '#F3EEE3', fg: '#5D6678' },
  { bg: '#D9DFE8', fg: '#13213B' },
  { bg: '#8C9CB6', fg: '#0B1526' },
  { bg: '#13213B', fg: '#FFFFFF' },
] as const;

export interface RegisterTokens {
  register: Register;
  /** Sheet ground. */
  ground: string;
  radiusCard: number;
  radiusTile: number;
  radiusCover: number;
  /** Headline family for XL/L. */
  headFont: string;
  /** Desktop/mobile XL size and leading. */
  xl: { desktop: [number, number]; mobile: [number, number]; tracking: number };
  /** Sibling rhythm and gap before a section head. */
  rhythm: number;
  sectionGap: number;
  /** Button fill and text (light). */
  button: { bg: string; fg: string };
  /** Deck size/leading. */
  deck: [number, number];
}

const RECORD_BASE = {
  ground: INK.paperRecord,
  radiusCard: 14,
  radiusTile: 10,
  radiusCover: 12,
  headFont: FONT.condensed,
  xl: { desktop: [72, 68] as [number, number], mobile: [58, 56] as [number, number], tracking: -1.2 },
  rhythm: 22,
  sectionGap: 32,
  button: { bg: INK.navy, fg: '#FFFFFF' },
  deck: [18, 28] as [number, number],
};

/** Register-specific tokens. Blend uses the record half's values above the fold. */
export function tokensFor(register: Register): RegisterTokens {
  switch (register) {
    case 'events':
      return {
        register,
        ground: INK.paperWeekend,
        radiusCard: 24,
        radiusTile: 16,
        radiusCover: 12,
        headFont: FONT.display,
        xl: { desktop: [54, 54], mobile: [44, 46], tracking: -2 },
        rhythm: 28,
        sectionGap: 40,
        button: { bg: INK.blue, fg: '#FFFFFF' },
        deck: [18, 28],
      };
    case 'both':
      return { ...RECORD_BASE, register };
    case 'notice':
      return { ...RECORD_BASE, register, xl: { desktop: [23, 27], mobile: [21, 25], tracking: -0.5 }, headFont: FONT.display };
    case 'stoppress':
      return { ...RECORD_BASE, register, xl: { desktop: [48, 48], mobile: [40, 42], tracking: -0.2 } };
    case 'safety':
    default:
      return { ...RECORD_BASE, register: 'safety' };
  }
}

/** Ground after the fold in the blend, and everywhere in the weekend section. */
export const groundFor = (register: Register, half: 'front' | 'back' = 'front'): string =>
  register === 'events' || (register === 'both' && half === 'back') ? INK.paperWeekend : INK.paperRecord;

/** Sheet width and gutters. */
export const SHEET = { width: 600, gutter: 36, gutterMobile: 20, inner: 528 } as const;

/**
 * Text/background pairs the components use, for the contrast test. Each entry
 * is [foreground, background, minimum ratio].
 */
export const CONTRAST_PAIRS: [string, string, number, string][] = [
  [INK.ink, INK.paperRecord, 4.5, 'ink on record paper'],
  [INK.navy, INK.paperWeekend, 4.5, 'navy on weekend paper'],
  [INK.body, INK.paperRecord, 4.5, 'body on record paper'],
  [INK.body, INK.card, 4.5, 'body on card'],
  [INK.muted, INK.paperRecord, 4.5, 'muted on record paper'],
  [INK.muted, INK.paperWeekend, 4.5, 'muted on weekend paper'],
  [INK.muted, INK.tint, 4.5, 'muted on tint'],
  [INK.blue, INK.card, 4.5, 'link on card'],
  [INK.blue, INK.paperWeekend, 4.5, 'link on weekend paper'],
  [INK.navy, INK.yellow, 4.5, 'navy on yellow'],
  ['#FFFFFF', INK.navy, 4.5, 'white on navy'],
  ['#FFFFFF', INK.blue, 4.5, 'white on blue button'],
  ['#FFFFFF', INK.red, 4.5, 'white on stop press red'],
  [INK.redInk, '#FFFFFF', 4.5, 'stop press chip'],
  [INK.red, '#FFFFFF', 4.5, 'distance stamp'],
  [INK.onNavy, INK.navy, 4.5, 'footer body'],
  [INK.onNavyMuted, INK.navy, 4.5, 'footer muted'],
  [INK.onNavyMuted, INK.slip, 4.5, 'slip muted'],
  [INK.yellow, INK.navy, 4.5, 'yellow footer link'],
  [INK.onNavy, INK.night, 4.5, 'deck on night cover'],
  [NIGHT.ink, NIGHT.ground, 4.5, 'night ink'],
  [NIGHT.body, NIGHT.ground, 4.5, 'night body'],
  [NIGHT.muted, NIGHT.ground, 4.5, 'night muted'],
  [NIGHT.muted, NIGHT.card, 4.5, 'night muted on card'],
  [NIGHT.link, NIGHT.ground, 4.5, 'night link'],
  [NIGHT.link, NIGHT.card, 4.5, 'night link on card'],
  ...Object.values(CATEGORY).map(({ bg, fg, label }) => [fg, bg, 4.5, `category ${label}`] as [string, string, number, string]),
  ...Object.entries(CHIP).map(([k, { bg, fg }]) => [fg, bg, 4.5, `chip ${k}`] as [string, string, number, string]),
  ...HEAT.map(({ bg, fg }, i) => [fg, bg, 4.5, `heat ${i}`] as [string, string, number, string]),
];

/** WCAG relative-luminance contrast ratio. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = hex.replace('#', '');
    const c = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
