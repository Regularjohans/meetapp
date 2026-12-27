import test from 'node:test';
import assert from 'node:assert/strict';
import { FLEX_MONTH_TIMES, FLEX_TODAY_TIMES, FLEX_WEEK_TIMES, FLEX_WEEKEND_TIMES } from '../public/js/activity-order.js';
import { buildShareActivityMessage } from '../public/js/ui/activity-actions.js';

const fmt = d => (d === '2026-12-28' ? 'Mon, Dec 28' : d);

test('buildShareActivityMessage formats exact schedule with spot count', () => {
  const msg = buildShareActivityMessage({
    title: 'Evening walk by Akerselva',
    activity_date: '2026-12-28',
    start_time: '18:00:00',
    end_time: '19:30:00',
    meeting_spot: 'Mathallen',
    city: 'Oslo',
    max_people: 4,
    participant_count: 1,
  }, fmt);
  assert.equal(
    msg,
    'Evening walk by Akerselva\n📅 Mon, Dec 28 · 18:00–19:30\n📍 Mathallen · Oslo\n👥 3 spots left\nWanna join?'
  );
});

test('buildShareActivityMessage uses singular spot left and handles full plans', () => {
  const oneLeft = buildShareActivityMessage({
    title: '2v2 Tennis',
    activity_date: '2026-12-28',
    start_time: '17:00',
    end_time: '18:00',
    meeting_spot: 'Frognerparken',
    max_people: 4,
    participant_count: 3,
  }, fmt);
  assert.match(oneLeft, /👥 1 spot left/);

  const full = buildShareActivityMessage({
    title: 'Sauna dip',
    activity_date: '2026-12-28',
    start_time: '19:00',
    end_time: '20:00',
    max_people: 2,
    participant_count: 2,
  }, fmt);
  assert.match(full, /👥 Currently full/);
});

test('buildShareActivityMessage handles flexible windows and missing spot', () => {
  const flexToday = buildShareActivityMessage({
    title: 'Coffee walk',
    activity_date: new Date().toLocaleDateString('en-CA'),
    start_time: FLEX_TODAY_TIMES.start,
    end_time: FLEX_TODAY_TIMES.end,
    city: 'Oslo',
    max_people: 3,
    participant_count: 1,
  }, fmt);
  assert.equal(flexToday, 'Coffee walk\n📅 Flexible · Any time today\n📍 Oslo\n👥 2 spots left\nWanna join?');

  const flexWeekend = buildShareActivityMessage({
    title: 'Cold plunge',
    activity_date: '2026-12-27',
    start_time: FLEX_WEEKEND_TIMES.start,
    end_time: FLEX_WEEKEND_TIMES.end,
  }, fmt);
  assert.equal(flexWeekend, 'Cold plunge\n📅 Flexible · This weekend\nWanna join?');

  const flexWeek = buildShareActivityMessage({
    title: 'Board games',
    activity_date: '2026-12-30',
    start_time: FLEX_WEEK_TIMES.start,
    end_time: FLEX_WEEK_TIMES.end,
  }, fmt);
  assert.match(flexWeek, /📅 Flexible · Any time this week/);

  const flexMonth = buildShareActivityMessage({
    title: 'Pottery night',
    activity_date: '2026-12-31',
    start_time: FLEX_MONTH_TIMES.start,
    end_time: FLEX_MONTH_TIMES.end,
  }, fmt);
  assert.match(flexMonth, /📅 Flexible · Any time this month/);
});
