import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { buildCalendarModel, calendarDateISO, calendarEntrySchedule, calendarMonthDays, normalizeCalendarMonth, parseCalendarDate, selectCalendarMonthDate, shiftCalendarMonth } from '../public/js/calendar-view.js';
import { getCalendarEmptyDayActionParams } from '../public/js/ui/calendar.js';

const now = new Date('2026-12-31T12:00:00');
const activity = (id, extra = {}) => ({ id, creator_id: 'other', title: id, activity_date: '2026-12-31', start_time: '15:00:00', end_time: '16:00:00', status: 'open', my_participation: { status: 'joined' }, ...extra });

test('Monday-first December grid contains January spillover without changing date keys', () => {
  const days = calendarMonthDays('2026-12', '2026-12-31');
  assert.equal(days[0].date, '2026-11-30');
  assert.equal(days.length % 7, 0);
  assert.equal(days.find(d => d.date === '2026-12-31').isToday, true);
  assert.equal(days.find(d => d.date === '2027-01-02').inMonth, false);
  assert.equal(parseCalendarDate(days[0].date).getDay(), 1);
});

test('leap February and six-week months include every real day exactly once', () => {
  assert.equal(calendarMonthDays('2024-02').filter(d => d.inMonth).length, 29);
  assert.equal(calendarMonthDays('2025-02').filter(d => d.inMonth).length, 28);
  const august = calendarMonthDays('2026-08');
  assert.equal(august.length, 42);
  assert.equal(new Set(august.map(d => d.date)).size, 42);
});

test('month navigation handles year boundaries and clamps the selected day', () => {
  assert.equal(shiftCalendarMonth('2026-12', 1), '2027-01');
  assert.equal(shiftCalendarMonth('2027-01', -1), '2026-12');
  assert.equal(selectCalendarMonthDate('2027-02', '2027-01-31'), '2027-02-28');
  assert.equal(selectCalendarMonthDate('2024-02', '2024-01-31'), '2024-02-29');
});

test('invalid dates do not roll into another month or crash the calendar', () => {
  for (const value of ['2026-02-29', '2026-04-31', '2026-13-01', '2026-00-01', '2026-12-00', 'not-a-date', null]) assert.equal(parseCalendarDate(value), null);
  assert.equal(normalizeCalendarMonth('bad', now), '2026-12');
  assert.equal(calendarDateISO(new Date('bad')), null);
  const model = buildCalendarModel([activity('invalid', { activity_date: '2026-02-30' })], { userId: 'me', now });
  assert.equal(model.byDate.size, 0);
  assert.equal(model.undated.length, 1);
  assert.equal(calendarEntrySchedule(model.undated[0]), 'Date to be confirmed');
});

test('local dates survive negative and positive UTC offsets and DST boundaries', () => {
  const moduleUrl = new URL('../public/js/calendar-view.js', import.meta.url).href;
  const script = `import { parseCalendarDate, calendarDateISO, calendarMonthDays } from ${JSON.stringify(moduleUrl)}; console.log(JSON.stringify(['2026-03-29','2026-10-25','2026-12-31'].map(value => calendarDateISO(parseCalendarDate(value))))); console.log(calendarMonthDays('2026-12')[0].date);`;
  for (const TZ of ['America/Los_Angeles', 'Europe/Oslo', 'Pacific/Kiritimati']) {
    const lines = execFileSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, TZ }, encoding: 'utf8' }).trim().split('\n');
    assert.deepEqual(JSON.parse(lines[0]), ['2026-03-29', '2026-10-25', '2026-12-31'], TZ);
    assert.equal(lines[1], '2026-11-30', TZ);
  }
});

test('calendar includes hosted, joined and historical participation but excludes unrelated and deleted rows', () => {
  const rows = [activity('host', { creator_id: 'me', my_participation: null }), activity('joined'), activity('past', { activity_date: '2026-12-01' }), activity('public', { my_participation: null }), activity('deleted', { deleted_at: '2026-12-30' })];
  const model = buildCalendarModel(rows, { userId: 'me', now });
  assert.deepEqual(model.entries.map(e => e.activity.id), ['past', 'host', 'joined']);
  assert.equal(model.entries.find(e => e.activity.id === 'host').label, 'Hosting');
  assert.equal(model.entries.find(e => e.activity.id === 'past').state, 'past');
  assert.equal(rows[0].my_participation, null);
});

test('ended and left participation remain truthful rather than appearing as upcoming attendance', () => {
  const model = buildCalendarModel([activity('ended', { status: 'ended_early' }), activity('left', { my_participation: { status: 'left' } }), activity('completed', { status: 'completed', activity_date: '2027-01-02' }), activity('walked', { my_participation: { status: 'walked_away' } })], { userId: 'me', now });
  assert.deepEqual(Object.fromEntries(model.entries.map(e => [e.activity.id, e.label])), { ended: 'Ended early', left: 'Left', walked: 'Left', completed: 'Completed' });
  assert.ok(model.entries.every(e => e.state !== 'upcoming'));
});

test('wide flexible windows are separate from exact-day and any-time-on-a-day plans', () => {
  const model = buildCalendarModel([activity('week', { activity_date: '2027-01-06', start_time: '23:57', end_time: '23:59' }), activity('weekend', { activity_date: '2027-01-03', start_time: '23:56', end_time: '23:59' }), activity('month', { activity_date: '2027-01-29', start_time: '23:55', end_time: '23:59' }), activity('anytime', { start_time: '23:58', end_time: '23:59' }), activity('fixed')], { userId: 'me', now, month: '2026-12' });
  assert.deepEqual(model.flexible.map(e => e.activity.id), ['weekend', 'week', 'month']);
  assert.equal(model.byDate.has('2027-01-06'), false);
  assert.deepEqual(model.byDate.get('2026-12-31').map(e => e.activity.id), ['fixed', 'anytime']);
  assert.equal(calendarEntrySchedule(model.byDate.get('2026-12-31')[1]), 'Any time');
  assert.equal(calendarEntrySchedule(model.flexible[1]), 'Flexible week · window ends 6 Jan');
});

test('past flexible plans retain their actual deadline instead of claiming this week', () => {
  const model = buildCalendarModel([activity('old-week', { activity_date: '2026-11-20', start_time: '23:57', end_time: '23:59' })], { userId: 'me', now, month: '2026-11' });
  assert.equal(calendarEntrySchedule(model.flexible[0]), 'Flexible week · window ended 20 Nov');
  assert.equal(buildCalendarModel(model.entries.map(e => e.activity), { userId: 'me', now, month: '2026-12' }).flexible.length, 0);
});

test('ending or completing a flexible meetup early does not invent a future window-end event', () => {
  const model = buildCalendarModel([
    activity('ended', { activity_date: '2027-01-06', start_time: '23:57', end_time: '23:59', status: 'ended_early' }),
    activity('completed', { activity_date: '2027-01-06', start_time: '23:57', end_time: '23:59', status: 'completed' }),
  ], { userId: 'me', now, month: '2027-01' });
  assert.ok(model.flexible.every(entry => calendarEntrySchedule(entry) === 'Flexible week · window ends 6 Jan'));
  assert.equal(model.flexible.find(entry => entry.activity.id === 'ended').label, 'Ended early');
  assert.equal(model.flexible.find(entry => entry.activity.id === 'completed').label, 'Completed');
});

test('flexible window expiration follows the supplied local clock, including a midnight change', () => {
  const rows = [activity('week', { start_time: '23:57', end_time: '23:59' })];
  const before = buildCalendarModel(rows, { userId: 'me', now: new Date('2026-12-31T23:58:00') });
  const after = buildCalendarModel(rows, { userId: 'me', now: new Date('2027-01-01T00:01:00'), month: '2026-12' });
  assert.equal(calendarEntrySchedule(before.flexible[0]), 'Flexible week · window ends 31 Dec');
  assert.equal(calendarEntrySchedule(after.flexible[0]), 'Flexible week · window ended 31 Dec');
});

test('multiple plans sort by local start time, preserve spillover events and deduplicate IDs', () => {
  const rows = [activity('late', { start_time: '20:00', end_time: '21:00' }), activity('early'), activity('january', { activity_date: '2027-01-02' }), activity('early')];
  const model = buildCalendarModel(rows, { userId: 'me', now });
  assert.deepEqual(model.byDate.get('2026-12-31').map(e => e.activity.id), ['early', 'late']);
  assert.equal(model.days.find(d => d.date === '2027-01-02').entries[0].activity.id, 'january');
  assert.equal(calendarEntrySchedule(model.byDate.get('2026-12-31')[0]), '15:00–16:00');
  assert.equal(calendarEntrySchedule({ ...model.entries[0], activity: { start_time: 'oops' } }), 'Time to be confirmed');
});

test('overnight activities stay on their start date with next-day label and expire after midnight end', () => {
  const rows = [activity('nye', { activity_date: '2026-12-31', start_time: '23:00:00', end_time: '01:30:00' })];
  const during = buildCalendarModel(rows, { userId: 'me', now: new Date('2027-01-01T00:30:00'), month: '2026-12' });
  assert.equal(during.byDate.get('2026-12-31').length, 1);
  assert.equal(during.byDate.has('2027-01-01'), false);
  const entryDuring = during.byDate.get('2026-12-31')[0];
  assert.equal(entryDuring.state, 'upcoming');
  assert.equal(calendarEntrySchedule(entryDuring), '23:00–01:30 (next day)');

  const ended = buildCalendarModel(rows, { userId: 'me', now: new Date('2027-01-01T01:30:00'), month: '2026-12' });
  assert.equal(ended.byDate.get('2026-12-31')[0].state, 'past');
});

test('calendar empty-day actions prefill exact date for today/future and hide actions on past days', async () => {
  assert.equal(getCalendarEmptyDayActionParams('2027-01-01', '2027-01-02'), null);
  assert.deepEqual(getCalendarEmptyDayActionParams('2027-01-02', '2027-01-02'), {
    dayLabel: 'today',
    browseParams: { selectedDate: 'TODAY' },
    createParams: { prefillDate: '2027-01-02', from: 'calendar' },
  });
  assert.deepEqual(getCalendarEmptyDayActionParams('2027-01-09', '2027-01-02'), {
    dayLabel: 'this day',
    browseParams: { selectedDate: '2027-01-09' },
    createParams: { prefillDate: '2027-01-09', from: 'calendar' },
  });

  const [calendarSrc, postSrc] = await Promise.all([
    readFile(new URL('../public/js/ui/calendar.js', import.meta.url), 'utf8'),
    readFile(new URL('../public/js/ui/post.js', import.meta.url), 'utf8'),
  ]);
  assert.match(calendarSrc, /Find an activity for \$\{emptyActions\.dayLabel\}/);
  assert.match(calendarSrc, /Create an activity for \$\{emptyActions\.dayLabel\}/);
  assert.match(calendarSrc, /No plans on this day\./);
  assert.match(postSrc, /ctx\.params\?\.from === 'calendar' \? 'calendar'/);
});
