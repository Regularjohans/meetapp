import {
  CATEGORIES,
  escapeHtml,
  formatFriendlyDate,
  isToday,
  isThisWeek,
} from '../constants.js';
import { store } from '../store.js';
import { openModerationModal } from './moderation-modal.js';

const filterState = {
  city: '',
  category: 'All',
  timeframe: 'All', // 'All' | 'Today' | 'This Week'
};

export async function renderExplore(container, ctx) {
  const [activities, user] = await Promise.all([
    store.listActivities(),
    store.getSessionUser(),
  ]);
  const visible = activities.filter((a) => {
    if (a.status === 'completed' || a.status === 'ended_early') return false;

    // City filter: Phone Call works across all cities
    const q = filterState.city.trim().toLowerCase();
    if (q) {
      const cityMatch = (a.city || '').toLowerCase().includes(q);
      if (!cityMatch && !a.is_phone_call) return false;
    }

    if (filterState.category !== 'All' && a.category !== filterState.category) {
      return false;
    }

    if (filterState.timeframe === 'Today' && !isToday(a.activity_date)) {
      return false;
    }
    if (filterState.timeframe === 'This Week' && !isThisWeek(a.activity_date)) {
      return false;
    }

    return true;
  });

  const quickCities = ['All', 'Oslo', 'Stockholm', 'Bergen'];
  const allCategories = ['All', ...CATEGORIES];

  container.innerHTML = `
    <div>
      <h1 class="section-heading">Explore Activities</h1>
      <p class="section-sub">Time-boxed plans with real people. Pick an activity, not a profile.</p>
    </div>

    <div class="card stack-sm">
      <div class="field">
        <label class="label" for="explore-city-input">City</label>
        <input
          id="explore-city-input"
          class="input"
          type="search"
          placeholder="Search city (e.g. Oslo, Stockholm)..."
          value="${escapeHtml(filterState.city)}"
        />
      </div>

      <div class="chip-strip" aria-label="Quick city filters">
        ${quickCities
          .map((c) => {
            const active =
              (c === 'All' && !filterState.city.trim()) ||
              filterState.city.trim().toLowerCase() === c.toLowerCase();
            return `<button type="button" class="chip ${active ? 'is-active' : ''}" data-quick-city="${escapeHtml(c)}">${escapeHtml(c)}</button>`;
          })
          .join('')}
      </div>

      <div class="segmented" role="group" aria-label="Timeframe filter">
        ${['All', 'Today', 'This Week']
          .map(
            (tf) =>
              `<button type="button" class="segmented-btn ${filterState.timeframe === tf ? 'is-active' : ''}" data-timeframe="${tf}">${tf}</button>`
          )
          .join('')}
      </div>
    </div>

    <div class="chip-strip" role="group" aria-label="Category filters">
      ${allCategories
        .map(
          (cat) =>
            `<button type="button" class="chip ${filterState.category === cat ? 'is-active' : ''}" data-category="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
        )
        .join('')}
    </div>

    <div class="stack-md" id="explore-list">
      ${
        visible.length === 0
          ? `<div class="card empty-state">
              No activities match your current filters.<br/>
              Try another city or post your own activity.
            </div>`
          : visible.map((a) => renderActivityCard(a, user?.id)).join('')
      }
    </div>
  `;

  const cityInput = container.querySelector('#explore-city-input');
  cityInput.addEventListener('input', (e) => {
    filterState.city = e.target.value;
    renderExplore(container, ctx);
    // Preserve focus at end of input after re-render
    const nextInput = container.querySelector('#explore-city-input');
    if (nextInput) {
      nextInput.focus();
      const len = nextInput.value.length;
      nextInput.setSelectionRange(len, len);
    }
  });

  container.querySelectorAll('[data-quick-city]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.getAttribute('data-quick-city');
      filterState.city = val === 'All' ? '' : val;
      renderExplore(container, ctx);
    });
  });

  container.querySelectorAll('[data-timeframe]').forEach((btn) => {
    btn.addEventListener('click', () => {
      filterState.timeframe = btn.getAttribute('data-timeframe');
      renderExplore(container, ctx);
    });
  });

  container.querySelectorAll('[data-category]').forEach((btn) => {
    btn.addEventListener('click', () => {
      filterState.category = btn.getAttribute('data-category');
      renderExplore(container, ctx);
    });
  });

  container.querySelectorAll('[data-join-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!store.isDemoMode() && !(await store.getSessionUser())) {
        ctx.showToast('Sign in with your email to join this activity.');
        ctx.requireAuth('explore');
        return;
      }
      const id = btn.getAttribute('data-join-id');
      btn.disabled = true;
      try {
        await store.joinActivity(id);
        ctx.showToast('Joined! Head to Active / Check-In when you meet.');
        renderExplore(container, ctx);
      } catch (err) {
        ctx.showToast(err.message || 'Could not join activity.', true);
        btn.disabled = false;
      }
    });
  });

  container.querySelectorAll('[data-open-active]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ctx.navigate('active');
    });
  });

  container.querySelectorAll('[data-mod-activity]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!store.isDemoMode() && !(await store.getSessionUser())) {
        ctx.showToast('Sign in with your email to report or block.');
        ctx.requireAuth('explore');
        return;
      }
      const id = btn.getAttribute('data-mod-activity');
      const act = visible.find((item) => item.id === id);
      if (!act) return;
      openModerationModal(ctx, {
        targetType: 'activity',
        targetId: act.id,
        targetLabel: 'activity',
        authorId: act.creator_id,
        authorName: act.host_name,
        onDone: () => renderExplore(container, ctx),
      });
    });
  });
}

function renderActivityCard(a, currentUserId) {
  const joined = Boolean(a.my_participation);
  const full = a.participant_count >= a.max_people;
  const isOwner = currentUserId && a.creator_id === currentUserId;
  const locationLine = a.is_phone_call
    ? 'Phone call · Works across any city · No GPS needed'
    : `${escapeHtml(a.city)} · ${escapeHtml(a.meeting_spot || 'Spot shared after join')}`;

  return `
    <article class="card stack-sm">
      <div class="row-between">
        <span class="pill ${a.is_phone_call ? 'pill-peach' : ''}">${escapeHtml(a.category)}</span>
        <span class="hint">${escapeHtml(formatFriendlyDate(a.activity_date))} · ${escapeHtml(a.start_time)}–${escapeHtml(a.end_time)}</span>
      </div>

      <h2 class="activity-title">${escapeHtml(a.title)}</h2>

      <div class="activity-meta">
        <span>${locationLine}</span>
        <div class="row-between">
          <span>${a.participant_count} / ${a.max_people} humans joined</span>
          ${
            !isOwner
              ? `<button type="button" class="btn-link" data-mod-activity="${escapeHtml(a.id)}">Report / Block</button>`
              : ''
          }
        </div>
      </div>

      <div class="host-line">
        <span>Host: <span class="host-name">${escapeHtml(a.host_name)}</span> · ${a.host_completed_count} completed</span>
        ${
          joined
            ? `<button type="button" class="btn btn-secondary btn-sm" data-open-active="${escapeHtml(a.id)}">Joined · Open Active</button>`
            : full
              ? `<button type="button" class="btn btn-outline btn-sm" disabled>Full</button>`
              : `<button type="button" class="btn btn-primary btn-sm" data-join-id="${escapeHtml(a.id)}">Join</button>`
        }
      </div>
    </article>
  `;
}

