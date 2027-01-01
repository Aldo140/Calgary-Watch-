/**
 * The weather a weekly run prints (Monday brief, "Your week", Thursday
 * picks): fetched once per run, before the reader loop, from Environment
 * Canada's Calgary city page (no reader data ever reaches a weather URL). See
 * paper/WEATHER.md. Instant alerts only need the warnings: loadRunWarnings.
 *
 * Never blocks or breaks a send: every source fails soft to null, each
 * request has its own timeout and one retry, and the whole thing is capped
 * here as well. With nothing usable the renderers print no weather at all.
 *
 * Kill switch: DIGEST_WEATHER=off (also "0", "false", "none").
 */

import { createWeatherRun, NO_WEATHER, type Fetcher, type WeatherData, type WeatherWarning } from './paper/weather.js';

/** Upper bound on the time a run waits for weather, all sources together. */
export const RUN_WEATHER_BUDGET_MS = 20_000;

export function weatherEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return !/^(off|0|false|none)$/i.test(env.DIGEST_WEATHER?.trim() ?? '');
}

export async function loadRunWeather(
  now: number,
  tag: string,
  options: { env?: Record<string, string | undefined>; fetch?: Fetcher; budgetMs?: number } = {},
): Promise<WeatherData | null> {
  if (!weatherEnabled(options.env)) {
    console.log(`[${tag}] weather off (DIGEST_WEATHER)`);
    return null;
  }
  const run = createWeatherRun({ now, ...(options.fetch ? { fetch: options.fetch } : {}) });
  // Each part is kept as it lands, so when the budget ends a slow city page
  // the warnings that already arrived still print (QA round 2: an extreme-cold
  // warning was dropped exactly when ECCC's other endpoint was struggling).
  const got: WeatherData = { ...NO_WEATHER };
  const parts = [
    run.forecast().then((v) => { got.forecast = v; }, () => {}),
    run.warnings().then((v) => { got.warnings = v; }, () => {}),
    run.normals().then((v) => { got.normals = v; }, () => {}),
  ];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const budget = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, options.budgetMs ?? RUN_WEATHER_BUDGET_MS);
    timer.unref?.();
  });
  try {
    await Promise.race([Promise.all(parts), budget]);
    const data: WeatherData = { ...got };
    console.log(`[${tag}] weather (Environment Canada${run.via ? `, ${run.via}` : ''}): forecast ${data.forecast ? `${data.forecast.days.length} day(s), issued ${new Date(data.forecast.issuedAt).toISOString()}` : 'none'}, `
      + `warnings ${data.warnings ? data.warnings.length : 'none'}, normals ${data.normals ? 'ok' : 'none'} (${run.requests} request(s))`);
    return data.forecast || data.warnings?.length || data.normals ? data : null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Upper bound on the time an alert run waits for the ECCC warnings. */
export const ALERT_WARNINGS_BUDGET_MS = 12_000;

/**
 * ECCC warnings for the City of Calgary zone, for one instant-alert run: one
 * request, only when the run has an alert to send (the caller asks lazily).
 * null on any failure or with the kill switch, and the alert prints no line.
 */
export async function loadRunWarnings(
  now: number,
  tag: string,
  options: { env?: Record<string, string | undefined>; fetch?: Fetcher; budgetMs?: number } = {},
): Promise<WeatherWarning[] | null> {
  if (!weatherEnabled(options.env)) {
    console.log(`[${tag}] weather off (DIGEST_WEATHER)`);
    return null;
  }
  const run = createWeatherRun({ now, ...(options.fetch ? { fetch: options.fetch } : {}) });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const budget = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), options.budgetMs ?? ALERT_WARNINGS_BUDGET_MS);
    timer.unref?.();
  });
  try {
    const warnings = await Promise.race([run.warnings().catch(() => null), budget]);
    const major = (warnings ?? []).filter((w) => w.type === 'warning' || w.type === 'watch');
    console.log(`[${tag}] weather warnings: ${warnings ? `${warnings.length} active, ${major.length} warning/watch` : 'none (fetch failed)'}`);
    return warnings;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
