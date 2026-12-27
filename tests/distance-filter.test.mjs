import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DISTANCE_SLIDER_STOPS,
  distanceStopToIndex,
  formatDistanceKm,
  formatDistanceRadius,
  haversineKm,
  inferDefaultCity,
  itemDistanceKm,
  matchesAreaFilter,
  resolveAreaOrigin,
  describeAreaFilter,
  saveAreaFilter,
  getAreaFilter,
  hasUserLocation,
  userDistanceKm,
} from '../public/js/distance-filter.js';

function createMemoryStorage() {
  const data = new Map();
  return {
    getItem: key => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
  };
}

test('haversineKm calculates approximate distance between Oslo and Stockholm', () => {
  const km = haversineKm(59.9139, 10.7522, 59.3293, 18.0686);
  assert.ok(km > 410 && km < 425);
});

test('matchesAreaFilter filters by radius and falls back to city uniformly', () => {
  const osloCenter = { radiusKm: 10, lat: 59.9139, lng: 10.7522 };
  const nearby = { city: 'Oslo', meeting_lat: 59.92, meeting_lng: 10.76 };
  const far = { city: 'Stockholm', meeting_lat: 59.3293, meeting_lng: 18.0686 };
  const unpinnedStockholm = { city: 'Stockholm', meeting_lat: null, meeting_lng: null };
  const unpinnedOslo = { city: 'Oslo', meeting_lat: null, meeting_lng: null };
  const unpinnedNoCity = { city: '', meeting_lat: null, meeting_lng: null };

  assert.equal(matchesAreaFilter(nearby, osloCenter, 'Oslo'), true);
  assert.equal(matchesAreaFilter(far, osloCenter, 'Oslo'), false);
  assert.equal(matchesAreaFilter(unpinnedStockholm, osloCenter, 'Oslo'), false);
  assert.equal(matchesAreaFilter(unpinnedOslo, osloCenter, 'Oslo'), true);
  assert.equal(matchesAreaFilter(unpinnedNoCity, osloCenter, 'Oslo'), false);
  assert.equal(matchesAreaFilter(unpinnedNoCity, { radiusKm: 10, lat: null, lng: null }, 'Oslo'), false);
  assert.equal(matchesAreaFilter(unpinnedStockholm, osloCenter, ''), false);
  assert.equal(matchesAreaFilter(unpinnedNoCity, { radiusKm: 10, lat: null, lng: null }, ''), true);
  assert.equal(matchesAreaFilter(far, { radiusKm: null, lat: null, lng: null }, 'Oslo'), true);
});

test('saveAreaFilter and getAreaFilter persist normalized values in localStorage', () => {
  globalThis.localStorage = createMemoryStorage();
  const saved = saveAreaFilter({ radiusKm: 25, lat: 59.91, lng: 10.75 });
  assert.deepEqual(saved, { radiusKm: 25, lat: 59.91, lng: 10.75 });
  assert.deepEqual(getAreaFilter(), saved);
  assert.equal(describeAreaFilter(saved, 'Oslo'), 'Within 25 km of chosen pin');
  assert.equal(describeAreaFilter({ radiusKm: 10, lat: null, lng: null }, 'Oslo'), 'Within 10 km of Oslo');
  assert.equal(describeAreaFilter({ radiusKm: 0.5, lat: 59.91, lng: 10.75 }, 'Oslo'), 'Within 500 m of chosen pin');
  assert.deepEqual(saveAreaFilter({ radiusKm: 0.1, lat: null, lng: null }), { radiusKm: 0.1, lat: null, lng: null });
  assert.deepEqual(saveAreaFilter({ radiusKm: 2, lat: null, lng: null }), { radiusKm: 2, lat: null, lng: null });
});

test('distance slider helpers map stops and labels accurately', () => {
  assert.deepEqual(DISTANCE_SLIDER_STOPS, [
    0.1, 0.5,
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
    30, 40, 50, 75, 100,
    null,
  ]);
  assert.equal(DISTANCE_SLIDER_STOPS.length, 33);
  assert.equal(distanceStopToIndex(0.1), 0);
  assert.equal(distanceStopToIndex(0.5), 1);
  assert.equal(distanceStopToIndex(1), 2);
  assert.equal(distanceStopToIndex(13), 14);
  assert.equal(distanceStopToIndex(25), 26);
  assert.equal(distanceStopToIndex(null), 32);
  assert.equal(distanceStopToIndex(999), 32);
  assert.equal(formatDistanceRadius(0.1), 'Within 100 m');
  assert.equal(formatDistanceRadius(0.5), 'Within 500 m');
  assert.equal(formatDistanceRadius(13), 'Within 13 km');
  assert.equal(formatDistanceRadius(25), 'Within 25 km');
  assert.equal(formatDistanceRadius(null), 'Any distance');
});

test('formatDistanceKm and itemDistanceKm format nearby and far distances cleanly', () => {
  assert.equal(formatDistanceKm(null), '');
  assert.equal(formatDistanceKm(-1), '');
  assert.equal(formatDistanceKm(0.01), '50 m');
  assert.equal(formatDistanceKm(0.24), '250 m');
  assert.equal(formatDistanceKm(0.98), '1.0 km');
  assert.equal(formatDistanceKm(2.34), '2.3 km');
  assert.equal(formatDistanceKm(12.6), '13 km');

  const pin = { lat: 59.9139, lng: 10.7522 };
  assert.equal(itemDistanceKm({ meeting_lat: null, meeting_lng: null }, pin), null);
  assert.equal(itemDistanceKm({ meeting_lat: 59.92, meeting_lng: 10.76 }, { lat: null, lng: null }), null);
  const km = itemDistanceKm({ meeting_lat: 59.92, meeting_lng: 10.76 }, pin);
  assert.ok(km > 0.5 && km < 1.5);
});

test('city-center fallback enables instant slider filtering and distance readouts without a manual pin', () => {
  const noPin = { radiusKm: 1, lat: null, lng: null };
  const closeOslo = { city: 'Oslo', meeting_lat: 59.916, meeting_lng: 10.755 };
  const farOslo = { city: 'Oslo', meeting_lat: 59.96, meeting_lng: 10.75 };

  assert.equal(resolveAreaOrigin({ lat: 60.0, lng: 10.5 }, 'Oslo').source, 'pin');
  assert.equal(resolveAreaOrigin(noPin, 'Oslo').source, 'city');
  assert.equal(resolveAreaOrigin(noPin, 'Unknownville'), null);

  assert.equal(matchesAreaFilter(closeOslo, noPin, 'Oslo'), true);
  assert.equal(matchesAreaFilter(farOslo, noPin, 'Oslo'), false);
  assert.equal(matchesAreaFilter(farOslo, { radiusKm: 10, lat: null, lng: null }, 'Oslo'), true);

  const km = itemDistanceKm(closeOslo, noPin, 'Oslo');
  assert.ok(km != null && km > 0.1 && km < 1);
  assert.equal(itemDistanceKm(closeOslo, noPin), null);

  assert.equal(inferDefaultCity([{ city: 'Bergen' }, { city: 'Oslo' }, { city: 'Oslo' }, { city: 'Nowhere' }]), 'Oslo');
  assert.equal(inferDefaultCity([{ city: 'Nowhere' }]), '');
});

test('hasUserLocation and userDistanceKm require explicit GPS or pin location', () => {
  globalThis.localStorage = createMemoryStorage();
  const osloItem = { city: 'Oslo', meeting_lat: 59.92, meeting_lng: 10.76 };
  const noLocation = { radiusKm: 10, lat: null, lng: null };
  assert.equal(hasUserLocation(noLocation), false);
  assert.equal(userDistanceKm(osloItem, noLocation), null);

  const gpsSaved = saveAreaFilter({ radiusKm: 5, lat: 59.9139, lng: 10.7522, source: 'gps' });
  assert.deepEqual(gpsSaved, { radiusKm: 5, lat: 59.9139, lng: 10.7522, source: 'gps' });
  assert.deepEqual(getAreaFilter(), gpsSaved);
  assert.equal(hasUserLocation(gpsSaved), true);
  assert.equal(describeAreaFilter(gpsSaved, 'Oslo'), 'Within 5 km of your location');
  const km = userDistanceKm(osloItem, gpsSaved);
  assert.ok(km != null && km > 0.5 && km < 1.5);
  assert.equal(userDistanceKm({ city: 'Oslo', meeting_lat: null, meeting_lng: null }, gpsSaved), null);

  const clearedPin = saveAreaFilter({ radiusKm: 5, lat: 59.91, lng: 10.75 });
  assert.deepEqual(clearedPin, { radiusKm: 5, lat: 59.91, lng: 10.75 });
  assert.equal(describeAreaFilter(clearedPin, 'Oslo'), 'Within 5 km of chosen pin');
});

