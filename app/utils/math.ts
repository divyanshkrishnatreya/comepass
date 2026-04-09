export interface GeoPoint {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_METERS = 6_371_000;

export const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

export const toDegrees = (radians: number): number => (radians * 180) / Math.PI;

export const normalizeDegrees = (value: number): number => {
  const normalized = value % 360;
  return normalized < 0 ? normalized + 360 : normalized;
};

export const shortestAngleDelta = (from: number, to: number): number =>
  ((to - from + 540) % 360) - 180;

export const calculateBearing = (from: GeoPoint, to: GeoPoint): number => {
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);
  const deltaLng = toRadians(to.lng - from.lng);

  const y = Math.sin(deltaLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(deltaLng);

  return normalizeDegrees(toDegrees(Math.atan2(y, x)));
};

export const calculateDistanceMeters = (from: GeoPoint, to: GeoPoint): number => {
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);
  const deltaLat = lat2 - lat1;
  const deltaLng = toRadians(to.lng - from.lng);

  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return EARTH_RADIUS_METERS * c;
};

const SESSION_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const generateSessionCode = (length = 6): string =>
  Array.from({ length }, () => {
    const index = Math.floor(Math.random() * SESSION_CHARSET.length);
    return SESSION_CHARSET[index];
  }).join('');

export const isValidSessionCode = (value: string): boolean =>
  /^[A-Z0-9]{6}$/.test(value);
