const TOKEN_KEY = 'wannajoin_push_token';
let configuredStore = null;
let openActivity = () => {};
let listeners = [];
let initialized = false;
let registrationTask = null;

const plugin = () => globalThis.window?.Capacitor?.isNativePlatform?.()
  ? window.Capacitor.Plugins?.PushNotifications : null;
const platform = () => window.Capacitor.getPlatform();
function savedToken() { try { return JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null'); } catch { return null; } }
function rememberToken(value) { try { localStorage.setItem(TOKEN_KEY, JSON.stringify(value)); } catch { /* Registration still works for this session. */ } }
let currentToken = null;

export async function initNativeNotifications({ store, onOpenActivity }) {
  configuredStore = store;
  openActivity = onOpenActivity || (() => {});
  const push = plugin();
  if (!push || initialized) return;
  currentToken = savedToken();
  listeners = await Promise.all([
    push.addListener('registration', token => {
      currentToken = { platform: platform(), token: token.value };
      rememberToken(currentToken);
      registrationTask = store.getSessionUser().then(user => user ? store.registerPushDevice(currentToken) : null)
        .catch(() => { /* Retried on the next registration/foreground event. */ });
    }),
    push.addListener('registrationError', () => { registrationTask = null; }),
    push.addListener('pushNotificationReceived', () => { store.notify?.(); }),
    push.addListener('pushNotificationActionPerformed', event => {
      const data = event?.notification?.data || {};
      if (typeof data.activity_id === 'string' && /^[0-9a-f-]{36}$/i.test(data.activity_id)) {
        openActivity(data.activity_id);
      }
    }),
  ]);
  initialized = true;
  if (platform() === 'android') {
    await push.createChannel({ id: 'activity-comments', name: 'Activity comments', importance: 4, visibility: 0 }).catch(() => {});
  }
  const permission = await push.checkPermissions();
  if (permission.receive === 'granted' && await store.getSessionUser()) await push.register();
}

// Invoke only following Join/Create (or an explicit enable-notifications action).
export async function registerPushAfterJoin(store = configuredStore) {
  const push = plugin();
  if (!push || !store || store.isDemoMode?.()) return { status: 'unavailable' };
  if (!(await store.getSessionUser())) return { status: 'signed-out' };
  if (!initialized) await initNativeNotifications({ store, onOpenActivity: openActivity });
  let permission = await push.checkPermissions();
  if (permission.receive === 'prompt' || permission.receive === 'prompt-with-rationale') {
    permission = await push.requestPermissions();
  }
  if (permission.receive !== 'granted') return { status: 'denied' };
  await push.register();
  return { status: 'registered' };
}

// Called while the account session is still valid, before signing out.
export async function unregisterNativeNotifications(store = configuredStore) {
  const push = plugin();
  if (!push || !store) return;
  if (registrationTask) await registrationTask;
  const token = currentToken || savedToken();
  if (token) await store.unregisterPushDevice(token);
  await push.removeAllDeliveredNotifications().catch(() => {});
  await push.unregister();
  currentToken = null;
  try { localStorage.removeItem(TOKEN_KEY); } catch { /* No stored token. */ }
}

export async function cleanupNativeNotifications() {
  await Promise.all(listeners.map(listener => listener.remove()));
  listeners = [];
  initialized = false;
  configuredStore = null;
  registrationTask = null;
  currentToken = null;
}
