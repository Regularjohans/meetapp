import { DISCOVERY_CATEGORIES, MAX_ACTIVITY_CATEGORIES, escapeHtml, formatFriendlyDate, localDateISO } from '../constants.js';
import { isPublicListing, isNewActivity, activityStart, formatActivitySchedule, formatCardDateLabel, getActivityPracticalMeta, getActivityTimeTile, getFlexibleTimeMode, isUnlimitedGroupSize, matchesDateFilter, formatDateFilterLabel, formatStartsSoon } from '../activity-order.js';
import { renderActivityLike, bindActivityLike } from './activity-likes.js';
import { openModerationModal } from './moderation-modal.js';
import { store } from '../store.js';
import { canonicalizeCategories, getActivityCategories, getCardToneMeta, getCategoryFilterTones, getCategoryTone, matchesActivitySearch, searchCategories } from '../categories.js';
import { DISCOVERY_INTERESTS, getDiscoveryBrowseCategories, isDiscoveryCategorySelected, toggleDiscoveryCategory, isDiscoveryInterestSelected, toggleDiscoveryInterest, getDiscoveryCategorySuggestions, discoveryInterestForCategory, isDiscoveryModifier, matchesDiscoveryFilters, matchesDiscoveryInterest } from '../discovery.js';
import { getActivityIntentLabels, formatParticipationLabel, visibleActivityCategories } from '../activity-intent.js';
import { mountCategoryPicker, cleanupCategoryPickers, registerCategoryPickerCleanup } from './category-picker.js';
import { startFirstVisitTour } from './first-visit-tour.js';
import { mountLoopingCategoryStrip } from './looping-category-strip.js';
import { renderCategoryDot, renderCategoryWheel, renderSelectedCategoryPill, renderWheelPill } from './category-wheel.js';
import { buildDateChoices, mountDateStrip, renderDateChoices as renderDateWheelChoices } from './date-strip.js';
import { SHARE_ICON, renderActivityConversationLink, renderAvatar, renderOpenInMapsLink, renderActivityOwnerActions, bindActivityOwnerActions, shareActivity } from './activity-actions.js';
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
const CHECK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const CHAT_ICON = '<svg class="icon-svg icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
const SLIDERS_ICON = '<svg class="icon-svg icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="11" cy="18" r="2"/></svg>';
const FILTER_CHEVRON_ICON = '<svg class="filter-expand-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const PIN_SMALL_ICON = '<svg class="icon-svg icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';
const HEART_ICON = '<svg class="icon-svg icon-sm saved-filter-heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" /></svg>';

const CALENDAR_ICON = '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/></svg>';
const DATE_PRESETS = [
  { key: 'ALL', label: 'All activities' },
  { key: 'TODAY', label: 'Today' },
  { key: 'TOMORROW', label: 'Tomorrow' },
  { key: 'WEEKEND', label: 'This weekend' },
  { key: 'WEEK', label: 'This week' },
  { key: 'MONTH', label: 'This month' },
];

let dateFilterAbort = null;
const FILTER_PANEL_KEY = 'wannajoin_discovery_filters_v1';

export function readDiscoveryFiltersExpanded(storage) {
  try { return (storage ?? globalThis.localStorage)?.getItem(FILTER_PANEL_KEY) === 'expanded'; }
  catch { return false; }
}

export function saveDiscoveryFiltersExpanded(open, storage) {
  try { (storage ?? globalThis.localStorage)?.setItem(FILTER_PANEL_KEY, open ? 'expanded' : 'collapsed'); }
  catch { /* Browsing still works when local storage is unavailable. */ }
}

const exploreState = {
  search: '',
  selectedDate: 'ALL', // 'ALL' | 'TODAY' | 'TOMORROW' | 'WEEKEND' | 'WEEK' | 'MONTH' | 'YYYY-MM-DD'
  selectedInterests: new Set(),
  categories: new Set(),
  savedOnly: false,
  sortBy: 'soonest', // 'soonest' | 'nearest'
  filtersOpen: readDiscoveryFiltersExpanded(),
  interestScrollLeft: 0,
};

export function discoveryCardCategory(categories = []) {
  const types = [...categories].filter(category => !isDiscoveryModifier(category));
  return types.find(category => category.toLowerCase() !== 'other') || types[0] || '';
}

export function discoveryCreateLabel({ search = '', interests = [], categories = [] } = {}) {
  const type = discoveryCardCategory(categories);
  const interest = [...interests].map(key => DISCOVERY_INTERESTS.find(item => item.key === key)?.label).find(Boolean);
  const label = (type.toLowerCase() !== 'other' ? type : '') || search.trim() || interest;
  return label ? `+ Create: ${label}` : '+ Create activity';
}

export function buildDiscoveryCreateParams({ search = '', interests = [], categories = [], selectedDate = 'ALL' } = {}, { today = localDateISO(), tomorrow = localDateISO(1) } = {}) {
  const query = search.trim();
  const exactCategory = query ? DISCOVERY_CATEGORIES.find(category => category.toLowerCase() === query.toLowerCase()) : null;
  const prefillCategories = canonicalizeCategories([
    ...categories,
    ...[...interests].flatMap(key => DISCOVERY_INTERESTS.find(interest => interest.key === key)?.prefillCategories || []),
    ...(exactCategory ? [exactCategory] : []),
  ]);
  if (prefillCategories.length > MAX_ACTIVITY_CATEGORIES) {
    throw new Error(`Your filters include ${prefillCategories.length} categories. Choose up to ${MAX_ACTIVITY_CATEGORIES} before creating an activity.`);
  }
  let schedule = {};
  const flexibleWindow = { TODAY: 'today', WEEKEND: 'weekend', WEEK: 'week', MONTH: 'month' }[selectedDate];
  if (flexibleWindow) schedule = { prefillFlexWindow: flexibleWindow };
  else if (selectedDate === 'TOMORROW') schedule = { prefillDate: tomorrow, prefillFlexWindow: 'day' };
  else if (/^\d{4}-\d{2}-\d{2}$/.test(selectedDate) && selectedDate >= today) {
    const parsed = new Date(`${selectedDate}T12:00:00`);
    const actual = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
    if (actual === selectedDate) schedule = { prefillDate: selectedDate, prefillFlexWindow: 'day' };
  }
  return {
    ...(query && !exactCategory ? { prefillTitle: query } : {}),
    ...(prefillCategories.length ? { prefillCategories } : {}),
    ...schedule,
  };
}

function renderInterestChip(interest) {
  const tone = interest.tone || interest.tones?.[0] || 'green';
  return renderWheelPill(interest.label, { tone, dataName: 'discovery-interest', value: interest.key });
}

function renderCategoryChip(category) {
  return renderWheelPill(category, { dataName: 'discovery-category' });
}

function matchesSearch(a, rawQuery) {
  return matchesActivitySearch(a, rawQuery);
}

export async function renderExplore(container, ctx) {
  cleanupCategoryPickers();
  dateFilterAbort?.abort();
  dateFilterAbort = new AbortController();
  const { signal } = dateFilterAbort;
  const viewController = dateFilterAbort;
  const unregisterCleanup = registerCategoryPickerCleanup(() => viewController.abort());
  signal.addEventListener('abort', unregisterCleanup, { once: true });
  const expandedIds = new Set(
    Array.from(container.querySelectorAll('details[data-activity-card][open]')).map(el => el.dataset.activityCard)
  );
  if (ctx.params?.selectedDate) {
    exploreState.selectedDate = ctx.params.selectedDate;
    exploreState.search = '';
    exploreState.selectedInterests.clear();
    exploreState.categories.clear();
    exploreState.savedOnly = false;
  }
  if (ctx.params?.filterCategory) {
    exploreState.categories.clear();
    exploreState.selectedInterests.clear();
    const interestKey = discoveryInterestForCategory(ctx.params.filterCategory);
    if (interestKey) exploreState.selectedInterests.add(interestKey);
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
  if (signal.aborted) return;
  let areaFilter = getAreaFilter();

  const allUpcoming = activities
    .filter(a => isPublicListing(a))
    .sort((a, b) => activityStart(a) - activityStart(b));
  let effectiveCity = (profile?.home_city || '').trim() || inferDefaultCity(allUpcoming);
  let lastFetchedAt = Date.now();
  let silentRefreshing = false;

  const normalizeDateKey = date => date === localDateISO() ? 'TODAY' : date === localDateISO(1) ? 'TOMORROW' : date;
  let dateChoices = buildDateChoices({ selectedDate: exploreState.selectedDate });
  const renderDateChoices = () => renderDateWheelChoices(dateChoices, normalizeDateKey(exploreState.selectedDate));

  container.innerHTML = `
    <section class="discovery-view" aria-label="Find activities">
    <div class="explore-top-row">
      <div class="explore-title-group">
        <h1 class="section-heading">Activities</h1>
        <button type="button" id="explore-quick-area" class="explore-area-chip" aria-label="Change area or distance" aria-expanded="false" aria-controls="explore-distance-bar">
          ${PIN_SMALL_ICON}<span id="explore-quick-area-label">${escapeHtml(effectiveCity || 'Set area')}</span>
        </button>
      </div>
      <button type="button" id="create-activity" class="btn btn-primary btn-sm explore-create-btn">${PLUS_ICON}<span>Create</span></button>
    </div>
    <div class="discovery-search-row">
      <div class="search-bar-wrap discovery-search">
        <label for="explore-search-input" class="sr-only">Search activities</label>
        ${SEARCH_ICON}
        <input
          id="explore-search-input"
          class="input search-input"
          type="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded="false"
          aria-controls="explore-search-suggestions"
          placeholder="What do you feel like doing?"
          value="${escapeHtml(exploreState.search)}"
          autocomplete="off"
        />
        <button
          type="button"
          id="explore-search-clear"
          class="search-clear-btn ${exploreState.search ? '' : 'hidden'}"
          aria-label="Clear search"
        >${CLOSE_ICON}</button>
        <div id="explore-search-suggestions" class="discovery-search-suggestions hidden" role="listbox" aria-label="Matching categories"></div>
      </div>
      <button type="button" id="explore-filters-toggle" class="explore-filters-btn${exploreState.filtersOpen ? ' is-open' : ''}" aria-label="${exploreState.filtersOpen ? 'Hide' : 'Show'} filters" title="${exploreState.filtersOpen ? 'Hide' : 'Show'} filters" aria-expanded="${exploreState.filtersOpen}" aria-controls="explore-filters-panel">
        ${SLIDERS_ICON}${FILTER_CHEVRON_ICON}<span class="explore-filters-badge hidden" id="explore-filters-badge" aria-hidden="true">0</span>
      </button>
    </div>
    <div id="explore-filters-panel" class="discovery-filter-section${exploreState.filtersOpen ? '' : ' hidden'}" role="region" aria-label="Activity filters">
    ${renderCategoryWheel({ id: 'explore-interest-scroll', pills: DISCOVERY_INTERESTS.map(renderInterestChip).join('') + getDiscoveryBrowseCategories().map(renderCategoryChip).join('') })}
    <div class="discovery-date-row">
      <div class="discovery-date-window">
        <div id="explore-day-strip" class="explore-day-strip" role="group" aria-label="When — swipe dates or use arrow keys">
          ${renderDateChoices()}
        </div>
      </div>
      <button type="button" id="explore-date-picker" class="discovery-date-picker" aria-label="Choose a date or date range" title="Choose a date or date range" aria-expanded="false" aria-controls="explore-date-options">${CALENDAR_ICON}</button>
    </div>
      <div class="explore-filter-row">
        <div id="explore-category-picker"></div>
        <button type="button" id="explore-saved-toggle" class="saved-filter-btn ${exploreState.savedOnly ? 'is-active' : ''}" aria-pressed="${exploreState.savedOnly}">
          ${HEART_ICON}<span>Saved</span><span class="saved-filter-count hidden" id="explore-saved-count">0</span>
        </button>
      </div>
      <div id="explore-date-options" class="field stack-sm hidden">
        <span class="label">Dates</span>
        <div class="row-wrap">
          <button type="button" class="chip chip-sm${exploreState.selectedDate === 'WEEKEND' ? ' is-active' : ''}" data-quick-day="WEEKEND" aria-pressed="${exploreState.selectedDate === 'WEEKEND'}">This weekend</button>
          <button type="button" class="chip chip-sm${exploreState.selectedDate === 'WEEK' ? ' is-active' : ''}" data-quick-day="WEEK" aria-pressed="${exploreState.selectedDate === 'WEEK'}">This week</button>
          <button type="button" class="chip chip-sm${exploreState.selectedDate === 'MONTH' ? ' is-active' : ''}" data-quick-day="MONTH" aria-pressed="${exploreState.selectedDate === 'MONTH'}">This month</button>
        </div>
        <input id="explore-specific-date" class="input" type="date" min="${localDateISO(0)}" aria-label="Specific date" />
      </div>
      <div class="distance-bar hidden" id="explore-distance-bar">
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
    </div>
    <div id="explore-active-chips" class="category-selection explore-active-chips hidden" aria-label="Selected filters"></div>
    <div id="explore-active-filters" class="active-filters-bar hidden" aria-live="polite"></div>
    <div id="explore-results" class="stack-md"></div>
    </section>
  `;

  function openCreate(selection = {}) {
    let params;
    try {
      params = buildDiscoveryCreateParams({
        search: exploreState.search,
        interests: exploreState.selectedInterests,
        categories: exploreState.categories,
        selectedDate: exploreState.selectedDate,
        ...selection,
      });
    } catch (error) {
      ctx.showToast(error.message, true);
      return;
    }
    if (!user && !store.isDemoMode()) {
      ctx.requireAuth('post', params);
      return;
    }
    ctx.navigate('post', params);
  }
  container.querySelector('#create-activity').onclick = () => openCreate();
  const quickAreaBtn = container.querySelector('#explore-quick-area');
  const quickAreaLabel = container.querySelector('#explore-quick-area-label');
  const filtersToggle = container.querySelector('#explore-filters-toggle');
  const filtersPanel = container.querySelector('#explore-filters-panel');
  const filtersBadge = container.querySelector('#explore-filters-badge');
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
  const searchWrap = container.querySelector('.discovery-search');
  const suggestionsEl = container.querySelector('#explore-search-suggestions');
  let suggestedCategories = [];
  let activeSuggestion = -1;
  let suggestionsDismissed = false;

  function closeSuggestions() {
    suggestedCategories = [];
    activeSuggestion = -1;
    suggestionsEl.innerHTML = '';
    suggestionsEl.classList.add('hidden');
    searchInput.setAttribute('aria-expanded', 'false');
    searchInput.removeAttribute('aria-activedescendant');
  }
  function paintActiveSuggestion() {
    suggestionsEl.querySelectorAll('[data-category-suggestion]').forEach((button, index) => {
      const active = index === activeSuggestion;
      button.classList.toggle('is-highlighted', active);
      button.setAttribute('aria-selected', String(active));
    });
    if (activeSuggestion >= 0) {
      searchInput.setAttribute('aria-activedescendant', `explore-suggestion-${activeSuggestion}`);
      suggestionsEl.children[activeSuggestion]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else searchInput.removeAttribute('aria-activedescendant');
  }
  function addSuggestedCategory(category) {
    const interest = discoveryInterestForCategory(category);
    if (interest) exploreState.selectedInterests.add(interest);
    else exploreState.categories.add(category);
    exploreState.search = '';
    searchInput.value = '';
    categoryPicker.refresh();
    closeSuggestions();
    updateResults();
    searchInput.focus({ preventScroll: true });
  }
  function renderSearchSuggestions() {
    if (suggestionsDismissed || document.activeElement !== searchInput) { closeSuggestions(); return; }
    suggestedCategories = getDiscoveryCategorySuggestions(exploreState.search, exploreState.selectedInterests, exploreState.categories);
    activeSuggestion = -1;
    if (!suggestedCategories.length) { closeSuggestions(); return; }
    suggestionsEl.innerHTML = suggestedCategories.map((category, index) => `<button type="button" role="option" tabindex="-1" aria-selected="false" aria-label="Add ${escapeHtml(category)}" id="explore-suggestion-${index}" class="pill discovery-suggestion tone-${getCategoryTone(category)}" data-category-suggestion="${escapeHtml(category)}">${renderCategoryDot()}<span class="category-pill-label">${escapeHtml(category)}</span><span aria-hidden="true">+</span></button>`).join('');
    suggestionsEl.classList.remove('hidden');
    searchInput.setAttribute('aria-expanded', 'true');
    searchInput.removeAttribute('aria-activedescendant');
    suggestionsEl.querySelectorAll('[data-category-suggestion]').forEach(button => {
      button.addEventListener('mousedown', event => event.preventDefault());
      button.addEventListener('click', () => addSuggestedCategory(button.dataset.categorySuggestion));
    });
  }
  searchInput.addEventListener('focus', () => { suggestionsDismissed = false; renderSearchSuggestions(); }, { signal });
  searchInput.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Tab') {
      closeSuggestions();
    } else if (event.key === 'Escape' && !suggestionsEl.classList.contains('hidden')) {
      event.preventDefault(); event.stopPropagation(); suggestionsDismissed = true; closeSuggestions();
    } else if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
      if (suggestionsEl.classList.contains('hidden')) { suggestionsDismissed = false; renderSearchSuggestions(); }
      if (!suggestedCategories.length) return;
      event.preventDefault();
      activeSuggestion = event.key === 'ArrowDown' ? (activeSuggestion + 1) % suggestedCategories.length
        : activeSuggestion < 0 ? suggestedCategories.length - 1 : (activeSuggestion - 1 + suggestedCategories.length) % suggestedCategories.length;
      paintActiveSuggestion();
    } else if (event.key === 'Enter' && activeSuggestion >= 0) {
      event.preventDefault(); addSuggestedCategory(suggestedCategories[activeSuggestion]);
    }
  }, { signal });
  searchWrap.addEventListener('focusout', event => {
    if (event.relatedTarget && !searchWrap.contains(event.relatedTarget)) closeSuggestions();
  }, { signal });
  document.addEventListener('pointerdown', event => {
    if (!searchWrap.contains(event.target)) { suggestionsDismissed = true; closeSuggestions(); }
  }, { signal });

  const interestScroll = container.querySelector('#explore-interest-scroll');
  const interestWheel = mountLoopingCategoryStrip(interestScroll, {
    signal,
    offset: exploreState.interestScrollLeft,
    onScroll: offset => { exploreState.interestScrollLeft = offset; },
  });
  const syncInterestChips = () => {
    interestWheel.setAvailable(chip => chip.dataset.discoveryInterest
      ? !isDiscoveryInterestSelected(chip.dataset.discoveryInterest, exploreState.selectedInterests, exploreState.categories)
      : !isDiscoveryCategorySelected(chip.dataset.discoveryCategory, exploreState.selectedInterests, exploreState.categories));
  };
  container.querySelector('.discovery-interests').addEventListener('click', event => {
    const chip = event.target.closest('[data-discovery-interest], [data-discovery-category]');
    if (!chip) return;
    if (chip.hasAttribute('data-discovery-category')) {
      if (isDiscoveryCategorySelected(chip.dataset.discoveryCategory, exploreState.selectedInterests, exploreState.categories)) return;
      toggleDiscoveryCategory(chip.dataset.discoveryCategory, exploreState.selectedInterests, exploreState.categories);
    } else if (chip.dataset.discoveryInterest) {
      if (isDiscoveryInterestSelected(chip.dataset.discoveryInterest, exploreState.selectedInterests, exploreState.categories)) return;
      toggleDiscoveryInterest(chip.dataset.discoveryInterest, exploreState.selectedInterests, exploreState.categories);
    } else return;
    categoryPicker.refresh();
    updateResults();
  }, { signal });
  const specificDateInput = container.querySelector('#explore-specific-date');
  const datePickerButton = container.querySelector('#explore-date-picker');
  const dateScroller = container.querySelector('#explore-day-strip');
  const dateStrip = mountDateStrip(dateScroller, { signal });
  let syncedDate = null;
  const dateOptions = container.querySelector('#explore-date-options');
  const distanceOptions = container.querySelector('#explore-distance-bar');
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

  function syncFiltersToggle() {
    const label = `${exploreState.filtersOpen ? 'Hide' : 'Show'} filters`;
    const count = Number(filtersBadge?.textContent) || 0;
    filtersToggle.classList.toggle('is-open', exploreState.filtersOpen);
    filtersToggle.setAttribute('aria-expanded', String(exploreState.filtersOpen));
    filtersToggle.setAttribute('aria-label', count ? `${label}, ${count} active` : label);
    filtersToggle.title = label;
  }

  function setDisclosure(panel, trigger, open) {
    if (!open && panel.contains(document.activeElement)) trigger.focus({ preventScroll: true });
    panel.classList.toggle('hidden', !open);
    trigger.setAttribute('aria-expanded', String(open));
  }

  function setFiltersOpen(open, { remember = false } = {}) {
    exploreState.filtersOpen = Boolean(open);
    if (remember) saveDiscoveryFiltersExpanded(exploreState.filtersOpen);
    if (!open) {
      if (filtersPanel.contains(document.activeElement)) filtersToggle.focus({ preventScroll: true });
      setDisclosure(dateOptions, datePickerButton, false);
      setDisclosure(distanceOptions, quickAreaBtn, false);
    }
    filtersPanel.classList.toggle('hidden', !exploreState.filtersOpen);
    syncFiltersToggle();
    if (open) {
      interestWheel.refresh();
      dateStrip.refresh();
    }
  }

  filtersToggle.addEventListener('click', () => {
    setFiltersOpen(!exploreState.filtersOpen, { remember: true });
  }, { signal });

  quickAreaBtn.addEventListener('click', () => {
    const open = distanceOptions.classList.contains('hidden');
    if (open) setFiltersOpen(true);
    setDisclosure(distanceOptions, quickAreaBtn, open);
    if (open) distanceOptions.scrollIntoView({ block: 'nearest' });
  }, { signal });

  container.addEventListener('click', event => {
    const btn = event.target.closest('[data-quick-day]');
    if (!btn || !container.contains(btn)) return;
    const key = btn.dataset.quickDay;
    exploreState.selectedDate = normalizeDateKey(exploreState.selectedDate) === key ? 'ALL' : key;
    updateResults();
  }, { signal });

  datePickerButton.addEventListener('click', () => {
    const open = dateOptions.classList.contains('hidden');
    setDisclosure(dateOptions, datePickerButton, open);
    if (open) dateOptions.scrollIntoView({ block: 'nearest' });
  }, { signal });

  specificDateInput.addEventListener('change', () => {
    exploreState.selectedDate = specificDateInput.value || 'ALL';
    updateResults();
  }, { signal });

  document.addEventListener('keydown', event => {
    if (!filtersPanel.isConnected) { viewController.abort(); return; }
    if (event.key !== 'Escape' || event.defaultPrevented || !exploreState.filtersOpen) return;
    // Leave nested dialogs and the searchable category picker to handle Escape.
    if (document.querySelector('dialog[open], #modal-backdrop') ||
        filtersPanel.querySelector('#explore-category-picker [aria-expanded="true"]')) return;
    event.preventDefault();
    if (!dateOptions.classList.contains('hidden')) {
      setDisclosure(dateOptions, datePickerButton, false);
      datePickerButton.focus({ preventScroll: true });
    } else if (!distanceOptions.classList.contains('hidden')) {
      setDisclosure(distanceOptions, quickAreaBtn, false);
      quickAreaBtn.focus({ preventScroll: true });
    } else {
      setFiltersOpen(false, { remember: true });
      filtersToggle.focus({ preventScroll: true });
    }
  }, { signal });

  function resetAllFilters() {
    exploreState.search = '';
    searchInput.value = '';
    closeSuggestions();
    exploreState.selectedInterests.clear();
    exploreState.categories.clear();
    categoryPicker.refresh();
    exploreState.selectedDate = 'ALL';
    exploreState.savedOnly = false;
    exploreState.sortBy = 'soonest';
    areaFilter = saveAreaFilter({ ...areaFilter, radiusKm: null });
    distanceSlider.value = String(distanceStopToIndex(null));
    syncSliderVisual();
    updateResults();
    searchInput.focus({ preventScroll: true });
  }

  function removeFilterSelection(button, remove) {
    const previous = [...activeChipsBar.querySelectorAll('.category-selected-pill')];
    const index = previous.indexOf(button);
    const hadFocus = document.activeElement === button;
    remove();
    categoryPicker.refresh();
    updateResults();
    if (hadFocus) {
      const remaining = [...activeChipsBar.querySelectorAll('.category-selected-pill')];
      (remaining[Math.min(index, remaining.length - 1)] || searchInput).focus({ preventScroll: true });
    }
  }

  function updateResults() {
    syncInterestChips();
    const nextDateChoices = buildDateChoices({ selectedDate: exploreState.selectedDate });
    if (JSON.stringify(nextDateChoices) !== JSON.stringify(dateChoices)) {
      const hadDateFocus = dateScroller.contains(document.activeElement);
      dateChoices = nextDateChoices;
      dateScroller.innerHTML = renderDateChoices();
      dateStrip.refresh();
      if (hadDateFocus) {
        const nextFocus = [...dateScroller.querySelectorAll('[data-loop-content] [data-quick-day]')].find(button => button.dataset.quickDay === normalizeDateKey(exploreState.selectedDate)) || dateScroller.querySelector('[data-loop-content] button');
        nextFocus?.focus({ preventScroll: true });
      }
      syncedDate = null;
    }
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
    const searchMatched = upcoming.filter(a =>
      (!exploreState.savedOnly || Boolean(a.liked_by_me)) &&
      matchesSearch(a, exploreState.search) &&
      matchesDiscoveryFilters(a, { interests: exploreState.selectedInterests, categories: exploreState.categories })
    );
    const visible = searchMatched.filter(a => matchesDateFilter(a.activity_date, exploreState.selectedDate, today));
    const isSpecificDate = !DATE_PRESETS.some(p => p.key === exploreState.selectedDate);
    const hasSelectedDate = exploreState.selectedDate !== 'ALL';
    const activeLabel = formatDateFilterLabel(exploreState.selectedDate, formatFriendlyDate);
    const extraFilterCount = exploreState.selectedInterests.size
      + [...exploreState.categories].filter(cat => !isDiscoveryCategorySelected(cat, exploreState.selectedInterests, new Set())).length
      + (exploreState.savedOnly ? 1 : 0)
      + (areaFilter.radiusKm != null ? 1 : 0)
      + (hasUserLocation(areaFilter) && exploreState.sortBy === 'nearest' ? 1 : 0)
      + (hasSelectedDate ? 1 : 0);

    container.querySelectorAll('[data-quick-day]').forEach(btn => {
      const active = btn.dataset.quickDay === (dateScroller.contains(btn) ? normalizeDateKey(exploreState.selectedDate) : exploreState.selectedDate);
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    const stripDateKey = normalizeDateKey(exploreState.selectedDate);
    if (syncedDate !== stripDateKey) {
      dateStrip.center(stripDateKey, { smooth: syncedDate !== null });
      syncedDate = stripDateKey;
    }
    if (filtersBadge) {
      filtersBadge.textContent = String(extraFilterCount);
      filtersBadge.classList.toggle('hidden', extraFilterCount === 0);
    }
    filtersToggle?.classList.toggle('has-filters', extraFilterCount > 0);
    syncFiltersToggle();
    if (specificDateInput) {
      specificDateInput.min = today;
      specificDateInput.value = isSpecificDate ? exploreState.selectedDate : exploreState.selectedDate === 'TODAY' ? today : exploreState.selectedDate === 'TOMORROW' ? localDateISO(1) : '';
    }

    if (activeChipsBar) {
      const toneChips = [...exploreState.selectedInterests].map(tone => {
        const vibe = DISCOVERY_INTERESTS.find(v => v.key === tone);
        if (!vibe) return '';
        return renderSelectedCategoryPill(vibe.label, { tone: vibe.tone || vibe.tones?.[0] || 'green', dataName: 'remove-tone', value: tone });
      }).join('');
      const catChips = [...exploreState.categories]
        .filter(cat => !isDiscoveryCategorySelected(cat, exploreState.selectedInterests, new Set()))
        .map(cat =>
        renderSelectedCategoryPill(cat, { dataName: 'remove-cat' })
      ).join('');
      const savedChip = exploreState.savedOnly
        ? `<button type="button" class="pill category-selected-pill tone-pink" data-remove-saved aria-label="Remove Saved filter">Saved${CLOSE_ICON}</button>`
        : '';
      const dateChip = hasSelectedDate
        ? `<button type="button" class="pill category-selected-pill tone-green" data-remove-date aria-label="Remove ${escapeHtml(activeLabel)} filter">${escapeHtml(activeLabel)}${CLOSE_ICON}</button>`
        : '';
      const radiusChip = areaFilter.radiusKm != null
        ? `<button type="button" class="pill category-selected-pill tone-blue" data-remove-radius aria-label="Remove distance filter">${escapeHtml(formatDistanceRadius(areaFilter.radiusKm))}${CLOSE_ICON}</button>`
        : '';
      const sortChip = hasUserLocation(areaFilter) && exploreState.sortBy === 'nearest'
        ? `<button type="button" class="pill category-selected-pill tone-blue" data-remove-sort aria-label="Remove Nearest sorting">Nearest${CLOSE_ICON}</button>`
        : '';
      const hasChips = Boolean(toneChips || catChips || savedChip || dateChip || radiusChip || sortChip);
      activeChipsBar.classList.toggle('hidden', !hasChips);
      activeChipsBar.innerHTML = hasChips ? `${savedChip}${dateChip}${radiusChip}${sortChip}${toneChips}${catChips}` : '';
      const removals = {
        saved: () => { exploreState.savedOnly = false; },
        date: () => { exploreState.selectedDate = 'ALL'; },
        radius: () => {
          areaFilter = saveAreaFilter({ ...areaFilter, radiusKm: null });
          distanceSlider.value = String(distanceStopToIndex(null));
          syncSliderVisual();
        },
        sort: () => { exploreState.sortBy = 'soonest'; syncSliderVisual(); },
      };
      Object.entries(removals).forEach(([key, remove]) => {
        const button = activeChipsBar.querySelector(`[data-remove-${key}]`);
        button?.addEventListener('click', () => removeFilterSelection(button, remove));
      });
      activeChipsBar.querySelectorAll('[data-remove-tone]').forEach(btn => {
        btn.addEventListener('click', () => removeFilterSelection(btn, () => {
          toggleDiscoveryInterest(btn.dataset.removeTone, exploreState.selectedInterests, exploreState.categories);
        }));
      });
      activeChipsBar.querySelectorAll('[data-remove-cat]').forEach(btn => {
        btn.addEventListener('click', () => removeFilterSelection(btn, () => {
          toggleDiscoveryCategory(btn.dataset.removeCat, exploreState.selectedInterests, exploreState.categories);
        }));
      });
    }

    if (distanceCount) {
      distanceCount.textContent = areaFilter.radiusKm ? `· ${visible.length} shown` : '';
    }
    const hasAnyFilter = Boolean(
      exploreState.search.trim() ||
      exploreState.selectedInterests.size > 0 ||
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

    ctx.paintNotifications?.();
    resultsEl.querySelectorAll('[data-open-activity]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = allUpcoming.find((x) => x.id === btn.dataset.openActivity);
        if (act) ctx.navigate('comments', { activityId: act.id, from: 'explore', focusComments: true });
      });
    });

    resultsEl.querySelectorAll('[data-filter-category]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = btn.dataset.filterCategory;
        if (!cat) return;
        const removed = isDiscoveryCategorySelected(cat, exploreState.selectedInterests, exploreState.categories);
        toggleDiscoveryCategory(cat, exploreState.selectedInterests, exploreState.categories);
        categoryPicker.refresh();
        updateResults();
        ctx.showToast(removed ? `Removed ${cat} filter.` : `Added ${cat} filter.`);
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
          // The original Join button was replaced by the refreshed card. Give
          // the modal a connected return target without moving the feed.
          const joinedCard = [...container.querySelectorAll('[data-activity-card]')]
            .find(card => card.dataset.activityCard === id);
          joinedCard?.querySelector('summary')?.focus({ preventScroll: true });
          const intentLabels = getActivityIntentLabels(joinedActivity);
          const toneMeta = joinedActivity ? getCardToneMeta(joinedActivity) : { primaryTone: 'green', stripeTones: ['green'], stripeStyle: '--stripe-1:var(--accent-green)' };
          const whenLine = joinedActivity ? formatActivitySchedule(joinedActivity, formatFriendlyDate) : '';
          const whereLine = joinedActivity ? [joinedActivity.meeting_spot, joinedActivity.city].filter(Boolean).join(' · ') : '';
          ctx.showModal(`<div class="joined-modal" id="joined-prompt-dialog">
            <div class="joined-modal-badge booking-time tone-${toneMeta.primaryTone}" aria-hidden="true">${CHECK_ICON}</div>
            <h3 class="joined-modal-title">${escapeHtml(intentLabels.confirmTitle)}</h3>
            ${joinedActivity ? `<div class="joined-modal-ticket card-tone-${toneMeta.primaryTone}" data-stripe-count="${toneMeta.stripeTones.length}" style="${toneMeta.stripeStyle}">
              <div class="joined-modal-ticket-title">${escapeHtml(joinedActivity.title)}</div>
              ${whenLine ? `<div class="joined-modal-ticket-meta">${escapeHtml(whenLine)}</div>` : ''}
              ${whereLine ? `<div class="joined-modal-ticket-meta">${escapeHtml(whereLine)}</div>` : ''}
            </div>` : ''}
            <p class="joined-modal-copy">${intentLabels.isHelp ? 'Thanks for lending a hand. Say hello and agree on the details in comments.' : 'Say hello or ask the group a question.'}</p>
            <div class="joined-modal-actions">
              <button type="button" class="btn btn-primary btn-full inline-icon-btn" id="joined-prompt-comment">${CHAT_ICON}<span>${escapeHtml(intentLabels.comment)}</span></button>
              <div class="joined-modal-secondary">
                <button type="button" class="btn btn-ghost btn-full joined-modal-skip" id="joined-prompt-skip">Done</button>
              </div>
            </div>
          </div>`);
          const dialog = document.getElementById('joined-prompt-dialog');
          dialog?.querySelector('#joined-prompt-comment')?.addEventListener('click', () => {
            ctx.closeModal();
            ctx.navigate('comments', { activityId: id, from: 'explore', focusComments: true });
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
        const helping = getActivityIntentLabels(allUpcoming.find(activity => activity.id === id)).isHelp;
        btn.disabled = true;
        try {
          const scrollY = window.scrollY;
          await store.leaveActivity(id);
          ctx.showToast(helping ? 'You cancelled your help.' : 'Left activity.');
          await renderExplore(container, ctx);
          window.scrollTo(0, scrollY);
        } catch (err) {
          ctx.showToast(err.message || (helping ? 'Could not cancel your help.' : 'Could not leave activity.'), true);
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
      postPrefillBtn.addEventListener('click', () => openCreate());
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
        openCreate({ search: '', interests: [], categories: [btn.dataset.quickStartCat] });
      });
    });

    const showAllBtn = resultsEl.querySelector('#btn-show-all-days');
    if (showAllBtn) {
      showAllBtn.addEventListener('click', () => {
        exploreState.selectedDate = 'ALL';
        updateResults();
      });
    }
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
    suggestionsDismissed = false;
    updateResults();
    renderSearchSuggestions();
  }, { signal });

  clearBtn.addEventListener('click', () => {
    exploreState.search = '';
    searchInput.value = '';
    closeSuggestions();
    searchInput.focus();
    updateResults();
  }, { signal });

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
  startFirstVisitTour({ container, signal });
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
  const cats = visibleActivityCategories(a);
  const practical = getActivityPracticalMeta(cats);
  const mainCategory = discoveryCardCategory(practical.displayCategories);
  const free = cats.includes('Free');
  const fee = cats.includes('Fee');
  const costLabel = free === fee ? '' : free ? 'Free' : 'Fee';
  const labels = getActivityIntentLabels(a);
  const capacityLabel = formatParticipationLabel(a);
  const { primaryTone, stripeTones, stripeStyle } = getCardToneMeta(a);
  const spotLine = [a.meeting_spot, a.city].filter(Boolean).join(' · ');
  const distKm = userDistanceKm(a, areaFilter);
  const distLabel = distKm != null ? formatDistanceKm(distKm) : '';
  const startsSoon = formatStartsSoon(a);
  const activeParticipants = (a.participants || []).filter(p => !['left', 'walked_away'].includes(p.status));
  const joinedPeople = [];
  const seenParticipantKeys = new Set();
  for (const p of activeParticipants) {
    const name = String(p.display_name || '').trim();
    if (!name || p.user_id === a.creator_id) continue;
    const key = p.user_id || name.toLowerCase();
    if (seenParticipantKeys.has(key)) continue;
    seenParticipantKeys.add(key);
    joinedPeople.push({ name });
  }
  const tile = getActivityTimeTile(a);
  const isFresh = isNewActivity(a);
  const cardDate = showDate ? formatCardDateLabel(a, formatFriendlyDate) : '';
  const mapLink = renderOpenInMapsLink(a);
  return `
    ${joined || isHost ? '<article class="conversation-card">' : ''}<details class="activity-booking-card compact-card discovery-card card-tone-${primaryTone}${joined ? ' is-joined' : ''}" data-activity-card="${escapeHtml(a.id)}" data-stripe-count="${stripeTones.length}" style="${stripeStyle}" ${expanded ? 'open' : ''}>
      <summary class="booking-card discovery-card-summary${joined ? ' is-joined' : ''}">
        <div class="discovery-card-main">
          <div class="booking-time tone-${primaryTone}${tile.isFlexible ? ' is-flexible' : ''}">
            <span class="booking-time-start">${escapeHtml(tile.top)}</span>
            <span class="booking-time-end">${escapeHtml(tile.bottom)}</span>
          </div>
          <div class="booking-body">
            ${labels.isHelp ? '<span class="discovery-help-label">Looking for help</span>' : ''}
            <h3 class="booking-title">${escapeHtml(a.title)}</h3>
            ${cardDate ? `<div class="booking-date-line">${escapeHtml(cardDate)}</div>` : ''}
            ${spotLine || distLabel ? `<div class="booking-spot">${escapeHtml(spotLine)}${distLabel ? `${spotLine ? ' · ' : ''}<span class="booking-dist">${escapeHtml(distLabel)}</span>` : ''}</div>` : ''}
            <div class="discovery-card-tags">
              ${mainCategory ? `<span class="pill pill-xs tone-${getCategoryTone(mainCategory)}">${escapeHtml(mainCategory)}</span>` : ''}
              ${costLabel ? `<span class="discovery-cost">${costLabel}</span>` : ''}
              ${startsSoon ? `<span class="discovery-soon">${escapeHtml(startsSoon)}</span>` : isFresh ? '<span class="discovery-new">New</span>' : ''}
            </div>
          </div>
        </div>
        <div class="discovery-host-row">
          <span class="discovery-host">${renderAvatar(a.host_name || 'Member', 'xs')}<span>${escapeHtml(labels.host)} <strong>${escapeHtml(a.host_name || 'Member')}</strong></span></span>
          <span class="discovery-capacity">${escapeHtml(capacityLabel)}</span>
          ${isHost ? `<span class="discovery-membership">${labels.isHelp ? 'Your request' : 'Hosting'}</span>` : joined ? `<span class="discovery-membership">✓ ${escapeHtml(labels.joined)}</span>` : ''}
        </div>
      </summary>
      <div class="compact-card-body stack-sm">
        ${a.description ? `<p class="card-description">${escapeHtml(a.description)}</p>` : ''}
        ${tile.isFlexible ? '<p class="flex-time-hint">Flexible time — agree on the exact time in comments.</p>' : ''}
        ${joinedPeople.length ? `<div class="card-joined-block"><div class="card-joined-heading">${labels.isHelp ? 'People helping' : 'People joining'}</div><div class="card-joined-list">${joinedPeople.map(p => `<span class="joined-person-chip">${renderAvatar(p.name, 'xs')}<span class="joined-person-name">${escapeHtml(p.name)}</span></span>`).join('')}</div></div>` : ''}
        ${mapLink ? `<div class="discovery-map-link">${mapLink}</div>` : ''}
        ${cats.length ? `<div class="row-wrap card-tags">${cats.map(c => {
          const selected = isDiscoveryCategorySelected(c, exploreState.selectedInterests, exploreState.categories);
          return `<button type="button" class="pill pill-xs pill-filter-btn tone-${getCategoryTone(c)}${selected ? ' is-selected-filter' : ''}" data-filter-category="${escapeHtml(c)}" aria-pressed="${selected}" title="${selected ? `Remove ${escapeHtml(c)} filter` : `Add ${escapeHtml(c)} filter`}">${escapeHtml(c)}</button>`;
        }).join('')}</div>` : ''}
        <div class="row-between">
          ${!joined && !full && !isHost ? `<button type="button" class="btn btn-primary btn-sm" data-join-activity="${escapeHtml(a.id)}">${escapeHtml(labels.join)}</button>` : joined && !isHost ? `<button type="button" class="btn btn-outline btn-sm" data-leave-activity="${escapeHtml(a.id)}">${escapeHtml(labels.leave)}</button>` : '<span></span>'}
          ${renderActivityLike(a)}
        </div>
        <div class="content-actions">
          ${!joined && !isHost ? `<button type="button" class="btn btn-outline btn-sm" data-open-activity="${escapeHtml(a.id)}">Ask a question${a.comment_count ? ` · ${a.comment_count}` : ''}</button>` : ''}
          <button type="button" class="btn btn-outline btn-sm inline-icon-btn" data-share-activity="${escapeHtml(a.id)}">${SHARE_ICON}<span>Share invite</span></button>
          ${renderActivityOwnerActions(a, userId)}
          ${!isHost ? `<button type="button" class="btn-link report-action-link" data-report-activity="${escapeHtml(a.id)}">Report / Block</button>` : ''}
        </div>
      </div>
    </details>${joined || isHost ? `${renderActivityConversationLink(a, { fromExplore: true })}</article>` : ''}
  `;
}

function findSimilarActivities(allUpcoming, areaFilter, effectiveCity) {
  if (!allUpcoming.length) return { items: [], hasDirectSimilarity: false };
  const requiredModifiers = [...exploreState.categories].filter(isDiscoveryModifier);
  const eligible = allUpcoming.filter(activity => matchesDiscoveryFilters(activity, { categories: requiredModifiers }));
  const targetTones = new Set([...exploreState.selectedInterests].flatMap(key => DISCOVERY_INTERESTS.find(interest => interest.key === key)?.tones || []));
  for (const cat of exploreState.categories) {
    if (isDiscoveryModifier(cat)) continue;
    for (const tone of getCategoryFilterTones(cat)) targetTones.add(tone);
  }
  const q = exploreState.search.trim();
  if (q) {
    for (const cat of searchCategories(q).slice(0, 6)) {
      for (const tone of getCategoryFilterTones(cat)) targetTones.add(tone);
    }
  }
  const scored = eligible.map(a => {
    let score = 0;
    if ([...exploreState.selectedInterests].some(interest => matchesDiscoveryInterest(a, interest))) {
      score += 3;
    } else if (targetTones.size > 0) {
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
  const hasToneFilter = exploreState.selectedInterests.size > 0;
  const vibeLabel = [...exploreState.selectedInterests].map(k => DISCOVERY_INTERESTS.find(v => v.key === k)?.label).filter(Boolean).join(' / ');
  const hasDateFilter = exploreState.selectedDate !== 'ALL';
  const dateLabel = formatDateFilterLabel(exploreState.selectedDate, formatFriendlyDate);
  const hasOtherDays = hasDateFilter && totalSearchMatches > 0;
  const createLabel = discoveryCreateLabel({ search: q, interests: exploreState.selectedInterests, categories: exploreState.categories });

  const similarHtml = similarInfo?.items?.length
    ? `<div class="similar-activities-block stack-sm">
        <h2 class="date-group-heading">${similarInfo.hasDirectSimilarity ? 'Similar activities you might like' : 'More activities to explore'}</h2>
        ${similarInfo.items.map(a => renderBookingCard(a, userId, expandedIds.has(a.id), areaFilter, effectiveCity, { showDate: true })).join('')}
      </div>`
    : '';

  return `
    <div class="card empty-state stack-md">
      <h2 class="empty-state-title">Your kind of plan could start here.</h2>
      <p class="compact-copy">
        ${
          hasCategoryFilters
            ? `No matching plans${hasDateFilter ? ` (${escapeHtml(dateLabel)})` : ''} yet.`
            : hasToneFilter && !q
            ? `No ${escapeHtml(vibeLabel.toLowerCase())} plans${hasDateFilter ? ` (${escapeHtml(dateLabel)})` : ''} yet.`
            : q
            ? `No plans for <strong>“${escapeHtml(q)}”</strong>${hasDateFilter ? ` (${escapeHtml(dateLabel)})` : ''} yet.`
            : filteredByDistance
            ? 'No plans within this distance yet.'
            : `No plans scheduled${hasDateFilter ? ` (${escapeHtml(dateLabel)})` : ''} here yet.`
        }
      </p>
      <div class="stack-sm">
        <button type="button" id="btn-post-prefill" class="btn btn-primary btn-full">${escapeHtml(createLabel)}</button>
        <div class="empty-create-guide" aria-label="How to create an activity">
          <span><strong>1</strong> Choose an activity</span>
          <span class="empty-guide-sep" aria-hidden="true">›</span>
          <span><strong>2</strong> Choose when</span>
          <span class="empty-guide-sep" aria-hidden="true">›</span>
          <span><strong>3</strong> Invite people</span>
        </div>
      </div>
      ${
        !hasCategoryFilters && !hasToneFilter && !q
          ? `<div class="row-wrap quick-start-row">
              <button type="button" class="pill quick-start-pill tone-teal" data-quick-start-cat="Swimming">Swimming</button>
              <button type="button" class="pill quick-start-pill tone-plum" data-quick-start-cat="Movies">Movies</button>
              <button type="button" class="pill quick-start-pill tone-teal" data-quick-start-cat="Running">Go for a run</button>
              <button type="button" class="pill quick-start-pill tone-gold" data-quick-start-cat="Music">Make music</button>
              <button type="button" class="pill quick-start-pill tone-brown" data-quick-start-cat="Dog walk">Dog walk</button>
              <button type="button" class="pill quick-start-pill tone-pink" data-quick-start-cat="Lending a hand">Lend a hand</button>
            </div>`
          : ''
      }
      ${hasOtherDays || filteredByDistance ? `<div class="stack-sm">
        ${hasOtherDays ? `<button type="button" id="btn-show-all-days" class="btn btn-secondary btn-full">Show ${totalSearchMatches} ${totalSearchMatches === 1 ? 'plan' : 'plans'} on other days</button>` : ''}
        ${filteredByDistance ? '<button type="button" id="btn-clear-distance-filter" class="btn btn-outline btn-full">Show any distance</button>' : ''}
      </div>` : ''}
    </div>
    ${similarHtml}
  `;
}
