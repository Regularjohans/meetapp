import { escapeHtml, formatFriendlyDate, localDateISO } from '../../js/constants.js';
import { getCardToneMeta, getCategoryTone, matchesActivitySearch, searchCategories } from '../../js/categories.js';
import { DISCOVERY_INTERESTS, matchesDiscoveryFilters } from '../../js/discovery.js';
import {
  activityStart,
  formatActivitySchedule,
  formatStartsSoon,
  getActivityPracticalMeta,
  getActivityTimeTile,
  getFlexibleTimeMode,
  groupCommentThreads,
  isPublicListing,
  isUnlimitedGroupSize,
  matchesDateFilter,
} from '../../js/activity-order.js';
import { formatParticipationLabel, getActivityIntentLabels, visibleActivityCategories } from '../../js/activity-intent.js';
import { isCancelledActivity, renderCancellationNotice } from '../../js/activity-cancellation.js';
import { formatDistanceKm, formatDistanceRadius, getAreaFilter, hasUserLocation, saveAreaFilter, userDistanceKm, DISTANCE_SLIDER_STOPS, distanceStopToIndex } from '../../js/distance-filter.js';
import { CHAT_BUBBLE_ICON, SHARE_ICON, buildMapsUrl, downloadActivityIcs, renderAvatar, shareActivity } from '../../js/ui/activity-actions.js';
import { getLikeHeartStyle, renderHeartSvg } from '../../js/ui/activity-likes.js';
import { openModerationModal } from '../../js/ui/moderation-modal.js';

const state = {
  search: '',
  date: 'ALL',
  interests: new Set(),
  categories: new Set(),
  sort: 'soonest',
};

const DATE_PRESETS = [
  { key: 'ALL', label: 'Any day' },
  { key: 'TODAY', label: 'Today' },
  { key: 'TOMORROW', label: 'Tomorrow' },
  { key: 'WEEK', label: 'This week' },
  { key: 'WEEKEND', label: 'Weekend' },
];

const SEARCH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
const FILTER_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>';

function spotMeterHtml(activity) {
  const unlimited = isUnlimitedGroupSize(activity.max_people);
  const count = Math.max(0, Number(activity.participant_count) || 0);
  if (unlimited) {
    return `<span class="ag-spot-meter">Open · ${count} going</span>`;
  }
  const max = Math.max(1, Number(activity.max_people) || 1);
  const dotsTotal = Math.min(max, 6);
  const filled = Math.min(dotsTotal, Math.round((count / max) * dotsTotal));
  const dots = Array.from({ length: dotsTotal }, (_, i) => `<span class="ag-spot-dot${i < filled ? ' is-filled' : ''}" aria-hidden="true"></span>`).join('');
  return `<span class="ag-spot-meter"><span class="ag-spot-dots" aria-hidden="true">${dots}</span><span>${formatParticipationLabel(activity)}</span></span>`;
}

function renderCard(a, userId, areaFilter) {
  const joined = Boolean(a.my_participation && !['left', 'walked_away'].includes(a.my_participation.status));
  const isHost = Boolean(userId && a.creator_id === userId);
  const unlimited = isUnlimitedGroupSize(a.max_people);
  const full = !unlimited && a.participant_count >= a.max_people;
  const cats = visibleActivityCategories(a);
  const practical = getActivityPracticalMeta(cats);
  const mainCat = practical.displayCategories.find(c => !['Free', 'Fee'].includes(c)) || practical.displayCategories[0] || '';
  const free = cats.includes('Free');
  const fee = cats.includes('Fee');
  const cost = free === fee ? '' : free ? 'Free' : 'Fee';
  const labels = getActivityIntentLabels(a);
  const { primaryTone, stripeTones, stripeStyle } = getCardToneMeta(a);
  const tile = getActivityTimeTile(a);
  const startsSoon = formatStartsSoon(a);
  const dist = userDistanceKm(a, areaFilter);
  const spotLine = [a.meeting_spot, a.city, dist != null ? formatDistanceKm(dist) : ''].filter(Boolean).join(' · ');
  const hostName = a.host_name || 'Member';
  const hostTip = `${labels.host} ${hostName}`;
  const count = Math.max(0, Number(a.like_count) || 0);
  const commentCount = Math.max(0, Number(a.comment_count) || 0);

  return `<article class="ag-card card-tone-${primaryTone}" data-card-id="${escapeHtml(a.id)}" data-stripe-count="${stripeTones.length}" style="${stripeStyle}">
    <button type="button" class="ag-card-body-btn" data-open-activity="${escapeHtml(a.id)}">
      <div class="ag-time-tile tone-${primaryTone}">
        <span class="ag-time-top">${escapeHtml(tile.top)}</span>
        <span class="ag-time-bottom">${escapeHtml(tile.bottom)}</span>
      </div>
      <div class="ag-card-main">
        ${labels.isHelp ? '<span class="ag-help-label">Looking for help</span>' : ''}
        <div class="ag-card-title-row">
          <h3 class="ag-card-title">${escapeHtml(a.title)}</h3>
          ${isHost ? `<span class="ag-status-pill">${labels.isHelp ? 'Yours' : 'Hosting'}</span>`
            : joined ? `<span class="ag-status-pill">✓ ${escapeHtml(labels.joined)}</span>`
            : !full ? `<span class="ag-quick-join" role="button" tabindex="0" data-quick-join="${escapeHtml(a.id)}">${labels.isHelp ? 'Help' : 'Join'}</span>` : ''}
        </div>
        ${spotLine ? `<div class="ag-card-spot">${escapeHtml(spotLine)}</div>` : ''}
        <div class="ag-card-meta-row">
          ${mainCat ? `<span class="pill pill-xs tone-${getCategoryTone(mainCat)}">${escapeHtml(mainCat)}</span>` : ''}
          ${cost ? `<span class="ag-cost">${cost}</span>` : ''}
          ${startsSoon ? `<span class="ag-live-pill"><span class="ag-live-dot" aria-hidden="true"></span>${escapeHtml(startsSoon)}</span>` : ''}
          ${spotMeterHtml(a)}
        </div>
      </div>
    </button>
    <div class="ag-card-footer">
      <span class="ag-avatar-tip" tabindex="0" data-tooltip="${escapeHtml(hostTip)}" title="${escapeHtml(hostTip)}" aria-label="${escapeHtml(hostTip)}">${renderAvatar(hostName, 'sm')}</span>
      <div class="ag-footer-actions">
        <button type="button" class="ag-foot-btn" data-open-comments="${escapeHtml(a.id)}" aria-label="${commentCount} ${commentCount === 1 ? 'comment' : 'comments'}">${CHAT_BUBBLE_ICON}<span>${commentCount}</span></button>
        <button type="button" class="ag-foot-btn" data-share-act="${escapeHtml(a.id)}" aria-label="Share activity">${SHARE_ICON}<span class="ag-hide-xs">Share</span></button>
        ${!isHost ? `<button type="button" class="ag-foot-btn is-report" data-report-act="${escapeHtml(a.id)}">Report / Block</button>` : ''}
        <button type="button" class="activity-like" data-like-act="${escapeHtml(a.id)}" aria-pressed="${Boolean(a.liked_by_me)}" aria-label="${a.liked_by_me ? 'Unlike' : 'Like'} ${escapeHtml(a.title)}">${renderHeartSvg(a.id, Boolean(a.liked_by_me))}<span>${count}</span></button>
      </div>
    </div>
  </article>`;
}

export async function renderExplore(container, ctx) {
  const api = ctx.api;
  if (ctx.params?.selectedDate) {
    state.date = ctx.params.selectedDate;
    state.search = '';
    state.interests.clear();
    state.categories.clear();
  }
  container.innerHTML = `<div class="ag-skeleton"></div><div class="ag-skeleton"></div><div class="ag-skeleton"></div>`;
  const [user, raw] = await Promise.all([
    api.getSessionUser().catch(() => null),
    api.listActivities().catch(() => []),
  ]);
  const all = raw.filter(a => isPublicListing(a)).sort((a, b) => activityStart(a) - activityStart(b));

  const paint = () => {
    const today = localDateISO();
    const areaFilter = getAreaFilter();
    const filterCount = (state.categories.size) + (areaFilter.radiusKm != null ? 1 : 0) + (state.sort !== 'soonest' ? 1 : 0);

    let list = all.filter(a => {
      if (state.search.trim() && !matchesActivitySearch(a, state.search.trim())) return false;
      if (state.date !== 'ALL' && !matchesDateFilter(a.activity_date, state.date, today)) return false;
      if ((state.interests.size || state.categories.size) && !matchesDiscoveryFilters(a, { interests: state.interests, categories: state.categories })) return false;
      if (areaFilter.radiusKm != null && hasUserLocation(areaFilter)) {
        const d = userDistanceKm(a, areaFilter);
        if (d != null && d > areaFilter.radiusKm) return false;
      }
      return true;
    });
    if (state.sort === 'nearest' && hasUserLocation(areaFilter)) {
      list = [...list].sort((a, b) => (userDistanceKm(a, areaFilter) ?? 9999) - (userDistanceKm(b, areaFilter) ?? 9999));
    }

    const todayCount = all.filter(a => a.activity_date === today).length;
    const isExactDate = /^\d{4}-\d{2}-\d{2}$/.test(state.date);
    const activeChipDate = isExactDate ? [{ key: state.date, label: formatFriendlyDate(state.date) }] : [];

    // Group nicely by date / flexible
    let lastGroup = '';
    const cardsHtml = list.map(a => {
      const flex = getFlexibleTimeMode(a);
      const groupKey = flex === 'weekend' ? 'FW' : flex === 'week' ? 'FK' : flex === 'month' ? 'FM' : a.activity_date;
      const groupTitle = flex === 'weekend' ? 'Flexible · Weekend' : flex === 'week' ? 'Flexible · This week' : flex === 'month' ? 'Flexible · This month' : formatFriendlyDate(a.activity_date);
      const heading = groupKey !== lastGroup ? `<h2 class="ag-group-heading">${escapeHtml(groupTitle)}</h2>` : '';
      lastGroup = groupKey;
      return heading + renderCard(a, user?.id, areaFilter);
    }).join('');

    container.innerHTML = `
      <div class="ag-search-row">
        <div class="ag-search-wrap">
          ${SEARCH_ICON}
          <input type="search" id="ag-search" class="ag-search-input" value="${escapeHtml(state.search)}" placeholder="What do you feel like doing?" aria-label="Search activities" />
          ${state.search ? '<button type="button" id="ag-search-clear" class="ag-search-clear" aria-label="Clear search">×</button>' : ''}
        </div>
        <button type="button" id="ag-filter-trigger" class="ag-filter-btn${filterCount ? ' has-active' : ''}">
          ${FILTER_ICON}<span>Filters</span>${filterCount ? `<span class="ag-filter-count">${filterCount}</span>` : ''}
        </button>
      </div>

      <div class="ag-scroll-strip" role="group" aria-label="When">
        ${[...DATE_PRESETS, ...activeChipDate].map(d => `<button type="button" class="ag-chip${state.date === d.key ? ' is-active' : ''}" data-date="${escapeHtml(d.key)}">${escapeHtml(d.label)}</button>`).join('')}
      </div>

      <div class="ag-scroll-strip" role="group" aria-label="Moods">
        <button type="button" class="ag-chip is-mood${state.interests.size === 0 ? ' is-active' : ''}" data-interest="">All</button>
        ${DISCOVERY_INTERESTS.map(i => `<button type="button" class="ag-chip is-mood${state.interests.has(i.key) ? ' is-active' : ''}" data-interest="${escapeHtml(i.key)}">${escapeHtml(i.label)}</button>`).join('')}
      </div>

      <div class="ag-pulse-line">
        <span><strong>${list.length}</strong> ${list.length === 1 ? 'plan' : 'plans'}${todayCount ? ` · ${todayCount} today` : ''}</span>
        ${(state.search || state.date !== 'ALL' || state.interests.size || state.categories.size) ? '<button type="button" class="btn-link" id="ag-clear-all">Clear filters</button>' : ''}
      </div>

      ${list.length
        ? `<div class="ag-card-list">${cardsHtml}</div>`
        : `<div class="ag-empty">
            <h3>No plans match yet</h3>
            <p>${state.search ? `Be the first to start “${escapeHtml(state.search)}”.` : 'Try another day or start your own spontaneous plan.'}</p>
            <div class="row-wrap">
              <button type="button" class="btn btn-primary btn-sm" id="ag-empty-create">+ Create plan</button>
              <button type="button" class="btn btn-outline btn-sm" id="ag-empty-reset">Show all</button>
            </div>
          </div>`
      }
    `;

    const searchEl = container.querySelector('#ag-search');
    searchEl.oninput = () => {
      state.search = searchEl.value;
      const pos = searchEl.selectionStart;
      paint();
      const next = container.querySelector('#ag-search');
      next?.focus();
      try { next?.setSelectionRange(pos, pos); } catch {}
    };
    container.querySelector('#ag-search-clear')?.addEventListener('click', () => { state.search = ''; paint(); });
    container.querySelector('#ag-clear-all')?.addEventListener('click', () => {
      state.search = ''; state.date = 'ALL'; state.interests.clear(); state.categories.clear(); state.sort = 'soonest'; paint();
    });
    container.querySelector('#ag-empty-reset')?.addEventListener('click', () => {
      state.search = ''; state.date = 'ALL'; state.interests.clear(); state.categories.clear(); paint();
    });
    container.querySelector('#ag-empty-create')?.addEventListener('click', () => {
      ctx.navigate('create', {
        prefillTitle: state.search.trim(),
        prefillDate: isExactDate ? state.date : undefined,
        prefillCategories: [...state.categories],
      });
    });

    container.querySelectorAll('[data-date]').forEach(btn => {
      btn.onclick = () => { state.date = btn.dataset.date; paint(); };
    });
    container.querySelectorAll('[data-interest]').forEach(btn => {
      btn.onclick = () => {
        const key = btn.dataset.interest;
        if (!key) state.interests.clear();
        else if (state.interests.has(key)) state.interests.delete(key);
        else state.interests.add(key);
        paint();
      };
    });
    container.querySelector('#ag-filter-trigger').onclick = () => openFilterSheet(ctx, paint);

    container.querySelectorAll('[data-open-activity]').forEach(btn => {
      btn.onclick = () => openActivitySheet(btn.dataset.openActivity, ctx, { onUpdated: () => renderExplore(container, ctx) });
    });
    container.querySelectorAll('[data-open-comments]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        openActivitySheet(btn.dataset.openComments, ctx, { focusComments: true, onUpdated: () => renderExplore(container, ctx) });
      };
    });
    container.querySelectorAll('[data-quick-join]').forEach(btn => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (!user) { ctx.requireAuth('explore'); return; }
        const id = btn.dataset.quickJoin;
        btn.textContent = '…';
        try {
          await api.joinActivity(id);
          ctx.showToast('You’re in!');
          await renderExplore(container, ctx);
          ctx.refreshHeader();
        } catch (err) {
          ctx.showToast(err.message || 'Could not join.', true);
          paint();
        }
      };
    });
    container.querySelectorAll('[data-share-act]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const act = all.find(x => x.id === btn.dataset.shareAct);
        if (act) shareActivity(act, ctx);
      };
    });
    container.querySelectorAll('[data-report-act]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const act = all.find(x => x.id === btn.dataset.reportAct);
        if (!act) return;
        if (!user) { ctx.requireAuth('explore'); return; }
        openModerationModal(ctx, {
          targetType: 'activity',
          targetId: act.id,
          targetLabel: 'activity',
          authorId: act.creator_id,
          authorName: act.host_name,
          onDone: () => renderExplore(container, ctx),
        });
      };
    });
    container.querySelectorAll('[data-like-act]').forEach(btn => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        if (!user) { ctx.requireAuth('explore'); return; }
        const act = all.find(x => x.id === btn.dataset.likeAct);
        if (!act || btn.dataset.busy === '1') return;
        btn.dataset.busy = '1';
        try {
          const liked = !act.liked_by_me;
          const res = await api.setActivityLiked(act.id, liked);
          act.liked_by_me = res.liked_by_me;
          act.like_count = res.like_count;
          if (liked && act.liked_by_me) getLikeHeartStyle(act.id, true);
          btn.setAttribute('aria-pressed', String(Boolean(act.liked_by_me)));
          btn.innerHTML = `${renderHeartSvg(act.id, Boolean(act.liked_by_me))}<span>${Math.max(0, Number(act.like_count) || 0)}</span>`;
        } catch (err) {
          ctx.showToast(err.message || 'Could not update like.', true);
        } finally {
          delete btn.dataset.busy;
        }
      };
    });
  };

  paint();
}

function openFilterSheet(ctx, onApply) {
  const filter = getAreaFilter();
  const catMatches = (q = '') => searchCategories(q).slice(0, 24);
  const bodyEl = ctx.openSheet('Filters', `
    <div class="field">
      <span class="label">Sort by</span>
      <div class="ag-segmented">
        <button type="button" data-sort="soonest" class="${state.sort === 'soonest' ? 'is-active' : ''}">Soonest</button>
        <button type="button" data-sort="nearest" class="${state.sort === 'nearest' ? 'is-active' : ''}">Nearest</button>
      </div>
    </div>
    <div class="field">
      <div class="row-between">
        <label class="label" for="ag-f-dist">Max distance</label>
        <strong id="ag-f-dist-val" class="tabular">${escapeHtml(formatDistanceRadius(filter.radiusKm))}</strong>
      </div>
      <input id="ag-f-dist" class="ag-range" type="range" min="0" max="${DISTANCE_SLIDER_STOPS.length - 1}" step="1" value="${distanceStopToIndex(filter.radiusKm)}" />
    </div>
    <div class="field">
      <label class="label" for="ag-f-cat-q">Categories</label>
      <input id="ag-f-cat-q" class="input" type="search" placeholder="Search 300+ categories…" />
      <div class="row-wrap" id="ag-f-cats"></div>
    </div>
    <div class="row-between">
      <button type="button" class="btn btn-outline btn-sm" id="ag-f-clear">Reset all</button>
      <button type="button" class="btn btn-primary btn-sm" id="ag-f-done">Show plans</button>
    </div>
  `);

  const paintCats = (q = '') => {
    const wrap = bodyEl.querySelector('#ag-f-cats');
    wrap.innerHTML = catMatches(q).map(c => {
      const sel = state.categories.has(c);
      return `<button type="button" class="pill pill-btn tone-${getCategoryTone(c)}" data-cat="${escapeHtml(c)}" style="${sel ? 'outline:2px solid var(--primary);' : ''}">${sel ? '✓ ' : ''}${escapeHtml(c)}</button>`;
    }).join('');
    wrap.querySelectorAll('[data-cat]').forEach(btn => {
      btn.onclick = () => {
        const c = btn.dataset.cat;
        if (state.categories.has(c)) state.categories.delete(c);
        else state.categories.add(c);
        paintCats(q);
      };
    });
  };
  paintCats();
  bodyEl.querySelector('#ag-f-cat-q').oninput = (e) => paintCats(e.target.value);
  bodyEl.querySelectorAll('[data-sort]').forEach(btn => {
    btn.onclick = () => {
      state.sort = btn.dataset.sort;
      bodyEl.querySelectorAll('[data-sort]').forEach(b => b.classList.toggle('is-active', b.dataset.sort === state.sort));
    };
  });
  bodyEl.querySelector('#ag-f-dist').oninput = (e) => {
    const next = DISTANCE_SLIDER_STOPS[Number(e.target.value)] ?? null;
    bodyEl.querySelector('#ag-f-dist-val').textContent = formatDistanceRadius(next);
    saveAreaFilter({ ...getAreaFilter(), radiusKm: next });
    ctx.refreshHeader();
  };
  bodyEl.querySelector('#ag-f-clear').onclick = () => {
    state.categories.clear(); state.interests.clear(); state.date = 'ALL'; state.sort = 'soonest';
    saveAreaFilter({ ...getAreaFilter(), radiusKm: null });
    ctx.refreshHeader();
    ctx.closeSheet();
    onApply?.();
  };
  bodyEl.querySelector('#ag-f-done').onclick = () => { ctx.closeSheet(); onApply?.(); };
}

export async function openActivitySheet(activityId, ctx, { focusComments = false, onUpdated } = {}) {
  const api = ctx.api;
  const bodyEl = ctx.openSheet('Loading…', '<div class="ag-skeleton"></div>');
  const [user, activities] = await Promise.all([
    api.getSessionUser().catch(() => null),
    api.listActivities().catch(() => []),
  ]);
  const a = activities.find(item => item.id === activityId);
  if (!a) {
    bodyEl.innerHTML = '<p class="hint">This activity is no longer available.</p>';
    return;
  }

  const labels = getActivityIntentLabels(a);
  const isHost = Boolean(user && a.creator_id === user.id);
  const joined = Boolean(a.my_participation && !['left', 'walked_away'].includes(a.my_participation.status));
  const unlimited = isUnlimitedGroupSize(a.max_people);
  const full = !unlimited && a.participant_count >= a.max_people;
  const cats = visibleActivityCategories(a);
  const mapsUrl = buildMapsUrl(a);
  const cancelled = isCancelledActivity(a);
  const participants = (a.participants || []).filter(p => !['left', 'walked_away'].includes(p.status));
  let replyTo = null;

  const titleEl = document.querySelector('.ag-sheet-title');
  if (titleEl) titleEl.textContent = a.title || 'Activity';
  const dialogEl = document.querySelector('.ag-sheet-backdrop');
  if (dialogEl) dialogEl.setAttribute('aria-label', a.title || 'Activity');

  bodyEl.innerHTML = `
    ${cancelled ? renderCancellationNotice(a) : ''}
    <div class="ag-detail-facts">
      <div><strong>When:</strong> ${escapeHtml(formatActivitySchedule(a, formatFriendlyDate))}</div>
      ${a.meeting_spot || a.city ? `<div><strong>Where:</strong> ${escapeHtml([a.meeting_spot, a.city].filter(Boolean).join(' · '))}${mapsUrl ? ` · <a href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer">Open in Maps</a>` : ''}</div>` : ''}
      <div><strong>Host:</strong> ${escapeHtml(a.host_name || 'Member')} · ${escapeHtml(formatParticipationLabel(a))}</div>
    </div>
    ${a.description ? `<p class="compact-copy" style="white-space:pre-wrap;">${escapeHtml(a.description)}</p>` : ''}
    ${cats.length ? `<div class="row-wrap">${cats.map(c => `<span class="pill pill-xs tone-${getCategoryTone(c)}">${escapeHtml(c)}</span>`).join('')}</div>` : ''}
    ${participants.length ? `<div class="stack-xs"><span class="label">Who’s going</span><div class="ag-avatar-stack">${participants.map(p => `<span class="ag-attendee-chip">${renderAvatar(p.display_name || 'Member', 'xs')}<span>${escapeHtml(p.display_name || 'Member')}</span></span>`).join('')}</div></div>` : ''}
    <div class="row-wrap">
      ${!cancelled && !isHost && !joined && !full ? `<button type="button" class="btn btn-primary btn-sm" id="ag-d-join">${escapeHtml(labels.join)}</button>` : ''}
      ${!cancelled && !isHost && joined ? `<button type="button" class="btn btn-outline btn-sm" id="ag-d-leave">${escapeHtml(labels.leave)}</button>` : ''}
      <button type="button" class="btn btn-outline btn-sm" id="ag-d-ics">Add to calendar</button>
      <button type="button" class="btn btn-outline btn-sm" id="ag-d-share">${SHARE_ICON} Share</button>
      ${isHost && !cancelled ? `<button type="button" class="btn btn-outline btn-sm" id="ag-d-edit">Edit</button><button type="button" class="btn btn-danger-outline btn-sm" id="ag-d-cancel">Cancel</button>` : ''}
      ${!isHost ? `<button type="button" class="btn btn-ghost btn-sm" id="ag-d-report" style="color:var(--danger);">Report / Block</button>` : ''}
    </div>
    <div class="stack-sm" style="border-top:1px solid var(--border);padding-top:12px;">
      <span class="label">Shared comments</span>
      <div id="ag-d-comments" class="ag-comment-list"><p class="hint">Loading comments…</p></div>
      ${user ? `<form id="ag-d-comment-form" class="stack-xs">
        <div id="ag-d-reply-banner" class="hint hidden"></div>
        <div class="ag-comment-form">
          <textarea id="ag-d-comment-input" name="comment" class="textarea" rows="1" maxlength="1000" placeholder="Ask a question or say hi…" required></textarea>
          <button type="submit" class="btn btn-primary btn-sm">Send</button>
        </div>
      </form>` : `<p class="hint">Sign in (or open Preview mode) to join the conversation.</p>`}
    </div>
  `;

  bodyEl.querySelector('#ag-d-ics').onclick = () => downloadActivityIcs(a, ctx);
  bodyEl.querySelector('#ag-d-share').onclick = () => shareActivity(a, ctx);
  bodyEl.querySelector('#ag-d-report')?.addEventListener('click', () => {
    if (!user) { ctx.requireAuth('explore'); return; }
    openModerationModal(ctx, { targetType: 'activity', targetId: a.id, targetLabel: 'activity', authorId: a.creator_id, authorName: a.host_name, onDone: onUpdated });
  });
  bodyEl.querySelector('#ag-d-edit')?.addEventListener('click', () => { ctx.closeSheet(); ctx.navigate('create', { activityId: a.id }); });
  bodyEl.querySelector('#ag-d-cancel')?.addEventListener('click', async () => {
    const msg = window.prompt('Optional message for participants (leave blank to skip):', '');
    if (msg === null) return;
    try {
      await api.cancelActivity(a.id, { message: msg });
      ctx.showToast('Activity cancelled.');
      ctx.closeSheet();
      onUpdated?.();
      ctx.refreshHeader();
    } catch (err) { ctx.showToast(err.message || 'Could not cancel.', true); }
  });
  bodyEl.querySelector('#ag-d-join')?.addEventListener('click', async () => {
    if (!user) { ctx.requireAuth('explore'); return; }
    try {
      await api.joinActivity(a.id);
      ctx.showToast('You’re in!');
      onUpdated?.();
      ctx.refreshHeader();
      openActivitySheet(a.id, ctx, { onUpdated });
    } catch (err) { ctx.showToast(err.message || 'Could not join.', true); }
  });
  bodyEl.querySelector('#ag-d-leave')?.addEventListener('click', async () => {
    try {
      await api.leaveActivity(a.id);
      ctx.showToast('You left the activity.');
      onUpdated?.();
      ctx.refreshHeader();
      openActivitySheet(a.id, ctx, { onUpdated });
    } catch (err) { ctx.showToast(err.message || 'Could not leave.', true); }
  });

  const commentsWrap = bodyEl.querySelector('#ag-d-comments');
  const loadComments = async () => {
    try {
      const res = await api.listActivityComments(a.id, { limit: 60 });
      const rows = Array.isArray(res) ? res : (res?.comments || []);
      const threads = groupCommentThreads(rows);
      if (!threads.length) {
        commentsWrap.innerHTML = '<p class="hint">No comments yet — break the ice!</p>';
        return;
      }
      const renderOne = (c, isReply = false, replyToName = '') => {
        const key = `acomment:${c.id}`;
        const likes = Math.max(0, Number(c.like_count) || 0);
        const own = user && c.author_id === user.id;
        const name = c.display_name || c.author?.display_name || c.author_name || 'Member';
        return `<div class="ag-comment${isReply ? ' is-reply' : ''}" data-comment-id="${escapeHtml(c.id)}">
          <div class="ag-comment-head">
            <span class="ag-comment-author">${renderAvatar(name, 'xs')}<span>${escapeHtml(name)}</span></span>
            ${replyToName ? `<span>↳ ${escapeHtml(replyToName)}</span>` : ''}
          </div>
          <p class="ag-comment-body">${escapeHtml(c.body || '')}</p>
          <div class="ag-comment-foot">
            <button type="button" class="comment-like-btn${c.liked_by_me ? ' is-liked' : ''}" data-like-comment="${escapeHtml(c.id)}" aria-pressed="${Boolean(c.liked_by_me)}">${renderHeartSvg(key, Boolean(c.liked_by_me), { className: 'comment-heart' })}<span>${likes || ''}</span></button>
            ${user && !isReply ? `<button type="button" class="ag-foot-btn" data-reply-to="${escapeHtml(c.id)}" data-reply-name="${escapeHtml(name)}">Reply</button>` : ''}
            ${own ? `<button type="button" class="ag-foot-btn is-report" data-del-comment="${escapeHtml(c.id)}">Delete</button>` : ''}
          </div>
        </div>`;
      };
      commentsWrap.innerHTML = threads.map(t => renderOne(t.comment, Boolean(t.isReply), t.replyToName || '')).join('');
      const allComments = threads.map(t => t.comment);
      commentsWrap.querySelectorAll('[data-like-comment]').forEach(btn => {
        btn.onclick = async () => {
          if (!user) { ctx.requireAuth('explore'); return; }
          const c = allComments.find(x => x.id === btn.dataset.likeComment);
          if (!c) return;
          try {
            const liked = !c.liked_by_me;
            const out = await api.setActivityCommentLike(c.id, liked);
            c.liked_by_me = out.liked_by_me;
            c.like_count = out.like_count;
            if (liked && c.liked_by_me) getLikeHeartStyle(`acomment:${c.id}`, true);
            btn.classList.toggle('is-liked', Boolean(c.liked_by_me));
            btn.innerHTML = `${renderHeartSvg(`acomment:${c.id}`, Boolean(c.liked_by_me), { className: 'comment-heart' })}<span>${c.like_count || ''}</span>`;
          } catch (err) { ctx.showToast(err.message || 'Could not like comment.', true); }
        };
      });
      commentsWrap.querySelectorAll('[data-reply-to]').forEach(btn => {
        btn.onclick = () => {
          replyTo = btn.dataset.replyTo;
          const banner = bodyEl.querySelector('#ag-d-reply-banner');
          banner.innerHTML = `Replying to <strong>${escapeHtml(btn.dataset.replyName)}</strong> · <button type="button" class="btn-link" id="ag-cancel-reply" style="padding:0;">Cancel</button>`;
          banner.classList.remove('hidden');
          banner.querySelector('#ag-cancel-reply').onclick = () => { replyTo = null; banner.classList.add('hidden'); };
          bodyEl.querySelector('#ag-d-comment-input')?.focus();
        };
      });
      commentsWrap.querySelectorAll('[data-del-comment]').forEach(btn => {
        btn.onclick = async () => {
          try {
            await api.deleteActivityComment(btn.dataset.delComment);
            await loadComments();
            onUpdated?.();
          } catch (err) { ctx.showToast(err.message || 'Could not delete comment.', true); }
        };
      });
    } catch {
      commentsWrap.innerHTML = '<p class="hint">Could not load comments.</p>';
    }
  };
  await loadComments();

  const form = bodyEl.querySelector('#ag-d-comment-form');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const input = bodyEl.querySelector('#ag-d-comment-input');
      const text = input.value.trim();
      if (!text) return;
      input.disabled = true;
      try {
        await api.addActivityComment(a.id, text, `ag-${Date.now()}-${Math.random().toString(36).slice(2)}`, replyTo);
        input.value = '';
        replyTo = null;
        bodyEl.querySelector('#ag-d-reply-banner')?.classList.add('hidden');
        await loadComments();
        onUpdated?.();
      } catch (err) { ctx.showToast(err.message || 'Could not post comment.', true); }
      finally { input.disabled = false; }
    };
  }
  if (focusComments) bodyEl.querySelector('#ag-d-comment-input')?.focus({ preventScroll: false });
}

