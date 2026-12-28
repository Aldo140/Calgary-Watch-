/**
 * Turns 511 Alberta's winter road reports, events and weather stations into
 * one snapshot per corridor (src/lib/highways.ts). Pure, so tests can feed it
 * recorded rows.
 */

import {
  CORRIDORS,
  conditionLevel,
  expandCondition,
  corridorLevel,
  decodePolyline,
  onCorridor,
  project,
  type Corridor,
  type CorridorSnapshot,
  type HighwayEvent,
  type HighwaySegment,
  type HighwayWeather,
  type LatLng,
} from '../../src/lib/highways.js';

type Row = Record<string, unknown>;

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : Number.parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : undefined;
};
/** 511 dates are Unix seconds; tolerate ms. */
const unixMs = (v: unknown) => {
  const n = num(v);
  if (!n) return 0;
  return n > 1e12 ? n : n * 1000;
};
const list = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(str).filter(Boolean) : typeof v === 'string' && v.trim() ? v.split(/[,;]/).map(s => s.trim()).filter(Boolean) : [];

function polylinePoints(v: unknown): LatLng[] {
  const lines = Array.isArray(v) ? v : typeof v === 'string' ? [v] : [];
  return lines.flatMap(line => (typeof line === 'string' && line ? decodePolyline(line) : []))
    // A sanity box around Alberta and the BC border: drop garbled decodes.
    .filter(([lat, lng]) => lat > 48 && lat < 61 && lng > -121 && lng < -109);
}

/** Readable "Bare Dry" whatever case 511 sends. */
const tidy = (s: string) => expandCondition(s).replace(/\s+/g, ' ').toLowerCase().replace(/(^|\s)\S/g, ch => ch.toUpperCase()).replace(/\bAnd\b/g, 'and');

/** Some deployments report °F, despite the station being in Alberta: anything above 45 can't be °C in winter or summer. */
function celsius(v: unknown): number | undefined {
  const n = num(v);
  if (n === undefined) return undefined;
  const c = n > 45 ? (n - 32) * 5 / 9 : n;
  return Math.round(c * 10) / 10;
}

function eventKind(e: Row): HighwayEvent['kind'] {
  const t = `${str(e.EventType)} ${str(e.EventSubType)}`.toLowerCase();
  if (e.IsFullClosure === true || t.includes('closure')) return 'closure';
  if (/accident|incident|collision|crash|vehicle/.test(t)) return 'collision';
  if (/roadwork|construction|maintenance/.test(t)) return 'roadwork';
  return 'other';
}

export interface BuildInput {
  winterRoads: Row[];
  events: Row[];
  weather: Row[];
  now?: number;
}

export function buildHighwaysSnapshot({ winterRoads, events, weather, now = Date.now() }: BuildInput): Record<string, CorridorSnapshot> {
  const out: Record<string, CorridorSnapshot> = {};
  for (const c of CORRIDORS) {
    const segments: HighwaySegment[] = [];
    for (const r of winterRoads) {
      const road = str(r.RoadwayName);
      const hit = onCorridor(c, road, polylinePoints(r.EncodedPolyline));
      if (!hit) continue;
      const condition = str(r['Primary Condition'] ?? r.PrimaryCondition);
      const secondary = list(r['Secondary Conditions'] ?? r.SecondaryConditions);
      // "Good" and "None" (not reported) say nothing worth showing.
      const visibility = /^(good|none|n\/a)?$/i.test(str(r.Visibility)) ? undefined : str(r.Visibility);
      segments.push({
        id: str(r.Id ?? r.ID) || `${road}:${str(r.LocationDescription)}`,
        road: road.slice(0, 60),
        where: str(r.LocationDescription).slice(0, 120),
        condition: condition ? tidy(condition) : 'No report',
        secondary: secondary.map(tidy).slice(0, 4),
        ...(visibility ? { visibility: tidy(visibility) } : {}),
        level: conditionLevel(condition, secondary, visibility),
        at: Math.round(hit.at * 1000) / 1000,
        updatedAt: unixMs(r.LastUpdated),
      });
    }
    segments.sort((a, b) => a.at - b.at);

    const evs: HighwayEvent[] = [];
    for (const e of events) {
      const end = unixMs(e.PlannedEndDate);
      if (end && end < now) continue;
      const start = unixMs(e.StartDate);
      // Planned work that hasn't started yet isn't today's road.
      if (start && start > now + 60 * 60 * 1000) continue;
      const lat = num(e.Latitude), lng = num(e.Longitude);
      if (lat === undefined || lng === undefined) continue;
      const pts: LatLng[] = [[lat, lng]];
      const lat2 = num(e.LatitudeSecondary), lng2 = num(e.LongitudeSecondary);
      if (lat2 !== undefined && lng2 !== undefined) pts.push([lat2, lng2]);
      const road = str(e.RoadwayName);
      const hit = onCorridor(c, road, pts);
      if (!hit) continue;
      const kind = eventKind(e);
      // Months-long roadwork rarely changes a drive; keep it only when it closes the road.
      // Only what changes a drive today: closures and collisions. Long-running
      // roadwork, weight limits and "drive with caution" notes are left out, and so
      // are seasonal closures (Highway 40's winter gate is closed every winter).
      if (/^\s*seasonal/i.test(str(e.Description)) || /seasonal/i.test(str(e.EventSubType))) continue;
      if (kind !== 'collision' && !(kind === 'closure' && e.IsFullClosure === true)) continue;
      evs.push({
        id: str(e.ID ?? e.SourceId) || `${road}:${start}`,
        road: road.slice(0, 60),
        ...(str(e.DirectionOfTravel) && !/unknown/i.test(str(e.DirectionOfTravel)) ? { direction: str(e.DirectionOfTravel) } : {}),
        text: str(e.Description).replace(/\s+/g, ' ').slice(0, 280),
        kind,
        fullClosure: e.IsFullClosure === true,
        at: Math.round(hit.at * 1000) / 1000,
        lat, lng,
        updatedAt: unixMs(e.LastUpdated) || unixMs(e.Reported),
      });
    }
    evs.sort((a, b) => Number(b.fullClosure) - Number(a.fullClosure) || a.at - b.at);

    const wx: HighwayWeather[] = [];
    for (const s of weather) {
      const lat = num(s.Latitude), lng = num(s.Longitude);
      if (lat === undefined || lng === undefined) continue;
      // Stations sit beside the road: anything within 3 km of the route counts.
      const near = nearRoute(c, [lat, lng]);
      if (!near) continue;
      const updatedAt = unixMs(s.LastUpdated);
      // A station that hasn't reported in a day is broken, not cold.
      if (updatedAt && now - updatedAt > 24 * 60 * 60 * 1000) continue;
      const air = celsius(s.AirTemperature);
      if (air === undefined) continue;
      const pavement = celsius(s.PavementTemperature);
      const wind = num(s.WindSpeed);
      wx.push({ air, ...(pavement !== undefined ? { pavement } : {}), ...(wind !== undefined ? { wind: Math.round(wind) } : {}), at: Math.round(near.at * 1000) / 1000, updatedAt });
    }
    wx.sort((a, b) => a.at - b.at);

    out[c.id] = {
      level: corridorLevel(segments, evs),
      segments: segments.slice(0, 60),
      events: evs.slice(0, 20),
      weather: thinWeather(wx, 6),
    };
  }
  return out;
}

function nearRoute(c: Corridor, p: LatLng): { at: number } | null {
  const r = project(c, p);
  return r.km <= 3 ? { at: r.at } : null;
}

/** At most n stations, spread along the route. */
function thinWeather(wx: HighwayWeather[], n: number): HighwayWeather[] {
  if (wx.length <= n) return wx;
  const picked: HighwayWeather[] = [];
  for (let i = 0; i < n; i++) picked.push(wx[Math.round((i * (wx.length - 1)) / (n - 1))]);
  return [...new Set(picked)];
}
