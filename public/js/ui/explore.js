import { CATEGORIES, escapeHtml, formatFriendlyDate, localDateISO } from '../constants.js';
import { isPublicListing, isNewActivity, activityStart, formatActivitySchedule, formatCardDateLabel, formatGroupCapacityLabel, getActivityPracticalMeta, getActivityTimeTile, getFlexibleTimeMode, isUnlimitedGroupSize, matchesDateFilter, formatDateFilterLabel, formatStartsSoon } from '../activity-order.js';
import { renderActivityLike, bindActivityLike } from './activity-likes.js';
import { openModerationModal } from './moderation-modal.js';
import { store } from '../store.js';
import { QUICK_VIBE_FILTERS, getActivityCategories, getCardToneMeta, getCategoryFilterTones, getCategoryTone, matchesActivityCategories, matchesActivitySearch, matchesActivityTone, searchCategories } from '../categories.js';
import { mountCategoryPicker, cleanupCategoryPickers } from './category-picker.js';
import { CALENDAR_PLUS_ICON, SHARE_ICON, buildActivityIcs, downloadActivityIcs, renderAvatar, renderOpenInMapsLink, renderActivityOwnerActions, bindActivityOwnerActions, shareActivity } from './activity-actions.js';
import {
  DISTANCE_SLIDER_STOPS,
  distanceStopToIndex,
  formatDistanceKm,
  formatDistanceRadius,
  getAreaFilter,
  hasUserLocation,
  haversineKm,
  inferDefaultCity,
  matchesAreaFilter,
  saveAreaFilter,
  userDistanceKm,
} from '../distance-filter.js';
import { requestLiveGPS } from '../safety.js';

const PLUS_ICON = '<svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
const SEARCH_ICON = '<svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
const CLOSE_ICON = '<svg class="icon-svg icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
const CALENDAR_ICON = '<svg class="icon-svg icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';
const CHEVRON_ICON = '<svg class="icon-svg icon-sm date-filter-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const CHEVRON_LEFT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';
const CHEVRON_RIGHT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
const CHECK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const CHAT_ICON = '<svg class="icon-svg icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
const SLIDERS_ICON = '<svg class="icon-svg icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="11" cy="18" r="2"/></svg>';
const PIN_SMALL_ICON = '<svg class="icon-svg icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';
const HEART_ICON = '<svg class="icon-svg icon-sm saved-filter-heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" /></svg>';

const QUICK_DAY_KEYS = new Set(['ALL', 'TODAY', 'TOMORROW', 'WEEKEND', 'WEEK']);
const DATE_PRESETS = [
  { key: 'ALL', label: 'All activities' },
  { key: 'TODAY', label: 'Today' },
  { key: 'TOMORROW', label: 'Tomorrow' },
  { key: 'WEEKEND', label: 'This weekend' },
  { key: 'WEEK', label: 'This week' },
  { key: 'MONTH', label: 'This month' },
];

let dateFilterAbort = null;

const MAIN_CATEGORY_TONE = {
  Outdoors: 'green',
  'Physical activity': 'teal',
  Indoors: 'plum',
  'Food & Drink': 'amber',
  Social: 'blue',
  Creative: 'gold',
  'Animals / Pets': 'brown',
  Help: 'pink',
  Urgent: 'red',
};

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
const SHUFFLED_SCROLL_VIBES = shuffleArray(QUICK_VIBE_FILTERS.slice(1));

const exploreState = {
  search: '',
  selectedDate: 'ALL', // 'ALL' | 'TODAY' | 'TOMORROW' | 'WEEKEND' | 'WEEK' | 'MONTH' | 'YYYY-MM-DD'
  selectedTones: new Set(),
  categories: new Set(),
  savedOnly: false,
  sortBy: 'soonest', // 'soonest' | 'nearest'
  filtersOpen: false,
};

function formatTimeShort(t) {
  return String(t || '').slice(0, 5);
}

function matchesSearch(a, rawQuery) {
  return matchesActivitySearch(a, rawQuery);
}

export async function renderExplore(container, ctx) {
  cleanupCategoryPickers();
  dateFilterAbort?.abort();
  dateFilterAbort = new AbortController();
  const { signal } = dateFilterAbort;
  const expandedIds = new Set(
    Array.from(container.querySelectorAll('details[data-activity-card][open]')).map(el => el.dataset.activityCard)
  );
  if (ctx.params?.selectedDate) {
    exploreState.selectedDate = ctx.params.selectedDate;
    exploreState.search = '';
    exploreState.selectedTones.clear();
    exploreState.categories.clear();
    exploreState.savedOnly = false;
  }
  if (ctx.params?.filterCategory) {
    exploreState.categories.clear();
    exploreState.selectedTones.clear();
    const mainTone = MAIN_CATEGORY_TONE[ctx.params.filterCategory];
    if (mainTone) exploreState.selectedTones.add(mainTone);
    else exploreState.categories.add(ctx.params.filterCategory);
    exploreState.search = '';
    exploreState.selectedDate = 'ALL';
    exploreState.savedOnly = false;
  }

  const [activities, user, profile] = await Promise.all([
    store.listActivities(),
    store.getSessionUser(),
    store.getProfile().catch(() => null),
  ]);
  let areaFilter = getAreaFilter();

  const allUpcoming = activities
    .filter(a => isPublicListing(a))
    .sort((a, b) => activityStart(a) - activityStart(b));
  let effectiveCity = (profile?.home_city || '').trim() || inferDefaultCity(allUpcoming);
  let lastFetchedAt = Date.now();
  let silentRefreshing = false;

  container.innerHTML = `
    <div class="explore-top-row">
      <div class="explore-title-group">
        <h1 class="section-heading">Activities</h1>
        <button type="button" id="explore-quick-area" class="explore-area-chip" aria-label="Change area or distance">
          ${PIN_SMALL_ICON}<span id="explore-quick-area-label">${escapeHtml(effectiveCity || 'Set area')}</span>
        </button>
      </div>
      <button type="button" id="create-activity" class="btn btn-primary btn-sm explore-create-btn">${PLUS_ICON}<span>Create</span></button>
    </div>
    <div class="explore-quick-bar">
      <div class="explore-day-strip" role="group" aria-label="Quick day filter">
        <button type="button" class="explore-day-chip${exploreState.selectedDate === 'ALL' ? ' is-active' : ''}" data-quick-day="ALL" aria-pressed="${exploreState.selectedDate === 'ALL'}">All</button>
        <button type="button" class="explore-day-chip${exploreState.selectedDate === 'TODAY' ? ' is-active' : ''}" data-quick-day="TODAY" aria-pressed="${exploreState.selectedDate === 'TODAY'}">Today</button>
        <button type="button" class="explore-day-chip${exploreState.selectedDate === 'TOMORROW' ? ' is-active' : ''}" data-quick-day="TOMORROW" aria-pressed="${exploreState.selectedDate === 'TOMORROW'}">Tomorrow</button>
        <button type="button" class="explore-day-chip${exploreState.selectedDate === 'WEEKEND' ? ' is-active' : ''}" data-quick-day="WEEKEND" aria-pressed="${exploreState.selectedDate === 'WEEKEND'}">This weekend</button>
        <button type="button" class="explore-day-chip${exploreState.selectedDate === 'WEEK' ? ' is-active' : ''}" data-quick-day="WEEK" aria-pressed="${exploreState.selectedDate === 'WEEK'}">This week</button>
      </div>
      <button type="button" id="explore-filters-toggle" class="explore-filters-btn${exploreState.filtersOpen ? ' is-open' : ''}" aria-expanded="${exploreState.filtersOpen}" aria-controls="explore-filters-panel">
        ${SLIDERS_ICON}<span>Filters</span><span class="explore-filters-badge hidden" id="explore-filters-badge">0</span>
      </button>
    </div>
    <div id="explore-filters-panel" class="card explore-filters-panel stack-md${exploreState.filtersOpen ? '' : ' hidden'}" role="region" aria-label="Search and extra filters">
      <div class="search-bar-wrap">
        <label for="explore-search-input" class="sr-only">Search activities</label>
        ${SEARCH_ICON}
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
        >${CLOSE_ICON}</button>
      </div>
      <div class="field stack-sm">
        <span class="label">Vibe</span>
        <div class="quick-vibe-bar" id="explore-vibe-strip" role="group" aria-label="Quick category filters">
          ${(() => {
            const allVibe = QUICK_VIBE_FILTERS[0];
            const scrollVibes = SHUFFLED_SCROLL_VIBES;
            const allActive = exploreState.selectedTones.size === 0;
            return `<button type="button" class="vibe-chip vibe-tone-all vibe-pinned-all ${allActive ? 'is-active' : ''}" data-vibe-tone="${allVibe.key}" aria-pressed="${allActive}"><span>${escapeHtml(allVibe.label)}</span></button>
              <div class="quick-vibe-scroll-wrap" id="explore-vibe-scroll-wrap">
                <button type="button" class="vibe-nav-btn vibe-nav-left" id="explore-vibe-left" aria-label="Scroll categories left">${CHEVRON_LEFT_ICON}</button>
                <div class="quick-vibe-strip" id="explore-vibe-scroll">
                  ${[0, 1, 2].map((copyIdx) => scrollVibes.map((v) => {
                    const active = exploreState.selectedTones.has(v.key);
                    const tabAttr = copyIdx === 1 ? '' : ' tabindex="-1"';
                    return `<button type="button" class="vibe-chip vibe-tone-${v.tone} ${active ? 'is-active' : ''}" data-vibe-tone="${v.key}" aria-pressed="${active}"${tabAttr}><span class="vibe-dot" aria-hidden="true"></span><span>${escapeHtml(v.label)}</span></button>`;
                  }).join('')).join('')}
                </div>
                <button type="button" class="vibe-nav-btn vibe-nav-right" id="explore-vibe-right" aria-label="Scroll categories right">${CHEVRON_RIGHT_ICON}</button>
              </div>`;
          })()}
        </div>
      </div>
      <div class="explore-filter-row">
        <div id="explore-category-picker"></div>
        <button type="button" id="explore-saved-toggle" class="saved-filter-btn ${exploreState.savedOnly ? 'is-active' : ''}" aria-pressed="${exploreState.savedOnly}">
          ${HEART_ICON}<span>Saved</span><span class="saved-filter-count hidden" id="explore-saved-count">0</span>
        </button>
      </div>
      <div class="field stack-sm">
        <span class="label">More dates</span>
        <div class="row-wrap">
          <button type="button" class="chip chip-sm${exploreState.selectedDate === 'WEEK' ? ' is-active' : ''}" data-quick-day="WEEK" aria-pressed="${exploreState.selectedDate === 'WEEK'}">This week</button>
          <button type="button" class="chip chip-sm${exploreState.selectedDate === 'MONTH' ? ' is-active' : ''}" data-quick-day="MONTH" aria-pressed="${exploreState.selectedDate === 'MONTH'}">This month</button>
        </div>
        <input id="explore-specific-date" class="input" type="date" min="${localDateISO(0)}" aria-label="Specific date" />
      </div>
      <div class="distance-bar" id="explore-distance-bar">
        <div class="distance-bar-header">
          <label class="distance-bar-label" for="explore-distance-slider">
            <span>Distance</span>
            <strong id="explore-distance-value">${escapeHtml(formatDistanceRadius(areaFilter.radiusKm))}</strong>
            <span class="distance-live-count" id="explore-distance-count"></span>
          </label>
          <div class="distance-bar-actions">
            <button type="button" class="distance-gps-btn${areaFilter.source === 'gps' ? ' is-active' : ''}" id="explore-use-location">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>
              <span id="explore-gps-label">${areaFilter.source === 'gps' ? 'My location' : 'Use my location'}</span>
            </button>
            <button type="button" class="distance-pin-btn" id="explore-area-pin">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
              <span id="explore-area-pin-label">${escapeHtml(hasUserLocation(areaFilter) && areaFilter.source !== 'gps' ? 'Chosen pin' : 'Map pin')}</span>
            </button>
          </div>
        </div>
        <input
          id="explore-distance-slider"
          class="distance-slider"
          type="range"
          min="0"
          max="${DISTANCE_SLIDER_STOPS.length - 1}"
          step="1"
          value="${distanceStopToIndex(areaFilter.radiusKm)}"
          aria-valuetext="${escapeHtml(formatDistanceRadius(areaFilter.radiusKm))}"
        />
        <div class="distance-bar-footer" id="explore-distance-footer">
          <span class="hint compact-copy${hasUserLocation(areaFilter) ? ' hidden' : ''}" id="explore-location-hint">Turn on location to see exact distances from you.</span>
          <div class="distance-sort-row${hasUserLocation(areaFilter) ? '' : ' hidden'}" id="explore-location-controls">
            <div class="distance-sort-group" role="group" aria-label="Sort activities">
              <button type="button" class="distance-sort-btn${exploreState.sortBy === 'soonest' ? ' is-active' : ''}" data-explore-sort="soonest" aria-pressed="${exploreState.sortBy === 'soonest'}">Soonest</button>
              <button type="button" class="distance-sort-btn${exploreState.sortBy === 'nearest' ? ' is-active' : ''}" data-explore-sort="nearest" aria-pressed="${exploreState.sortBy === 'nearest'}">Nearest</button>
            </div>
            <button type="button" class="btn-link distance-clear-link" id="explore-clear-location">Turn off</button>
          </div>
        </div>
        <p id="explore-location-error" class="hint comments-error compact-copy hidden" role="alert"></p>
      </div>
      <div class="explore-filters-footer">
        <button type="button" id="explore-filters-reset" class="btn btn-outline btn-sm">Reset</button>
        <button type="button" id="explore-filters-done" class="btn btn-primary btn-sm">Show activities</button>
      </div>
    </div>
    <div id="explore-active-chips" class="category-selection explore-active-chips hidden" aria-label="Active category filters"></div>
    <div id="explore-active-filters" class="active-filters-bar hidden" aria-live="polite"></div>
    <div id="explore-results" class="stack-md"></div>
  `;

  container.querySelector('#create-activity').onclick = () => {
    if (!user && !store.isDemoMode()) {
      ctx.requireAuth('post');
      return;
    }
    ctx.navigate('post');
  };
  const quickAreaBtn = container.querySelector('#explore-quick-area');
  const quickAreaLabel = container.querySelector('#explore-quick-area-label');
  const filtersToggle = container.querySelector('#explore-filters-toggle');
  const filtersPanel = container.querySelector('#explore-filters-panel');
  const filtersBadge = container.querySelector('#explore-filters-badge');
  const filtersDoneBtn = container.querySelector('#explore-filters-done');
  const filtersResetBtn = container.querySelector('#explore-filters-reset');
  const distanceSlider = container.querySelector('#explore-distance-slider');
  const distanceValue = container.querySelector('#explore-distance-value');
  const distanceCount = container.querySelector('#explore-distance-count');
  const useLocationBtn = container.querySelector('#explore-use-location');
  const gpsLabel = container.querySelector('#explore-gps-label');
  const areaPinBtn = container.querySelector('#explore-area-pin');
  const areaPinLabel = container.querySelector('#explore-area-pin-label');
  const locationHint = container.querySelector('#explore-location-hint');
  const locationControls = container.querySelector('#explore-location-controls');
  const clearLocationBtn = container.querySelector('#explore-clear-location');
  const locationError = container.querySelector('#explore-location-error');
  let initVibeWheelPosition = () => {};

  function syncSliderVisual() {
    const maxIndex = DISTANCE_SLIDER_STOPS.length - 1;
    const pct = (Number(distanceSlider.value) / maxIndex) * 100;
    const label = formatDistanceRadius(areaFilter.radiusKm);
    const hasLoc = hasUserLocation(areaFilter);
    const isGps = hasLoc && areaFilter.source === 'gps';
    distanceSlider.style.setProperty('--slider-pct', `${pct}%`);
    distanceSlider.setAttribute('aria-valuetext', label);
    distanceValue.textContent = label;
    useLocationBtn?.classList.toggle('is-active', isGps);
    if (gpsLabel) gpsLabel.textContent = isGps ? 'My location' : 'Use my location';
    areaPinLabel.textContent = hasLoc && !isGps ? 'Chosen pin' : 'Map pin';
    if (quickAreaLabel) {
      const baseArea = hasLoc ? (isGps ? 'My location' : 'Chosen pin') : (effectiveCity || 'Set area');
      const shortRadius = areaFilter.radiusKm
        ? (areaFilter.radiusKm < 1 ? `${Math.round(areaFilter.radiusKm * 1000)} m` : `${areaFilter.radiusKm} km`)
        : '';
      quickAreaLabel.textContent = shortRadius ? `${baseArea} · ${shortRadius}` : baseArea;
    }
    locationHint?.classList.toggle('hidden', hasLoc);
    locationControls?.classList.toggle('hidden', !hasLoc);
    container.querySelectorAll('[data-explore-sort]').forEach(btn => {
      const active = btn.dataset.exploreSort === exploreState.sortBy;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }
  syncSliderVisual();

  distanceSlider.addEventListener('input', () => {
    const nextRadius = DISTANCE_SLIDER_STOPS[Number(distanceSlider.value)] ?? null;
    areaFilter = saveAreaFilter({ ...areaFilter, radiusKm: nextRadius });
    syncSliderVisual();
    updateResults();
  });

  useLocationBtn?.addEventListener('click', async () => {
    if (useLocationBtn.disabled) return;
    useLocationBtn.disabled = true;
    if (gpsLabel) gpsLabel.textContent = 'Locating…';
    locationError?.classList.add('hidden');
    try {
      const gps = await requestLiveGPS();
      if (!useLocationBtn.isConnected || signal.aborted) return;
      areaFilter = saveAreaFilter({ ...areaFilter, lat: gps.lat, lng: gps.lng, source: 'gps' });
      syncSliderVisual();
      updateResults();
      ctx.showToast('Location updated — showing distances from you.');
    } catch (err) {
      if (!useLocationBtn.isConnected || signal.aborted) return;
      if (locationError) {
        locationError.textContent = [err?.title || err?.message || 'Could not get your location.', err?.recovery].filter(Boolean).join('. ');
        locationError.classList.remove('hidden');
      }
    } finally {
      if (useLocationBtn.isConnected) {
        useLocationBtn.disabled = false;
        syncSliderVisual();
      }
    }
  }, { signal });

  container.querySelectorAll('[data-explore-sort]').forEach(btn => {
    btn.addEventListener('click', () => {
      exploreState.sortBy = btn.dataset.exploreSort === 'nearest' ? 'nearest' : 'soonest';
      syncSliderVisual();
      updateResults();
    }, { signal });
  });

  clearLocationBtn?.addEventListener('click', () => {
    areaFilter = saveAreaFilter({ ...areaFilter, lat: null, lng: null });
    exploreState.sortBy = 'soonest';
    locationError?.classList.add('hidden');
    syncSliderVisual();
    updateResults();
    ctx.showToast('Location turned off.');
  }, { signal });

  areaPinBtn.addEventListener('click', async () => {
    if (areaPinBtn.disabled) return;
    areaPinBtn.disabled = true;
    locationError?.classList.add('hidden');
    try {
      const { chooseMeetingPoint } = await import('./meeting-map.js');
      if (!areaPinBtn.isConnected) return;
      const initialPin = hasUserLocation(areaFilter)
        ? { lat: areaFilter.lat, lng: areaFilter.lng }
        : null;
      const pin = await chooseMeetingPoint({ initialPin, ctx, isCurrent: () => areaPinBtn.isConnected });
      if (pin && areaPinBtn.isConnected) {
        areaFilter = saveAreaFilter({ radiusKm: areaFilter.radiusKm, lat: pin.lat, lng: pin.lng });
        distanceSlider.value = String(distanceStopToIndex(areaFilter.radiusKm));
        syncSliderVisual();
        updateResults();
        ctx.showToast('Area pin updated.');
      }
    } catch (err) {
      if (areaPinBtn.isConnected) ctx.showToast(err?.message || 'Could not open the map. Please try again.', true);
    } finally {
      if (areaPinBtn.isConnected) areaPinBtn.disabled = false;
    }
  });

  if (areaFilter.source === 'gps' && hasUserLocation(areaFilter) && navigator.permissions?.query) {
    navigator.permissions.query({ name: 'geolocation' }).then(async (status) => {
      if (status?.state !== 'granted' || signal.aborted || !container.isConnected) return;
      try {
        const gps = await requestLiveGPS();
        if (signal.aborted || !container.isConnected || areaFilter.source !== 'gps') return;
        const movedKm = haversineKm(Number(areaFilter.lat), Number(areaFilter.lng), gps.lat, gps.lng);
        if (movedKm > 0.05) {
          areaFilter = saveAreaFilter({ ...areaFilter, lat: gps.lat, lng: gps.lng, source: 'gps' });
          syncSliderVisual();
          updateResults();
        }
      } catch {
        // Silently keep cached GPS position if a background refresh fails.
      }
    }).catch(() => {});
  }

  const searchInput = container.querySelector('#explore-search-input');
  const clearBtn = container.querySelector('#explore-search-clear');
  const vibeStrip = container.querySelector('#explore-vibe-strip');
  const vibeScrollWrap = container.querySelector('#explore-vibe-scroll-wrap');
  const vibeScroll = container.querySelector('#explore-vibe-scroll');
  let suppressVibeClick = false;
  const syncVibeChips = () => {
    vibeStrip?.querySelectorAll('[data-vibe-tone]').forEach((chip) => {
      const key = chip.dataset.vibeTone;
      const active = key ? exploreState.selectedTones.has(key) : exploreState.selectedTones.size === 0;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    });
  };
  if (vibeScroll && vibeScrollWrap) {
    const vibeLeftBtn = container.querySelector('#explore-vibe-left');
    const vibeRightBtn = container.querySelector('#explore-vibe-right');
    const litTimers = new WeakMap();
    const pulseBtn = (btn) => {
      if (!btn) return;
      btn.classList.add('is-lit');
      clearTimeout(litTimers.get(btn));
      litTimers.set(btn, setTimeout(() => { btn.classList.remove('is-lit'); }, 260));
    };
    const getSetWidth = () => vibeScroll.scrollWidth / 3;
    let lastScrollLeft = 0;
    let momentumRaf = null;
    let velocity = 0;
    let startScroll = 0;
    let dragging = false;
    let startX = 0;
    let lastX = 0;
    let lastTime = 0;
    let dragVelocity = 0;
    let moved = false;

    const stopMomentum = () => {
      if (momentumRaf !== null) {
        cancelAnimationFrame(momentumRaf);
        momentumRaf = null;
      }
      velocity = 0;
    };
    const wrapLoop = () => {
      const w = getSetWidth();
      if (!w) return;
      if (vibeScroll.scrollLeft < w * 0.5) {
        vibeScroll.scrollLeft += w;
        lastScrollLeft += w;
        if (dragging) startScroll += w;
      } else if (vibeScroll.scrollLeft >= w * 1.5) {
        vibeScroll.scrollLeft -= w;
        lastScrollLeft -= w;
        if (dragging) startScroll -= w;
      }
    };
    const syncScrollFades = (fromScroll = false) => {
      const overflows = vibeScroll.scrollWidth > vibeScroll.clientWidth + 4;
      vibeScrollWrap.classList.toggle('can-scroll-left', overflows);
      vibeScrollWrap.classList.toggle('can-scroll-right', overflows);
      if (vibeLeftBtn) vibeLeftBtn.disabled = !overflows;
      if (vibeRightBtn) vibeRightBtn.disabled = !overflows;
      if (fromScroll) {
        wrapLoop();
        if (vibeScroll.scrollLeft < lastScrollLeft - 2) pulseBtn(vibeLeftBtn);
        else if (vibeScroll.scrollLeft > lastScrollLeft + 2) pulseBtn(vibeRightBtn);
      }
      lastScrollLeft = vibeScroll.scrollLeft;
    };
    const startMomentum = (initialVelocity) => {
      stopMomentum();
      velocity = Math.max(-3.2, Math.min(3.2, initialVelocity));
      let prevTime = performance.now();
      const step = (now) => {
        if (signal.aborted || !vibeScroll.isConnected) {
          momentumRaf = null;
          return;
        }
        const dt = Math.min(32, Math.max(1, now - prevTime));
        prevTime = now;
        vibeScroll.scrollLeft += velocity * dt;
        wrapLoop();
        velocity *= Math.pow(0.94, dt / 16.67);
        if (Math.abs(velocity) < 0.025) {
          momentumRaf = null;
          velocity = 0;
          return;
        }
        momentumRaf = requestAnimationFrame(step);
      };
      momentumRaf = requestAnimationFrame(step);
    };
    initVibeWheelPosition = () => {
      const w = getSetWidth();
      if (w) {
        vibeScroll.scrollLeft = w;
        lastScrollLeft = w;
      }
      syncScrollFades(false);
    };
    requestAnimationFrame(initVibeWheelPosition);
    syncScrollFades(false);
    vibeScroll.addEventListener('scroll', () => syncScrollFades(true), { passive: true });
    vibeScroll.addEventListener('touchstart', stopMomentum, { passive: true });
    window.addEventListener('resize', () => syncScrollFades(false), { signal, passive: true });
    signal.addEventListener('abort', stopMomentum);
    vibeLeftBtn?.addEventListener('click', () => {
      pulseBtn(vibeLeftBtn);
      startMomentum(Math.min(-1.05, velocity - 0.65));
    });
    vibeRightBtn?.addEventListener('click', () => {
      pulseBtn(vibeRightBtn);
      startMomentum(Math.max(1.05, velocity + 0.65));
    });
    vibeScroll.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      stopMomentum();
      dragging = true;
      moved = false;
      startX = e.clientX;
      lastX = e.clientX;
      lastTime = performance.now();
      dragVelocity = 0;
      startScroll = vibeScroll.scrollLeft;
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const now = performance.now();
      const dt = Math.max(1, now - lastTime);
      const stepVel = (lastX - e.clientX) / dt;
      dragVelocity = dragVelocity * 0.4 + stepVel * 0.6;
      lastX = e.clientX;
      lastTime = now;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > 6) {
        moved = true;
        vibeScroll.classList.add('is-dragging');
      }
      if (moved) {
        vibeScroll.scrollLeft = startScroll - dx;
        wrapLoop();
      }
    }, { signal });
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      vibeScroll.classList.remove('is-dragging');
      if (moved) {
        suppressVibeClick = true;
        setTimeout(() => { suppressVibeClick = false; }, 0);
        if (Math.abs(dragVelocity) > 0.08) startMomentum(dragVelocity);
      }
    };
    window.addEventListener('pointerup', endDrag, { signal });
    window.addEventListener('pointercancel', endDrag, { signal });
    vibeScroll.addEventListener('wheel', (e) => {
      if (vibeScroll.scrollWidth > vibeScroll.clientWidth) {
        stopMomentum();
        const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        e.preventDefault();
        vibeScroll.scrollLeft += delta;
        wrapLoop();
      }
    }, { passive: false });
  }
  vibeStrip?.querySelectorAll('[data-vibe-tone]').forEach((chip) => {
    chip.addEventListener('click', (e) => {
      if (suppressVibeClick) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const tone = chip.dataset.vibeTone;
      if (!tone) {
        exploreState.selectedTones.clear();
      } else if (exploreState.selectedTones.has(tone)) {
        exploreState.selectedTones.delete(tone);
      } else {
        exploreState.selectedTones.add(tone);
      }
      syncVibeChips();
      updateResults();
      if (vibeScroll?.contains(chip)) {
        chip.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    });
  });
  const specificDateInput = container.querySelector('#explore-specific-date');
  const activeChipsBar = container.querySelector('#explore-active-chips');
  const activeFiltersBar = container.querySelector('#explore-active-filters');
  const savedToggle = container.querySelector('#explore-saved-toggle');
  const savedCountEl = container.querySelector('#explore-saved-count');
  const resultsEl = container.querySelector('#explore-results');
  const categoryPicker = mountCategoryPicker(container.querySelector('#explore-category-picker'), {
    id: 'explore-categories', selected: exploreState.categories,
    label: 'Categories', clearable: true, showSelection: false, onChange: updateResults,
  });
  savedToggle?.addEventListener('click', () => {
    exploreState.savedOnly = !exploreState.savedOnly;
    updateResults();
  }, { signal });

  function setFiltersOpen(open) {
    exploreState.filtersOpen = Boolean(open);
    filtersPanel?.classList.toggle('hidden', !exploreState.filtersOpen);
    filtersToggle?.classList.toggle('is-open', exploreState.filtersOpen);
    filtersToggle?.setAttribute('aria-expanded', String(exploreState.filtersOpen));
    if (exploreState.filtersOpen) {
      requestAnimationFrame(() => initVibeWheelPosition());
    }
  }

  filtersToggle?.addEventListener('click', () => {
    setFiltersOpen(!exploreState.filtersOpen);
  }, { signal });

  quickAreaBtn?.addEventListener('click', () => {
    setFiltersOpen(true);
    requestAnimationFrame(() => {
      container.querySelector('#explore-distance-bar')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }, { signal });

  filtersDoneBtn?.addEventListener('click', () => setFiltersOpen(false), { signal });
  filtersResetBtn?.addEventListener('click', () => resetAllFilters(), { signal });

  container.querySelectorAll('[data-quick-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      exploreState.selectedDate = btn.dataset.quickDay;
      updateResults();
    }, { signal });
  });

  specificDateInput?.addEventListener('change', () => {
    exploreState.selectedDate = specificDateInput.value || 'ALL';
    updateResults();
  }, { signal });

  document.addEventListener('keydown', (event) => {
    if (!filtersPanel?.isConnected) { dateFilterAbort?.abort(); return; }
    if (event.key === 'Escape' && exploreState.filtersOpen) {
      const openPicker = filtersPanel.querySelector('[aria-expanded="true"]');
      if (openPicker) return;
      event.preventDefault();
      setFiltersOpen(false);
      filtersToggle?.focus({ preventScroll: true });
    }
  }, { signal });

  function resetAllFilters() {
    exploreState.search = '';
    searchInput.value = '';
    exploreState.selectedTones.clear();
    syncVibeChips();
    exploreState.categories.clear();
    categoryPicker.refresh();
    exploreState.selectedDate = 'ALL';
    exploreState.savedOnly = false;
    exploreState.sortBy = 'soonest';
    areaFilter = saveAreaFilter({ ...areaFilter, radiusKm: null });
    distanceSlider.value = String(distanceStopToIndex(null));
    syncSliderVisual();
    updateResults();
  }

  function updateResults() {
    if (resultsEl.children.length > 0) {
      for (const el of resultsEl.querySelectorAll('details[data-activity-card]')) {
        if (el.open) expandedIds.add(el.dataset.activityCard);
        else expandedIds.delete(el.dataset.activityCard);
      }
    }
    clearBtn.classList.toggle('hidden', !exploreState.search);

    const today = localDateISO(0);
    const savedCount = allUpcoming.filter(a => Boolean(a.liked_by_me)).length;
    if (savedToggle) {
      savedToggle.classList.toggle('is-active', exploreState.savedOnly);
      savedToggle.setAttribute('aria-pressed', String(exploreState.savedOnly));
    }
    if (savedCountEl) {
      savedCountEl.textContent = String(savedCount);
      savedCountEl.classList.toggle('hidden', savedCount === 0);
    }
    const upcoming = allUpcoming.filter(a => matchesAreaFilter(a, areaFilter, effectiveCity));
    const toneMatched = a => exploreState.selectedTones.size === 0 || [...exploreState.selectedTones].some(tone => matchesActivityTone(a, tone));
    const searchMatched = upcoming.filter(a =>
      (!exploreState.savedOnly || Boolean(a.liked_by_me)) &&
      matchesSearch(a, exploreState.search) &&
      matchesActivityCategories(a, exploreState.categories) &&
      toneMatched(a)
    );
    const visible = searchMatched.filter(a => matchesDateFilter(a.activity_date, exploreState.selectedDate, today));
    const isSpecificDate = !DATE_PRESETS.some(p => p.key === exploreState.selectedDate);
    const hasExtraDate = !QUICK_DAY_KEYS.has(exploreState.selectedDate);
    const activeLabel = formatDateFilterLabel(exploreState.selectedDate, formatFriendlyDate);
    const extraFilterCount = (exploreState.search.trim() ? 1 : 0)
      + exploreState.selectedTones.size
      + exploreState.categories.size
      + (exploreState.savedOnly ? 1 : 0)
      + (areaFilter.radiusKm != null ? 1 : 0)
      + (hasUserLocation(areaFilter) && exploreState.sortBy === 'nearest' ? 1 : 0)
      + (hasExtraDate ? 1 : 0);

    container.querySelectorAll('[data-quick-day]').forEach(btn => {
      const active = btn.dataset.quickDay === exploreState.selectedDate;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    if (filtersBadge) {
      filtersBadge.textContent = String(extraFilterCount);
      filtersBadge.classList.toggle('hidden', extraFilterCount === 0);
    }
    filtersToggle?.classList.toggle('has-filters', extraFilterCount > 0);
    if (filtersDoneBtn) {
      filtersDoneBtn.textContent = `Show ${visible.length} ${visible.length === 1 ? 'activity' : 'activities'}`;
    }
    if (specificDateInput) {
      specificDateInput.value = isSpecificDate ? exploreState.selectedDate : '';
    }

    if (activeChipsBar) {
      const toneChips = [...exploreState.selectedTones].map(tone => {
        const vibe = QUICK_VIBE_FILTERS.find(v => v.key === tone);
        if (!vibe) return '';
        return `<button type="button" class="pill category-selected-pill tone-${vibe.tone}" data-remove-tone="${escapeHtml(tone)}" aria-label="Remove ${escapeHtml(vibe.label)}">${escapeHtml(vibe.label)}${CLOSE_ICON}</button>`;
      }).join('');
      const catChips = [...exploreState.categories].map(cat =>
        `<button type="button" class="pill category-selected-pill tone-${getCategoryTone(cat)}" data-remove-cat="${escapeHtml(cat)}" aria-label="Remove ${escapeHtml(cat)}">${escapeHtml(cat)}${CLOSE_ICON}</button>`
      ).join('');
      const savedChip = exploreState.savedOnly
        ? `<button type="button" class="pill category-selected-pill tone-pink" data-remove-saved aria-label="Remove Saved filter">Saved${CLOSE_ICON}</button>`
        : '';
      const dateChip = hasExtraDate
        ? `<button type="button" class="pill category-selected-pill tone-green" data-remove-date aria-label="Remove ${escapeHtml(activeLabel)} filter">${escapeHtml(activeLabel)}${CLOSE_ICON}</button>`
        : '';
      const hasChips = Boolean(toneChips || catChips || savedChip || dateChip);
      activeChipsBar.classList.toggle('hidden', !hasChips);
      activeChipsBar.innerHTML = hasChips ? `${savedChip}${dateChip}${toneChips}${catChips}` : '';
      activeChipsBar.querySelector('[data-remove-saved]')?.addEventListener('click', () => {
        exploreState.savedOnly = false;
        updateResults();
      });
      activeChipsBar.querySelector('[data-remove-date]')?.addEventListener('click', () => {
        exploreState.selectedDate = 'ALL';
        updateResults();
      });
      activeChipsBar.querySelectorAll('[data-remove-tone]').forEach(btn => {
        btn.addEventListener('click', () => {
          exploreState.selectedTones.delete(btn.dataset.removeTone);
          syncVibeChips();
          updateResults();
        });
      });
      activeChipsBar.querySelectorAll('[data-remove-cat]').forEach(btn => {
        btn.addEventListener('click', () => {
          exploreState.categories.delete(btn.dataset.removeCat);
          categoryPicker.refresh();
          updateResults();
        });
      });
    }

    if (distanceCount) {
      distanceCount.textContent = areaFilter.radiusKm ? `· ${visible.length} shown` : '';
    }
    const hasAnyFilter = Boolean(
      exploreState.search.trim() ||
      exploreState.selectedTones.size > 0 ||
      exploreState.categories.size > 0 ||
      exploreState.selectedDate !== 'ALL' ||
      exploreState.savedOnly ||
      (hasUserLocation(areaFilter) && exploreState.sortBy === 'nearest') ||
      areaFilter.radiusKm != null
    );
    activeFiltersBar.classList.toggle('hidden', !hasAnyFilter);
    if (hasAnyFilter) {
      activeFiltersBar.innerHTML = `
        <span class="active-filters-count">Showing ${visible.length} of ${allUpcoming.length}</span>
        <button type="button" class="active-filters-reset" id="explore-reset-all-filters">Clear filters</button>
      `;
      activeFiltersBar.querySelector('#explore-reset-all-filters').onclick = resetAllFilters;
    } else {
      activeFiltersBar.innerHTML = '';
    }

    const sortingNearest = hasUserLocation(areaFilter) && exploreState.sortBy === 'nearest';
    const sortedVisible = sortingNearest
      ? [...visible].sort((a, b) => {
          const da = userDistanceKm(a, areaFilter) ?? Infinity;
          const db = userDistanceKm(b, areaFilter) ?? Infinity;
          return da - db || activityStart(a) - activityStart(b);
        })
      : visible;
    const similarInfo = visible.length === 0 && !exploreState.savedOnly
      ? findSimilarActivities(allUpcoming, areaFilter, effectiveCity)
      : null;
    resultsEl.innerHTML = `
      <div class="stack-sm">
        ${
          visible.length === 0
            ? renderSmartEmptyState(searchMatched.length, Boolean(areaFilter.radiusKm && allUpcoming.length > upcoming.length), similarInfo, user?.id, expandedIds, areaFilter, effectiveCity)
            : sortingNearest
              ? sortedVisible.map(a => renderBookingCard(a, user?.id, expandedIds.has(a.id), areaFilter, effectiveCity, { showDate: true })).join('')
              : renderGroupedByDate(sortedVisible, user?.id, expandedIds, areaFilter, effectiveCity)
        }
      </div>
    `;

    resultsEl.querySelectorAll('[data-open-activity]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = allUpcoming.find((x) => x.id === btn.dataset.openActivity);
        if (act) ctx.navigate('comments', { activityId: act.id, from: 'explore' });
      });
    });

    resultsEl.querySelectorAll('[data-filter-category]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = btn.dataset.filterCategory;
        if (!cat) return;
        const mainTone = MAIN_CATEGORY_TONE[cat];
        if (mainTone) {
          const removed = exploreState.selectedTones.has(mainTone);
          if (removed) exploreState.selectedTones.delete(mainTone);
          else exploreState.selectedTones.add(mainTone);
          syncVibeChips();
          updateResults();
          ctx.showToast(removed ? `Removed ${cat} filter.` : `Added ${cat} filter.`);
        } else {
          const removed = exploreState.categories.has(cat);
          if (removed) exploreState.categories.delete(cat);
          else exploreState.categories.add(cat);
          categoryPicker.refresh();
          updateResults();
          ctx.showToast(removed ? `Removed ${cat} filter.` : `Added ${cat} filter.`);
        }
      });
    });

    resultsEl.querySelectorAll('[data-join-activity]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!user) {
          ctx.requireAuth('comments', { activityId: btn.dataset.joinActivity, from: 'explore' });
          return;
        }
        const id = btn.dataset.joinActivity;
        const joinedActivity = allUpcoming.find((x) => x.id === id);
        btn.disabled = true;
        try {
          const scrollY = window.scrollY;
          await store.joinActivity(id);
          Promise.resolve(ctx.onJoined?.()).catch(() => {});
          await renderExplore(container, ctx);
          window.scrollTo(0, scrollY);
          const canCal = Boolean(joinedActivity && buildActivityIcs(joinedActivity));
          const toneMeta = joinedActivity ? getCardToneMeta(joinedActivity) : { primaryTone: 'green', stripeTones: ['green'], stripeStyle: '--stripe-1:var(--accent-green)' };
          const whenLine = joinedActivity ? formatActivitySchedule(joinedActivity, formatFriendlyDate) : '';
          const whereLine = joinedActivity ? [joinedActivity.meeting_spot, joinedActivity.city].filter(Boolean).join(' · ') : '';
          ctx.showModal(`<div class="joined-modal" id="joined-prompt-dialog">
            <div class="joined-modal-badge booking-time tone-${toneMeta.primaryTone}" aria-hidden="true">${CHECK_ICON}</div>
            <h3 class="joined-modal-title">You’re in!</h3>
            ${joinedActivity ? `<div class="joined-modal-ticket card-tone-${toneMeta.primaryTone}" data-stripe-count="${toneMeta.stripeTones.length}" style="${toneMeta.stripeStyle}">
              <div class="joined-modal-ticket-title">${escapeHtml(joinedActivity.title)}</div>
              <div class="joined-modal-ticket-meta">${escapeHtml(whenLine)}${whereLine ? ` · ${escapeHtml(whereLine)}` : ''}</div>
            </div>` : ''}
            <p class="joined-modal-copy">Say hi in comments so the group knows you’re coming — or post there anytime if you’re running late.</p>
            <div class="joined-modal-actions">
              <button type="button" class="btn btn-primary btn-full inline-icon-btn" id="joined-prompt-comment">${CHAT_ICON}<span>Say hi in comments</span></button>
              <div class="joined-modal-secondary">
                ${canCal ? `<button type="button" class="btn btn-outline inline-icon-btn joined-modal-cal" id="joined-prompt-calendar">${CALENDAR_PLUS_ICON}<span>Add to calendar</span></button>` : ''}
                <button type="button" class="btn btn-ghost joined-modal-skip" id="joined-prompt-skip">Skip</button>
              </div>
            </div>
          </div>`);
          const dialog = document.getElementById('joined-prompt-dialog');
          dialog?.querySelector('#joined-prompt-comment')?.addEventListener('click', () => {
            ctx.closeModal();
            ctx.navigate('comments', { activityId: id, from: 'explore', focusComments: true });
          });
          dialog?.querySelector('#joined-prompt-calendar')?.addEventListener('click', () => {
            if (joinedActivity) downloadActivityIcs(joinedActivity, ctx);
          });
          dialog?.querySelector('#joined-prompt-skip')?.addEventListener('click', () => ctx.closeModal());
        } catch (err) {
          ctx.showToast(err.message || 'Could not join activity.', true);
          btn.disabled = false;
        }
      });
    });

    resultsEl.querySelectorAll('[data-leave-activity]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.leaveActivity;
        btn.disabled = true;
        try {
          const scrollY = window.scrollY;
          await store.leaveActivity(id);
          ctx.showToast('Left activity.');
          await renderExplore(container, ctx);
          window.scrollTo(0, scrollY);
        } catch (err) {
          ctx.showToast(err.message || 'Could not leave activity.', true);
          btn.disabled = false;
        }
      });
    });

    bindActivityOwnerActions(resultsEl, allUpcoming, user, ctx, { onDeleted: id => {
      const index = allUpcoming.findIndex(activity => activity.id === id);
      if (index >= 0) allUpcoming.splice(index, 1);
      updateResults();
    } });

    resultsEl.querySelectorAll('[data-like-activity]').forEach(button => {
      const activity = allUpcoming.find(item => item.id === button.dataset.likeActivity);
      if (activity) bindActivityLike(button, activity, user, ctx, { onChange: () => updateResults() });
    });

    resultsEl.querySelectorAll('[data-share-activity]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = allUpcoming.find((x) => x.id === btn.dataset.shareActivity);
        if (act) shareActivity(act, ctx);
      });
    });

    resultsEl.querySelectorAll('[data-report-activity]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = allUpcoming.find((x) => x.id === btn.dataset.reportActivity);
        if (!act) return;
        if (!user && !store.isDemoMode()) {
          ctx.requireAuth('comments', { activityId: act.id, from: 'explore' });
          return;
        }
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

    const postPrefillBtn = resultsEl.querySelector('#btn-post-prefill');
    if (postPrefillBtn) {
      postPrefillBtn.addEventListener('click', () => {
        const q = exploreState.search.trim();
        const exactCat = q ? CATEGORIES.find(c => c.toLowerCase() === q.toLowerCase()) : null;
        const prefillCategories = exploreState.categories.size > 0
          ? [...exploreState.categories]
          : exploreState.selectedTones.size > 0
            ? [...exploreState.selectedTones]
                .map(tone => Object.entries(MAIN_CATEGORY_TONE).find(([, t]) => t === tone)?.[0])
                .filter(Boolean)
            : exactCat
              ? [exactCat]
              : [];
        const params = {
          ...(q && !exactCat ? { prefillTitle: q } : {}),
          ...(prefillCategories.length ? { prefillCategories } : {}),
        };
        if (!user && !store.isDemoMode()) {
          ctx.requireAuth('post', params);
          return;
        }
        ctx.navigate('post', params);
      });
    }

    const clearSavedBtn = resultsEl.querySelector('#btn-clear-saved-filter');
    if (clearSavedBtn) {
      clearSavedBtn.addEventListener('click', () => {
        exploreState.savedOnly = false;
        updateResults();
      });
    }

    resultsEl.querySelectorAll('[data-quick-start-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const params = { prefillCategory: btn.dataset.quickStartCat };
        if (!user && !store.isDemoMode()) {
          ctx.requireAuth('post', params);
          return;
        }
        ctx.navigate('post', params);
      });
    });

    const showAllBtn = resultsEl.querySelector('#btn-show-all-days');
    if (showAllBtn) {
      showAllBtn.addEventListener('click', () => {
        exploreState.selectedDate = 'ALL';
        updateResults();
      });
    }
    const clearFilters = resultsEl.querySelector('#btn-clear-category-filters');
    if (clearFilters) clearFilters.onclick = () => categoryPicker.clear();
    const clearVibe = resultsEl.querySelector('#btn-clear-vibe-filter');
    if (clearVibe) clearVibe.onclick = () => {
      exploreState.selectedTones.clear();
      syncVibeChips();
      updateResults();
    };
    const clearDistance = resultsEl.querySelector('#btn-clear-distance-filter');
    if (clearDistance) clearDistance.onclick = () => {
      areaFilter = saveAreaFilter({ ...areaFilter, radiusKm: null });
      distanceSlider.value = String(distanceStopToIndex(null));
      syncSliderVisual();
      updateResults();
    };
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

  document.addEventListener('visibilitychange', async () => {
    if (document.hidden || !container.isConnected || silentRefreshing) return;
    if (Date.now() - lastFetchedAt <= 30000 || document.getElementById('modal-backdrop')) return;
    silentRefreshing = true;
    try {
      const fresh = await store.listActivities();
      if (!container.isConnected || signal.aborted) return;
      const sorted = fresh
        .filter(a => isPublicListing(a))
        .sort((a, b) => activityStart(a) - activityStart(b));
      allUpcoming.splice(0, allUpcoming.length, ...sorted);
      effectiveCity = (profile?.home_city || '').trim() || inferDefaultCity(allUpcoming);
      syncSliderVisual();
      lastFetchedAt = Date.now();
      categoryPicker.refresh();
      updateResults();
    } catch {
      // Quietly keep current results when offline or temporarily unreachable.
    } finally {
      silentRefreshing = false;
    }
  }, { signal });

  updateResults();
}

function renderGroupedByDate(list, userId, expandedIds = new Set(), areaFilter = null, fallbackCity = '') {
  let lastKey = '';
  return list
    .map((a) => {
      const flexMode = getFlexibleTimeMode(a);
      const groupKey = flexMode === 'weekend' ? 'FLEX_WEEKEND' : flexMode === 'week' ? 'FLEX_WEEK' : flexMode === 'month' ? 'FLEX_MONTH' : a.activity_date;
      const groupTitle = flexMode === 'weekend'
        ? 'Flexible · This weekend'
        : flexMode === 'week'
          ? 'Flexible · This week'
          : flexMode === 'month'
            ? 'Flexible · This month'
            : formatFriendlyDate(a.activity_date);
      const heading =
        groupKey !== lastKey
          ? `<h2 class="date-group-heading">${escapeHtml(groupTitle)}</h2>`
          : '';
      lastKey = groupKey;
      return heading + renderBookingCard(a, userId, expandedIds.has(a.id), areaFilter, fallbackCity);
    })
    .join('');
}

function renderBookingCard(a, userId, expanded = false, areaFilter = null, fallbackCity = '', { showDate = false } = {}) {
  const joined = Boolean(a.my_participation);
  const isHost = Boolean(userId && a.creator_id === userId);
  const unlimited = isUnlimitedGroupSize(a.max_people);
  const full = !unlimited && a.participant_count >= a.max_people;
  const spotsLeft = unlimited ? Infinity : Math.max(0, a.max_people - a.participant_count);
  const joinedCountText = unlimited ? `${a.participant_count} going` : `${a.participant_count}/${a.max_people} joined`;
  const cats = getActivityCategories(a);
  const practical = getActivityPracticalMeta(cats);
  const shownCats = practical.displayCategories.slice(0, 2);
  const hiddenCatCount = Math.max(0, practical.displayCategories.length - shownCats.length);
  const capacityLabel = formatGroupCapacityLabel({ count: a.participant_count, max: a.max_people });
  const expandedFacts = [formatActivitySchedule(a, formatFriendlyDate), ...practical.summaryParts].filter(Boolean).join(' · ');
  const { primaryTone, stripeTones, stripeStyle } = getCardToneMeta(a);
  const spotLine = `${escapeHtml(a.meeting_spot || a.city)}${a.meeting_spot && a.city ? ` · ${escapeHtml(a.city)}` : ''}`;
  const distKm = userDistanceKm(a, areaFilter);
  const distLabel = distKm != null ? formatDistanceKm(distKm) : '';
  const startsSoon = formatStartsSoon(a);
  const activeParticipants = (a.participants || []).filter(p => !['left', 'walked_away'].includes(p.status));
  const joinedPeople = [];
  const seenParticipantKeys = new Set();
  for (const p of activeParticipants) {
    const name = String(p.display_name || '').trim();
    if (!name) continue;
    const key = p.user_id || name.toLowerCase();
    if (seenParticipantKeys.has(key)) continue;
    seenParticipantKeys.add(key);
    joinedPeople.push({ name, isHost: Boolean(a.creator_id && p.user_id === a.creator_id) });
  }
  joinedPeople.sort((x, y) => Number(y.isHost) - Number(x.isHost));

  const tile = getActivityTimeTile(a);
  const isFresh = isNewActivity(a);
  const cardDate = showDate ? formatCardDateLabel(a, formatFriendlyDate) : '';
  return `
    <details class="activity-booking-card compact-card card-tone-${primaryTone} ${joined ? 'is-joined' : ''}${isFresh ? ' has-new-sign' : ''}" data-activity-card="${escapeHtml(a.id)}" data-stripe-count="${stripeTones.length}" style="${stripeStyle}" ${expanded ? 'open' : ''}>
    <summary class="booking-card ${joined ? 'is-joined' : ''}">
      ${isFresh ? '<span class="new-road-sign" aria-label="New activity">NEW</span>' : ''}
      <div class="booking-time tone-${primaryTone}${tile.isFlexible ? ' is-flexible' : ''}">
        <span class="booking-time-start">${escapeHtml(tile.top)}</span>
        <span class="booking-time-end">${escapeHtml(tile.bottom)}</span>
      </div>

      <div class="booking-body">
        <h3 class="booking-title">${escapeHtml(a.title)}</h3>
        ${cardDate ? `<div class="booking-date-line">${escapeHtml(cardDate)}</div>` : ''}
        <div class="booking-spot">${spotLine}${distLabel ? ` · <span class="booking-dist">${escapeHtml(distLabel)}</span>` : ''}</div>
        ${practical.hasDistinctSummary ? `<div class="booking-practical-meta">${escapeHtml(practical.summaryParts.join(' · '))}</div>` : ''}
        ${startsSoon ? `<span class="starts-soon-badge">${escapeHtml(startsSoon)}</span>` : ''}
        <div class="booking-footer">
          <div class="row-wrap" style="gap:4px;">
            ${shownCats
              .map(
                (c) =>
                  `<span class="pill pill-xs tone-${getCategoryTone(c)}">${escapeHtml(c)}</span>`
              )
              .join('')}
            ${hiddenCatCount > 0 ? `<span class="card-more-tags">+${hiddenCatCount}</span>` : ''}
          </div>
          ${isHost
            ? '<span class="card-status-pill card-status-hosting">Hosting</span>'
            : joined
              ? '<span class="card-status-pill card-status-joined"><span aria-hidden="true">✓</span> Joined</span>'
              : full
                ? `<span class="card-status-pill card-status-full">${escapeHtml(capacityLabel)}</span>`
                : spotsLeft === 1
                  ? `<span class="card-status-pill spots-urgent-pill"><span class="spots-urgent-dot" aria-hidden="true"></span>${escapeHtml(capacityLabel)}</span>`
                  : `<span class="hint card-spots-open">${escapeHtml(capacityLabel)}</span>`}
        </div>
      </div>
    </summary>
    <div class="compact-card-body stack-sm">
      ${expandedFacts ? `<div class="card-facts-row">${escapeHtml(expandedFacts)}</div>` : ''}
      ${a.description ? `<p class="card-description">${escapeHtml(a.description)}</p>` : ''}
      ${tile.isFlexible ? '<p class="flex-time-hint">Flexible time — agree on the exact time in comments.</p>' : ''}
      ${joinedPeople.length
        ? `<div class="card-joined-block">
            <div class="card-joined-heading">${joinedCountText}</div>
            <div class="card-joined-list">
              ${joinedPeople.map(p => `<span class="joined-person-chip">${renderAvatar(p.name, 'xs')}<span class="joined-person-name">${escapeHtml(p.name)}</span>${p.isHost ? '<span class="joined-host-tag">Host</span>' : ''}</span>`).join('')}
            </div>
          </div>`
        : (a.host_name ? `<div class="host-chip">${renderAvatar(a.host_name, 'xs')}<span class="hint compact-copy">Hosted by <strong>${escapeHtml(a.host_name)}</strong> · ${joinedCountText}</span></div>` : '')}
      <div class="card-spot-row">
        <p class="card-meta compact-copy">${spotLine}${distLabel ? ` · <strong class="booking-dist">${escapeHtml(distLabel)} away</strong>` : ''}${!joinedPeople.length && !a.host_name ? ` · ${joinedCountText}` : ''}</p>
        ${renderOpenInMapsLink(a)}
      </div>
      ${cats.length ? `<div class="row-wrap card-tags">${cats.map(c => {
        const selected = exploreState.categories.has(c) || Boolean(MAIN_CATEGORY_TONE[c] && exploreState.selectedTones.has(MAIN_CATEGORY_TONE[c]));
        return `<button type="button" class="pill pill-xs pill-filter-btn tone-${getCategoryTone(c)}${selected ? ' is-selected-filter' : ''}" data-filter-category="${escapeHtml(c)}" aria-pressed="${selected}" title="${selected ? `Remove ${escapeHtml(c)} filter` : `Add ${escapeHtml(c)} filter`}">${escapeHtml(c)}</button>`;
      }).join('')}</div>` : ''}
      <div class="row-between">
        ${!joined && !full && a.creator_id !== userId
          ? `<button type="button" class="btn btn-primary btn-sm" data-join-activity="${escapeHtml(a.id)}">Join</button>`
          : joined && a.creator_id !== userId
            ? `<button type="button" class="btn btn-outline btn-sm" data-leave-activity="${escapeHtml(a.id)}">Leave</button>`
            : '<span></span>'}
        ${renderActivityLike(a)}
      </div>
      <div class="content-actions">
        <button type="button" class="btn btn-outline btn-sm" data-open-activity="${escapeHtml(a.id)}">Comment${a.comment_count ? ` · ${a.comment_count}` : ''}</button>
        <button type="button" class="btn btn-outline btn-sm inline-icon-btn" data-share-activity="${escapeHtml(a.id)}">${SHARE_ICON}<span>Share</span></button>
        ${renderActivityOwnerActions(a, userId)}
        ${!isHost ? `<button type="button" class="btn-link report-action-link" data-report-activity="${escapeHtml(a.id)}">Report / Block</button>` : ''}
      </div>
    </div>
    </details>
  `;
}

function findSimilarActivities(allUpcoming, areaFilter, effectiveCity) {
  if (!allUpcoming.length) return { items: [], hasDirectSimilarity: false };
  const targetTones = new Set(exploreState.selectedTones);
  for (const cat of exploreState.categories) {
    for (const tone of getCategoryFilterTones(cat)) targetTones.add(tone);
  }
  const q = exploreState.search.trim();
  if (q) {
    for (const cat of searchCategories(q).slice(0, 6)) {
      for (const tone of getCategoryFilterTones(cat)) targetTones.add(tone);
    }
  }
  const scored = allUpcoming.map(a => {
    let score = 0;
    if (targetTones.size > 0) {
      const cats = getActivityCategories(a);
      if (cats.some(c => getCategoryFilterTones(c).some(t => targetTones.has(t)))) score += 3;
    }
    if (matchesAreaFilter(a, areaFilter, effectiveCity)) score += 1;
    return { activity: a, score };
  });
  scored.sort((x, y) => y.score - x.score || activityStart(x.activity) - activityStart(y.activity));
  const top = scored.slice(0, 3);
  return {
    items: top.map(x => x.activity),
    hasDirectSimilarity: top.some(x => x.score >= 3),
  };
}

function renderSmartEmptyState(totalSearchMatches, filteredByDistance = false, similarInfo = null, userId = null, expandedIds = new Set(), areaFilter = null, effectiveCity = '') {
  if (exploreState.savedOnly) {
    return `
      <div class="card empty-state stack-md">
        <div>No saved activities yet. Tap the heart on any plan to save it here.</div>
        <div class="stack-sm">
          <button type="button" id="btn-clear-saved-filter" class="btn btn-outline btn-full">Show all activities</button>
        </div>
      </div>
    `;
  }
  const q = exploreState.search.trim();
  const hasCategoryFilters = exploreState.categories.size > 0;
  const firstCat = hasCategoryFilters ? [...exploreState.categories][0] : '';
  const hasToneFilter = exploreState.selectedTones.size > 0;
  const firstVibe = hasToneFilter
    ? [...exploreState.selectedTones].map(k => QUICK_VIBE_FILTERS.find(v => v.key === k)?.label).filter(Boolean)[0] || ''
    : '';
  const vibeLabel = [...exploreState.selectedTones].map(k => QUICK_VIBE_FILTERS.find(v => v.key === k)?.label).filter(Boolean).join(' / ');
  const hasDateFilter = exploreState.selectedDate !== 'ALL';
  const dateLabel = formatDateFilterLabel(exploreState.selectedDate, formatFriendlyDate);
  const hasOtherDays = hasDateFilter && totalSearchMatches > 0;
  const createLabel = firstCat
    ? `+ Create a ${firstCat} activity`
    : q
      ? `+ Create “${q}”`
      : firstVibe
        ? `+ Create a ${firstVibe} activity`
        : '+ Create activity';

  const similarHtml = similarInfo?.items?.length
    ? `<div class="similar-activities-block stack-sm">
        <h2 class="date-group-heading">${similarInfo.hasDirectSimilarity ? 'Similar activities you might like' : 'Happening nearby instead'}</h2>
        ${similarInfo.items.map(a => renderBookingCard(a, userId, expandedIds.has(a.id), areaFilter, effectiveCity, { showDate: true })).join('')}
      </div>`
    : '';

  return `
    <div class="card empty-state stack-md">
      <div>
        ${
          hasCategoryFilters
            ? `No matching activities right now${hasDateFilter ? ` (${escapeHtml(dateLabel)})` : ''} — you should create one!`
            : hasToneFilter && !q
            ? `No ${escapeHtml(vibeLabel.toLowerCase())} activities right now${hasDateFilter ? ` (${escapeHtml(dateLabel)})` : ''} — you should create one!`
            : q
            ? `No activities found for <strong>“${escapeHtml(q)}”</strong>${hasDateFilter ? ` (${escapeHtml(dateLabel)})` : ''} — you should create one!`
            : filteredByDistance
            ? 'No activities within this distance — you should create one!'
            : `No activities scheduled${hasDateFilter ? ` (${escapeHtml(dateLabel)})` : ''} yet — you should create one!`
        }
      </div>
      <div class="stack-sm">
        <button type="button" id="btn-post-prefill" class="btn btn-primary btn-full">${escapeHtml(createLabel)}</button>
        <div class="empty-create-guide" aria-label="How to create an activity">
          <span><strong>1</strong> Pick a vibe</span>
          <span class="empty-guide-sep" aria-hidden="true">›</span>
          <span><strong>2</strong> Set time or Flexible</span>
          <span class="empty-guide-sep" aria-hidden="true">›</span>
          <span><strong>3</strong> Others join &amp; chat</span>
        </div>
      </div>
      ${
        !hasCategoryFilters && !hasToneFilter && !q
          ? `<div class="row-wrap quick-start-row">
              <button type="button" class="pill quick-start-pill tone-amber" data-quick-start-cat="Coffee walk">Coffee walk</button>
              <button type="button" class="pill quick-start-pill tone-brown" data-quick-start-cat="Dog walk">Dog walk</button>
              <button type="button" class="pill quick-start-pill tone-green" data-quick-start-cat="Walk">Walk</button>
            </div>`
          : ''
      }
      <div class="stack-sm">
        ${
          hasOtherDays
            ? `<button type="button" id="btn-show-all-days" class="btn btn-secondary btn-full">
                Show all ${totalSearchMatches} activities
              </button>`
            : ''
        }
        ${hasToneFilter ? '<button type="button" id="btn-clear-vibe-filter" class="btn btn-outline btn-full">Show all activities</button>' : ''}
        ${filteredByDistance ? '<button type="button" id="btn-clear-distance-filter" class="btn btn-outline btn-full">Show any distance</button>' : ''}
        ${hasCategoryFilters ? '<button type="button" id="btn-clear-category-filters" class="btn btn-outline btn-full">Clear category filters</button>' : ''}
      </div>
    </div>
    ${similarHtml}
  `;
}
