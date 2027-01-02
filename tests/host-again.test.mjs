import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHostAgainParams } from '../public/js/ui/activity-actions.js';

const sample = {
  id: 'past-1',
  title: 'Evening sauna by the fjord',
  description: 'Bring a towel and swimwear.',
  categories: ['Sauna', 'Relaxed', 'Fjord dip'],
  city: 'Oslo',
  meeting_spot: 'SALT dock',
  meeting_lat: 59.9069,
  meeting_lng: 10.7478,
  max_people: 6,
  start_time: '18:00:00',
  end_time: '19:30:00',
};

test('buildHostAgainParams copies details, custom tags, pin & duration and picks Today when >= 15 min ahead', () => {
  const now = new Date(2026, 11, 26, 15, 0, 0); // Dec 26, 2026 15:00 local
  const params = buildHostAgainParams(sample, now);
  assert.deepEqual(params, {
    from: 'active',
    isHostAgain: true,
    prefillTitle: 'Evening sauna by the fjord',
    prefillDescription: 'Bring a towel and swimwear.',
    prefillCategories: ['Sauna', 'Relaxed', 'Fjord dip'],
    prefillCity: 'Oslo',
    prefillSpot: 'SALT dock',
    prefillMaxPeople: 6,
    prefillPin: { lat: 59.9069, lng: 10.7478 },
    prefillDate: '2026-12-26',
    prefillStart: '18:00',
    prefillEnd: '19:30',
  });
});

test('buildHostAgainParams rolls to Tomorrow (including year rollover) when start time already passed', () => {
  const now = new Date(2026, 11, 31, 17, 50, 0); // Dec 31, 2026 17:50 local (only 10m before 18:00)
  const params = buildHostAgainParams(sample, now);
  assert.equal(params.prefillDate, '2027-01-01');
  assert.equal(params.prefillStart, '18:00');
  assert.equal(params.prefillEnd, '19:30');

  const noTimes = buildHostAgainParams({ title: 'Quick coffee', category: 'Drink / Coffee' }, now);
  assert.equal(noTimes.prefillDate, '2027-01-01');
  assert.deepEqual(noTimes.prefillCategories, ['Drink / Coffee']);
  assert.equal(noTimes.prefillPin, undefined);
});

test('buildHostAgainParams preserves overnight end times', () => {
  const now = new Date(2026, 11, 26, 15, 0, 0);
  const params = buildHostAgainParams({ ...sample, start_time: '23:00:00', end_time: '01:30:00' }, now);
  assert.equal(params.prefillStart, '23:00');
  assert.equal(params.prefillEnd, '01:30');
});

