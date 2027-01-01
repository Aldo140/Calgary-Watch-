/**
 * Email client rendering QA (v4 paper emails), run in headless Chrome.
 *
 * Renders every email variant from the real code (preview.ts, the alert
 * previews, and two lifecycle notices), then checks them the way different
 * mail clients would show them:
 *
 *   full      – the whole email as sent (Apple Mail, iOS Mail, Gmail app with a Google account)
 *   dark      – prefers-color-scheme: dark
 *   nostyle   – every <style> block removed (Gmail app with a non-Google IMAP/POP account,
 *               some webmail; also what Gmail does if it rejects the head stylesheet)
 *   imgoff    – the cid: images never load (images blocked)
 *   outlook   – checked without rendering: the VML button markup and conditional comments
 *
 * Checks that pass today are normal tests. Defects this QA pass found are
 * `todo` tests: they run and print their failures but do not fail `npm test`.
 * Remove `todo` once the fix lands.
 *
 * Needs a Chrome or Chromium binary: set CHROME_PATH, or it tries
 * /usr/bin/google-chrome and Playwright's own Chromium. Skips if none is found.
 * No network (every non-data: request is aborted), no Resend, no Firestore.
 */

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright';
import { renderAlertPreviews } from '../scripts/alerts/previews.js';
import { renderNotice } from '../scripts/digest/paper/notices.js';
import { inlineForPreview, GMAIL_CLIP_BYTES, htmlBytes, type Branding } from '../scripts/digest/paper/index.js';
import { confirmationEmail } from '../src/lib/adsWebinar.js';
import { approvalEmail } from '../src/lib/claimApprovalEmail.js';

const CHROME = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => p && existsSync(p));
let playwrightChromium = false;
try { playwrightChromium = existsSync(chromium.executablePath()); } catch { /* not installed */ }
const SKIP = !CHROME && !playwrightChromium ? 'no Chrome/Chromium available (set CHROME_PATH)' : false;

interface Email { file: string; preview: string; raw: string }
const emails: Email[] = [];
let browser: Browser;
let page: Page;
let work = '';

const BRAND: Branding = { senderName: 'Calgary Watch', mailingAddress: 'Sample address, Calgary, AB', supportEmail: 'hello@calgarywatch.ca', origin: 'https://calgarywatch.ca' };

before(async () => {
  if (SKIP) return;
  work = mkdtempSync(join(tmpdir(), 'cw-email-render-'));
  const run = (dir: string, raw: boolean) => execFileSync(process.execPath, ['--import', 'tsx', 'scripts/digest/preview.ts'], {
    env: { ...process.env, DIGEST_PREVIEW_DIR: dir, ...(raw ? { DIGEST_PREVIEW_RAW: '1' } : {}) }, stdio: 'pipe',
  });
  run(join(work, 'prev'), false);
  run(join(work, 'raw'), true);
  for (const f of readdirSync(join(work, 'prev')).filter((n) => n.endsWith('.html')).sort()) {
    emails.push({ file: f, preview: readFileSync(join(work, 'prev', f), 'utf8'), raw: readFileSync(join(work, 'raw', f), 'utf8') });
  }
  for (const a of renderAlertPreviews()) if (!emails.some((e) => e.file === a.file)) emails.push({ file: a.file, preview: a.html, raw: a.rendered.html });
  const NOW = Date.UTC(2027, 0, 4, 16, 0);
  const notices = {
    'notice-webinar.html': confirmationEmail({ name: 'Sam Lee', email: 'sam@example.com', business: 'Sam’s Bakery', question: 'How much should I spend per day?' }).spec,
    'notice-claim.html': approvalEmail({ entityId: 'x1', entityTitle: 'Rosso Coffee Roasters — Ramsay Flagship on 8 St SE', entityPath: '/places/rosso', name: 'Maria de la Cruz', accountEmail: 'maria@example.com', workEmail: 'maria@rosso-example.ca', reviewedAt: NOW }, { now: NOW }).spec,
  };
  for (const [file, spec] of Object.entries(notices)) {
    const r = renderNotice(spec, BRAND);
    emails.push({ file, preview: inlineForPreview(r.html), raw: r.html });
  }
  browser = await chromium.launch({ ...(CHROME ? { executablePath: CHROME } : {}), args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } });
  page = await ctx.newPage();
  await page.route('**/*', (r) => (/^(data|about):/.test(r.request().url()) ? r.continue() : r.abort()));
});

after(async () => {
  await browser?.close();
  if (work) rmSync(work, { recursive: true, force: true });
});

const stripStyles = (h: string) => h.replace(/<style[^>]*>[\s\S]*?<\/style>/g, '');
const imagesOff = (raw: string) => raw.replace(/src="cid:[^"]*"/g, 'src="https://invalid.invalid/x.png"');

async function load(html: string, width: number, scheme: 'light' | 'dark' = 'light'): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ colorScheme: scheme });
  await page.setContent(html, { waitUntil: 'load' });
}
const overflowX = (width: number) => page.evaluate((w) => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - w, width);

/** Words of 4+ letters that the browser split across two lines (overflow-wrap:break-word). */
const midWordBreaks = () => page.evaluate(() => {
  const out: string[] = [];
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n: Node | null;
  while ((n = tw.nextNode())) {
    const text = n as Text; const el = text.parentElement;
    if (!el || el.getBoundingClientRect().height === 0 || getComputedStyle(el).display === 'none') continue;
    const re = /[A-Za-z0-9\u00C0-\u024F’']{4,}/g; let m: RegExpExecArray | null;
    while ((m = re.exec(text.data))) {
      const r = document.createRange(); r.setStart(text, m.index); r.setEnd(text, m.index + m[0].length);
      const tops = new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top)));
      if (tops.size > 1) out.push(`${m[0]} (${getComputedStyle(el).fontSize})`);
    }
  }
  return out;
});

async function collect(widths: number[], prep: (e: Email) => string, measure: (w: number) => Promise<string | null>, scheme: 'light' | 'dark' = 'light'): Promise<string[]> {
  const bad: string[] = [];
  for (const e of emails) for (const w of widths) {
    await load(prep(e), w, scheme);
    const problem = await measure(w);
    if (problem) bad.push(`${e.file} @${w}: ${problem}`);
  }
  return bad;
}
const noOverflow = async (w: number) => { const x = await overflowX(w); return x > 0 ? `scrolls sideways by ${x}px` : null; };

// ---------------------------------------------------------------------------
// Passing invariants
// ---------------------------------------------------------------------------

test('renders every variant (preview, alerts, notices)', { skip: SKIP }, () => {
  assert.ok(emails.length >= 35, `only ${emails.length} emails rendered`);
});

test('full CSS: no sideways scroll at 320, 390, 680 and 1024', { skip: SKIP }, async () => {
  const bad = await collect([320, 390, 680, 1024], (e) => e.preview, noOverflow);
  assert.deepEqual(bad, []);
});

test('designed dark mode: no sideways scroll at 320 and 390', { skip: SKIP }, async () => {
  const bad = await collect([320, 390], (e) => e.preview, noOverflow, 'dark');
  assert.deepEqual(bad, []);
});

test('200% zoom proxy: no sideways scroll at 195 and 260', { skip: SKIP }, async () => {
  const bad = await collect([195, 260], (e) => e.preview, noOverflow);
  assert.deepEqual(bad, []);
});

test('images off: every <img> has alt, width and height; page still fits at 390', { skip: SKIP }, async () => {
  const bad: string[] = [];
  for (const e of emails) {
    for (const tag of e.raw.match(/<img\b[^>]*>/g) ?? []) {
      if (!/\balt="/.test(tag) || !/\bwidth="\d+"/.test(tag) || !/\bheight="\d+"/.test(tag)) bad.push(`${e.file}: ${tag.slice(0, 90)}`);
    }
    await load(imagesOff(e.raw), 390);
    const x = await overflowX(390);
    if (x > 0) bad.push(`${e.file} @390 images off: scrolls sideways by ${x}px`);
  }
  assert.deepEqual(bad, []);
});

test('Outlook: every CTA pill has a VML roundrect with the same link and label; conditional comments balance', { skip: SKIP }, () => {
  const bad: string[] = [];
  for (const e of emails) {
    const opens = (e.raw.match(/<!--\[if /g) ?? []).length;
    const closes = (e.raw.match(/<!\[endif\]-->/g) ?? []).length;
    if (opens !== closes) bad.push(`${e.file}: ${opens} <!--[if vs ${closes} <![endif]-->`);
    const pills = [...e.raw.matchAll(/<a href="([^"]*)"[^>]*class="cw-btn cw-btn-[a-z]+"[^>]*>([\s\S]*?)<\/a>/g)];
    const vml = [...e.raw.matchAll(/<v:roundrect[^>]*href="([^"]*)"[^>]*>[\s\S]*?<center[^>]*>([\s\S]*?)<\/center><\/v:roundrect>/g)];
    for (const [, link, label] of pills) {
      const text = label.replace(/&nbsp;&rarr;|&nbsp;→/g, '').replace(/<[^>]+>/g, '').trim();
      if (!vml.some(([, l, t]) => l === link && t.trim() === text)) bad.push(`${e.file}: pill "${text}" → ${link} has no matching VML`);
    }
  }
  assert.deepEqual(bad, []);
});

test('raw HTML stays under the Gmail clip budget', { skip: SKIP }, () => {
  const bad = emails.filter((e) => htmlBytes(e.raw) >= GMAIL_CLIP_BYTES).map((e) => `${e.file}: ${htmlBytes(e.raw)} bytes`);
  assert.deepEqual(bad, []);
});

// ---------------------------------------------------------------------------
// Defects found by this QA pass (todo until fixed)
// ---------------------------------------------------------------------------

test('full CSS: no word is broken mid-word at 320 and 360', { skip: SKIP }, async () => {
  const bad = await collect([320, 360], (e) => e.preview, async () => { const w = await midWordBreaks(); return w.length ? w.join(', ') : null; });
  assert.deepEqual(bad, []);
});

test('no <style> (Gmail app with a non-Google account): no sideways scroll at 390', { skip: SKIP, todo: 'QA2: mobile layout depends entirely on head media queries; Monday/combined are 533px wide without them' }, async () => {
  const bad = await collect([390], (e) => stripStyles(e.preview), noOverflow);
  assert.deepEqual(bad, []);
});

// QA round 2 guard: the fixed 528 px cover and the conditions strip no longer
// hold the sheet at 533 px without <style> (was 143 px of sideways scroll at
// 390). What is left (the todo above) is desktop-size headline words and the
// pick stub, at most ~30 px, and the emergency alert's 48 px headline.
test('no <style>: the Monday and combined sheets are no longer held at 533 px (<= 30 px at 390, emergency alert excepted)', { skip: SKIP }, async () => {
  const bad = await collect([390], (e) => stripStyles(e.preview), async (w) => { const x = await overflowX(w); return x > 30 ? `scrolls sideways by ${x}px` : null; });
  assert.deepEqual(bad.filter((b) => !b.startsWith('alert-emergency.html')), []);
});

test('images off: the nameplate alt text fits at 320', { skip: SKIP }, async () => {
  const bad = await collect([320], (e) => imagesOff(e.raw), noOverflow);
  assert.deepEqual(bad, []);
});

test('Outlook: the cell behind a VML roundrect has no bgcolor (it would square off the pill corners)', { skip: SKIP }, () => {
  const bad = emails.filter((e) => /<td[^>]*bgcolor="[^"]*"[^>]*><!--\[if mso\]><v:roundrect/.test(e.raw)).map((e) => e.file);
  assert.deepEqual(bad, []);
});

// Keep a copy of what was rendered when asked, for looking at by hand.
if (process.env.EMAIL_RENDER_KEEP) after(() => { for (const e of emails) writeFileSync(join(process.env.EMAIL_RENDER_KEEP!, e.file), e.preview); });
