import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPhotonFeature, parsePhotonResults, searchAddresses } from '../public/js/address-search.js';

test('formatPhotonFeature formats named places and drops invalid coordinates', () => {
  const place = formatPhotonFeature({
    properties: { name: 'Mathallen', street: 'Vulkan', housenumber: '5', district: 'Grünerløkka', city: 'Oslo', country: 'Norge' },
    geometry: { coordinates: [10.7521, 59.9222] },
  });
  assert.deepEqual(place, {
    primary: 'Mathallen',
    secondary: 'Vulkan 5 · Grünerløkka · Oslo · Norge',
    spotLabel: 'Mathallen',
    city: 'Oslo',
    state: '',
    country: 'Norge',
    lat: 59.9222,
    lng: 10.7521,
  });
  assert.equal(formatPhotonFeature({ properties: { name: 'Nowhere' }, geometry: { coordinates: [999, 59] } }), null);
  assert.equal(formatPhotonFeature({ properties: {}, geometry: { coordinates: [10, 59] } }), null);
});

test('parsePhotonResults deduplicates place and city results', () => {
  const geo = {
    features: [
      { properties: { name: 'Sørenga', district: 'Gamle Oslo', city: 'Oslo', country: 'Norge' }, geometry: { coordinates: [10.7586, 59.9034] } },
      { properties: { name: 'Sørenga', district: 'Gamle Oslo', city: 'Oslo', country: 'Norge' }, geometry: { coordinates: [10.7587, 59.9035] } },
      { properties: { name: 'Bergen Sentrum', city: 'Bergen', state: 'Vestland', country: 'Norge' }, geometry: { coordinates: [5.3221, 60.3913] } },
      { properties: { name: 'Bryggen', city: 'Bergen', state: 'Vestland', country: 'Norge' }, geometry: { coordinates: [5.3245, 60.3971] } },
    ],
  };
  const places = parsePhotonResults(geo, { mode: 'place', limit: 5 });
  assert.equal(places.length, 3);
  assert.equal(places[0].primary, 'Sørenga');

  const cities = parsePhotonResults(geo, { mode: 'city', limit: 5 });
  assert.equal(cities.length, 2);
  assert.equal(cities[0].primary, 'Oslo');
  assert.equal(cities[1].primary, 'Bergen');
  assert.equal(cities[1].secondary, 'Vestland, Norge');
});

test('searchAddresses skips short queries, sends bias params, caches results, and handles errors silently', async () => {
  let calls = 0;
  let lastUrl = '';
  const mockFetch = async (url) => {
    calls += 1;
    lastUrl = url;
    return {
      ok: true,
      json: async () => ({
        features: [
          { properties: { name: 'Operahuset', city: 'Oslo', country: 'Norge' }, geometry: { coordinates: [10.7531, 59.9075] } },
        ],
      }),
    };
  };

  assert.deepEqual(await searchAddresses('o', { fetchImpl: mockFetch }), []);
  assert.equal(calls, 0);

  const first = await searchAddresses('Operahuset', { bias: { lat: 59.9139, lng: 10.7522 }, fetchImpl: mockFetch });
  assert.equal(first.length, 1);
  assert.equal(first[0].spotLabel, 'Operahuset');
  assert.match(lastUrl, /photon\.komoot\.io\/api\/\?/);
  assert.match(lastUrl, /lat=59\.9139/);
  assert.match(lastUrl, /lon=10\.7522/);
  assert.equal(calls, 1);

  const second = await searchAddresses('operahuset', { bias: { lat: 59.9139, lng: 10.7522 }, fetchImpl: mockFetch });
  assert.equal(second.length, 1);
  assert.equal(calls, 1);

  const failed = await searchAddresses('WillFailQuery', { fetchImpl: async () => { throw new Error('offline'); } });
  assert.deepEqual(failed, []);
});
