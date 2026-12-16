import { useEffect, useRef, useState } from 'react';
import type { FunctionReturnType } from 'convex/server';
import { ConvexError } from 'convex/values';
import { api } from '@/lib/api';

/** What `api.parent.tracking.myVan` returns: the van (a status or its live position) and the child's stops. */
export type MyVan = FunctionReturnType<typeof api.parent.tracking.myVan>;
export type VanState = MyVan['van'];
export type LivePosition = Extract<VanState, { state: 'live' }>;

export type LatLng = { lat: number; lng: number };

/** The child's pickup or drop-off point, as drawn on the map. */
export type MapStop = LatLng & { kind: 'pickup' | 'dropoff'; label: string };

/** The child's stops that the school has set, ready for the map. */
export function stopsForMap(stops: MyVan['stops'] | undefined): MapStop[] {
  if (!stops) return [];
  const list: MapStop[] = [];
  if (stops.pickup) list.push({ kind: 'pickup', ...stops.pickup });
  if (stops.dropoff) list.push({ kind: 'dropoff', ...stops.dropoff });
  return list;
}

/** Google Maps key (EXPO_PUBLIC_GOOGLE_MAPS_API_KEY in .env.local). */
export const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? '';
/** Web only: advanced markers need a Map ID; DEMO_MAP_ID works for development. */
export const GOOGLE_MAPS_MAP_ID = process.env.EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID';

/** Where the map opens before the van's position is known (Lahore, as in the admin dashboard). */
export const DEFAULT_CENTER: LatLng = { lat: 31.5204, lng: 74.3587 };
export const VAN_ZOOM = 16;

/** Great-circle distance in km. */
export function distanceKm(a: LatLng, b: LatLng) {
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLng = (b.lng - a.lng) * toRad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * Trackers are polled every 30 s. A report older than this is shown as "not recent" (grey),
 * so the parent can tell the van may have moved since.
 */
export const STALE_AFTER_MS = 5 * 60_000;
export const isStale = (reportedAt: number, now: number) => now - reportedAt > STALE_AFTER_MS;

/** A report that arrives after a long quiet gap catches up in a few seconds. */
const SHORT_SLIDE_MS = 3_000;
/** The shortest slide, so two reports that land together still move instead of popping. */
const MIN_SLIDE_MS = 800;
/** Skip the roads request when the two points are already on top of each other. */
const SAME_POINT_KM = 0.04;
/** A line shorter than this is the van sitting on the home, so it is not drawn. */
const MIN_LINE_KM = 0.015;
const ROUTE_TIMEOUT_MS = 8_000;

type LatLngMethod = { lat: () => number; lng: () => number };
type DirectionsServiceCtor = new () => {
  route: (
    request: { origin: LatLng; destination: LatLng; travelMode: string },
    callback: (result: { routes?: { overview_path?: unknown }[] } | null, status: string) => void,
  ) => void;
};
type MapsNamespace = {
  DirectionsService?: DirectionsServiceCtor;
  TravelMode?: { DRIVING: string };
  importLibrary?: (name: string) => Promise<{
    DirectionsService?: DirectionsServiceCtor;
    TravelMode?: { DRIVING: string };
  }>;
};

type DirectionsBody = {
  status?: string;
  routes?: {
    overview_polyline?: { points?: string };
    legs?: { steps?: { polyline?: { points?: string } }[] }[];
  }[];
};

const routeCache = new Map<string, Promise<LatLng[]>>();

const isBrowser = () => typeof document !== 'undefined';

const mapsNamespace = (): MapsNamespace | null =>
  (globalThis as { google?: { maps?: MapsNamespace } }).google?.maps ?? null;

function dedupe(points: LatLng[]) {
  const next: LatLng[] = [];
  for (const point of points) {
    const last = next[next.length - 1];
    if (!last || last.lat !== point.lat || last.lng !== point.lng) next.push(point);
  }
  return next;
}

/** Bookend a road path with the exact points the van is travelling between. */
function withEnds(points: LatLng[], from: LatLng, to: LatLng) {
  const middle = points.filter((point, index) => {
    if (index === 0 && distanceKm(point, from) < 0.02) return false;
    if (index === points.length - 1 && distanceKm(point, to) < 0.02) return false;
    return true;
  });
  return dedupe([from, ...middle, to]);
}

function lengthKm(points: LatLng[]) {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distanceKm(points[i - 1], points[i]);
  return total;
}

function asLine(points: LatLng[]) {
  return points.length >= 2 && lengthKm(points) >= MIN_LINE_KM ? points : [];
}

/** Google's encoded polyline, as returned by the Directions API. */
function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let byte = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index <= encoded.length);
    lat += result & 1 ? ~(result >> 1) : result >> 1;
    result = 0;
    shift = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index <= encoded.length);
    lng += result & 1 ? ~(result >> 1) : result >> 1;
    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

function readOverview(path: unknown): LatLng[] {
  if (!path) return [];
  const withArray = path as { getArray?: () => LatLngMethod[] };
  const list = typeof withArray.getArray === 'function' ? withArray.getArray() : (path as LatLngMethod[]);
  if (!Array.isArray(list)) return [];
  return dedupe(list.map((point) => ({ lat: point.lat(), lng: point.lng() })));
}

function pointsFromDirections(body: DirectionsBody): LatLng[] | null {
  const steps = body.routes?.[0]?.legs?.[0]?.steps ?? [];
  const detailed = dedupe(steps.flatMap((step) => (step.polyline?.points ? decodePolyline(step.polyline.points) : [])));
  if (detailed.length >= 2) return detailed;
  const overview = body.routes?.[0]?.overview_polyline?.points;
  if (!overview) return null;
  const decoded = dedupe(decodePolyline(overview));
  return decoded.length >= 2 ? decoded : null;
}

type OsrmBody = {
  code?: string;
  routes?: { geometry?: { coordinates?: [number, number][] } }[];
};

/**
 * Driving path that follows the roads, including the turns. OpenStreetMap routing, so the
 * line bends with the streets drawn on the map. Works in the app and on the website.
 */
async function routeFromRoads(from: LatLng, to: LatLng): Promise<LatLng[] | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ROUTE_TIMEOUT_MS);
  try {
    const url =
      'https://router.project-osrm.org/route/v1/driving/' +
      `${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;
    const body = (await response.json()) as OsrmBody;
    const coordinates = body.routes?.[0]?.geometry?.coordinates;
    if (body.code !== 'Ok' || !coordinates || coordinates.length < 2) return null;
    return dedupe(coordinates.map(([lng, lat]) => ({ lat, lng })));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Driving path from the Maps JavaScript API. Used when the road service is unavailable. */
function routeFromJs(from: LatLng, to: LatLng): Promise<LatLng[] | null> {
  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout>;
    const finish = (points: LatLng[] | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(points);
    };
    timer = setTimeout(() => finish(null), ROUTE_TIMEOUT_MS);
    void (async () => {
      try {
        const maps = mapsNamespace();
        if (!maps) {
          finish(null);
          return;
        }
        let Service = maps.DirectionsService;
        let travelMode = maps.TravelMode?.DRIVING;
        if ((!Service || !travelMode) && maps.importLibrary) {
          const routes = await maps.importLibrary('routes');
          Service = routes.DirectionsService ?? Service;
          travelMode = routes.TravelMode?.DRIVING ?? travelMode;
        }
        if (!Service || !travelMode) {
          finish(null);
          return;
        }
        new Service().route({ origin: from, destination: to, travelMode }, (result, status) => {
          if (status !== 'OK') {
            finish(null);
            return;
          }
          const points = readOverview(result?.routes?.[0]?.overview_path);
          finish(points.length >= 2 ? points : null);
        });
      } catch {
        finish(null);
      }
    })();
  });
}

/** Driving path from the Directions web service. Used by the phone app. */
async function routeFromRest(from: LatLng, to: LatLng): Promise<LatLng[] | null> {
  if (!GOOGLE_MAPS_API_KEY) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ROUTE_TIMEOUT_MS);
  try {
    const url =
      'https://maps.googleapis.com/maps/api/directions/json' +
      `?origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&mode=driving&key=${GOOGLE_MAPS_API_KEY}`;
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;
    const body = (await response.json()) as DirectionsBody;
    if (body.status !== 'OK') return null;
    return pointsFromDirections(body);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchDrivingRoute(from: LatLng, to: LatLng): Promise<LatLng[] | null> {
  const roads = await routeFromRoads(from, to);
  if (roads && roads.length >= 2) return roads;
  const fromJs = await routeFromJs(from, to);
  if (fromJs && fromJs.length >= 2) return fromJs;
  // The website cannot call Google's REST endpoint (the browser blocks it). The phone app can.
  if (isBrowser()) return null;
  return routeFromRest(from, to);
}

/** Road path from `from` to `to`. A straight segment only when every road request fails, or the hop is tiny. */
function drivingRoute(from: LatLng, to: LatLng): Promise<LatLng[]> {
  if (distanceKm(from, to) < SAME_POINT_KM) return Promise.resolve([from, to]);
  const key = `${from.lat.toFixed(4)},${from.lng.toFixed(4)}>${to.lat.toFixed(4)},${to.lng.toFixed(4)}`;
  const cached = routeCache.get(key);
  if (cached) return cached;
  const pending = fetchDrivingRoute(from, to)
    .then((points) => {
      if (!points || points.length < 2) {
        routeCache.delete(key);
        return [from, to];
      }
      return withEnds(points, from, to);
    })
    .catch(() => {
      routeCache.delete(key);
      return [from, to];
    });
  routeCache.set(key, pending);
  if (routeCache.size > 30) {
    const oldest = routeCache.keys().next().value;
    if (oldest && oldest !== key) routeCache.delete(oldest);
  }
  return pending;
}

/** Road path from `from` through each of `stops` in turn (e.g. van → home → school). */
async function drivingVia(from: LatLng, stops: LatLng[]): Promise<LatLng[]> {
  if (stops.length === 0) return [];
  const legs = await Promise.all(stops.map((to, i) => drivingRoute(i === 0 ? from : stops[i - 1], to)));
  return legs.reduce<LatLng[]>((line, leg) => joinPaths(line, leg), []);
}

/** Where to draw the line to, for the open session. Empty when there is nowhere to go. */
export function lineStops(
  session: 'pickup' | 'dropoff' | null,
  reachedHome: boolean,
  home: LatLng | null,
  school: LatLng | null,
): LatLng[] {
  // Pickup: one leg at a time. To the child's home until the van has stopped there, then to school.
  if (session === 'pickup') {
    const next = reachedHome ? school : (home ?? school);
    return next ? [next] : [];
  }
  // Drop-off (and tracking an admin forced on outside the windows): to the child's home.
  return home ? [home] : [];
}

/** Where `km` sits along a path, and the index of the next vertex after that spot. */
function pointAlong(points: LatLng[], km: number): { point: LatLng; nextIndex: number } {
  if (points.length === 0) return { point: { lat: 0, lng: 0 }, nextIndex: 0 };
  if (points.length === 1 || km <= 0) return { point: points[0], nextIndex: 1 };
  let left = km;
  for (let i = 1; i < points.length; i++) {
    const span = distanceKm(points[i - 1], points[i]);
    if (left < span || i === points.length - 1) {
      const t = span <= 0 ? 1 : Math.min(1, left / span);
      return {
        point: {
          lat: points[i - 1].lat + (points[i].lat - points[i - 1].lat) * t,
          lng: points[i - 1].lng + (points[i].lng - points[i - 1].lng) * t,
        },
        nextIndex: t >= 1 ? i + 1 : i,
      };
    }
    left -= span;
  }
  return { point: points[points.length - 1], nextIndex: points.length };
}

function joinPaths(head: LatLng[], tail: LatLng[]) {
  if (head.length === 0) return tail;
  if (tail.length === 0) return head;
  const last = head[head.length - 1];
  const start = tail[0];
  return last.lat === start.lat && last.lng === start.lng ? [...head, ...tail.slice(1)] : [...head, ...tail];
}

/** The line still ahead of the van: the rest of this hop, then the drive onward through its stops. */
function lineAhead(slide: LatLng[], alongKm: number, onward: LatLng[]) {
  if (onward.length < 2) return [];
  const { point, nextIndex } = pointAlong(slide, alongKm);
  return asLine(joinPaths([point, ...slide.slice(nextIndex)], onward));
}

function slideDuration(previousAt: number | null, reportedAt: number | null) {
  if (previousAt == null || reportedAt == null) return MIN_SLIDE_MS;
  const gap = reportedAt - previousAt;
  if (!Number.isFinite(gap) || gap <= 0) return MIN_SLIDE_MS;
  if (gap > STALE_AFTER_MS) return SHORT_SLIDE_MS;
  return Math.max(gap, MIN_SLIDE_MS);
}

/**
 * Where to draw the van, and the road line from there through `stops` (see lineStops).
 * The first fix appears in place. Every later fix slides along the drive from the
 * spot on screen to the new one, for as long as the gap since the previous fix
 * (a few seconds when that gap is more than five minutes). The line follows the driving
 * roads through each stop in turn and bends at the turns. A straight segment is used only when
 * the road request cannot be reached.
 */
export function useGlidingVan(reported: LatLng | null, reportedAt: number | null, stops: LatLng[]) {
  const reportedLat = reported?.lat ?? null;
  const reportedLng = reported?.lng ?? null;
  // A value key, so a new array with the same points doesn't restart the slide.
  const stopsKey = stops.map((stop) => `${stop.lat},${stop.lng}`).join('|');
  const [motion, setMotion] = useState<LatLng | null>(null);
  const [path, setPath] = useState<LatLng[]>([]);
  const motionRef = useRef<LatLng | null>(null);
  const seenAt = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    const reportedPoint =
      reportedLat == null || reportedLng == null ? null : { lat: reportedLat, lng: reportedLng };
    const stopPoints: LatLng[] = stopsKey
      ? stopsKey.split('|').map((pair) => {
          const [lat, lng] = pair.split(',').map(Number);
          return { lat, lng };
        })
      : [];

    const stop = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };

    void (async () => {
      if (!reportedPoint) {
        motionRef.current = null;
        seenAt.current = null;
        setMotion(null);
        setPath([]);
        return;
      }

      const drawn = motionRef.current;
      const previousAt = seenAt.current;
      seenAt.current = reportedAt;

      if (!drawn || distanceKm(drawn, reportedPoint) < 0.005) {
        motionRef.current = reportedPoint;
        setMotion(reportedPoint);
        if (stopPoints.length === 0) {
          setPath([]);
          return;
        }
        const route = await drivingVia(reportedPoint, stopPoints);
        if (!cancelled) setPath(asLine(route));
        return;
      }

      const duration = slideDuration(previousAt, reportedAt);
      const [slide, onward] = await Promise.all([drivingRoute(drawn, reportedPoint), drivingVia(reportedPoint, stopPoints)]);
      if (cancelled) return;

      const slideKm = lengthKm(slide);
      const onwardLine = asLine(onward);
      if (slideKm <= 0.001) {
        motionRef.current = reportedPoint;
        setMotion(reportedPoint);
        setPath(onwardLine);
        return;
      }

      const started = Date.now();
      const step = () => {
        if (cancelled) return;
        const t = Math.min(1, (Date.now() - started) / duration);
        const point = t >= 1 ? reportedPoint : pointAlong(slide, t * slideKm).point;
        motionRef.current = point;
        setMotion(point);
        setPath(t >= 1 ? onwardLine : lineAhead(slide, t * slideKm, onward));
        if (t < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    })();

    return () => {
      cancelled = true;
      stop();
    };
  }, [reportedLat, reportedLng, reportedAt, stopsKey]);

  return { motion, path };
}

/** Current time, refreshed every `intervalMs`, so labels like "stale" update on their own. */
export function useNow(intervalMs = 15_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "1:13 PM" today, "Yesterday, 1:13 PM", otherwise "12 Nov, 1:13 PM". */
export function formatReportTime(reportedAt: number, now: number) {
  const at = new Date(reportedAt);
  const time = at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12: true });
  const today = new Date(now);
  if (sameDay(at, today)) return time;
  const yesterday = new Date(now);
  yesterday.setDate(today.getDate() - 1);
  if (sameDay(at, yesterday)) return `Yesterday, ${time}`;
  return `${at.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${time}`;
}

/** The `code` of a ConvexError thrown by the backend, e.g. "EMAIL_TAKEN", or null. */
export function convexErrorCode(error: unknown): string | null {
  if (error instanceof ConvexError && typeof error.data === 'object' && error.data && 'code' in error.data) {
    return String(error.data.code);
  }
  return null;
}

/** The backend's user-facing message for a ConvexError, or `fallback`. */
export function convexErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ConvexError && typeof error.data === 'object' && error.data && 'message' in error.data) {
    return String(error.data.message);
  }
  return fallback;
}
