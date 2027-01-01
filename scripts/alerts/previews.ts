/**
 * Sample alert emails for previews and tests. SAMPLE DATA ONLY: every report,
 * place, address and person here is made up to show each variant; nothing
 * here is ever sent.
 *
 * `renderAlertPreviews()` returns one page per variant with the cid art
 * inlined as data URIs, so a preview script can write them straight to disk:
 *
 *   for (const p of renderAlertPreviews()) writeFileSync(`${dir}/${p.file}`, p.html);
 */

import type { Incident } from '../../src/types/index.js';
import type { AlertPreferences } from '../../src/lib/alerts.js';
import * as paper from '../digest/paper/index.js';
import { renderAlertEmail, type AlertRenderContext, type RenderedAlert } from './render.js';

export const PREVIEW_ORIGIN = 'https://calgarywatch.ca';
/** Friday, January 1 2027, 9:41 pm in Calgary (UTC-6). */
export const PREVIEW_NOW = Date.UTC(2027, 0, 2, 3, 41);
/** Saturday, January 2 2027, 7:00 am in Calgary: the first run after quiet hours. */
export const PREVIEW_MORNING = Date.UTC(2027, 0, 2, 13, 0);

const BRANDING: paper.Branding = {
  senderName: 'Calgary Watch',
  mailingAddress: 'Sample address, Calgary, AB',
  supportEmail: 'hello@calgarywatch.ca',
  origin: PREVIEW_ORIGIN,
};

const HOME = { lat: 51.0379, lng: -114.0790 };

const PREFS: AlertPreferences = {
  zones: [
    { id: 'home', label: 'Home', neighborhood: 'Beltline', radiusM: 0 },
    { id: 'z-mom', label: 'Mom’s', neighborhood: 'Bowness', radiusM: 1000 },
  ],
  quietHours: { startHour: 22, endHour: 7 },
  categories: ['crime', 'traffic', 'infrastructure', 'emergency'],
  emergencyAlways: true,
  timezone: 'America/Edmonton',
};

function inc(over: Partial<Incident> & { id: string }): Incident {
  return {
    title: 'Report',
    description: '',
    category: 'crime',
    neighborhood: 'Beltline',
    lat: 51.0379,
    lng: -114.0849,
    timestamp: PREVIEW_NOW - 12 * 60_000,
    name: 'Sample',
    verified_status: 'unverified',
    report_count: 1,
    data_source: 'community',
    ...over,
  } as Incident;
}

export interface AlertPreviewCase {
  file: string;
  label: string;
  alerts: Incident[];
  now: number;
  ctx: AlertRenderContext;
}

export function alertPreviewCases(): AlertPreviewCase[] {
  const base: AlertRenderContext = { branding: BRANDING, prefs: PREFS, home: HOME, recipient: 'reader@example.com', fontsOrigin: PREVIEW_ORIGIN };
  return [
    {
      file: 'alert-home.html',
      label: 'A report near home, 12 minutes old, with two other recent reports nearby',
      now: PREVIEW_NOW,
      alerts: [inc({ id: 'p-home', title: 'Police are asking people to avoid 17 Ave at 8 St SW', lat: 51.0379, lng: -114.0847, feedback_corroborations: 3 })],
      ctx: {
        ...base,
        nearby: [
          inc({ id: 'p-n1', title: 'Lane closed on 11 Ave SW for utility work', category: 'traffic', lat: 51.0420, lng: -114.0830, timestamp: PREVIEW_NOW - 3 * 3600_000 }),
          inc({ id: 'p-n2', title: 'Car window smashed in an alley', category: 'crime', lat: 51.0330, lng: -114.0700, timestamp: PREVIEW_NOW - 5 * 3600_000 }),
        ],
      },
    },
    {
      file: 'alert-held.html',
      label: 'Held by quiet hours (10 pm to 7 am), delivered at 7:00 am',
      now: PREVIEW_MORNING,
      alerts: [inc({
        id: 'p-held', title: 'Water main break floods 12 Ave SW at 5 St SW', category: 'infrastructure',
        lat: 51.0410, lng: -114.0800, timestamp: PREVIEW_MORNING - (4 * 60 + 46) * 60_000, feedback_corroborations: 2,
        official_match: { id: 'o1', title: 'Water main break', source_name: 'City of Calgary', distance_m: 40, minutes_apart: 6 },
      })],
      ctx: base,
    },
    {
      file: 'alert-held-resolved.html',
      label: 'Held by quiet hours and marked resolved before delivery',
      now: PREVIEW_MORNING,
      alerts: [inc({
        id: 'p-res', title: 'Stalled truck blocking a lane on 15 Ave SW', category: 'traffic',
        lat: 51.0390, lng: -114.0720, timestamp: PREVIEW_MORNING - (5 * 60 + 20) * 60_000, feedback_corroborations: 2, feedback_resolved: true,
      })],
      ctx: base,
    },
    {
      file: 'alert-emergency.html',
      label: 'Alberta Emergency Alert (emergencies always on), official wording quoted',
      now: PREVIEW_NOW,
      alerts: [inc({
        id: 'p-aea', title: 'Severe thunderstorm warning for Calgary', category: 'emergency', neighborhood: 'Calgary',
        data_source: 'official', source_type: 'alberta_emergency_alert', source_name: 'Alberta Emergency Alert',
        source_url: 'https://www.alberta.ca/alberta-emergency-alert',
        description: 'Conditions are favourable for the development of severe thunderstorms that may be capable of producing large hail, heavy rain and strong wind gusts. When thunder roars, go indoors.',
        timestamp: PREVIEW_NOW - 3 * 60_000,
      })],
      ctx: base,
    },
    {
      file: 'alert-multi.html',
      label: 'Three reports in one alert',
      now: PREVIEW_NOW,
      alerts: [
        inc({ id: 'p-m1', title: 'Break and enter on the 200 block of 14 Ave SW', lat: 51.0390, lng: -114.0760, timestamp: PREVIEW_NOW - 20 * 60_000 }),
        inc({ id: 'p-m2', title: 'Crash blocking a lane on 10 Ave SW', category: 'traffic', lat: 51.0440, lng: -114.0850, timestamp: PREVIEW_NOW - 35 * 60_000 }),
        inc({ id: 'p-m3', title: 'Hydrant leaking at 9 Ave and 2 St SE', category: 'infrastructure', neighborhood: 'Bowness', lat: 51.0880, lng: -114.1900, timestamp: PREVIEW_NOW - 50 * 60_000 }),
      ],
      ctx: base,
    },
  ];
}

export interface AlertPreviewPage { file: string; label: string; subject: string; preheader: string; html: string; text: string; bytes: number; rendered: RenderedAlert }

/** Every variant, with art inlined for a browser. Sample data only. */
export function renderAlertPreviews(): AlertPreviewPage[] {
  return alertPreviewCases().map((c) => {
    const rendered = renderAlertEmail(c.alerts, c.now, PREVIEW_ORIGIN, c.ctx);
    return {
      file: c.file,
      label: c.label,
      subject: rendered.subject,
      preheader: rendered.preheader,
      html: paper.inlineForPreview(rendered.html),
      text: rendered.text,
      bytes: paper.htmlBytes(rendered.html),
      rendered,
    };
  });
}
