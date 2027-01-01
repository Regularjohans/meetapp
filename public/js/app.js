import { renderComments, cleanupCommentsResources } from './ui/comments.js';
import { createCommentNotifications } from './comment-notifications.js';
import { initNativeNotifications, registerPushAfterJoin, refreshNativeNotifications } from './notifications.js';
import { store } from './store.js';
import { renderExplore } from './ui/explore.js';
import { renderPost } from './ui/post.js';
import { cleanupCategoryPickers } from './ui/category-picker.js';
import { renderActive, cleanupActiveResources } from './ui/active.js';
import { renderCalendar, cleanupCalendarResources } from './ui/calendar.js';
import { createModalController } from './modal-dialog.js';
import { renderFeed } from './ui/feed.js';
import { renderMe } from './ui/me.js';
import { registerNativeAuth } from './auth.js';
import { escapeHtml, localDateISO } from './constants.js';
import { DEFAULT_DOCUMENT_META, applyDocumentMeta, buildRouteUrl, isValidActivityId, isValidPostId } from './activity-links.js';
import { parseCreateLinkParams } from './activity-data.js';

const viewEl = document.getElementById('app-view');
const modeBadgeEl = document.getElementById('mode-badge');
const modalRoot = document.getElementById('modal-root');
const toastRoot = document.getElementById('toast-root');
const profileButton = document.getElementById('profile-button');
const calendarButton = document.getElementById('calendar-button');
const modalController = createModalController(modalRoot);
const brandHomeButton = document.getElementById('brand-home');
const defaultProfileIcon = profileButton.innerHTML;
const navButtons = Array.from(document.querySelectorAll('.nav-tab'));
const bottomNav = document.querySelector('.bottom-nav');
let toastLeaveTimer = null;
let toastRemoveTimer = null;

async function refreshProfileBadge() {
  try {
    const user = await store.getSessionUser().catch(() => null);
    if (!user && !store.isDemoMode()) {
      profileButton.innerHTML = defaultProfileIcon;
      profileButton.classList.remove('has-avatar');
      profileButton.setAttribute('aria-label', 'Profile');
      return;
    }
    const profile = await store.getProfile().catch(() => null);
    const name = String(profile?.display_name || '').trim();
    const initial = name ? name.charAt(0).toUpperCase() : '';
    if (initial) {
      profileButton.innerHTML = `<span class="profile-avatar-initial" aria-hidden="true">${escapeHtml(initial)}</span>`;
      profileButton.classList.add('has-avatar');
      profileButton.setAttribute('aria-label', `Profile (${name})`);
    } else {
      profileButton.innerHTML = defaultProfileIcon;
      profileButton.classList.remove('has-avatar');
      profileButton.setAttribute('aria-label', 'Profile');
    }
  } catch {
    // Never block rendering or throw on optional avatar refresh.
  }
}

let currentTab = 'explore';
let pendingAuthRedirect = null;
try { pendingAuthRedirect = JSON.parse(sessionStorage.getItem('pending-route') || 'null'); } catch {}
let currentParams = {};
let booting = true;
let bootTarget = null;
let signedInUserId = null;
const commentNotifications = createCommentNotifications({
  navigate, showToast, currentActivity: () => currentTab === 'comments' ? currentParams.activityId : null,
});

const ROUTES = {
  explore: renderExplore,
  post: renderPost,
  active: renderActive,
  calendar: renderCalendar,
  feed: renderFeed,
  me: renderMe,
  comments: renderComments,
};

function showToast(message, isDanger = false, onClick = null) {
  clearTimeout(toastLeaveTimer);
  clearTimeout(toastRemoveTimer);
  const toast = document.createElement(onClick ? 'button' : 'div');
  if (onClick) { toast.type = 'button'; toast.onclick = () => { toast.remove(); onClick(); }; }
  toast.className = `toast ${isDanger ? 'toast-danger' : ''}`;
  const dot = document.createElement('span');
  dot.className = 'toast-dot';
  dot.setAttribute('aria-hidden', 'true');
  const text = document.createElement('span');
  text.textContent = message;
  toast.append(dot, text);
  toastRoot.replaceChildren(toast);
  toastLeaveTimer = setTimeout(() => {
    toast.classList.add('is-leaving');
  }, 3100);
  toastRemoveTimer = setTimeout(() => {
    toast.remove();
  }, 3400);
}

function showModal(html) {
  return modalController.show(html);
}

function closeModal() {
  modalController.close();
}

function syncBrowserUrl(tab, params = {}, historyMode = 'push') {
  if (historyMode === 'none' || window.Capacitor?.isNativePlatform?.()) return;
  if (!/^https?:$/i.test(window.location.protocol || '')) return;
  const nextUrl = buildRouteUrl(tab, params, window.location);
  const currentUrl = `${window.location.pathname}${window.location.search}`;
  if (nextUrl === currentUrl) return;
  const fullUrl = `${nextUrl}${window.location.hash || ''}`;
  if (historyMode === 'replace') {
    window.history.replaceState({ tab, params }, '', fullUrl);
  } else {
    window.history.pushState({ tab, params }, '', fullUrl);
  }
}

let navigationQueue = Promise.resolve();
let navigationRequest = 0;
function navigate(tab, params = {}, options = {}) {
  const request = ++navigationRequest;
  cleanupCategoryPickers();
  if (currentTab === 'comments') cleanupCommentsResources();
  if (currentTab === 'active') cleanupActiveResources();
  if (currentTab === 'calendar') cleanupCalendarResources();
  navigationQueue = navigationQueue.catch(() => {}).then(() => {
    if (request !== navigationRequest) return;
    return renderRoute(tab, params, options);
  });
  return navigationQueue;
}

async function renderRoute(tab, params = {}, options = {}) {
  if (!ROUTES[tab]) tab = 'explore';
  const user = await store.getSessionUser();
  const signedOut = !store.isDemoMode() && !user;
  bottomNav.classList.remove('hidden');
  profileButton.classList.remove('hidden');
  if (signedOut && ['active', 'post', 'calendar'].includes(tab)) {
    pendingAuthRedirect = { tab, params };
    try { sessionStorage.setItem('pending-route', JSON.stringify(pendingAuthRedirect)); } catch {}
    tab = 'me';
    params = {};
  }
  cleanupCategoryPickers();
  if (currentTab === 'active' && tab !== 'active') {
    cleanupActiveResources();
  }
  if (currentTab === 'comments') cleanupCommentsResources();
  currentTab = tab;
  currentParams = params;
  syncBrowserUrl(tab, params, options.historyMode || 'push');
  if (tab !== 'comments') applyDocumentMeta(DEFAULT_DOCUMENT_META);
  closeModal();
  profileButton.classList.toggle('is-active', tab === 'me');
  profileButton.setAttribute('aria-current', tab === 'me' ? 'page' : 'false');
  const calendarActive = tab === 'calendar' || (tab === 'comments' && params.from === 'calendar');
  calendarButton?.classList.toggle('is-active', calendarActive);
  calendarButton?.setAttribute('aria-current', calendarActive ? 'page' : 'false');

  for (const btn of navButtons) {
    const active = btn.getAttribute('data-tab') === (tab === 'post' ? 'explore' : tab === 'comments' ? (params.from || 'active') : tab);
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-current', active ? 'page' : 'false');
  }

  const ctx = {
    navigate,
    params,
    requireAuth: (returnTab, returnParams = currentParams) => {
      pendingAuthRedirect = { tab: returnTab || currentTab, params: returnParams };
      try { sessionStorage.setItem('pending-route', JSON.stringify(pendingAuthRedirect)); } catch {}
      navigate('me');
    },
    onJoined: () => registerPushAfterJoin(store).catch(() => {}),
    refreshNotifications: () => commentNotifications.refresh(),
    paintNotifications: () => commentNotifications.paint(),
    refreshProfileBadge: () => { refreshProfileBadge(); },
    showToast,
    showModal,
    closeModal,
  };

  const loadingTimer = setTimeout(() => {
    const skeletonCard = `<div class="skeleton-booking-card" aria-hidden="true">
      <div class="skeleton-shimmer skeleton-time"></div>
      <div class="skeleton-body">
        <div class="skeleton-shimmer skeleton-line-lg"></div>
        <div class="skeleton-shimmer skeleton-line-sm"></div>
        <div class="skeleton-pills">
          <div class="skeleton-shimmer skeleton-pill"></div>
          <div class="skeleton-shimmer skeleton-pill skeleton-pill-sm"></div>
        </div>
      </div>
    </div>`;
    viewEl.innerHTML = `<div class="view-loading stack-md" aria-busy="true" aria-label="Loading">
      <div class="skeleton-header" aria-hidden="true">
        <div class="skeleton-shimmer skeleton-title"></div>
        <div class="skeleton-shimmer skeleton-subtitle"></div>
      </div>
      ${skeletonCard}${skeletonCard}${skeletonCard}
    </div>`;
  }, 180);

  try {
    await ROUTES[tab](viewEl, ctx);
    clearTimeout(loadingTimer);
    viewEl.classList.remove('view-enter');
    void viewEl.offsetWidth;
    viewEl.classList.add('view-enter');
    if (tab === 'comments' && params.focusComments) {
      const input = viewEl.querySelector('#comment-body');
      input?.scrollIntoView({ block: 'end' });
      input?.focus({ preventScroll: true });
    } else if (tab === 'feed' && params.postId) {
      const post = [...viewEl.querySelectorAll('[data-post-id]')].find(el => el.dataset.postId === params.postId);
      if (post) post.scrollIntoView({ block: 'start' });
      else window.scrollTo(0, 0);
    } else window.scrollTo(0, 0);
    commentNotifications.paint();
  } catch (err) {
    clearTimeout(loadingTimer);
    viewEl.innerHTML = `
      ${tab === 'explore' ? '<h1 class="section-heading">Activities</h1>' : ''}
      <div class="card-danger stack-sm">
        <strong>${tab === 'explore' ? 'Could not load activities.' : 'Could not load this screen.'}</strong>
        <span class="hint" style="color:var(--text);">${escapeHtml(tab === 'explore' ? 'Check your connection and try again.' : err?.message || 'Please try again.')}</span>
        <button type="button" class="btn btn-primary" id="retry-view">Try again</button>
      </div>
    `;
    viewEl.querySelector('#retry-view').onclick = () => navigate(tab, params);
  } finally {
    clearTimeout(loadingTimer);
  }
}

function registerServiceWorker() {
  if (window.Capacitor?.isNativePlatform?.()) {
    return;
  }
  if ('serviceWorker' in navigator) {
    let reloading = false;
    const alreadyControlled = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (alreadyControlled && !reloading) {
        reloading = true;
        window.location.reload();
      }
    });
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Non-fatal in private browsing or restricted environments
    });
  }
}

function initNativeShell() {
  if (!window.Capacitor?.isNativePlatform?.()) {
    return;
  }

  const plugins = window.Capacitor.Plugins || {};
  if (plugins.StatusBar) {
    Promise.resolve().then(() => plugins.StatusBar.setStyle({ style: 'LIGHT' })).catch(() => {});
    Promise.resolve().then(() => plugins.StatusBar.setBackgroundColor({ color: '#FAF8F5' })).catch(() => {});
  }

  if (plugins.App) {
    registerNativeAuth(store, (message) => showToast(message, true))
      .catch(() => showToast('Could not prepare sign-in. Please restart the app.', true));

    Promise.resolve().then(() => plugins.App.addListener('backButton', () => {
      if (document.getElementById('modal-backdrop')) {
        closeModal();
        return;
      }
      if (currentTab !== 'explore') {
        navigate('explore');
        return;
      }
      plugins.App.exitApp().catch(() => {});
    })).catch(() => {});
  }
}

async function bootstrap() {
  const isDemo = store.isDemoMode();
  modeBadgeEl.textContent = 'Demo';
  modeBadgeEl.classList.toggle('hidden', !isDemo);
  modeBadgeEl.classList.toggle('mode-demo', isDemo);
  modeBadgeEl.classList.toggle('mode-live', !isDemo);

  bottomNav.classList.remove('hidden');
  profileButton.classList.remove('hidden');
  profileButton.disabled = true;
  profileButton.onclick = () => navigate('me');
  if (calendarButton) {
    calendarButton.disabled = true;
    calendarButton.onclick = () => navigate('calendar');
  }
  brandHomeButton?.addEventListener('click', () => {
    if (currentTab === 'explore' && window.scrollY > 12) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      navigate('explore');
    }
  });
  navButtons.forEach((btn) => {
    btn.disabled = true;
    btn.addEventListener('click', () => {
      const targetTab = btn.getAttribute('data-tab');
      if (targetTab === currentTab && window.scrollY > 40) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      navigate(targetTab);
    });
  });

  store.subscribe(() => {
    commentNotifications.refresh();
  });

  store.onAuthChange((event, user) => {
    if (event === 'SIGNED_IN' && user) {
      refreshNativeNotifications(store, { resume: true }).catch(() => {});
      const newSignIn = user.id !== signedInUserId;
      signedInUserId = user.id;
      if (!newSignIn && !pendingAuthRedirect) return;
      const target = pendingAuthRedirect || { tab: 'explore', params: {} };
      pendingAuthRedirect = null;
      try { sessionStorage.removeItem('pending-route'); } catch {}
      commentNotifications.start().catch(() => {});
      refreshProfileBadge();
      if (!booting && newSignIn) showToast('Signed in! Welcome to Wanna Join?');
      if (booting) bootTarget = target;
      else navigate(target.tab, target.params);
    } else if (event === 'SIGNED_OUT') {
      const hadSession = Boolean(signedInUserId);
      signedInUserId = null;
      // Removing an invalid startup session is not a deliberate sign-out from
      // an open account. Keep its notification destination for the next login.
      if (!booting && hadSession) {
        pendingAuthRedirect = null;
        bootTarget = null;
        try { sessionStorage.removeItem('pending-route'); } catch {}
      }
      commentNotifications.stop();
      refreshProfileBadge();
      if (!booting) navigate('me');
    }
  });

  const sharedActivityId = new URLSearchParams(window.location.search).get('activity');
  if (sharedActivityId && isValidActivityId(sharedActivityId)) {
    const saved = window.history.state;
    const from = saved?.tab === 'comments' && saved.params?.activityId === sharedActivityId && saved.params?.from === 'calendar' ? 'calendar' : 'explore';
    bootTarget = { tab: 'comments', params: { activityId: sharedActivityId, from } };
  }
  const sharedPostId = !bootTarget && new URLSearchParams(window.location.search).get('post');
  if (sharedPostId && isValidPostId(sharedPostId)) {
    bootTarget = { tab: 'feed', params: { postId: sharedPostId } };
  }
  if (!bootTarget && new URLSearchParams(window.location.search).get('view') === 'calendar') {
    bootTarget = { tab: 'calendar', params: {} };
  }
  window.addEventListener('popstate', () => {
    const search = new URLSearchParams(window.location.search);
    const popActivity = search.get('activity');
    const popPost = search.get('post');
    if (popActivity && isValidActivityId(popActivity)) {
      const saved = window.history.state;
      const from = saved?.tab === 'comments' && saved.params?.activityId === popActivity && saved.params?.from === 'calendar' ? 'calendar' : 'explore';
      navigate('comments', { activityId: popActivity, from }, { historyMode: 'none' });
    } else if (popPost && isValidPostId(popPost)) {
      navigate('feed', { postId: popPost }, { historyMode: 'none' });
    } else if (search.get('view') === 'calendar') {
      navigate('calendar', {}, { historyMode: 'none' });
    } else {
      navigate('explore', {}, { historyMode: 'none' });
    }
  });
  if (!bootTarget) {
    const createPrefill = parseCreateLinkParams(window.location.search, localDateISO());
    if (createPrefill) {
      const cleanParams = new URLSearchParams(window.location.search);
      for (const key of ['create', 'category', 'categories', 'title', 'description', 'city', 'spot', 'meeting_spot', 'people', 'max_people', 'date', 'time', 'start_time']) {
        cleanParams.delete(key);
      }
      const cleanSearch = cleanParams.toString();
      window.history.replaceState({}, document.title, `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${window.location.hash}`);
      bootTarget = { tab: 'post', params: createPrefill };
    }
  }

  const user = await store.init();
  signedInUserId = user?.id || (await store.getSessionUser())?.id || null;
  refreshProfileBadge();
  navButtons.forEach(btn => { btn.disabled = false; });
  profileButton.disabled = false;
  if (calendarButton) calendarButton.disabled = false;
  registerServiceWorker();
  initNativeShell();
  // Push registration may wait for the OS/network. It must never gate opening
  // the app; a launch notification can still navigate once its listener runs.
  initNativeNotifications({ store, onOpenActivity: (activityId, { kind, postId } = {}) => {
    const target = ['post_published', 'post_approval_requested'].includes(kind)
      ? { tab: 'feed', params: { postId } }
      : { tab: 'comments', params: { activityId, from: kind === 'activity_created' ? 'explore' : 'active', focusComments: !kind || kind === 'comment' } };
    if (booting) bootTarget = target;
    else navigate(target.tab, target.params);
  } }).catch(() => {});
  booting = false;
  const target = bootTarget || (signedInUserId && pendingAuthRedirect) || { tab: 'explore', params: {} };
  if (signedInUserId) {
    pendingAuthRedirect = null;
    try { sessionStorage.removeItem('pending-route'); } catch {}
  }
  await navigate(target.tab, target.params || {}, { historyMode: 'replace' });
  await commentNotifications.start().catch(() => {});
}

bootstrap().catch(error => {
  bottomNav.classList.add('hidden');
  profileButton.classList.add('hidden');
  calendarButton?.classList.add('hidden');
  const restoring = error?.code === 'SESSION_RESTORE_RETRYABLE';
  const connection = restoring && ['network', 'timeout'].includes(error.reason);
  const message = connection ? 'Could not connect to restore your sign-in. Check your connection and try again.'
    : restoring ? 'Could not restore your sign-in yet. Try again.' : 'Could not open the app. Try again.';
  viewEl.innerHTML = `<div class="card stack-md"><p role="alert">${message}</p><button class="btn btn-primary" id="retry-start">Try again</button></div>`;
  // Reload keeps saved credentials while giving the SDK a fresh refresh attempt.
  document.getElementById('retry-start').onclick = () => window.location.reload();
});

