import { activityEnd, activityStart, getFlexibleTimeMode, getMeetupStatusMeta, isCurrentActivity } from './activity-order.js';
import { isHelpRequest } from './activity-intent.js';
import { isCancelledActivity } from './activity-cancellation.js';

const pad = value => String(value).padStart(2, '0');
const WIDE_FLEX_MODES = new Set(['week', 'weekend', 'month']);

// Calendar keys are local dates, never UTC timestamps. Noon avoids DST midnight gaps.
export function parseCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(12, 0, 0, 0);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

export function calendarDateISO(date) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return null;
  const year = date.getFullYear();
  if (year < 1 || year > 9999) return null;
  return `${String(year).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function normalizeCalendarMonth(value, now = new Date()) {
  const month = typeof value === 'string' ? value.slice(0, 7) : '';
  if (/^\d{4}-\d{2}$/.test(month) && parseCalendarDate(`${month}-01`)) return month;
  return (calendarDateISO(now) || calendarDateISO(new Date())).slice(0, 7);
}

export function shiftCalendarMonth(month, offset) {
  const date = parseCalendarDate(`${normalizeCalendarMonth(month)}-01`);
  date.setMonth(date.getMonth() + (Number.isFinite(offset) ? Math.trunc(offset) : 0));
  return calendarDateISO(date)?.slice(0, 7) || normalizeCalendarMonth(month);
}

export function selectCalendarMonthDate(month, preferredDate) {
  const first = parseCalendarDate(`${normalizeCalendarMonth(month)}-01`);
  const desired = parseCalendarDate(preferredDate)?.getDate() || 1;
  const last = new Date(first.getTime());
  last.setMonth(last.getMonth() + 1, 0);
  first.setDate(Math.min(desired, last.getDate()));
  return calendarDateISO(first);
}

export function calendarMonthDays(month, today = calendarDateISO(new Date())) {
  const monthISO = normalizeCalendarMonth(month);
  const first = parseCalendarDate(`${monthISO}-01`);
  const last = new Date(first.getTime());
  last.setMonth(last.getMonth() + 1, 0);
  const leading = (first.getDay() + 6) % 7;
  const count = Math.max(35, Math.ceil((leading + last.getDate()) / 7) * 7);
  const cursor = new Date(first.getTime());
  cursor.setDate(cursor.getDate() - leading);
  return Array.from({ length: count }, () => {
    const date = calendarDateISO(cursor);
    const cell = { date, day: cursor.getDate(), inMonth: date?.slice(0, 7) === monthISO, isToday: date === today };
    cursor.setDate(cursor.getDate() + 1);
    return cell;
  });
}

export function formatCalendarDate(value, options = {}) {
  const date = parseCalendarDate(value);
  return date ? date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...options }) : 'Date to be confirmed';
}

function entryStatus(activity, userId, now, validDate) {
  const participation = activity.my_participation;
  if (isCancelledActivity(activity)) return { state: 'cancelled', label: 'Cancelled' };
  if (activity.status === 'ended_early') return { state: 'ended', label: 'Ended early' };
  if (['left', 'walked_away'].includes(participation?.status)) return { state: 'left', label: 'Left' };
  if (activity.status === 'completed') return { state: 'past', label: 'Completed' };
  if (!validDate) return { state: 'undated', label: 'Date to be confirmed' };
  const past = !isCurrentActivity(activity, now);
  const participants = Array.isArray(activity.participants) ? activity.participants : [];
  const hasOthers = participants.some(p => p.user_id !== userId && !['left', 'walked_away'].includes(p.status)) || Number(activity.participant_count) > 1;
  if (past) return { state: 'past', label: getMeetupStatusMeta({ past: true, confirmed: Boolean(participation?.met_confirmed_at), hasOthers }).label };
  const hosting = activity.creator_id === userId || participation?.role === 'host';
  return { state: 'upcoming', label: isHelpRequest(activity) ? (hosting ? 'Your request' : 'You’re helping') : (hosting ? 'Hosting' : 'Joined') };
}

export function buildCalendarModel(activities, { userId = null, now = new Date(), month = null } = {}) {
  const currentDate = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const today = calendarDateISO(currentDate);
  const monthISO = normalizeCalendarMonth(month, currentDate);
  const entries = [];
  const seen = new Set();
  for (const activity of Array.isArray(activities) ? activities : []) {
    if (!activity?.id || seen.has(activity.id) || activity.deleted_at) continue;
    if (!activity.my_participation && !(userId && activity.creator_id === userId)) continue;
    seen.add(activity.id);
    const date = parseCalendarDate(activity.activity_date) ? activity.activity_date : null;
    const flexMode = getFlexibleTimeMode(activity, today);
    const status = entryStatus(activity, userId, currentDate.getTime(), Boolean(date));
    entries.push({ activity, date, flexMode, isFlexibleWindow: WIDE_FLEX_MODES.has(flexMode), windowEnded: Boolean(date) && activityEnd(activity) <= currentDate.getTime(), ...status });
  }
  entries.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || activityStart(a.activity) - activityStart(b.activity) || String(a.activity.id).localeCompare(String(b.activity.id)));
  const byDate = new Map();
  const flexible = [];
  const undated = [];
  for (const entry of entries) {
    if (!entry.date) {
      undated.push(entry);
    } else if (entry.isFlexibleWindow) {
      // The stored date is a window deadline, not the day the meetup will happen.
      // Also keep a cross-month active window visible from the current month.
      if (entry.date.slice(0, 7) === monthISO || (entry.state === 'upcoming' && monthISO === today.slice(0, 7))) flexible.push(entry);
    } else {
      if (!byDate.has(entry.date)) byDate.set(entry.date, []);
      byDate.get(entry.date).push(entry);
    }
  }
  const days = calendarMonthDays(monthISO, today).map(day => ({ ...day, entries: byDate.get(day.date) || [] }));
  return { month: monthISO, today, days, byDate, flexible, undated, entries };
}

export function calendarEntrySchedule(entry) {
  if (!entry.date) return 'Date to be confirmed';
  if (entry.isFlexibleWindow) {
    const window = entry.flexMode === 'weekend' ? 'Flexible weekend' : entry.flexMode === 'month' ? 'Flexible month' : 'Flexible week';
    return `${window} · window ${entry.windowEnded ? 'ended' : 'ends'} ${formatCalendarDate(entry.date)}`;
  }
  if (entry.flexMode) return 'Any time';
  const time = value => /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(String(value || '')) ? String(value).slice(0, 5) : '';
  const start = time(entry.activity.start_time);
  const end = time(entry.activity.end_time);
  return start && end ? `${start}–${end}${end < start ? ' (next day)' : ''}` : start || 'Time to be confirmed';
}
