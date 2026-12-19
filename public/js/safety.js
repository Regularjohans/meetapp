import { DEMO_CITY_COORDS } from './constants.js';

/**
 * Request live high-accuracy GPS coordinates via Capacitor Geolocation (native)
 * or navigator.geolocation (web). Throws a structured error with recovery steps.
 */
export async function requestLiveGPS() {
  const capGeo = window.Capacitor?.isNativePlatform?.()
    ? window.Capacitor?.Plugins?.Geolocation
    : null;

  if (capGeo) {
    try {
      const perms = await capGeo.requestPermissions();
      if (perms?.location === 'denied') {
        throw {
          code: 'PERMISSION_DENIED',
          title: 'Location permission was denied',
          recovery:
            'Open your device Settings → Apps → Wanna Join? → Permissions, allow Location, then tap Try Again.',
        };
      }
      const pos = await capGeo.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      });
      return {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
        accuracy: Math.round(pos.coords.accuracy),
        capturedAt: new Date(pos.timestamp).toISOString(),
      };
    } catch (err) {
      if (err?.code === 'PERMISSION_DENIED') throw err;
      throw {
        code: 'POSITION_UNAVAILABLE',
        title: 'Could not determine your GPS position',
        recovery:
          'Make sure device Location Services / GPS are turned on for Wanna Join? and tap Try Again.',
      };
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
        } else {
          reject({
            code: 'TIMEOUT',
            title: 'GPS lock timed out',
            recovery: 'Signal was too slow to lock within 12 seconds. Tap Try Again to try again.',
          });
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      }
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

