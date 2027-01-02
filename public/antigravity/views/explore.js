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
import { formatExternalUrlDomain } from '../../js/activity-data.js';
import { isCancelledActivity, renderCancellationNotice } from '../../js/activity-cancellation.js';
import { formatDistanceKm, formatDistanceRadius, getAreaFilter, hasUserLocation, saveAreaFilter, userDistanceKm, DISTANCE_SLIDER_STOPS, distanceStopToIndex } from '../../js/distance-filter.js';
import { CHAT_BUBBLE_ICON, SHARE_ICON, buildMapsUrl, downloadActivityIcs, renderAvatar, shareActivity } from '../../js/ui/activity-actions.js';
import { getLikeHeartStyle, renderHeartSvg } from '../../js/ui/activity-likes.js';
import { openModerationModal } from '../../js/ui/moderation-modal.js';
import { mountLoopingCategoryStrip } from '../../js/ui/looping-category-strip.js';

const commentDrafts = new Map();
let moodLoopAbort = null;
let moodScrollOffset = 0;

const state = {
  search: '',
  date: 'ALL',
  venue: '',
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
          ${a.venue_tag ? `<span class="ag-venue-pill" role="button" tabindex="0" data-venue-chip="${escapeHtml(a.venue_tag)}" title="See all plans at @${escapeHtml(a.venue_tag)}">@${escapeHtml(a.venue_tag)}${a.external_url && formatExternalUrlDomain(a.external_url) ? ' ↗' : ''}</span>` : ''}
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
  if (ctx.params?.filterCategory) {
    state.categories.clear();
    state.categories.add(ctx.params.filterCategory);
    state.interests.clear();
  }
  if (ctx.params?.venue !== undefined) {
    state.venue = String(ctx.params.venue || '').trim().replace(/^@+/, '');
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
      if (state.venue && String(a.venue_tag || '').trim().toLowerCase() !== state.venue.toLowerCase()) return false;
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

      <div class="ag-loop-window">
        <div class="ag-loop-strip" id="ag-mood-strip" role="group" aria-label="Moods">
          <div class="discovery-interest-cycle" data-loop-content>
            <button type="button" class="ag-chip is-mood${state.interests.size === 0 ? ' is-active' : ''}" data-interest="">All</button>
            ${DISCOVERY_INTERESTS.map(i => `<button type="button" class="ag-chip is-mood${state.interests.has(i.key) ? ' is-active' : ''}" data-interest="${escapeHtml(i.key)}">${escapeHtml(i.label)}</button>`).join('')}
          </div>
        </div>
      </div>

      ${state.venue ? `<div class="ag-venue-banner" role="region" aria-label="Venue hub">
        <div class="stack-xs" style="min-width:0;">
          <strong>@${escapeHtml(state.venue)}</strong>
          <span class="hint">${list.length} ${list.length === 1 ? 'plan' : 'plans'} tagged here</span>
        </div>
        <div class="row-wrap" style="gap:6px;">
          <button type="button" class="btn btn-primary btn-xs" id="ag-venue-plan">+ Plan here</button>
          <button type="button" class="btn btn-outline btn-xs" id="ag-venue-clear">Clear</button>
        </div>
      </div>` : ''}

      <div class="ag-pulse-line">
        <span><strong>${list.length}</strong> ${list.length === 1 ? 'plan' : 'plans'}${todayCount ? ` · ${todayCount} today` : ''}</span>
        ${(state.search || state.venue || state.date !== 'ALL' || state.interests.size || state.categories.size) ? '<button type="button" class="btn-link" id="ag-clear-all">Clear filters</button>' : ''}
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
      state.search = ''; state.venue = ''; state.date = 'ALL'; state.interests.clear(); state.categories.clear(); state.sort = 'soonest'; paint();
    });
    container.querySelector('#ag-venue-clear')?.addEventListener('click', () => { state.venue = ''; paint(); });
    container.querySelector('#ag-venue-plan')?.addEventListener('click', () => {
      ctx.navigate('create', { prefillVenueTag: state.venue });
    });
    container.querySelector('#ag-empty-reset')?.addEventListener('click', () => {
      state.search = ''; state.venue = ''; state.date = 'ALL'; state.interests.clear(); state.categories.clear(); paint();
    });
    container.querySelector('#ag-empty-create')?.addEventListener('click', () => {
      ctx.navigate('create', {
        prefillTitle: state.search.trim(),
        prefillVenueTag: state.venue || undefined,
        prefillDate: isExactDate ? state.date : undefined,
        prefillCategories: [...state.categories],
      });
    });
    container.querySelectorAll('[data-venue-chip]').forEach(chip => {
      chip.onclick = (e) => {
        e.stopPropagation();
        e.preventDefault();
        state.venue = chip.dataset.venueChip;
        paint();
      };
    });

    container.querySelectorAll('[data-date]').forEach(btn => {
      btn.onclick = () => { state.date = btn.dataset.date; paint(); };
    });
    moodLoopAbort?.abort();
    moodLoopAbort = new AbortController();
    const moodScroller = container.querySelector('#ag-mood-strip');
    if (moodScroller) {
      mountLoopingCategoryStrip(moodScroller, {
        signal: moodLoopAbort.signal,
        offset: moodScrollOffset,
        onScroll: (offset) => { moodScrollOffset = offset; },
      });
    }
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
  const loadingEl = ctx.openSheet('Loading…', '<div class="ag-skeleton"></div>');
  const [user, activities] = await Promise.all([
    api.getSessionUser().catch(() => null),
    api.listActivities().catch(() => []),
  ]);
  const a = activities.find(item => item.id === activityId);
  if (!a) {
    loadingEl.innerHTML = '<p class="hint">This activity is no longer available.</p>';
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

  let muted = false;
  let unsubComments = null;
  if (user && typeof api.getActivityMuted === 'function') {
    muted = await api.getActivityMuted(a.id).catch(() => false);
  }
  const titleEl = document.querySelector('.ag-sheet-title');
  if (titleEl) titleEl.textContent = a.title || 'Activity';
  const dialogEl = document.querySelector('.ag-sheet-backdrop');
  if (dialogEl) dialogEl.setAttribute('aria-label', a.title || 'Activity');

  const cleanupSheet = () => {
    try { unsubComments?.(); } catch {}
    unsubComments = null;
  };
  const bodyEl = ctx.openSheet(a.title || 'Activity', `
    ${cancelled ? renderCancellationNotice(a) : ''}
    <div class="ag-detail-facts">
      <div><strong>When:</strong> ${escapeHtml(formatActivitySchedule(a, formatFriendlyDate))}</div>
      ${a.meeting_spot || a.city ? `<div><strong>Where:</strong> ${escapeHtml([a.meeting_spot, a.city].filter(Boolean).join(' · '))}${mapsUrl ? ` · <a href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer">Open in Maps</a>` : ''}</div>` : ''}
      ${a.venue_tag ? `<div><strong>Place:</strong> <button type="button" class="ag-venue-pill" id="ag-d-venue">@${escapeHtml(a.venue_tag)}</button></div>` : ''}
      <div><strong>Host:</strong> ${escapeHtml(a.host_name || 'Member')} · ${escapeHtml(formatParticipationLabel(a))}</div>
    </div>
    ${a.external_url && formatExternalUrlDomain(a.external_url) ? `<a class="btn btn-soft btn-sm" href="${escapeHtml(a.external_url)}" target="_blank" rel="noopener noreferrer" style="align-self:flex-start;">Open link (${escapeHtml(formatExternalUrlDomain(a.external_url))}) ↗</a>` : ''}
    ${a.description ? `<p class="compact-copy" style="white-space:pre-wrap;">${escapeHtml(a.description)}</p>` : ''}
    ${cats.length ? `<div class="row-wrap">${cats.map(c => `<button type="button" class="pill pill-xs pill-btn tone-${getCategoryTone(c)}" data-sheet-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join('')}</div>` : ''}
    ${participants.length ? `<div class="stack-xs"><span class="label">Who’s going</span><div class="ag-avatar-stack">${participants.map(p => `<span class="ag-attendee-chip">${renderAvatar(p.display_name || 'Member', 'xs')}<span>${escapeHtml(p.display_name || 'Member')}</span></span>`).join('')}</div></div>` : ''}
    <div class="row-wrap">
      ${!cancelled && !isHost && !joined && !full ? `<button type="button" class="btn btn-primary btn-sm" id="ag-d-join">${escapeHtml(labels.join)}</button>` : ''}
      ${!cancelled && !isHost && joined ? `<button type="button" class="btn btn-outline btn-sm" id="ag-d-leave">${escapeHtml(labels.leave)}</button>` : ''}
      <button type="button" class="btn btn-outline btn-sm" id="ag-d-ics">Add to calendar</button>
      <button type="button" class="btn btn-outline btn-sm" id="ag-d-share">${SHARE_ICON} Share</button>
      ${user ? `<button type="button" class="btn btn-outline btn-sm" id="ag-d-mute">${muted ? 'Unmute' : 'Mute'}</button>` : ''}
      ${isHost && !cancelled ? `<button type="button" class="btn btn-outline btn-sm" id="ag-d-edit">Edit</button><button type="button" class="btn btn-danger-outline btn-sm" id="ag-d-cancel">Cancel</button>` : ''}
      ${!isHost ? `<button type="button" class="btn btn-ghost btn-sm" id="ag-d-report" style="color:var(--danger);">Report / Block</button>` : ''}
    </div>
    <div class="stack-sm" style="border-top:1px solid var(--border);padding-top:12px;">
      <span class="label">Shared comments</span>
      <div id="ag-d-comments" class="ag-comment-list"><p class="hint">Loading comments…</p></div>
      ${user ? `<form id="ag-d-comment-form" class="stack-xs">
        <div id="ag-d-reply-banner" class="hint hidden"></div>
        <div class="ag-comment-form">
          <textarea id="ag-d-comment-input" name="comment" class="textarea" rows="1" maxlength="1000" placeholder="Ask a question or say hi…" required>${escapeHtml(commentDrafts.get(a.id) || '')}</textarea>
          <button type="submit" class="btn btn-primary btn-sm">Send</button>
        </div>
      </form>` : `<p class="hint">Sign in (or open Preview mode) to join the conversation.</p>`}
    </div>
  `, { onClose: cleanupSheet });

  bodyEl.querySelector('#ag-d-venue')?.addEventListener('click', () => {
    ctx.closeSheet();
    ctx.navigate('explore', { venue: a.venue_tag });
  });
  bodyEl.querySelectorAll('[data-sheet-cat]').forEach(btn => {
    btn.onclick = () => {
      ctx.closeSheet();
      ctx.navigate('explore', { filterCategory: btn.dataset.sheetCat });
    };
  });
  bodyEl.querySelector('#ag-d-mute')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      muted = !muted;
      await api.setActivityMuted(a.id, muted);
      btn.textContent = muted ? 'Unmute' : 'Mute';
      ctx.showToast(muted ? 'Notifications muted for this activity.' : 'Notifications unmuted.');
    } catch (err) {
      muted = !muted;
      ctx.showToast(err.message || 'Could not update mute.', true);
    } finally { btn.disabled = false; }
  });
  bodyEl.querySelector('#ag-d-ics').onclick = () => downloadActivityIcs(a, ctx);
  bodyEl.querySelector('#ag-d-share').onclick = () => shareActivity(a, ctx);
  bodyEl.querySelector('#ag-d-report')?.addEventListener('click', () => {
    if (!user) { ctx.requireAuth('explore'); return; }
    openModerationModal(ctx, { targetType: 'activity', targetId: a.id, targetLabel: 'activity', authorId: a.creator_id, authorName: a.host_name, onDone: onUpdated });
  });
  bodyEl.querySelector('#ag-d-edit')?.addEventListener('click', () => { ctx.closeSheet(); ctx.navigate('create', { activityId: a.id }); });
  bodyEl.querySelector('#ag-d-cancel')?.addEventListener('click', () => {
    const cancelEl = ctx.openSheet('Cancel activity?', `
      <p class="hint">This keeps the plan visible as Cancelled in participants’ history and posts your optional message in comments.</p>
      <form id="ag-cancel-form" class="stack-sm">
        <textarea id="ag-cancel-msg" name="message" class="textarea" maxlength="1000" placeholder="Optional note (e.g. sick today, let’s reschedule)…"></textarea>
        <div class="row-between">
          <button type="button" class="btn btn-outline btn-sm" id="ag-cancel-keep">Keep plan</button>
          <button type="submit" class="btn btn-danger btn-sm">Cancel activity</button>
        </div>
      </form>
    `);
    cancelEl.querySelector('#ag-cancel-keep').onclick = () => openActivitySheet(a.id, ctx, { onUpdated });
    cancelEl.querySelector('#ag-cancel-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await api.cancelActivity(a.id, { message: cancelEl.querySelector('#ag-cancel-msg').value.trim() });
        ctx.showToast('Activity cancelled.');
        ctx.closeSheet();
        onUpdated?.();
        ctx.refreshHeader();
      } catch (err) { ctx.showToast(err.message || 'Could not cancel.', true); }
    };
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
            ${own ? `<button type="button" class="ag-foot-btn" data-edit-comment="${escapeHtml(c.id)}">Edit</button><button type="button" class="ag-foot-btn is-report" data-del-comment="${escapeHtml(c.id)}">Delete</button>` : user ? `<button type="button" class="ag-foot-btn is-report" data-report-comment="${escapeHtml(c.id)}">Report</button>` : ''}
          </div>
        </div>`;
      };
      commentsWrap.innerHTML = threads.map(t => renderOne(t.comment, Boolean(t.isReply), t.replyToName || '')).join('');
      const allComments = threads.map(t => t.comment);
      if (user && allComments.length) {
        const latest = allComments[allComments.length - 1]?.created_at;
        if (latest) Promise.resolve(api.markActivityCommentsRead?.(a.id, latest)).catch(() => {});
        if (a.updated_at) Promise.resolve(api.markActivityUpdatesRead?.(a.id, a.updated_at)).catch(() => {});
      }
      commentsWrap.querySelectorAll('[data-edit-comment]').forEach(btn => {
        btn.onclick = () => {
          const c = allComments.find(x => x.id === btn.dataset.editComment);
          if (!c) return;
          const wrap = btn.closest('.ag-comment');
          const bodyP = wrap.querySelector('.ag-comment-body');
          bodyP.innerHTML = `<form class="stack-xs" data-cedit-form><textarea class="textarea" name="body" maxlength="2000" required>${escapeHtml(c.body || '')}</textarea><div class="row-wrap"><button type="submit" class="btn btn-primary btn-xs">Save</button><button type="button" class="btn btn-outline btn-xs" data-cedit-cancel>Cancel</button></div></form>`;
          bodyP.querySelector('[data-cedit-cancel]').onclick = loadComments;
          bodyP.querySelector('[data-cedit-form]').onsubmit = async (e) => {
            e.preventDefault();
            try {
              await api.updateActivityComment(c.id, bodyP.querySelector('textarea').value.trim());
              await loadComments();
            } catch (err) { ctx.showToast(err.message || 'Could not update comment.', true); }
          };
        };
      });
      commentsWrap.querySelectorAll('[data-report-comment]').forEach(btn => {
        btn.onclick = () => {
          const c = allComments.find(x => x.id === btn.dataset.reportComment);
          if (!c) return;
          const cName = c.display_name || c.author?.display_name || c.author_name || 'Member';
          openModerationModal(ctx, { targetType: 'activity_comment', targetId: c.id, targetLabel: 'comment', authorId: c.author_id, authorName: cName, onDone: loadComments });
        };
      });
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
  if (user && typeof api.subscribeActivityComments === 'function') {
    try { unsubComments = api.subscribeActivityComments(a.id, () => loadComments()); } catch {}
  }

  const form = bodyEl.querySelector('#ag-d-comment-form');
  if (form) {
    const input = bodyEl.querySelector('#ag-d-comment-input');
    input.oninput = () => {
      if (input.value) commentDrafts.set(a.id, input.value);
      else commentDrafts.delete(a.id);
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      input.disabled = true;
      try {
        await api.addActivityComment(a.id, text, `ag-${Date.now()}-${Math.random().toString(36).slice(2)}`, replyTo);
        input.value = '';
        commentDrafts.delete(a.id);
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

