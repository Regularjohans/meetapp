import test from 'node:test';
import assert from 'node:assert/strict';
import {
  haversineKm,
  matchesAreaFilter,
  describeAreaFilter,
  saveAreaFilter,
  getAreaFilter,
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
});

