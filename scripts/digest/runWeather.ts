/**
 * The weather a weekly run prints (Monday brief, "Your week", Thursday
 * picks): fetched once per run, before the reader loop, for the Calgary city
 * point only (no reader data ever reaches a weather URL). See
 * paper/WEATHER.md.
 *
 * Never blocks or breaks a send: every source fails soft to null, each
 * request has its own timeout and one retry, and the whole thing is capped
 * here as well. With nothing usable the renderers print no weather at all.
 *
 * Kill switch: DIGEST_WEATHER=off (also "0", "false", "none").
 */

import { createWeatherRun, NO_WEATHER, type Fetcher, type WeatherData } from './paper/weather.js';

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
  let timer: ReturnType<typeof setTimeout> | undefined;
  const budget = new Promise<WeatherData>((resolve) => {
    timer = setTimeout(() => resolve(NO_WEATHER), options.budgetMs ?? RUN_WEATHER_BUDGET_MS);
    timer.unref?.();
  });
  try {
    const data = await Promise.race([run.data().catch(() => NO_WEATHER), budget]);
    console.log(`[${tag}] weather: forecast ${data.forecast ? `${data.forecast.days.length} day(s)` : 'none'}, `
      + `warnings ${data.warnings ? data.warnings.length : 'none'}, normals ${data.normals ? 'ok' : 'none'} (${run.requests} request(s))`);
    return data.forecast || data.warnings?.length || data.normals ? data : null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
