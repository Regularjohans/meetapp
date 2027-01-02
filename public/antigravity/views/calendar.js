import { escapeHtml } from '../../js/constants.js';
import { getCardToneMeta } from '../../js/categories.js';
import { buildCalendarModel, calendarDateISO, calendarEntrySchedule, formatCalendarDate, normalizeCalendarMonth, parseCalendarDate, selectCalendarMonthDate, shiftCalendarMonth } from '../../js/calendar-view.js';
import { openActivitySheet } from './explore.js';

let viewState = null;

export async function renderCalendar(container, ctx) {
  const api = ctx.api;
  const user = await api.getSessionUser().catch(() => null);
  if (!user) {
    container.innerHTML = `<div class="ag-empty">
      <h3>Your Calendar</h3>
      <p>Sign in to see all your hosted and joined plans in one monthly view.</p>
      <div class="row-wrap">
        <button type="button" class="btn btn-primary btn-sm" id="ag-cal-signin">Sign in</button>
        <button type="button" class="btn btn-outline btn-sm" id="ag-cal-preview">Try preview</button>
      </div>
    </div>`;
    container.querySelector('#ag-cal-signin').onclick = () => ctx.navigate('profile');
    container.querySelector('#ag-cal-preview').onclick = () => ctx.enterPreviewMode();
    return;
  }

  const activities = await api.listActivities().catch(() => []);
  const now = new Date();
  if (!viewState || viewState.userId !== user.id) {
    viewState = { userId: user.id, month: normalizeCalendarMonth(null, now), day: calendarDateISO(now) };
  }

  const paint = () => {
    const model = buildCalendarModel(activities, { userId: user.id, month: viewState.month, now: new Date() });
    const monthLabel = parseCalendarDate(`${model.month}-01`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    const selectedEntries = model.byDate.get(viewState.day) || [];
    const isPast = viewState.day < model.today;
    const isToday = viewState.day === model.today;
    const dayLabel = isToday ? 'today' : 'this day';

    container.innerHTML = `
      <div class="ag-page-head">
        <h1 class="ag-h1">Calendar</h1>
        <p class="ag-sub">All your activities, in one place.</p>
      </div>

      <div class="ag-surface-card stack-md">
        <div class="ag-cal-bar">
          <button type="button" class="ag-icon-btn" id="ag-cal-prev" aria-label="Previous month">‹</button>
          <h2 class="ag-cal-month">${escapeHtml(monthLabel)}</h2>
          <button type="button" class="ag-icon-btn" id="ag-cal-next" aria-label="Next month">›</button>
        </div>

        <div class="ag-cal-weekdays">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span>${d}</span>`).join('')}</div>
        <div class="ag-cal-grid">
          ${model.days.map(d => `<button type="button" class="ag-cal-day${d.inMonth ? '' : ' is-outside'}${d.isToday ? ' is-today' : ''}${d.date === viewState.day ? ' is-selected' : ''}" data-day="${d.date}" aria-label="${escapeHtml(d.date)}">
            <span>${d.day}</span>
            ${d.entries.length ? '<span class="ag-cal-dot" aria-hidden="true"></span>' : ''}
          </button>`).join('')}
        </div>
      </div>

      <section class="stack-sm">
        <div class="row-between">
          <h2 class="ag-group-heading" style="margin:0;">${isToday ? 'Today' : escapeHtml(formatCalendarDate(viewState.day, { weekday: 'short' }))}</h2>
          <span class="hint">${selectedEntries.length ? `${selectedEntries.length} ${selectedEntries.length === 1 ? 'plan' : 'plans'}` : ''}</span>
        </div>
        ${selectedEntries.length
          ? `<div class="ag-card-list">${selectedEntries.map(entry => {
              const { primaryTone, stripeTones, stripeStyle } = getCardToneMeta(entry.activity);
              const sched = calendarEntrySchedule(entry);
              const short = sched.split('–')[0];
              return `<article class="ag-card card-tone-${primaryTone}" data-stripe-count="${stripeTones.length}" style="${stripeStyle}">
                <button type="button" class="ag-card-body-btn" data-open-id="${escapeHtml(entry.activity.id)}">
                  <div class="ag-time-tile tone-${primaryTone}">
                    <span class="ag-time-top">${escapeHtml(/^\d{2}:\d{2}$/.test(short) ? short : 'Flex')}</span>
                    <span class="ag-time-bottom">${escapeHtml(entry.label)}</span>
                  </div>
                  <div class="ag-card-main">
                    <h3 class="ag-card-title">${escapeHtml(entry.activity.title)}</h3>
                    <div class="ag-card-spot">${escapeHtml(sched)}</div>
                  </div>
                </button>
              </article>`;
            }).join('')}</div>`
          : isPast
            ? `<div class="ag-cal-empty"><p class="hint">No plans on this day.</p></div>`
            : `<div class="ag-cal-empty">
                <p class="hint">No plans for ${dayLabel}.</p>
                <div class="row-wrap">
                  <button type="button" class="btn btn-outline btn-sm" id="ag-cal-find">Find an activity for ${dayLabel}</button>
                  <button type="button" class="btn btn-primary btn-sm" id="ag-cal-create">Create an activity for ${dayLabel}</button>
                </div>
              </div>`
        }
      </section>

      ${model.flexible.length ? `<section class="stack-sm">
        <h2 class="ag-group-heading" style="margin:0;">Flexible plans</h2>
        <div class="ag-card-list">${model.flexible.map(entry => {
          const { primaryTone, stripeTones, stripeStyle } = getCardToneMeta(entry.activity);
          return `<article class="ag-card card-tone-${primaryTone}" data-stripe-count="${stripeTones.length}" style="${stripeStyle}">
            <button type="button" class="ag-card-body-btn" data-open-id="${escapeHtml(entry.activity.id)}">
              <div class="ag-time-tile tone-${primaryTone}"><span class="ag-time-top">Flex</span><span class="ag-time-bottom">${escapeHtml(entry.label)}</span></div>
              <div class="ag-card-main"><h3 class="ag-card-title">${escapeHtml(entry.activity.title)}</h3><div class="ag-card-spot">${escapeHtml(calendarEntrySchedule(entry))}</div></div>
            </button>
          </article>`;
        }).join('')}</div>
      </section>` : ''}
    `;

    container.querySelector('#ag-cal-prev').onclick = () => {
      viewState.month = shiftCalendarMonth(viewState.month, -1);
      viewState.day = selectCalendarMonthDate(viewState.month, viewState.day);
      paint();
    };
    container.querySelector('#ag-cal-next').onclick = () => {
      viewState.month = shiftCalendarMonth(viewState.month, 1);
      viewState.day = selectCalendarMonthDate(viewState.month, viewState.day);
      paint();
    };
    container.querySelectorAll('[data-day]').forEach(btn => {
      btn.onclick = () => { viewState.day = btn.dataset.day; paint(); };
    });
    container.querySelectorAll('[data-open-id]').forEach(btn => {
      btn.onclick = () => openActivitySheet(btn.dataset.openId, ctx, { onUpdated: () => renderCalendar(container, ctx) });
    });
    container.querySelector('#ag-cal-find')?.addEventListener('click', () => {
      ctx.navigate('explore', { selectedDate: isToday ? 'TODAY' : viewState.day });
    });
    container.querySelector('#ag-cal-create')?.addEventListener('click', () => {
      ctx.navigate('create', { prefillDate: viewState.day, from: 'calendar' });
    });
  };

  paint();
}

