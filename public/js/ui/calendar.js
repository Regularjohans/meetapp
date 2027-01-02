import { escapeHtml } from '../constants.js';
import { getCardToneMeta } from '../categories.js';
import { store } from '../store.js';
import { buildCalendarModel, calendarDateISO, calendarEntrySchedule, formatCalendarDate, normalizeCalendarMonth, parseCalendarDate, selectCalendarMonthDate, shiftCalendarMonth } from '../calendar-view.js';

let generation = 0;
let savedView = null;
const CHEVRON = direction => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${direction === 'previous' ? 'M14 6l-6 6 6 6' : 'M10 6l6 6-6 6'}"/></svg>`;

export function cleanupCalendarResources() {
  generation += 1;
}

export function getCalendarEmptyDayActionParams(selectedDay, today) {
  if (!selectedDay || !today || selectedDay < today) return null;
  const isToday = selectedDay === today;
  return {
    dayLabel: isToday ? 'today' : 'this day',
    browseParams: { selectedDate: isToday ? 'TODAY' : selectedDay },
    createParams: { prefillDate: selectedDay, from: 'calendar' },
  };
}

export async function renderCalendar(container, ctx) {
  cleanupCalendarResources();
  const version = generation;
  const current = () => version === generation;
  const user = await store.getSessionUser();
  if (!current()) return;
  if (!store.isDemoMode() && !user) {
    container.innerHTML = `<h1 class="section-heading">Calendar</h1><div class="card stack-md"><p>Sign in to see your plans.</p><button type="button" class="btn btn-primary" id="calendar-signin">Sign In</button></div>`;
    container.querySelector('#calendar-signin').onclick = () => ctx.requireAuth('calendar');
    return;
  }
  const activities = await store.listActivities();
  if (!current()) return;
  const now = new Date();
  const userKey = user?.id || 'demo';
  if (!savedView || savedView.userKey !== userKey) savedView = { userKey, month: normalizeCalendarMonth(null, now), day: calendarDateISO(now) };

  const draw = (focus = null) => {
    if (!current()) return;
    const model = buildCalendarModel(activities, { userId: user?.id, month: savedView.month, now: new Date() });
    const selectedDay = savedView.day;
    const selectedEntries = model.byDate.get(selectedDay) || [];
    const monthLabel = parseCalendarDate(`${model.month}-01`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    const monthCount = model.entries.filter(entry => !entry.isFlexibleWindow && entry.date?.slice(0, 7) === model.month).length + model.flexible.length;
    const emptyActions = getCalendarEmptyDayActionParams(selectedDay, model.today);
    const emptyMarkup = !emptyActions
      ? `<div class="calendar-empty"><p>No plans on this day.</p></div>`
      : `<div class="calendar-empty"><p>No plans for ${emptyActions.dayLabel}.</p><div class="calendar-empty-actions"><button type="button" class="btn btn-outline btn-sm" data-calendar-browse>Find an activity for ${emptyActions.dayLabel}</button><button type="button" class="btn btn-primary btn-sm" data-calendar-create>Create an activity for ${emptyActions.dayLabel}</button></div></div>`;
    container.innerHTML = `<section class="calendar-view" aria-labelledby="calendar-title">
      <div class="calendar-heading"><h1 class="section-heading" id="calendar-title">Calendar</h1><p class="section-sub">All your activities, in one place</p></div>
      <div class="calendar-month-bar"><button type="button" class="calendar-month-arrow" id="calendar-prev" aria-label="Previous month">${CHEVRON('previous')}</button><div class="calendar-month-name"><h2 id="calendar-month" aria-live="polite">${escapeHtml(monthLabel)}</h2><span>${monthCount} ${monthCount === 1 ? 'plan' : 'plans'}</span></div><button type="button" class="calendar-month-arrow" id="calendar-next" aria-label="Next month">${CHEVRON('next')}</button></div>
      <div class="calendar-weekdays" aria-hidden="true">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => `<span>${day}</span>`).join('')}</div>
      <div class="calendar-grid" role="group" aria-labelledby="calendar-month">${model.days.map(day => renderDay(day, selectedDay)).join('')}</div>
      <section class="calendar-agenda" aria-labelledby="calendar-agenda-title"><div class="calendar-agenda-heading"><h2 id="calendar-agenda-title">${selectedDay === model.today ? 'Today' : escapeHtml(formatCalendarDate(selectedDay, { weekday: 'short' }))}</h2><span>${selectedEntries.length ? `${selectedEntries.length} ${selectedEntries.length === 1 ? 'plan' : 'plans'}` : ''}</span></div>
        ${selectedEntries.length ? `<div class="calendar-agenda-list">${selectedEntries.map(renderAgendaEntry).join('')}</div>` : emptyMarkup}
      </section>
      ${model.flexible.length ? `<section class="calendar-flexible" aria-labelledby="calendar-flexible-title"><div class="calendar-agenda-heading"><h2 id="calendar-flexible-title">Flexible plans</h2><span>${model.flexible.length}</span></div><p class="calendar-section-note">Plans without a fixed day.</p><div class="calendar-agenda-list">${model.flexible.map(renderAgendaEntry).join('')}</div></section>` : ''}
      ${model.undated.length ? `<section class="calendar-flexible" aria-labelledby="calendar-undated-title"><div class="calendar-agenda-heading"><h2 id="calendar-undated-title">Date to be confirmed</h2></div><div class="calendar-agenda-list">${model.undated.map(renderAgendaEntry).join('')}</div></section>` : ''}
    </section>`;
    container.querySelector('#calendar-prev').onclick = () => changeMonth(-1);
    container.querySelector('#calendar-next').onclick = () => changeMonth(1);
    container.querySelectorAll('[data-calendar-day]').forEach(button => {
      button.onclick = () => {
        savedView.day = button.dataset.calendarDay;
        draw(`[data-calendar-day="${savedView.day}"]`);
      };
    });
    container.querySelectorAll('[data-calendar-activity]').forEach(button => {
      button.onclick = () => ctx.navigate('comments', { activityId: button.dataset.calendarActivity, from: 'calendar' });
    });
    container.querySelectorAll('[data-calendar-browse]').forEach(button => {
      button.onclick = () => { if (emptyActions) ctx.navigate('explore', emptyActions.browseParams); };
    });
    container.querySelectorAll('[data-calendar-create]').forEach(button => {
      button.onclick = () => { if (emptyActions) ctx.navigate('post', emptyActions.createParams); };
    });
    if (focus) container.querySelector(focus)?.focus({ preventScroll: true });
  };
  const changeMonth = offset => {
    savedView.month = shiftCalendarMonth(savedView.month, offset);
    savedView.day = selectCalendarMonthDate(savedView.month, savedView.day);
    draw(offset < 0 ? '#calendar-prev' : '#calendar-next');
  };
  draw();
}

function renderDay(day, selectedDay) {
  const first = day.entries.find(entry => entry.state === 'upcoming') || day.entries[0];
  const tone = first ? getCardToneMeta(first.activity).primaryTone : '';
  const pastOnly = day.entries.length && day.entries.every(entry => entry.state !== 'upcoming');
  const names = day.entries.map(entry => `${entry.activity.title}, ${entry.label}`).join('; ');
  const label = `${formatCalendarDate(day.date, { weekday: 'long', year: 'numeric' })}${day.isToday ? ', today' : ''}. ${day.entries.length ? names : 'No plans'}`;
  return `<button type="button" class="calendar-day${tone ? ` tone-${tone} has-plans` : ''}${day.inMonth ? '' : ' is-outside'}${day.isToday ? ' is-today' : ''}${pastOnly ? ' is-past-plan' : ''}${day.date === selectedDay ? ' is-selected' : ''}" data-calendar-day="${day.date}" aria-label="${escapeHtml(label)}" aria-pressed="${day.date === selectedDay}" ${day.isToday ? 'aria-current="date"' : ''} title="${escapeHtml(label)}"><span class="calendar-day-number">${day.day}</span>${first ? `<span class="calendar-day-mark" aria-hidden="true"><span class="calendar-day-dot"></span>${day.entries.length > 1 ? `<span class="calendar-day-count">${day.entries.length}</span>` : ''}</span>` : ''}</button>`;
}

function renderAgendaEntry(entry) {
  const { activity } = entry;
  const { primaryTone } = getCardToneMeta(activity);
  const time = entry.flexMode ? 'Flex' : calendarEntrySchedule(entry).split('–')[0];
  const shortTime = /^\d{2}:\d{2}$/.test(time) ? time : entry.flexMode ? 'Flex' : '—';
  const tileLabel = entry.state === 'cancelled' ? 'Cancelled' : entry.state === 'upcoming' ? entry.label : entry.state === 'left' ? 'Left' : entry.state === 'ended' ? 'Ended' : entry.state === 'undated' ? 'Date TBC' : 'Past';
  const place = [activity.meeting_spot, activity.city].filter(Boolean).join(' · ');
  return `<button type="button" class="calendar-agenda-card${entry.state === 'upcoming' ? '' : ' is-history'}" data-calendar-activity="${escapeHtml(activity.id)}"><span class="calendar-agenda-tile tone-${primaryTone}"><span>${escapeHtml(shortTime)}</span><span>${escapeHtml(tileLabel)}</span></span><span class="calendar-agenda-copy"><strong>${escapeHtml(activity.title || 'Activity')}</strong><span class="calendar-agenda-schedule">${escapeHtml(calendarEntrySchedule(entry))}</span>${place ? `<span class="calendar-agenda-place">${escapeHtml(place)}</span>` : ''}${!['upcoming', 'cancelled'].includes(entry.state) ? `<span class="calendar-agenda-status">${escapeHtml(entry.label)}</span>` : ''}</span><span class="calendar-agenda-chevron" aria-hidden="true">›</span></button>`;
}
