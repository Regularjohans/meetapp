export function isNativeApp() {
  return Boolean(window.Capacitor?.isNativePlatform?.());
}

export function authRedirectUrl() {
  if (!isNativeApp()) return window.location.origin + window.location.pathname;
  return window.Capacitor.getPlatform() === 'android'
    ? 'app.meetapp.mobile://auth-callback'
    : 'app.wannajoin.mobile://auth-callback';
}

export function isAuthCallback(rawUrl) {
  try {
    const url = new URL(rawUrl);
    const expected = new URL(authRedirectUrl());
    return url.protocol === expected.protocol && url.host === expected.host &&
      url.pathname === expected.pathname && !url.username && !url.password;
  } catch {
    return false;
  }
}

// Register before reading the launch URL: callbacks can arrive while the app starts.
export async function registerNativeAuth(store, showError) {
  const app = window.Capacitor?.Plugins?.App;
  if (!isNativeApp() || !app) return;
  let lastUrl = null;
  const handle = async ({ url } = {}) => {
    if (!url || !isAuthCallback(url) || lastUrl === url) return;
    lastUrl = url;
    try {
      await store.handleAuthCallbackUrl(url);
    } catch (err) {
      showError(err.message || 'Could not finish sign-in. Please try again.');
    } finally {
      await window.Capacitor.Plugins.Browser?.close().catch(() => {});
    }
  };
  await app.addListener('appUrlOpen', handle);
  await handle(await app.getLaunchUrl());
}
