import { escapeHtml, formatFriendlyDate, localDateISO } from '../constants.js';
import { store } from '../store.js';
import { openModerationModal } from './moderation-modal.js';

const exploreState = {
  search: '',
  selectedDate: 'ALL', // 'ALL' | 'YYYY-MM-DD'
};

function getActivityCategories(a) {
  if (Array.isArray(a.categories) && a.categories.length > 0) {
    return a.categories;
  }
  return [a.category || 'Other'];
}

function formatDayChipLabel(dateStr, offset) {
  if (offset === 0) return 'Today';
  if (offset === 1) return 'Tomorrow';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' });
}

function formatTimeShort(t) {
  return String(t || '').slice(0, 5);
}

function matchesSearch(a, rawQuery) {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const cats = getActivityCategories(a).join(' ');
  const haystack = [a.title, a.meeting_spot, a.city, a.category, cats]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(q);
}

export async function renderExplore(container, ctx) {
  if (ctx.params?.selectedDate) {
    exploreState.selectedDate = ctx.params.selectedDate;
    exploreState.search = '';
  }

  const [activities, user] = await Promise.all([
    store.listActivities(),
    store.getSessionUser(),
  ]);

  const upcoming = activities
    .filter((a) => a.status !== 'completed' && a.status !== 'ended_early')
    .sort((a, b) => {
      const dc = (a.activity_date || '').localeCompare(b.activity_date || '');
      if (dc !== 0) return dc;
      return formatTimeShort(a.start_time).localeCompare(formatTimeShort(b.start_time));
    });

  container.innerHTML = `
    <div>
      <h1 class="section-heading">Find something to do</h1>
      <p class="section-sub">Pick a plan. Join in.</p>
    </div>
    <div class="search-bar-wrap">
      <label for="explore-search-input" class="sr-only">Search activities</label>
      <input
        id="explore-search-input"
        class="input search-input"
        type="search"
        placeholder="Search activities or places"
        value="${escapeHtml(exploreState.search)}"
        autocomplete="off"
      />
      <button
        type="button"
        id="explore-search-clear"
        class="search-clear-btn ${exploreState.search ? '' : 'hidden'}"
        aria-label="Clear search"
      >×</button>
    </div>

    <div id="explore-results" class="stack-md"></div>
  `;

  const searchInput = container.querySelector('#explore-search-input');
  const clearBtn = container.querySelector('#explore-search-clear');
  const resultsEl = container.querySelector('#explore-results');

  function updateResults() {
    clearBtn.classList.toggle('hidden', !exploreState.search);

    const searchMatched = upcoming.filter((a) => matchesSearch(a, exploreState.search));
    const days = Array.from({ length: 7 }, (_, i) => {
      const dateStr = localDateISO(i);
      return {
        dateStr,
        label: formatDayChipLabel(dateStr, i),
        count: searchMatched.filter((a) => a.activity_date === dateStr).length,
      };
    });

    const visible =
      exploreState.selectedDate === 'ALL'
        ? searchMatched
        : searchMatched.filter((a) => a.activity_date === exploreState.selectedDate);

    resultsEl.innerHTML = `
      <div class="day-strip" role="group" aria-label="Filter by day">
        <button
          type="button"
          class="day-pill ${exploreState.selectedDate === 'ALL' ? 'is-active' : ''}"
          aria-pressed="${exploreState.selectedDate === 'ALL'}"
          data-day="ALL"
        >
          <span>All Days</span>
          <span class="day-count">${searchMatched.length}</span>
        </button>
        ${days
          .map(
            (d) => `
          <button
            type="button"
            class="day-pill ${exploreState.selectedDate === d.dateStr ? 'is-active' : ''}"
            aria-pressed="${exploreState.selectedDate === d.dateStr}"
            data-day="${d.dateStr}"
          >
            <span>${escapeHtml(d.label)}</span>
            <span class="day-count">${d.count}</span>
          </button>`
          )
          .join('')}
      </div>

      <div class="stack-sm">
        ${
          visible.length === 0
            ? renderSmartEmptyState(searchMatched.length)
            : exploreState.selectedDate === 'ALL'
              ? renderGroupedByDate(visible)
              : visible.map(renderBookingCard).join('')
        }
      </div>
    `;

    resultsEl.querySelectorAll('[data-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        exploreState.selectedDate = btn.getAttribute('data-day');
        updateResults();
      });
    });

    resultsEl.querySelectorAll('[data-open-activity]').forEach((card) => {
      card.addEventListener('click', () => {
        const act = upcoming.find((x) => x.id === card.getAttribute('data-open-activity'));
        if (act) openDetailSheet(act, user, container, ctx);
      });
    });

    const postPrefillBtn = resultsEl.querySelector('#btn-post-prefill');
    if (postPrefillBtn) {
      postPrefillBtn.addEventListener('click', () => {
        ctx.navigate('post', { prefillTitle: exploreState.search.trim() });
      });
    }

    const showAllBtn = resultsEl.querySelector('#btn-show-all-days');
    if (showAllBtn) {
      showAllBtn.addEventListener('click', () => {
        exploreState.selectedDate = 'ALL';
        updateResults();
      });
    }
  }

  searchInput.addEventListener('input', (e) => {
    exploreState.search = e.target.value;
    updateResults();
  });

  clearBtn.addEventListener('click', () => {
    exploreState.search = '';
    searchInput.value = '';
    searchInput.focus();
    updateResults();
  });

  updateResults();
}

function renderGroupedByDate(list) {
  let lastDate = '';
  return list
    .map((a) => {
      const heading =
        a.activity_date !== lastDate
          ? `<h2 class="date-group-heading">${escapeHtml(formatFriendlyDate(a.activity_date))}</h2>`
          : '';
      lastDate = a.activity_date;
      return heading + renderBookingCard(a);
    })
    .join('');
}

function renderBookingCard(a) {
  const joined = Boolean(a.my_participation);
  const full = a.participant_count >= a.max_people;
  const cats = getActivityCategories(a);
  const spotLine = a.is_phone_call
    ? 'Phone Call · Any city'
    : `${escapeHtml(a.meeting_spot || a.city)}${a.meeting_spot && a.city ? ` · ${escapeHtml(a.city)}` : ''}`;

  return `
    <button
      type="button"
      class="booking-card ${joined ? 'is-joined' : ''}"
      data-open-activity="${escapeHtml(a.id)}"
      aria-label="Open ${escapeHtml(a.title)}"
    >
      <div class="booking-time">
        <span class="booking-time-start">${escapeHtml(formatTimeShort(a.start_time))}</span>
        <span class="booking-time-end">${escapeHtml(formatTimeShort(a.end_time))}</span>
      </div>

      <div class="booking-body">
        <h3 class="booking-title">${escapeHtml(a.title)}</h3>
        <div class="booking-spot">${spotLine}</div>
        <div class="booking-footer">
          <div class="row-wrap" style="gap:4px;">
            ${cats
              .map(
                (c) =>
                  `<span class="pill pill-xs ${c === 'Phone Call' ? 'pill-peach' : ''}">${escapeHtml(c)}</span>`
              )
              .join('')}
          </div>
          <span class="hint" style="font-weight:600;color:${joined ? 'var(--primary)' : full ? 'var(--danger)' : 'var(--text-muted)'};">
            ${joined ? 'Joined' : full ? 'Full' : `${a.max_people - a.participant_count} spot${a.max_people - a.participant_count === 1 ? '' : 's'} left`}
          </span>
        </div>
      </div>
    </button>
  `;
}

function renderSmartEmptyState(totalSearchMatches) {
  const q = exploreState.search.trim();
  const hasOtherDays = exploreState.selectedDate !== 'ALL' && totalSearchMatches > 0;

  return `
    <div class="card empty-state stack-md">
      <div>
        ${
          q
            ? `No activities found for <strong>“${escapeHtml(q)}”</strong>${exploreState.selectedDate !== 'ALL' ? ` on ${escapeHtml(formatFriendlyDate(exploreState.selectedDate))}` : ''}.`
            : `No activities scheduled${exploreState.selectedDate !== 'ALL' ? ` for ${escapeHtml(formatFriendlyDate(exploreState.selectedDate))}` : ''} yet.`
        }
      </div>
      <div class="stack-sm">
        ${
          q
            ? `<button type="button" id="btn-post-prefill" class="btn btn-primary btn-full">
                + Post "${escapeHtml(q)}"
              </button>`
            : `<button type="button" id="btn-post-prefill" class="btn btn-primary btn-full">Post an activity</button>`
        }
        ${
          hasOtherDays
            ? `<button type="button" id="btn-show-all-days" class="btn btn-secondary btn-full">
                Show ${totalSearchMatches} match${totalSearchMatches === 1 ? '' : 'es'} across All Days
              </button>`
            : ''
        }
      </div>
    </div>
  `;
}

function openDetailSheet(a, user, container, ctx) {
  const joined = Boolean(a.my_participation);
  const full = a.participant_count >= a.max_people;
  const spotsLeft = Math.max(0, a.max_people - a.participant_count);
  const isOwner = user && a.creator_id === user.id;
  const cats = getActivityCategories(a);

  const locationDetail = a.is_phone_call
    ? 'Phone Call · Works across any city (no GPS needed)'
    : `${escapeHtml(a.meeting_spot || 'Meeting spot')} · ${escapeHtml(a.city)}`;

  ctx.showModal(`
    <div class="stack-md">
      <div class="row-between">
        <span class="hint" style="font-weight:700;color:var(--primary);">
          ${escapeHtml(formatFriendlyDate(a.activity_date))} · ${escapeHtml(formatTimeShort(a.start_time))}–${escapeHtml(formatTimeShort(a.end_time))}
        </span>
        <button type="button" class="btn-link" id="detail-close">Close</button>
      </div>

      <h3 class="modal-title" style="margin:0;">${escapeHtml(a.title)}</h3>

      <div class="row-wrap" style="gap:6px;">
        ${cats
          .map(
            (c) => `<span class="pill ${c === 'Phone Call' ? 'pill-peach' : ''}">${escapeHtml(c)}</span>`
          )
          .join('')}
      </div>

      <div class="card-soft stack-sm" style="font-size:0.88rem;">
        <div><strong>Where:</strong> ${locationDetail}</div>
        <div><strong>Host:</strong> ${escapeHtml(a.host_name)}</div>
        <div><strong>Spots:</strong> ${a.participant_count}/${a.max_people} joined (${spotsLeft} left)</div>
      </div>

      <div class="stack-sm">
        ${
          joined
            ? `
          <button type="button" class="btn btn-primary btn-full" id="detail-open-active">
            Open Meetup
          </button>
          <button type="button" class="btn btn-outline btn-full" id="detail-leave-btn">
            Leave Activity
          </button>`
            : full
              ? `<button type="button" class="btn btn-outline btn-full" disabled>Activity Full</button>`
              : `<button type="button" class="btn btn-primary btn-full" id="detail-join-btn">
                  Join activity
                </button>`
        }
      </div>

      ${
        !isOwner
          ? `<div style="text-align:center;">
              <button type="button" class="btn-link" id="detail-mod-btn">Report / Block</button>
            </div>`
          : ''
      }
    </div>
  `);

  document.getElementById('detail-close').onclick = () => ctx.closeModal();

  const joinBtn = document.getElementById('detail-join-btn');
  if (joinBtn) {
    joinBtn.onclick = async () => {
      if (!store.isDemoMode() && !(await store.getSessionUser())) {
        ctx.closeModal();
        ctx.showToast('Sign in with Google or Apple to join.');
        ctx.requireAuth('explore');
        return;
      }
      joinBtn.disabled = true;
      try {
        await store.joinActivity(a.id);
        ctx.closeModal();
        ctx.showToast('You’re in! Here’s your meetup.');
        ctx.navigate('active', { activityId: a.id });
      } catch (err) {
        ctx.showToast(err.message || 'Could not join activity.', true);
        joinBtn.disabled = false;
      }
    };
  }

  const openActiveBtn = document.getElementById('detail-open-active');
  if (openActiveBtn) {
    openActiveBtn.onclick = () => {
      ctx.closeModal();
      ctx.navigate('active', { activityId: a.id });
    };
  }

  const leaveBtn = document.getElementById('detail-leave-btn');
  if (leaveBtn) {
    leaveBtn.onclick = async () => {
      leaveBtn.disabled = true;
      try {
        await store.leaveActivity(a.id);
        ctx.closeModal();
        ctx.showToast('Left activity.');
        renderExplore(container, ctx);
      } catch (err) {
        ctx.showToast(err.message || 'Could not leave activity.', true);
        leaveBtn.disabled = false;
      }
    };
  }

  const modBtn = document.getElementById('detail-mod-btn');
  if (modBtn) {
    modBtn.onclick = async () => {
      if (!store.isDemoMode() && !(await store.getSessionUser())) {
        ctx.closeModal();
        ctx.showToast('Sign in to report or block.');
        ctx.requireAuth('explore');
        return;
      }
      ctx.closeModal();
      openModerationModal(ctx, {
        targetType: 'activity',
        targetId: a.id,
        targetLabel: 'activity',
        authorId: a.creator_id,
        authorName: a.host_name,
        onDone: () => renderExplore(container, ctx),
      });
    };
  }
}
