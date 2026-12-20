import { DEMO_CITY_COORDS } from './constants.js';

const GPS_OPTIONS = { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 };

function nativeLocationError(code, platform) {
  const permissionRecovery = platform === 'ios'
    ? 'Open Settings → Privacy & Security → Location Services → Wanna Join? → While Using the App. Turn on Precise Location, then try again.'
    : platform === 'android'
      ? 'Open Settings → Apps → Wanna Join? → Permissions → Location. Allow while using the app and turn on Use precise location, then try again.'
      : 'Allow precise location for Wanna Join? in your device Settings, then try again.';
  const servicesRecovery = platform === 'ios'
    ? 'Open Settings → Privacy & Security → Location Services and turn it on, then try again.'
    : 'Turn on Location in your device Settings, then try again.';
  if (code === 'PERMISSION_DENIED' || code === 'OS-PLUG-GLOC-0003') {
    return { code: 'PERMISSION_DENIED', title: 'Location permission was denied', recovery: permissionRecovery };
  }
  if (code === 'PRECISE_LOCATION_REQUIRED') {
    return { code, title: 'Precise location is needed', recovery: permissionRecovery };
  }
  if (code === 'OS-PLUG-GLOC-0008') {
    return { code: 'PERMISSION_RESTRICTED', title: 'Location access is restricted', recovery: 'Allow location access in Screen Time or contact your device administrator, then try again.' };
  }
  if (['OS-PLUG-GLOC-0007', 'OS-PLUG-GLOC-0009'].includes(code)) {
    return { code: 'LOCATION_SERVICES_DISABLED', title: 'Location Services are turned off', recovery: servicesRecovery };
  }
  if (code === 'OS-PLUG-GLOC-0016') {
    return { code: 'LOCATION_SETTINGS_ERROR', title: 'Check your location settings', recovery: servicesRecovery };
  }
  if (code === 'TIMEOUT' || code === 'OS-PLUG-GLOC-0010') {
    return { code: 'TIMEOUT', title: 'GPS lock timed out', recovery: 'Move near a window or outdoors, then try again.' };
  }
  if (['UNSUPPORTED', 'UNIMPLEMENTED', 'UNAVAILABLE'].includes(code)) {
    return { code: 'UNSUPPORTED', title: 'Location unavailable in this app', recovery: 'Close and reopen Wanna Join?, then try again. If it continues, update the app.' };
  }
  return { code: 'POSITION_UNAVAILABLE', title: 'Could not determine your GPS position', recovery: 'Move near a window or outdoors, then try again.' };
}

async function nativePosition(geolocation) {
  let timer;
  try {
    // Geolocation 7's iOS implementation does not enforce the timeout option.
    // Start this deadline after permission, and ignore safely any late result.
    return await Promise.race([
      geolocation.getCurrentPosition({ ...GPS_OPTIONS }),
      new Promise((_, reject) => { timer = setTimeout(() => reject({ code: 'TIMEOUT' }), GPS_OPTIONS.timeout); }),
    ]);
  } finally { clearTimeout(timer); }
}

/**
 * Request live high-accuracy GPS coordinates via Capacitor Geolocation (native)
 * or navigator.geolocation (web). Throws a structured error with recovery steps.
 */
export async function requestLiveGPS() {
  const capacitor = globalThis.window?.Capacitor;
  const native = capacitor?.isNativePlatform?.();

  if (native) {
    const platform = capacitor.getPlatform?.();
    const capGeo = capacitor.Plugins?.Geolocation;
    if (!capGeo || typeof capGeo.requestPermissions !== 'function' || typeof capGeo.getCurrentPosition !== 'function' ||
      capacitor.isPluginAvailable?.('Geolocation') === false) {
      throw nativeLocationError('UNSUPPORTED', platform);
    }
    try {
      const perms = await capGeo.requestPermissions();
      if (perms?.location === 'denied') {
        throw { code: platform === 'android' && perms.coarseLocation === 'granted' ? 'PRECISE_LOCATION_REQUIRED' : 'PERMISSION_DENIED' };
      }
      const pos = await nativePosition(capGeo);
      return {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
        accuracy: Math.round(pos.coords.accuracy),
        capturedAt: new Date(pos.timestamp).toISOString(),
      };
    } catch (err) {
      throw nativeLocationError(err?.code, platform);
    }
  }

  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject({
        code: 'UNSUPPORTED',
        title: 'Location unavailable in this browser',
        recovery: 'Open Wanna Join? in a modern mobile browser with GPS/Location Services enabled.',
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy),
          capturedAt: new Date(pos.timestamp).toISOString(),
        });
      },
      (err) => {
        if (err.code === 1) {
          reject({
            code: 'PERMISSION_DENIED',
            title: 'Location permission was denied',
            recovery:
              'Click the lock/settings icon in your browser address bar, set Location to "Allow", then tap Try Again.',
          });
        } else if (err.code === 2) {
          reject({
            code: 'POSITION_UNAVAILABLE',
            title: 'Could not determine your GPS position',
            recovery:
              'Make sure device Location Services / GPS are turned on and try stepping near a window or outdoors.',
          });
        } else if (err.code === 3) {
          reject({
            code: 'TIMEOUT',
            title: 'GPS lock timed out',
            recovery: 'Signal was too slow to lock within 12 seconds. Tap Try Again to try again.',
          });
        } else {
          reject({ code: 'POSITION_UNAVAILABLE', title: 'Could not determine your GPS position', recovery: 'Check your browser location settings, then try again.' });
        }
      },
      { ...GPS_OPTIONS }
    );
  });
}

/**
 * Demo-Mode-only realistic GPS coordinates for the selected city.
 */
export function getDemoGPS(city) {
  const base = DEMO_CITY_COORDS[city] || DEMO_CITY_COORDS.Oslo;
  const jitter = () => (Math.random() - 0.5) * 0.0002;
  return {
    lat: Number((base.lat + jitter()).toFixed(6)),
    lng: Number((base.lng + jitter()).toFixed(6)),
    accuracy: 12,
    capturedAt: new Date().toISOString(),
    simulated: true,
  };
}

