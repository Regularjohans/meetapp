import test from 'node:test';
import assert from 'node:assert/strict';
import { FLEX_DAY_TIMES, FLEX_MONTH_TIMES, FLEX_TODAY_TIMES, FLEX_WEEK_TIMES, FLEX_WEEKEND_TIMES, UNLIMITED_GROUP_SIZE, activityEnd, defaultMeetupSlot, formatActivitySchedule, formatCardDateLabel, formatDateFilterLabel, formatGroupCapacityLabel, formatStartsSoon, getActivityPracticalMeta, getActivityTimeTile, getFlexibleTimeMode, getMeetupStatusMeta, getMonthEndDateISO, getWeekendEndDateISO, isCurrentActivity, isNewActivity, isOvernightActivity, isPublicListing, isUnlimitedGroupSize, matchesDateFilter, partitionMeetups } from '../public/js/activity-order.js';
import { readFile } from 'node:fs/promises';
import { normalizeNewActivity } from '../public/js/activity-data.js';
import { buildActivityPreviewMeta } from '../public/js/activity-links.js';
import { buildShareActivityMessage } from '../public/js/ui/activity-actions.js';
import { formatFriendlyDate } from '../public/js/constants.js';
import { buildActivityIcs } from '../public/js/ui/activity-actions.js';

const now = new Date('2026-12-20T12:00:00');
const activity = (id, date, start, status = 'open', participation = 'joined') => ({
  id, activity_date: date, start_time: start, end_time: `${String(Number(start.slice(0,2)) + 1).padStart(2,'0')}:00:00`,
  status, my_participation: participation ? { status: participation } : null,
});

test('meetups put the nearest upcoming first, independent of creation or join order', () => {
  const rows = [activity('later','2026-12-22','18:00'), activity('tonight','2026-12-20','18:00'), activity('next','2026-12-20','13:00')];
  assert.deepEqual(partitionMeetups(rows, now).upcoming.map(a=>a.id), ['next','tonight','later']);
  assert.deepEqual(rows.map(a=>a.id), ['later','tonight','next']);
});

test('history includes completed, ended and expired plans, most recent date first', () => {
  const rows = [activity('old','2026-12-01','18:00','completed'), activity('expired','2026-12-20','09:00'), activity('ended','2026-12-19','18:00','ended_early')];
  const groups = partitionMeetups(rows, now);
  assert.equal(groups.upcoming.length, 0);
  assert.deepEqual(groups.history.map(a=>a.id), ['expired','ended','old']);
});

test('same-day history sorts by time and never promotes completed future-dated meetups', () => {
  const rows = [activity('morning','2026-12-20','08:00','completed'), activity('recent','2026-12-20','10:00','completed'), activity('finished-early','2026-12-21','18:00','completed')];
  assert.deepEqual(partitionMeetups(rows,now).history.map(a=>a.id), ['finished-early','recent','morning']);
  assert.equal(partitionMeetups(rows,now).upcoming.length,0);
});

test('ongoing stays current until its end; expired listings are excluded from Activities', () => {
  const ongoing = {...activity('ongoing','2026-12-20','11:30','active'), end_time:'12:30:00'};
  assert.equal(isCurrentActivity(ongoing,now),true);
  assert.equal(isCurrentActivity(ongoing,new Date('2026-12-20T12:30:00')),false);
  assert.equal(isCurrentActivity({...ongoing,status:'completed'},now),false);
  assert.equal(isCurrentActivity({...ongoing,status:'ended_early'},now),false);
});

test('left or ended participation is history; other people’s plans are not my meetups', () => {
  const rows = [activity('left','2026-12-21','18:00','open','left'), activity('walked','2026-12-21','19:00','active','walked_away'), activity('public','2026-12-21','20:00','open',null)];
  const groups=partitionMeetups(rows,now);
  assert.equal(groups.upcoming.length,0);
  assert.deepEqual(groups.history.map(a=>a.id),['walked','left']);
});

test('missing time defaults to end of the day; malformed dates are not current listings', () => {
  assert.equal(isCurrentActivity({status:'open', activity_date:'2026-12-20'},now),true);
  assert.equal(isCurrentActivity({status:'open', activity_date:'bad-date'},now),false);
});

test('public activity list excludes activities once their meetup start time has passed', () => {
  const pastMeetup = { ...activity('past', '2026-12-20', '11:30', 'open'), end_time: '12:30:00' };
  const exactMeetup = { ...activity('exact', '2026-12-20', '12:00', 'open'), end_time: '13:00:00' };
  const futureMeetup = { ...activity('future', '2026-12-20', '12:01', 'open'), end_time: '13:01:00' };
  assert.equal(isPublicListing(pastMeetup, now), false);
  assert.equal(isPublicListing(exactMeetup, now), false);
  assert.equal(isPublicListing(futureMeetup, now), true);
  assert.equal(isCurrentActivity(pastMeetup, now), true);
});

test('defaultMeetupSlot picks next half-hour slot with buffer and rolls over late at night', () => {
  assert.deepEqual(defaultMeetupSlot(new Date('2026-12-20T12:00:00')), {
    date: '2026-12-20', start: '12:30', end: '13:30',
  });
  assert.deepEqual(defaultMeetupSlot(new Date('2026-12-20T20:15:00')), {
    date: '2026-12-20', start: '20:30', end: '21:30',
  });
  assert.deepEqual(defaultMeetupSlot(new Date('2026-12-20T20:16:00')), {
    date: '2026-12-20', start: '21:00', end: '22:00',
  });
  assert.deepEqual(defaultMeetupSlot(new Date('2026-12-20T22:50:00')), {
    date: '2026-12-21', start: '10:00', end: '11:00',
  });
});

test('matchesDateFilter and formatDateFilterLabel support all presets and specific dates', () => {
  const today = '2026-12-23'; // Wednesday
  assert.equal(matchesDateFilter('2027-02-01', 'ALL', today), true);
  assert.equal(matchesDateFilter('2026-12-23', 'TODAY', today), true);
  assert.equal(matchesDateFilter('2026-12-24', 'TODAY', today), false);
  assert.equal(matchesDateFilter('2026-12-24', 'TOMORROW', today), true);
  assert.equal(matchesDateFilter('2026-12-25', 'TOMORROW', today), false);
  assert.equal(matchesDateFilter('2026-12-25', 'WEEKEND', today), false); // Fri
  assert.equal(matchesDateFilter('2026-12-26', 'WEEKEND', today), true);  // Sat
  assert.equal(matchesDateFilter('2026-12-27', 'WEEKEND', today), true);  // Sun
  assert.equal(matchesDateFilter('2026-12-28', 'WEEKEND', today), false); // Mon
  assert.equal(matchesDateFilter('2026-12-26', 'WEEKEND', '2026-12-26'), true);  // On Sat -> Sat
  assert.equal(matchesDateFilter('2026-12-27', 'WEEKEND', '2026-12-26'), true);  // On Sat -> Sun
  assert.equal(matchesDateFilter('2026-12-27', 'WEEKEND', '2026-12-27'), true);  // On Sun -> Sun
  assert.equal(matchesDateFilter('2026-12-26', 'WEEKEND', '2026-12-27'), false); // On Sun -> yesterday Sat
  assert.equal(matchesDateFilter('2026-12-23', 'WEEK', today), true);
  assert.equal(matchesDateFilter('2026-12-29', 'WEEK', today), true);
  assert.equal(matchesDateFilter('2026-12-30', 'WEEK', today), false);
  assert.equal(matchesDateFilter('2026-12-31', 'MONTH', today), true);
  assert.equal(matchesDateFilter('2027-01-01', 'MONTH', today), false);
  assert.equal(matchesDateFilter('2027-01-15', '2027-01-15', today), true);
  assert.equal(matchesDateFilter('2027-01-14', '2027-01-15', today), false);
  assert.equal(matchesDateFilter('', 'TODAY', today), false);
  assert.equal(formatDateFilterLabel('ALL'), 'All activities');
  assert.equal(formatDateFilterLabel('TODAY'), 'Today');
  assert.equal(formatDateFilterLabel('TOMORROW'), 'Tomorrow');
  assert.equal(formatDateFilterLabel('WEEKEND'), 'This weekend');
  assert.equal(formatDateFilterLabel('WEEK'), 'This week');
  assert.equal(formatDateFilterLabel('MONTH'), 'This month');
  assert.equal(formatDateFilterLabel('2027-01-15', d => `Date ${d}`), 'Date 2027-01-15');
});

test('formatStartsSoon highlights activities starting within two hours', () => {
  assert.equal(formatStartsSoon(activity('past', '2026-12-20', '11:30'), now), '');
  assert.equal(formatStartsSoon(activity('now', '2026-12-20', '12:00'), now), '');
  assert.equal(formatStartsSoon(activity('soon', '2026-12-20', '12:04'), now), 'Starting soon');
  assert.equal(formatStartsSoon(activity('mins', '2026-12-20', '12:35'), now), 'Starts in 35m');
  assert.equal(formatStartsSoon(activity('hour', '2026-12-20', '13:00'), now), 'Starts in 1h');
  assert.equal(formatStartsSoon(activity('hourmin', '2026-12-20', '13:20'), now), 'Starts in 1h 20m');
  assert.equal(formatStartsSoon(activity('twohours', '2026-12-20', '14:00'), now), 'Starts in 2h');
  assert.equal(formatStartsSoon(activity('later', '2026-12-20', '14:01'), now), '');
  assert.equal(formatStartsSoon({ activity_date: '2026-12-20' }, now), '');
});

test('flexible time helpers handle Today, specific day, This weekend, This week, and This month cleanly', () => {
  const todayISO = '2026-12-20';
  const flexToday = { id: 'ft', activity_date: '2026-12-20', start_time: FLEX_TODAY_TIMES.start, end_time: FLEX_TODAY_TIMES.end, status: 'open', my_participation: { status: 'joined' } };
  const flexTomorrow = { id: 'ftm', activity_date: '2026-12-21', start_time: FLEX_DAY_TIMES.start, end_time: FLEX_DAY_TIMES.end, status: 'open', my_participation: { status: 'joined' } };
  const flexWed = { id: 'fwd', activity_date: '2026-12-23', start_time: FLEX_DAY_TIMES.start, end_time: FLEX_DAY_TIMES.end, status: 'open', my_participation: { status: 'joined' } };
  const flexWeekend = { id: 'fwe', activity_date: '2026-12-27', start_time: FLEX_WEEKEND_TIMES.start, end_time: FLEX_WEEKEND_TIMES.end, status: 'open', my_participation: { status: 'joined' } };
  const flexWeek = { id: 'fw', activity_date: '2026-12-26', start_time: FLEX_WEEK_TIMES.start, end_time: FLEX_WEEK_TIMES.end, status: 'open', my_participation: { status: 'joined' } };
  const flexMonth = { id: 'fm', activity_date: '2026-12-31', start_time: FLEX_MONTH_TIMES.start, end_time: FLEX_MONTH_TIMES.end, status: 'open', my_participation: { status: 'joined' } };
  const exact = { id: 'ex', activity_date: '2026-12-20', start_time: '18:00', end_time: '19:30', status: 'open', my_participation: { status: 'joined' } };

  assert.equal(getFlexibleTimeMode(flexToday, todayISO), 'today');
  assert.equal(getFlexibleTimeMode(flexTomorrow, todayISO), 'day');
  assert.equal(getFlexibleTimeMode(flexWed, todayISO), 'day');
  assert.equal(getFlexibleTimeMode(flexWeekend, todayISO), 'weekend');
  assert.equal(getFlexibleTimeMode(flexWeek, todayISO), 'week');
  assert.equal(getFlexibleTimeMode(flexMonth, todayISO), 'month');
  assert.equal(getFlexibleTimeMode(exact, todayISO), null);

  assert.deepEqual(getActivityTimeTile(flexToday, todayISO), { top: 'Flex', bottom: 'Today', isFlexible: true });
  assert.deepEqual(getActivityTimeTile(flexTomorrow, todayISO), { top: 'Flex', bottom: 'Tmrw', isFlexible: true });
  assert.deepEqual(getActivityTimeTile(flexWed, todayISO), { top: 'Flex', bottom: 'Wed', isFlexible: true });
  assert.deepEqual(getActivityTimeTile(flexWeekend, todayISO), { top: 'Flex', bottom: 'Wknd', isFlexible: true });
  assert.deepEqual(getActivityTimeTile(flexWeek, todayISO), { top: 'Flex', bottom: 'Week', isFlexible: true });
  assert.deepEqual(getActivityTimeTile(flexMonth, todayISO), { top: 'Flex', bottom: 'Month', isFlexible: true });
  assert.deepEqual(getActivityTimeTile(exact, todayISO), { top: '18:00', bottom: '19:30', isFlexible: false });

  assert.equal(formatActivitySchedule(flexToday, null, todayISO), 'Flexible · Any time today');
  assert.equal(formatActivitySchedule(flexTomorrow, () => 'Tomorrow', todayISO), 'Flexible · Any time tomorrow');
  assert.equal(formatActivitySchedule(flexWed, () => 'Wed, Dec 23', todayISO), 'Flexible · Any time on Wed, Dec 23');
  assert.equal(formatActivitySchedule(flexWeekend, null, todayISO), 'Flexible · This weekend');
  assert.equal(formatActivitySchedule(flexWeek, null, todayISO), 'Flexible · Any time this week');
  assert.equal(formatActivitySchedule(flexMonth, null, todayISO), 'Flexible · Any time this month');

  assert.equal(getWeekendEndDateISO('2026-12-23'), '2026-12-27'); // Wed -> Sun
  assert.equal(getWeekendEndDateISO('2026-12-26'), '2026-12-27'); // Sat -> Sun
  assert.equal(getWeekendEndDateISO('2026-12-27'), '2026-12-27'); // Sun -> Sun
  assert.equal(getMonthEndDateISO('2026-12-05'), '2026-12-31');   // Early month -> end of month
  assert.equal(getMonthEndDateISO('2026-12-26'), '2026-12-31');   // 5 days left -> end of month
  assert.equal(getMonthEndDateISO('2026-12-27'), '2026-12-31');   // This month stays in this month

  assert.equal(formatStartsSoon(flexToday, new Date('2026-12-20T22:30:00+01:00').getTime()), '');
  assert.equal(isPublicListing(flexToday, now), true);
  assert.equal(buildActivityIcs(flexToday), null);
  assert.equal(buildActivityIcs(flexWed), null);
  assert.equal(buildActivityIcs(flexWeekend), null);
  assert.equal(buildActivityIcs(flexWeek), null);
  assert.equal(buildActivityIcs(flexMonth), null);
});

test('new flexible month plans remain inside the selected calendar month at month and year boundaries', () => {
  for (const [today, expectedEnd] of [
    ['2026-12-31', '2026-12-31'],
    ['2027-01-01', '2027-01-31'],
    ['2027-01-29', '2027-01-31'],
    ['2027-02-27', '2027-02-28'],
    ['2027-02-28', '2027-02-28'],
    ['2028-02-28', '2028-02-29'],
    ['2028-02-29', '2028-02-29'],
    ['2027-04-30', '2027-04-30'],
  ]) {
    const activityDate = getMonthEndDateISO(today);
    assert.equal(activityDate, expectedEnd, today);
    assert.ok(activityDate >= today, 'the new plan does not end before today');
    assert.equal(matchesDateFilter(activityDate, 'MONTH', today), true, 'the new plan stays visible in This month');
  }
});

test('isNewActivity flags plans created within the last 6 hours only', () => {
  const ref = Date.parse('2026-12-27T18:00:00Z');
  assert.equal(isNewActivity({ created_at: '2026-12-27T17:40:00Z' }, ref), true);   // 20m ago
  assert.equal(isNewActivity({ created_at: '2026-12-27T12:01:00Z' }, ref), true);   // 5h59m ago
  assert.equal(isNewActivity({ created_at: '2026-12-27T11:59:00Z' }, ref), false);  // 6h01m ago
  assert.equal(isNewActivity({ created_at: 'bad-date' }, ref), false);
  assert.equal(isNewActivity({}, ref), false);
});

test('formatCardDateLabel and formatFriendlyDate keep weekdays and fallback dates consistent', (t) => {
  const todayISO = '2026-12-20';
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 20, 12).getTime() });
  try {
    assert.equal(formatFriendlyDate(todayISO), 'Today');
    assert.equal(formatFriendlyDate('2026-12-21'), 'Tomorrow');
    assert.equal(formatFriendlyDate('2027-01-02'), 'Sat, Jan 2');
    assert.equal(formatFriendlyDate('2027-01-03'), 'Sun, Jan 3');
    assert.equal(formatFriendlyDate('2027-01-10'), 'Sun, Jan 10');
    assert.equal(formatCardDateLabel({ activity_date: '2027-01-02', start_time: '12:00', end_time: '13:30' }, formatFriendlyDate, todayISO), 'Sat, Jan 2');
    assert.equal(formatCardDateLabel({ activity_date: '2026-12-20', start_time: FLEX_TODAY_TIMES.start, end_time: FLEX_TODAY_TIMES.end }, formatFriendlyDate, todayISO), 'Any time today');
    assert.equal(formatCardDateLabel({ activity_date: '2026-12-23', start_time: FLEX_DAY_TIMES.start, end_time: FLEX_DAY_TIMES.end }, formatFriendlyDate, todayISO), 'Any time · Wed, Dec 23');
    assert.equal(formatCardDateLabel({ activity_date: '2026-12-27', start_time: FLEX_WEEKEND_TIMES.start, end_time: FLEX_WEEKEND_TIMES.end }, formatFriendlyDate, todayISO), 'This weekend');
    assert.equal(formatCardDateLabel({ activity_date: '2026-12-26', start_time: FLEX_WEEK_TIMES.start, end_time: FLEX_WEEK_TIMES.end }, formatFriendlyDate, todayISO), 'Any time this week');
    assert.equal(formatCardDateLabel({ activity_date: '2026-12-31', start_time: FLEX_MONTH_TIMES.start, end_time: FLEX_MONTH_TIMES.end }, formatFriendlyDate, todayISO), 'Any time this month');
  } finally {
    t.mock.timers.reset();
  }
});

test('getMeetupStatusMeta gives expired meetups clear final statuses', () => {
  assert.deepEqual(getMeetupStatusMeta({ past: false, confirmed: true }), { label: 'Together', tone: 'tone-green' });
  assert.deepEqual(getMeetupStatusMeta({ past: false, checkedIn: true, hasOthers: true }), { label: 'Waiting for confirmation', tone: 'tone-amber' });
  assert.deepEqual(getMeetupStatusMeta({ past: false, hasOthers: true }), { label: 'Ready to meet', tone: 'tone-teal' });
  assert.deepEqual(getMeetupStatusMeta({ past: false, hasOthers: false }), { label: 'Waiting for someone to join', tone: 'pill-neutral' });

  const endedConfirmed = getMeetupStatusMeta({ past: true, confirmed: true, hasOthers: true });
  const endedWithOthers = getMeetupStatusMeta({ past: true, confirmed: false, hasOthers: true });
  const endedCheckedIn = getMeetupStatusMeta({ past: true, confirmed: false, checkedIn: true, hasOthers: true });
  const endedSolo = getMeetupStatusMeta({ past: true, confirmed: false, hasOthers: false });

  assert.deepEqual(endedConfirmed, { label: 'Ended · Met up', tone: 'tone-green' });
  assert.deepEqual(endedWithOthers, { label: 'Ended', tone: 'pill-neutral' });
  assert.deepEqual(endedCheckedIn, { label: 'Ended', tone: 'pill-neutral' });
  assert.deepEqual(endedSolo, { label: 'Ended · No one joined', tone: 'pill-neutral' });

  for (const state of [endedConfirmed, endedWithOthers, endedCheckedIn, endedSolo]) {
    assert.doesNotMatch(state.label, /Waiting for someone to join|Ready to meet|Waiting for confirmation/i);
  }
});

test('formatGroupCapacityLabel uses explicit going/left/full wording instead of bare ratios', () => {
  assert.equal(formatGroupCapacityLabel({ count: 2, max: 4 }), '2/4 going');
  assert.equal(formatGroupCapacityLabel({ count: 3, max: 4 }), '3/4 · 1 spot left');
  assert.equal(formatGroupCapacityLabel({ count: 1, max: 2 }), '1/2 · 1 spot left');
  assert.equal(formatGroupCapacityLabel({ count: 4, max: 4 }), 'Full · 4/4');
  assert.equal(formatGroupCapacityLabel({ count: 2, max: 0 }), '2 going');
});

test('getActivityPracticalMeta separates cost and level tags from main activity pills', () => {
  const mixed = getActivityPracticalMeta(['Walking', 'Free', 'Beginner', 'Coffee']);
  assert.deepEqual(mixed, {
    cost: 'Free',
    level: 'Beginner',
    displayCategories: ['Walking', 'Coffee'],
    summaryParts: ['Free', 'Beginner'],
    hasDistinctSummary: true,
  });

  const onlyCostAndLevel = getActivityPracticalMeta(['Fee', 'Intermediate']);
  assert.deepEqual(onlyCostAndLevel, {
    cost: 'Fee',
    level: 'Intermediate',
    displayCategories: ['Fee', 'Intermediate'],
    summaryParts: ['Fee', 'Intermediate'],
    hasDistinctSummary: false,
  });

  const none = getActivityPracticalMeta(['Board games', 'Coffee']);
  assert.deepEqual(none, {
    cost: '',
    level: '',
    displayCategories: ['Board games', 'Coffee'],
    summaryParts: [],
    hasDistinctSummary: false,
  });
});

test('optional unlimited group size (999) validates cleanly and never leaks 999 in labels or previews', async () => {
  assert.equal(isUnlimitedGroupSize(UNLIMITED_GROUP_SIZE), true);
  assert.equal(isUnlimitedGroupSize(null), true);
  assert.equal(isUnlimitedGroupSize(4), false);
  assert.equal(formatGroupCapacityLabel({ count: 2, max: UNLIMITED_GROUP_SIZE }), '2 going');

  const base = {
    title: 'Park frisbee',
    description: '',
    city: 'Oslo',
    meeting_spot: 'Sofienbergparken',
    activity_date: '2027-01-05',
    start_time: '17:00',
    end_time: '18:30',
    categories: ['Frisbee'],
    is_phone_call: false,
  };
  assert.equal(normalizeNewActivity({ ...base, max_people: UNLIMITED_GROUP_SIZE }).max_people, 999);
  assert.throws(() => normalizeNewActivity({ ...base, max_people: 1 }));
  assert.throws(() => normalizeNewActivity({ ...base, max_people: 13 }));

  const openAct = { ...base, id: '123e4567-e89b-12d3-a456-426614174000', max_people: UNLIMITED_GROUP_SIZE, participant_count: 2 };
  const shareMsg = buildShareActivityMessage(openAct, formatFriendlyDate);
  assert.match(shareMsg, /2 going · Open group/);
  assert.doesNotMatch(shareMsg, /999|997/);

  const preview = buildActivityPreviewMeta(openAct, { formatFriendly: formatFriendlyDate });
  assert.match(preview.description, /2 going/);
  assert.doesNotMatch(preview.description, /999|997/);

  const postSrc = await readFile(new URL('../public/js/ui/post.js', import.meta.url), 'utf8');
  assert.match(postSrc, /id="post-limit-group-size"/);
  assert.match(postSrc, /UNLIMITED_GROUP_SIZE/);
});

test('overnight activities cross midnight cleanly for expiry, upcoming meetups and schedules', () => {
  const overnight = {
    id: 'nye', activity_date: '2026-12-31', start_time: '23:00:00', end_time: '01:30:00',
    status: 'open', my_participation: { status: 'joined' },
  };
  assert.equal(isOvernightActivity(overnight), true);
  assert.equal(isOvernightActivity({ ...overnight, start_time: '23:58', end_time: '23:59' }), false);
  assert.equal(isOvernightActivity({ ...overnight, start_time: '18:00', end_time: '19:30' }), false);
  assert.equal(activityEnd(overnight), new Date('2027-01-01T01:30:00').getTime());
  assert.equal(isCurrentActivity(overnight, new Date('2027-01-01T00:30:00')), true);
  assert.equal(isCurrentActivity(overnight, new Date('2027-01-01T01:30:00')), false);
  const midNight = partitionMeetups([overnight], new Date('2027-01-01T00:30:00'));
  assert.deepEqual(midNight.upcoming.map(a => a.id), ['nye']);
  assert.equal(midNight.history.length, 0);
  const afterEnd = partitionMeetups([overnight], new Date('2027-01-01T01:30:00'));
  assert.equal(afterEnd.upcoming.length, 0);
  assert.deepEqual(afterEnd.history.map(a => a.id), ['nye']);
  assert.equal(formatActivitySchedule(overnight, () => 'Thu, Dec 31'), 'Thu, Dec 31 · 23:00–01:30 (next day)');
  assert.deepEqual(getActivityTimeTile(overnight), { top: '23:00', bottom: '01:30', isFlexible: false });
});
