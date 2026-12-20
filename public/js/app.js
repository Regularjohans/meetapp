import { store } from './store.js';
import { renderExplore } from './ui/explore.js';
import { renderPost } from './ui/post.js';
import { renderActive, cleanupActiveResources } from './ui/active.js';
import { renderFeed } from './ui/feed.js';
import { renderMe } from './ui/me.js';
import { registerNativeAuth } from './auth.js';
import { escapeHtml } from './constants.js';

const viewEl = document.getElementById('app-view');
const modeBadgeEl = document.getElementById('mode-badge');
const modalRoot = document.getElementById('modal-root');
const toastRoot = document.getElementById('toast-root');
const activeTabDot = document.getElementById('active-tab-dot');
const navButtons = Array.from(document.querySelectorAll('.nav-tab'));

let currentTab = 'explore';
let pendingAuthRedirectTab = null;

const ROUTES = {
  explore: renderExplore,
  post: renderPost,
  active: renderActive,
  feed: renderFeed,
  me: renderMe,
};

function showToast(message, isDanger = false) {
  const toast = document.createElement('div');
  toast.className = `toast ${isDanger ? 'toast-danger' : ''}`;
  toast.textContent = message;
  toastRoot.replaceChildren(toast);
  setTimeout(() => {
    toast.remove();
  }, 3400);
}

function showModal(html) {
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-card" role="dialog" aria-modal="true">
        ${html}
      </div>
    </div>
  `;
  const backdrop = document.getElementById('modal-backdrop');
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });
}

function closeModal() {
  modalRoot.innerHTML = '';
}

async function updateActiveBadge() {
  try {
    const activities = await store.listActivities();
    const hasPendingOrActive = activities.some(
      (a) => a.my_participation && (a.status === 'active' || a.status === 'open')
    );
    activeTabDot.classList.toggle('hidden', !hasPendingOrActive);
  } catch {
    activeTabDot.classList.add('hidden');
  }
}

async function navigate(tab, params = {}) {
  if (!ROUTES[tab]) tab = 'explore';
  if (currentTab === 'active' && tab !== 'active') {
    cleanupActiveResources();
  }
  currentTab = tab;

  for (const btn of navButtons) {
    const active = btn.getAttribute('data-tab') === (tab === 'feed' ? 'active' : tab);
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-current', active ? 'page' : 'false');
  }

  const ctx = {
    navigate,
    params,
    requireAuth: (returnTab) => {
      pendingAuthRedirectTab = returnTab || currentTab;
      navigate('me');
    },
    showToast,
    showModal,
    closeModal,
  };

  try {
    await ROUTES[tab](viewEl, ctx);
    window.scrollTo(0, 0);
    await updateActiveBadge();
  } catch (err) {
    viewEl.innerHTML = `
      <div class="card-danger stack-sm">
        <strong>Something went wrong</strong>
        <span class="hint" style="color:var(--text);">${escapeHtml(err?.message || 'Unable to load view.')}</span>
      </div>
    `;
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
    plugins.StatusBar.setStyle({ style: 'LIGHT' }).catch(() => {});
    plugins.StatusBar.setBackgroundColor({ color: '#FAF8F5' }).catch(() => {});
  }

  if (plugins.App) {
    registerNativeAuth(store, (message) => showToast(message, true))
      .catch(() => showToast('Could not prepare sign-in. Please restart the app.', true));

    plugins.App.addListener('backButton', () => {
      if (document.getElementById('modal-backdrop')) {
        closeModal();
        return;
      }
      if (currentTab !== 'explore') {
        navigate('explore');
        return;
      }
      plugins.App.exitApp().catch(() => {});
    }).catch(() => {});
  }
}

async function bootstrap() {
  const isDemo = store.isDemoMode();
  modeBadgeEl.textContent = 'Demo';
  modeBadgeEl.classList.toggle('hidden', !isDemo);
  modeBadgeEl.classList.toggle('mode-demo', isDemo);
  modeBadgeEl.classList.toggle('mode-live', !isDemo);

  navButtons.forEach((btn) => {
    btn.disabled = true;
    btn.addEventListener('click', () => {
      navigate(btn.getAttribute('data-tab'));
    });
  });

  store.subscribe(() => {
    updateActiveBadge();
  });

  store.onAuthChange((event, user) => {
    if (event === 'SIGNED_IN' && user) {
      const target = pendingAuthRedirectTab || currentTab;
      pendingAuthRedirectTab = null;
      showToast('Signed in! Welcome to Wanna Join?');
      navigate(target);
    } else if (event === 'SIGNED_OUT') {
      navigate(currentTab);
    }
  });

  await store.init();
  navButtons.forEach(btn => { btn.disabled = false; });
  registerServiceWorker();
  initNativeShell();
  await navigate('explore');
}

bootstrap().catch(() => {
  viewEl.innerHTML = '<div class="card stack-md"><p>Could not open Wanna Join? Check your connection and try again.</p><button class="btn btn-primary" id="retry-start">Try Again</button></div>';
  document.getElementById('retry-start').onclick = () => window.location.reload();
});

