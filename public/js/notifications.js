const TOKEN_KEY = 'wannajoin_push_token';
let configuredStore = null;
let openActivity = () => {};
let listeners = [];
let initialized = false;
let registrationTask = null;
let refreshTask = null;
let registrationGeneration = 0;
let suspended = false;
const NOTIFICATION_KINDS = new Set(['comment', 'activity_updated', 'activity_liked', 'activity_joined', 'activity_created', 'post_published', 'post_approval_requested']);
const notificationId = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value : null;

const plugin = () => globalThis.window?.Capacitor?.isNativePlatform?.()
  ? window.Capacitor.Plugins?.PushNotifications : null;
const platform = () => window.Capacitor.getPlatform();
function savedToken() { try { return JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null'); } catch { return null; } }
function rememberToken(value) { try { localStorage.setItem(TOKEN_KEY, JSON.stringify(value)); } catch { /* Registration still works for this session. */ } }
let currentToken = null;

// Profile can show permission status without prompting or changing device registration.
export async function getNativeNotificationStatus(store = configuredStore) {
  const push = plugin();
  if (!push || !store || store.isDemoMode?.()) return { status: 'unavailable' };
  if (!(await store.getSessionUser())) return { status: 'signed-out' };
  try {
    const { receive } = await push.checkPermissions();
    return { status: ['granted', 'prompt', 'prompt-with-rationale', 'denied'].includes(receive) ? receive : 'unavailable' };
  } catch {
    return { status: 'unavailable' };
  }
}

function bindToken(token) {
  if (suspended || !configuredStore) return Promise.resolve();
  const version = registrationGeneration;
  const store = configuredStore;
  registrationTask = (registrationTask || Promise.resolve()).catch(() => {}).then(async () => {
    if (suspended || version !== registrationGeneration) return;
    const user = await store.getSessionUser();
    if (user && !suspended && version === registrationGeneration) await store.registerPushDevice(token);
  }).catch(() => { /* The saved token is retried on sign-in or foreground. */ });
  return registrationTask;
}

// Refresh an existing permission grant; never display a permission prompt here.
export async function refreshNativeNotifications(store = configuredStore, { resume = false } = {}) {
  const push = plugin();
  if (!push || !store || store.isDemoMode?.() || !initialized) return { status: 'unavailable' };
  if (resume) suspended = false;
  if (suspended) return { status: 'signed-out' };
  if (refreshTask) return refreshTask;
  const version = registrationGeneration;
  refreshTask = (async () => {
    const permission = await push.checkPermissions();
    if (permission.receive !== 'granted') return { status: permission.receive };
    if (!(await store.getSessionUser()) || suspended || version !== registrationGeneration) return { status: 'signed-out' };
    // Retry a previous backend binding even if the OS does not issue a new token event.
    if (currentToken) await bindToken(currentToken);
    if (suspended || version !== registrationGeneration) return { status: 'signed-out' };
    await push.register();
    if (registrationTask) await registrationTask;
    return { status: 'registered' };
  })();
  try { return await refreshTask; }
  finally { refreshTask = null; }
}

export async function initNativeNotifications({ store, onOpenActivity }) {
  configuredStore = store;
  openActivity = onOpenActivity || (() => {});
  const push = plugin();
  if (!push || initialized) return;
  suspended = false;
  currentToken = savedToken();
  listeners = await Promise.all([
    push.addListener('registration', token => {
      if (suspended) return;
      currentToken = { platform: platform(), token: token.value };
      rememberToken(currentToken);
      bindToken(currentToken);
    }),
    push.addListener('registrationError', () => {}),
    push.addListener('pushNotificationReceived', () => { configuredStore?.notify?.(); }),
    push.addListener('pushNotificationActionPerformed', event => {
      const data = event?.notification?.data || {};
      const kind = NOTIFICATION_KINDS.has(data.notification_kind) ? data.notification_kind : 'comment';
      const activityId = notificationId(data.activity_id);
      const postId = notificationId(data.post_id);
      if (kind === 'post_published' || kind === 'post_approval_requested') {
        if (postId) openActivity(activityId, { kind, postId });
      } else if (activityId) openActivity(activityId, { kind });
    }),
  ]);
  const app = window.Capacitor.Plugins?.App;
  if (app) listeners.push(await app.addListener('appStateChange', state => {
    if (state.isActive) refreshNativeNotifications().catch(() => {});
  }));
  initialized = true;
  if (platform() === 'android') {
    await push.createChannel({ id: 'activity-comments', name: 'Activity updates', importance: 4, visibility: 0 }).catch(() => {});
  }
  await refreshNativeNotifications(store);
}

// Invoke after a deliberate Join/Create/Like/Comment or enable-notifications action.
export async function registerPushAfterJoin(store = configuredStore) {
  const push = plugin();
  if (!push || !store || store.isDemoMode?.()) return { status: 'unavailable' };
  if (!(await store.getSessionUser())) return { status: 'signed-out' };
  if (typeof store.getNotificationPreferences === 'function') {
    try {
      const preferences = await store.getNotificationPreferences();
      if (typeof preferences?.enabled !== 'boolean') return { status: 'unavailable' };
      if (!preferences.enabled) return { status: 'disabled' };
    } catch {
      return { status: 'unavailable' };
    }
  }
  if (!initialized) await initNativeNotifications({ store, onOpenActivity: openActivity });
  let permission = await push.checkPermissions();
  if (permission.receive === 'prompt' || permission.receive === 'prompt-with-rationale') {
    permission = await push.requestPermissions();
  }
  if (permission.receive !== 'granted') return { status: 'denied' };
  return refreshNativeNotifications(store, { resume: true });
}

// Called while the account session is still valid, before signing out.
export async function unregisterNativeNotifications(store = configuredStore) {
  const push = plugin();
  if (!push || !store) return;
  suspended = true;
  registrationGeneration++;
  try {
    if (refreshTask) await refreshTask.catch(() => {});
    if (registrationTask) await registrationTask;
    const token = currentToken || savedToken();
    if (token) await store.unregisterPushDevice(token);
    await push.removeAllDeliveredNotifications().catch(() => {});
    await push.unregister();
    currentToken = null;
    try { localStorage.removeItem(TOKEN_KEY); } catch { /* No stored token. */ }
  } catch (err) {
    suspended = false;
    throw err;
  }
}

export async function cleanupNativeNotifications() {
  suspended = true;
  registrationGeneration++;
  await Promise.all(listeners.map(listener => listener.remove()));
  listeners = [];
  if (refreshTask) await refreshTask.catch(() => {});
  if (registrationTask) await registrationTask;
  initialized = false;
  configuredStore = null;
  registrationTask = null;
  refreshTask = null;
  currentToken = null;
}
