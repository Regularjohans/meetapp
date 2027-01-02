import { store } from '../js/store.js';
import { DemoStore } from '../js/demo-store.js';
import { escapeHtml, localDateISO } from '../js/constants.js';
import { buildCalendarModel } from '../js/calendar-view.js';
import { DISTANCE_SLIDER_STOPS, distanceStopToIndex, formatDistanceRadius, getAreaFilter, hasUserLocation, saveAreaFilter } from '../js/distance-filter.js';
import { requestLiveGPS } from '../js/safety.js';
import { partitionMeetups } from '../js/activity-order.js';
import { renderExplore } from './views/explore.js';
import { renderCreate } from './views/create.js';
import { renderMeetups } from './views/meetups.js';
import { renderCalendar } from './views/calendar.js';
import { renderPosts } from './views/posts.js';
import { renderProfile } from './views/profile.js';

const viewEl = document.getElementById('ag-view');
const sheetRoot = document.getElementById('ag-sheet-root');
const toastRoot = document.getElementById('ag-toast-root');
const areaLabelEl = document.getElementById('ag-area-label');
const calendarBtn = document.getElementById('ag-calendar-btn');
const calendarDot = document.getElementById('ag-calendar-dot');
const profileBtn = document.getElementById('ag-profile-btn');
const previewBanner = document.getElementById('ag-preview-banner');
const exitPreviewBtn = document.getElementById('ag-exit-preview');
const meetupsBadge = document.getElementById('ag-meetups-badge');
const dockTabs = Array.from(document.querySelectorAll('[data-tab]'));
const defaultProfileSvg = profileBtn.innerHTML;

let previewStore = null;
let previewActive = false;
let currentTab = 'explore';
let currentParams = {};
let navSeq = 0;
let toastTimer = null;
let lastFocusEl = null;
let activeOnClose = null;

function activeApi() {
  return previewActive && previewStore ? previewStore : store;
}

const ROUTES = {
  explore: renderExplore,
  create: renderCreate,
  meetups: renderMeetups,
  calendar: renderCalendar,
  posts: renderPosts,
  profile: renderProfile,
};

function showToast(message, isDanger = false) {
  clearTimeout(toastTimer);
  const el = document.createElement('div');
  el.className = `ag-toast${isDanger ? ' is-danger' : ''}`;
  el.textContent = String(message || '');
  toastRoot.replaceChildren(el);
  toastTimer = setTimeout(() => el.remove(), 3200);
}

function closeSheet() {
  const fn = activeOnClose;
  activeOnClose = null;
  try { fn?.(); } catch {}
  sheetRoot.innerHTML = '';
  document.body.style.overflow = '';
  if (lastFocusEl && typeof lastFocusEl.focus === 'function') {
    try { lastFocusEl.focus({ preventScroll: true }); } catch {}
  }
  lastFocusEl = null;
}

function openSheet(title, bodyHtml, { onMount, onClose } = {}) {
  if (activeOnClose) {
    const prev = activeOnClose;
    activeOnClose = null;
    try { prev(); } catch {}
  }
  activeOnClose = onClose || null;
  if (!lastFocusEl) lastFocusEl = document.activeElement;
  sheetRoot.innerHTML = `<div class="ag-sheet-backdrop" role="dialog" aria-modal="true" aria-label="${escapeHtml(title || 'Details')}">
    <div class="ag-sheet">
      <div class="ag-sheet-handle" aria-hidden="true"></div>
      <div class="ag-sheet-header">
        <h2 class="ag-sheet-title">${escapeHtml(title || '')}</h2>
        <button type="button" class="ag-sheet-close" data-sheet-close aria-label="Close">×</button>
      </div>
      <div class="ag-sheet-body" data-sheet-body>${bodyHtml}</div>
    </div>
  </div>`;
  document.body.style.overflow = 'hidden';
  const backdrop = sheetRoot.querySelector('.ag-sheet-backdrop');
  const bodyEl = sheetRoot.querySelector('[data-sheet-body]');
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) closeSheet();
  });
  sheetRoot.querySelector('[data-sheet-close]')?.addEventListener('click', closeSheet);
  if (onMount) onMount(bodyEl, { close: closeSheet });
  return bodyEl;
}

function showModal(html) {
  return openSheet('', html);
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && sheetRoot.children.length) {
    closeSheet();
  }
});

async function refreshHeader() {
  const api = activeApi();
  previewBanner.classList.toggle('hidden', !previewActive);
  try {
    const user = await api.getSessionUser().catch(() => null);
    const profile = user ? await api.getProfile().catch(() => null) : null;
    const filter = getAreaFilter();
    const city = hasUserLocation(filter)
      ? (filter.source === 'gps' ? 'GPS' : 'Pin')
      : (profile?.home_city || 'Oslo');
    areaLabelEl.textContent = `${city} · ${formatDistanceRadius(filter.radiusKm).replace('Any distance', 'Any')}`;

    const name = String(profile?.display_name || '').trim();
    if (user && name) {
      profileBtn.innerHTML = escapeHtml(name.charAt(0).toUpperCase());
      profileBtn.classList.add('has-avatar');
      profileBtn.setAttribute('aria-label', `Profile (${name})`);
    } else {
      profileBtn.innerHTML = defaultProfileSvg;
      profileBtn.classList.remove('has-avatar');
      profileBtn.setAttribute('aria-label', 'Profile');
    }

    if (user) {
      const activities = await api.listActivities().catch(() => []);
      const { upcoming } = partitionMeetups(activities);
      const count = upcoming.length;
      meetupsBadge.textContent = count > 9 ? '9+' : String(count);
      meetupsBadge.classList.toggle('hidden', count === 0);
      const model = buildCalendarModel(activities, { userId: user.id, now: new Date() });
      const hasToday = (model.byDate.get(localDateISO()) || []).some(e => e.state === 'upcoming');
      calendarDot.classList.toggle('hidden', !hasToday);
    } else {
      meetupsBadge.classList.add('hidden');
      calendarDot.classList.add('hidden');
    }
  } catch {
    // Keep header responsive even if offline.
  }
}

function openAreaSheet(onUpdated) {
  const current = getAreaFilter();
  const bodyEl = openSheet('Area & distance', `
    <p class="hint">Filter Activities and Posts by how close they are.</p>
    <div class="field">
      <div class="row-between">
        <label class="label" for="ag-area-slider">Max distance</label>
        <strong id="ag-area-value" class="tabular">${escapeHtml(formatDistanceRadius(current.radiusKm))}</strong>
      </div>
      <input id="ag-area-slider" class="ag-range" type="range" min="0" max="${DISTANCE_SLIDER_STOPS.length - 1}" step="1" value="${distanceStopToIndex(current.radiusKm)}" />
    </div>
    <div class="row-wrap">
      <button type="button" class="btn btn-primary btn-sm" id="ag-area-gps">Use my GPS</button>
      <button type="button" class="btn btn-outline btn-sm" id="ag-area-reset">Clear limit</button>
    </div>
    <p class="hint" id="ag-area-status">${hasUserLocation(current) ? 'Using saved coordinates.' : 'Tap Use my GPS to see exact distances.'}</p>
  `);
  const slider = bodyEl.querySelector('#ag-area-slider');
  const valEl = bodyEl.querySelector('#ag-area-value');
  const statusEl = bodyEl.querySelector('#ag-area-status');
  slider.oninput = () => {
    const next = DISTANCE_SLIDER_STOPS[Number(slider.value)] ?? null;
    valEl.textContent = formatDistanceRadius(next);
    saveAreaFilter({ ...getAreaFilter(), radiusKm: next });
    refreshHeader();
    onUpdated?.();
  };
  bodyEl.querySelector('#ag-area-gps').onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    statusEl.textContent = 'Checking your location…';
    try {
      const gps = await requestLiveGPS();
      saveAreaFilter({ ...getAreaFilter(), lat: gps.lat, lng: gps.lng, source: 'gps' });
      statusEl.textContent = 'Location updated.';
      showToast('Distance updated.');
      refreshHeader();
      onUpdated?.();
    } catch (err) {
      statusEl.textContent = err.message || 'Could not get location.';
    } finally {
      btn.disabled = false;
    }
  };
  bodyEl.querySelector('#ag-area-reset').onclick = () => {
    saveAreaFilter({ radiusKm: null, lat: null, lng: null, source: null });
    slider.value = String(distanceStopToIndex(null));
    valEl.textContent = formatDistanceRadius(null);
    statusEl.textContent = 'Showing all distances.';
    refreshHeader();
    onUpdated?.();
  };
}

async function enterPreviewMode() {
  if (!previewStore) {
    previewStore = new DemoStore();
    await previewStore.init();
  }
  previewActive = true;
  showToast('Interactive Oslo preview ready.');
  await refreshHeader();
  navigate('explore');
}

async function exitPreviewMode() {
  previewActive = false;
  await refreshHeader();
  navigate('profile');
}

function makeCtx(params = {}) {
  return {
    get api() { return activeApi(); },
    get isPreviewMode() { return previewActive; },
    params,
    navigate,
    openSheet,
    closeSheet,
    showModal,
    closeModal: closeSheet,
    showToast,
    openAreaSheet: (cb) => openAreaSheet(cb || (() => navigate(currentTab, currentParams))),
    refreshHeader,
    enterPreviewMode,
    exitPreviewMode,
    requireAuth: (returnTab) => {
      showToast('Sign in with Google or Apple — or try the preview.');
      navigate('profile', { returnTab });
    },
  };
}

async function navigate(tab, params = {}, { replace = false } = {}) {
  if (!ROUTES[tab]) tab = 'explore';
  const seq = ++navSeq;
  currentTab = tab;
  currentParams = params || {};
  closeSheet();

  const targetHash = `#${tab}`;
  if (window.location.hash !== targetHash) {
    if (replace) window.history.replaceState({ tab }, '', targetHash);
    else window.history.pushState({ tab }, '', targetHash);
  }

  for (const btn of dockTabs) {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-current', active ? 'page' : 'false');
  }
  calendarBtn.classList.toggle('is-active', tab === 'calendar');
  profileBtn.classList.toggle('is-active', tab === 'profile');

  try {
    await ROUTES[tab](viewEl, makeCtx(currentParams));
    if (seq !== navSeq) return;
    window.scrollTo({ top: 0, behavior: 'instant' });
    refreshHeader();
  } catch (err) {
    if (seq !== navSeq) return;
    viewEl.innerHTML = `<div class="ag-empty"><h3>Could not load this screen</h3><p>${escapeHtml(err.message || 'Please try again.')}</p><button type="button" class="btn btn-primary btn-sm" id="ag-retry">Try again</button></div>`;
    viewEl.querySelector('#ag-retry')?.addEventListener('click', () => navigate(tab, params));
  }
}

document.getElementById('ag-brand-home').onclick = () => navigate('explore');
document.getElementById('ag-area-trigger').onclick = () => openAreaSheet(() => {
  if (currentTab === 'explore' || currentTab === 'posts') navigate(currentTab, currentParams);
});
calendarBtn.onclick = () => navigate('calendar');
profileBtn.onclick = () => navigate('profile');
exitPreviewBtn.onclick = () => exitPreviewMode();
for (const btn of dockTabs) {
  btn.addEventListener('click', () => navigate(btn.dataset.tab));
}
window.addEventListener('hashchange', () => {
  const hashTab = window.location.hash.replace(/^#/, '');
  if (ROUTES[hashTab] && hashTab !== currentTab) navigate(hashTab, {}, { replace: true });
});

async function boot() {
  try {
    await store.init();
  } catch {
    // Allow signed-out / offline preview option cleanly.
  }
  store.onAuthChange?.(() => {
    refreshHeader();
    if (!previewActive && currentTab === 'profile') navigate('profile', {}, { replace: true });
  });
  const initialTab = window.location.hash.replace(/^#/, '') || 'explore';
  await refreshHeader();
  await navigate(ROUTES[initialTab] ? initialTab : 'explore', {}, { replace: true });
}

boot();

