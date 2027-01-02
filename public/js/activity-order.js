// Activity dates/times use the device's local calendar, like the posting form.
export const FLEX_TODAY_TIMES = { start: '23:58', end: '23:59' };
export const FLEX_DAY_TIMES = FLEX_TODAY_TIMES;
export const FLEX_WEEK_TIMES = { start: '23:57', end: '23:59' };
export const FLEX_WEEKEND_TIMES = { start: '23:56', end: '23:59' };
export const FLEX_MONTH_TIMES = { start: '23:55', end: '23:59' };
export const FLEX_START_TIMES = new Set([
  FLEX_TODAY_TIMES.start,
  FLEX_WEEK_TIMES.start,
  FLEX_WEEKEND_TIMES.start,
  FLEX_MONTH_TIMES.start,
]);

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function localTodayISO(now = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function getWeekendEndDateISO(todayISO = null) {
  const today = todayISO || localTodayISO();
  const [y, m, d] = String(today).split('-').map(Number);
  const dayOfWeek = new Date(y, m - 1, d).getDay();
  return offsetDateISO(today, (7 - dayOfWeek) % 7);
}

export function getMonthEndDateISO(todayISO = null) {
  const today = todayISO || localTodayISO();
  const [y, m] = String(today).split('-').map(Number);
  const pad = n => String(n).padStart(2, '0');
  const lastDay = new Date(y, m, 0).getDate();
  return `${y}-${pad(m)}-${pad(lastDay)}`;
}

export function getFlexibleTimeMode(activity, todayISO = null) {
  const start = String(activity?.start_time || '').slice(0, 5);
  const end = String(activity?.end_time || '').slice(0, 5);
  if (start === FLEX_MONTH_TIMES.start && end === FLEX_MONTH_TIMES.end) return 'month';
  if (start === FLEX_WEEKEND_TIMES.start && end === FLEX_WEEKEND_TIMES.end) return 'weekend';
  if (start === FLEX_WEEK_TIMES.start && end === FLEX_WEEK_TIMES.end) return 'week';
  if (start === FLEX_TODAY_TIMES.start && end === FLEX_TODAY_TIMES.end) {
    const today = todayISO || localTodayISO();
    return activity?.activity_date === today ? 'today' : 'day';
  }
  return null;
}

export function getActivityTimeTile(activity, todayISO = null) {
  const today = todayISO || localTodayISO();
  const mode = getFlexibleTimeMode(activity, today);
  if (mode === 'month') return { top: 'Flex', bottom: 'Month', isFlexible: true };
  if (mode === 'weekend') return { top: 'Flex', bottom: 'Wknd', isFlexible: true };
  if (mode === 'week') return { top: 'Flex', bottom: 'Week', isFlexible: true };
  if (mode === 'today') return { top: 'Flex', bottom: 'Today', isFlexible: true };
  if (mode === 'day') {
    const tomorrow = offsetDateISO(today, 1);
    let bottom = 'Day';
    if (activity?.activity_date === tomorrow) {
      bottom = 'Tmrw';
    } else {
      const [y, m, d] = String(activity?.activity_date || '').split('-').map(Number);
      if (Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)) {
        bottom = SHORT_WEEKDAYS[new Date(y, m - 1, d).getDay()] || 'Day';
      }
    }
    return { top: 'Flex', bottom, isFlexible: true };
  }
  return {
    top: String(activity?.start_time || '').slice(0, 5),
    bottom: String(activity?.end_time || '').slice(0, 5),
    isFlexible: false,
  };
}

export function formatCardDateLabel(activity, formatFriendly, todayISO = null) {
  const mode = getFlexibleTimeMode(activity, todayISO);
  if (mode === 'today') return 'Any time today';
  if (mode === 'weekend') return 'This weekend';
  if (mode === 'week') return 'Any time this week';
  if (mode === 'month') return 'Any time this month';
  const day = formatFriendly ? formatFriendly(activity?.activity_date) : (activity?.activity_date || '');
  if (mode === 'day') return day ? `Any time · ${day}` : 'Any time';
  return day;
}

export function isOvernightActivity(activity) {
  if (!activity || getFlexibleTimeMode(activity)) return false;
  const start = String(activity.start_time || '').slice(0, 5);
  const end = String(activity.end_time || '').slice(0, 5);
  const clockRe = /^([01]\d|2[0-3]):[0-5]\d$/;
  return clockRe.test(start) && clockRe.test(end) && end < start;
}

export function formatActivitySchedule(activity, formatFriendly, todayISO = null) {
  const mode = getFlexibleTimeMode(activity, todayISO);
  if (mode === 'month') return 'Flexible · Any time this month';
  if (mode === 'weekend') return 'Flexible · This weekend';
  if (mode === 'week') return 'Flexible · Any time this week';
  if (mode === 'today') return 'Flexible · Any time today';
  if (mode === 'day') {
    const day = formatFriendly ? formatFriendly(activity?.activity_date) : (activity?.activity_date || '');
    return day === 'Tomorrow' ? 'Flexible · Any time tomorrow' : `Flexible · Any time on ${day}`;
  }
  const day = formatFriendly ? formatFriendly(activity?.activity_date) : (activity?.activity_date || '');
  const start = String(activity?.start_time || '').slice(0, 5);
  const end = String(activity?.end_time || '').slice(0, 5);
  const nextDay = isOvernightActivity(activity) ? ' (next day)' : '';
  return [day, start && end ? `${start}–${end}${nextDay}` : start].filter(Boolean).join(' · ');
}

export function activityStart(activity) {
  const value = new Date(`${activity.activity_date}T${activity.start_time || '00:00:00'}`).getTime();
  return Number.isFinite(value) ? value : 0;
}

export function activityEnd(activity) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(activity?.activity_date || ''))) return 0;
  const endDate = isOvernightActivity(activity) ? offsetDateISO(activity.activity_date, 1) : activity.activity_date;
  const value = new Date(`${endDate}T${activity.end_time || '23:59:59'}`).getTime();
  return Number.isFinite(value) ? value : 0;
}

export function isCurrentActivity(activity, now = Date.now()) {
  return ['open', 'active'].includes(activity.status) && activityEnd(activity) > Number(now);
}

export function isPublicListing(activity, now = Date.now()) {
  if (!['open', 'active'].includes(activity.status)) return false;
  const cutoff = activity.start_time ? activityStart(activity) : activityEnd(activity);
  return cutoff > Number(now);
}

export function isNewActivity(activity, now = Date.now(), windowHours = 6) {
  if (!activity?.created_at) return false;
  const createdMs = Date.parse(activity.created_at);
  if (!Number.isFinite(createdMs)) return false;
  const ageMs = Number(now) - createdMs;
  return ageMs >= -60_000 && ageMs <= windowHours * 3_600_000;
}

export function formatStartsSoon(activity, now = Date.now()) {
  if (!activity?.activity_date || !activity?.start_time || getFlexibleTimeMode(activity)) return '';
  const start = activityStart(activity);
  if (!start) return '';
  const diffMs = start - Number(now);
  if (diffMs <= 0) return '';
  const diffMins = Math.ceil(diffMs / 60000);
  if (diffMins <= 0 || diffMins > 120) return '';
  if (diffMins <= 5) return 'Starting soon';
  if (diffMins < 60) return `Starts in ${diffMins}m`;
  const hours = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  return mins ? `Starts in ${hours}h ${mins}m` : `Starts in ${hours}h`;
}

export function defaultMeetupSlot(now = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  const dateISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fmt = total => `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
  const mins = now.getHours() * 60 + now.getMinutes();
  const startMins = Math.ceil((mins + 15) / 30) * 30;
  const endMins = startMins + 60;
  if (endMins >= 1440) {
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return { date: dateISO(next), start: '10:00', end: '11:00' };
  }
  return { date: dateISO(now), start: fmt(startMins), end: fmt(endMins) };
}

function offsetDateISO(baseISO, offsetDays) {
  const [y, m, d] = String(baseISO || '').split('-').map(Number);
  const dt = new Date(y, m - 1, d + offsetDays);
  const pad = n => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

export function matchesDateFilter(activityDate, filter, todayISO) {
  if (!filter || filter === 'ALL') return true;
  if (!activityDate) return false;
  if (filter === 'TODAY') return activityDate === todayISO;
  if (filter === 'TOMORROW') return activityDate === offsetDateISO(todayISO, 1);
  if (filter === 'WEEKEND') {
    const [y, m, d] = String(todayISO || '').split('-').map(Number);
    const dow = new Date(y, m - 1, d).getDay();
    if (dow === 0) return activityDate === todayISO;
    if (dow === 6) return activityDate >= todayISO && activityDate <= offsetDateISO(todayISO, 1);
    const sat = offsetDateISO(todayISO, 6 - dow);
    const sun = offsetDateISO(todayISO, 7 - dow);
    return activityDate >= sat && activityDate <= sun;
  }
  if (filter === 'WEEK') return activityDate >= todayISO && activityDate <= offsetDateISO(todayISO, 6);
  if (filter === 'MONTH') return String(activityDate).slice(0, 7) === String(todayISO).slice(0, 7);
  return activityDate === filter;
}

export function formatDateFilterLabel(filter, formatFriendly) {
  if (!filter || filter === 'ALL') return 'All activities';
  if (filter === 'TODAY') return 'Today';
  if (filter === 'TOMORROW') return 'Tomorrow';
  if (filter === 'WEEKEND') return 'This weekend';
  if (filter === 'WEEK') return 'This week';
  if (filter === 'MONTH') return 'This month';
  return formatFriendly ? formatFriendly(filter) : filter;
}

export function getMeetupStatusMeta({ past = false, confirmed = false, checkedIn = false, hasOthers = false } = {}) {
  if (past) {
    if (confirmed) return { label: 'Ended · Met up', tone: 'tone-green' };
    if (hasOthers) return { label: 'Ended', tone: 'pill-neutral' };
    return { label: 'Ended · No one joined', tone: 'pill-neutral' };
  }
  if (confirmed) return { label: 'Together', tone: 'tone-green' };
  if (checkedIn) return { label: 'Waiting for confirmation', tone: 'tone-amber' };
  if (hasOthers) return { label: 'Ready to meet', tone: 'tone-teal' };
  return { label: 'Waiting for someone to join', tone: 'pill-neutral' };
}

export function partitionMeetups(activities, now = Date.now()) {
  const mine = activities.filter(activity => activity.my_participation);
  const isUpcoming = activity => isCurrentActivity(activity, now) &&
    !['left', 'walked_away'].includes(activity.my_participation.status);
  return {
    upcoming: mine.filter(isUpcoming).sort((a, b) => activityStart(a) - activityStart(b)),
    history: mine.filter(activity => !isUpcoming(activity)).sort((a, b) => activityStart(b) - activityStart(a)),
  };
}

const COST_TAGS = new Set(['Free', 'Fee']);
const LEVEL_TAGS = new Set(['Beginner', 'All levels', 'Intermediate', 'Advanced']);

export function getActivityPracticalMeta(categories = []) {
  const list = Array.isArray(categories) ? categories.filter(Boolean) : [];
  let cost = '';
  let level = '';
  const displayCategories = [];
  for (const tag of list) {
    if (!cost && COST_TAGS.has(tag)) {
      cost = tag;
    } else if (!level && LEVEL_TAGS.has(tag)) {
      level = tag;
    } else {
      displayCategories.push(tag);
    }
  }
  const summaryParts = [cost, level].filter(Boolean);
  return {
    cost,
    level,
    displayCategories: displayCategories.length ? displayCategories : list,
    summaryParts,
    hasDistinctSummary: displayCategories.length > 0 && summaryParts.length > 0,
  };
}

export const UNLIMITED_GROUP_SIZE = 999;

export function isUnlimitedGroupSize(max) {
  const m = Number(max);
  return !Number.isFinite(m) || m <= 0 || m >= UNLIMITED_GROUP_SIZE;
}

export function formatGroupCapacityLabel({ count = 0, max = 0 } = {}) {
  const c = Math.max(0, Number(count) || 0);
  if (isUnlimitedGroupSize(max)) return `${c} going`;
  const m = Math.max(0, Number(max) || 0);
  if (c >= m) return `Full · ${c}/${m}`;
  if (m - c === 1) return `${c}/${m} · 1 spot left`;
  return `${c}/${m} going`;
}

export function groupCommentThreads(rows = []) {
  const list = Array.isArray(rows) ? rows.filter(Boolean) : [];
  const byId = new Map(list.map(row => [row.id, row]));
  const resolveRootId = (row) => {
    let current = row;
    const seen = new Set([row.id]);
    let rootId = null;
    while (current?.parent_comment_id && byId.has(current.parent_comment_id) && !seen.has(current.parent_comment_id)) {
      rootId = current.parent_comment_id;
      seen.add(rootId);
      current = byId.get(rootId);
    }
    return rootId;
  };
  const roots = [];
  const repliesByRoot = new Map();
  for (const row of list) {
    const rootId = resolveRootId(row);
    if (!rootId) {
      roots.push(row);
    } else {
      const bucket = repliesByRoot.get(rootId) || [];
      const directParent = byId.get(row.parent_comment_id);
      bucket.push({ comment: row, isReply: true, replyToName: directParent?.display_name || '' });
      repliesByRoot.set(rootId, bucket);
    }
  }
  const ordered = [];
  for (const root of roots) {
    ordered.push({ comment: root, isReply: false, replyToName: '' });
    const replies = repliesByRoot.get(root.id);
    if (replies?.length) ordered.push(...replies);
  }
  return ordered;
}
