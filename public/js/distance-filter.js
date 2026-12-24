export const AREA_FILTER_STORAGE_KEY = 'wannajoin_area_filter_v1';
export const DISTANCE_SLIDER_STOPS = [
  0.1, 0.5,
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
  30, 40, 50, 75, 100,
  null,
];
export const DISTANCE_OPTIONS = [null, ...DISTANCE_SLIDER_STOPS.filter(v => v != null)];

export function distanceStopToIndex(radiusKm) {
  const idx = DISTANCE_SLIDER_STOPS.indexOf(radiusKm ?? null);
  return idx >= 0 ? idx : DISTANCE_SLIDER_STOPS.length - 1;
}

export function formatRadiusValue(radiusKm) {
  if (!radiusKm) return '';
  return radiusKm < 1 ? `${Math.round(radiusKm * 1000)} m` : `${radiusKm} km`;
}

export function formatDistanceRadius(radiusKm) {
  return radiusKm ? `Within ${formatRadiusValue(radiusKm)}` : 'Any distance';
}

export function formatDistanceKm(km) {
  if (km == null || !Number.isFinite(Number(km)) || Number(km) < 0) return '';
  const value = Number(km);
  if (value < 1) {
    const meters = Math.max(50, Math.round((value * 1000) / 50) * 50);
    return meters >= 1000 ? '1.0 km' : `${meters} m`;
  }
  if (value < 10) return `${value.toFixed(1)} km`;
  return `${Math.round(value)} km`;
}

export function itemDistanceKm(item, filter) {
  if (!item || !filter || filter.lat == null || filter.lng == null) return null;
  if (item.meeting_lat == null || item.meeting_lng == null) return null;
  const lat1 = Number(filter.lat);
  const lng1 = Number(filter.lng);
  const lat2 = Number(item.meeting_lat);
  const lng2 = Number(item.meeting_lng);
  if (![lat1, lng1, lat2, lng2].every(Number.isFinite)) return null;
  return haversineKm(lat1, lng1, lat2, lng2);
}

const DEFAULT_FILTER = { radiusKm: null, lat: null, lng: null };

export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = deg => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function normalizeAreaFilter(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_FILTER };
  const radius = Number(raw.radiusKm);
  const radiusKm = DISTANCE_OPTIONS.includes(radius) ? radius : null;
  const lat = raw.lat != null && Number.isFinite(Number(raw.lat)) ? Number(raw.lat) : null;
  const lng = raw.lng != null && Number.isFinite(Number(raw.lng)) ? Number(raw.lng) : null;
  return { radiusKm, lat, lng };
}

export function getAreaFilter() {
  try {
    const raw = globalThis.localStorage?.getItem(AREA_FILTER_STORAGE_KEY);
    return raw ? normalizeAreaFilter(JSON.parse(raw)) : { ...DEFAULT_FILTER };
  } catch {
    return { ...DEFAULT_FILTER };
  }
}

export function saveAreaFilter(next) {
  const clean = normalizeAreaFilter(next);
  try {
    globalThis.localStorage?.setItem(AREA_FILTER_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota / private-mode errors
  }
  return clean;
}

export function describeAreaFilter(filter, fallbackCity = '') {
  if (!filter?.radiusKm) return 'Any distance';
  const where = filter.lat != null && filter.lng != null
    ? 'chosen pin'
    : (fallbackCity || '').trim() || 'your city';
  return `${formatDistanceRadius(filter.radiusKm)} of ${where}`;
}

export function matchesAreaFilter(item, filter, fallbackCity = '') {
  if (!filter?.radiusKm) return true;
  if (!item) return true;
  const hasFilterPin = filter.lat != null && filter.lng != null;
  if (hasFilterPin && item.meeting_lat != null && item.meeting_lng != null) {
    return haversineKm(filter.lat, filter.lng, Number(item.meeting_lat), Number(item.meeting_lng)) <= filter.radiusKm;
  }
  const targetCity = String(fallbackCity || '').trim().toLowerCase();
  const itemCity = String(item.city || '').trim().toLowerCase();
  if (targetCity && itemCity) return itemCity === targetCity;
  if (hasFilterPin || targetCity) return false;
  return true;
}

