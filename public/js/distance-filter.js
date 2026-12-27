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

export const CITY_COORDS = {
  oslo: [59.9139, 10.7522],
  bergen: [60.3913, 5.3221],
  trondheim: [63.4305, 10.3951],
  stavanger: [58.9700, 5.7331],
  'tromsø': [69.6492, 18.9553],
  tromso: [69.6492, 18.9553],
  drammen: [59.7440, 10.2045],
  kristiansand: [58.1599, 8.0182],
  fredrikstad: [59.2181, 10.9298],
  sandnes: [58.8524, 5.7352],
  'ålesund': [62.4722, 6.1495],
  alesund: [62.4722, 6.1495],
  'bodø': [67.2804, 14.4049],
  bodo: [67.2804, 14.4049],
  'lillestrøm': [59.9559, 11.0504],
  lillestrom: [59.9559, 11.0504],
  'bærum': [59.8946, 10.5270],
  baerum: [59.8946, 10.5270],
  asker: [59.8347, 10.4366],
  stockholm: [59.3293, 18.0686],
  gothenburg: [57.7089, 11.9746],
  'göteborg': [57.7089, 11.9746],
  goteborg: [57.7089, 11.9746],
  'malmö': [55.6050, 13.0038],
  malmo: [55.6050, 13.0038],
  uppsala: [59.8586, 17.6389],
  copenhagen: [55.6761, 12.5683],
  'københavn': [55.6761, 12.5683],
  kobenhavn: [55.6761, 12.5683],
  aarhus: [56.1629, 10.2039],
  helsinki: [60.1699, 24.9384],
  reykjavik: [64.1466, -21.9426],
  london: [51.5072, -0.1276],
  berlin: [52.5200, 13.4050],
  amsterdam: [52.3676, 4.9041],
  paris: [48.8566, 2.3522],
  'new york': [40.7128, -74.0060],
  'san francisco': [37.7749, -122.4194],
};

export function cityCoordinates(city) {
  const key = String(city || '').trim().toLowerCase();
  if (!key || !Object.hasOwn(CITY_COORDS, key)) return null;
  const [lat, lng] = CITY_COORDS[key];
  return { lat, lng };
}

export function resolveAreaOrigin(filter, fallbackCity = '') {
  if (filter?.lat != null && filter?.lng != null && Number.isFinite(Number(filter.lat)) && Number.isFinite(Number(filter.lng))) {
    return { lat: Number(filter.lat), lng: Number(filter.lng), source: 'pin' };
  }
  const city = cityCoordinates(fallbackCity);
  if (city) return { ...city, source: 'city' };
  return null;
}

export function inferDefaultCity(items = []) {
  const counts = new Map();
  let bestCity = '';
  let bestCount = 0;
  for (const item of items) {
    const raw = String(item?.city || '').trim();
    if (!raw || !cityCoordinates(raw)) continue;
    const key = raw.toLowerCase();
    const next = (counts.get(key)?.count || 0) + 1;
    const label = counts.get(key)?.label || raw;
    counts.set(key, { count: next, label });
    if (next > bestCount) {
      bestCount = next;
      bestCity = label;
    }
  }
  return bestCity;
}

export function hasUserLocation(filter) {
  return Boolean(
    filter &&
    filter.lat != null &&
    filter.lng != null &&
    Number.isFinite(Number(filter.lat)) &&
    Number.isFinite(Number(filter.lng))
  );
}

export function userDistanceKm(item, filter) {
  if (!item || !hasUserLocation(filter)) return null;
  if (item.meeting_lat == null || item.meeting_lng == null) return null;
  const lat2 = Number(item.meeting_lat);
  const lng2 = Number(item.meeting_lng);
  if (!Number.isFinite(lat2) || !Number.isFinite(lng2)) return null;
  return haversineKm(Number(filter.lat), Number(filter.lng), lat2, lng2);
}

export function itemDistanceKm(item, filter, fallbackCity = '') {
  const origin = resolveAreaOrigin(filter, fallbackCity);
  if (!item || !origin) return null;
  if (item.meeting_lat == null || item.meeting_lng == null) return null;
  const lat2 = Number(item.meeting_lat);
  const lng2 = Number(item.meeting_lng);
  if (!Number.isFinite(lat2) || !Number.isFinite(lng2)) return null;
  return haversineKm(origin.lat, origin.lng, lat2, lng2);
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
  if (lat != null && lng != null && raw.source === 'gps') {
    return { radiusKm, lat, lng, source: 'gps' };
  }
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
  const where = hasUserLocation(filter)
    ? (filter.source === 'gps' ? 'your location' : 'chosen pin')
    : (fallbackCity || '').trim() || 'your city';
  return `${formatDistanceRadius(filter.radiusKm)} of ${where}`;
}

export function matchesAreaFilter(item, filter, fallbackCity = '') {
  if (!filter?.radiusKm) return true;
  if (!item) return true;
  const origin = resolveAreaOrigin(filter, fallbackCity);
  if (origin && item.meeting_lat != null && item.meeting_lng != null) {
    return haversineKm(origin.lat, origin.lng, Number(item.meeting_lat), Number(item.meeting_lng)) <= filter.radiusKm;
  }
  const targetCity = String(fallbackCity || '').trim().toLowerCase();
  const itemCity = String(item.city || '').trim().toLowerCase();
  if (targetCity && itemCity) return itemCity === targetCity;
  if (origin || targetCity) return false;
  return true;
}

