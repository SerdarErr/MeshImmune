import type { LatLng } from './protocol.ts';

const R = 6371; // km

/** Great-circle distance in kilometres. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Snap a position to the centre of a grid cell of roughly `meters` size.
 * Everyone in the same cell shares the same public position, so nobody's
 * exact home or workplace is ever revealed.
 */
export function snapToGrid(p: LatLng, meters = 200): LatLng {
  const latStep = meters / 111_320;
  const lat = (Math.floor(p.lat / latStep) + 0.5) * latStep;
  const lngStep = meters / (111_320 * Math.max(0.01, Math.cos((lat * Math.PI) / 180)));
  const lng = (Math.floor(p.lng / lngStep) + 0.5) * lngStep;
  return { lat: round6(lat), lng: round6(lng) };
}

/** Point at a given distance (km) and bearing (deg) from a start point. */
export function offset(p: LatLng, km: number, bearingDeg: number): LatLng {
  const br = (bearingDeg * Math.PI) / 180;
  const lat1 = (p.lat * Math.PI) / 180;
  const lng1 = (p.lng * Math.PI) / 180;
  const d = km / R;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(br));
  const lng2 = lng1 + Math.atan2(Math.sin(br) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return { lat: round6((lat2 * 180) / Math.PI), lng: round6((((lng2 * 180) / Math.PI + 540) % 360) - 180) };
}

/** Polygon ring approximating a circle, for drawing the radius on the map. */
export function circlePolygon(center: LatLng, km: number, steps = 72): [number, number][] {
  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const p = offset(center, km, (i * 360) / steps);
    ring.push([p.lng, p.lat]);
  }
  return ring;
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
