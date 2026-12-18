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
            'Open your device Settings → Apps → Wanna Join? → Permissions, allow Location, then tap Retry GPS Lock.',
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
        accuracy: Math.round(pos.coords.accuracy || 0),
      };
    } catch (err) {
      if (err?.code === 'PERMISSION_DENIED') throw err;
      throw {
        code: 'POSITION_UNAVAILABLE',
        title: 'Could not determine your GPS position',
        recovery:
          'Make sure device Location Services / GPS are turned on for Wanna Join? and tap Retry GPS Lock.',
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
          accuracy: Math.round(pos.coords.accuracy || 0),
        });
      },
      (err) => {
        if (err.code === 1) {
          reject({
            code: 'PERMISSION_DENIED',
            title: 'Location permission was denied',
            recovery:
              'Click the lock/settings icon in your browser address bar, set Location to "Allow", then tap Retry GPS Lock.',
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
            recovery: 'Signal was too slow to lock within 12 seconds. Tap Retry GPS Lock to try again.',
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
  const jitter = () => (Math.random() - 0.5) * 0.008;
  return {
    lat: Number((base.lat + jitter()).toFixed(6)),
    lng: Number((base.lng + jitter()).toFixed(6)),
    accuracy: 12,
    simulated: true,
  };
}

/**
 * Open live camera preview into a <video> element.
 * Prefers rear camera for photographing the person you are meeting.
 */
export async function startCameraStream(videoEl) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw {
      code: 'UNSUPPORTED',
      title: 'Camera API unavailable',
      recovery:
        'Camera access requires HTTPS (or localhost) in a modern browser. Check your URL or browser permissions.',
    };
  }

  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    });
  } catch (err) {
    if (err.name === 'OverconstrainedError' || err.name === 'ConstraintNotSatisfiedError') {
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    } else {
      throw mapCameraError(err);
    }
  }

  if (videoEl) {
    videoEl.srcObject = stream;
    await videoEl.play().catch(() => {});
  }
  return stream;
}

function mapCameraError(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      code: 'PERMISSION_DENIED',
      title: 'Camera permission was denied',
      recovery:
        'Open your browser site settings (lock icon near the URL), allow Camera access, then tap Retry Camera.',
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      code: 'NO_CAMERA',
      title: 'No camera device found',
      recovery: 'Connect or enable a camera on this device and tap Retry Camera.',
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      code: 'CAMERA_BUSY',
      title: 'Camera is in use by another app',
      recovery: 'Close other apps or tabs using your camera, then tap Retry Camera.',
    };
  }
  if (name === 'SecurityError') {
    return {
      code: 'INSECURE_CONTEXT',
      title: 'Camera blocked on insecure origin',
      recovery: 'Serve Wanna Join? over HTTPS or http://localhost to enable live camera capture.',
    };
  }
  return {
    code: 'CAMERA_ERROR',
    title: 'Could not start camera',
    recovery: err?.message || 'Check your device camera permissions and try again.',
  };
}

export function stopCameraStream(stream) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore track stop errors during cleanup
    }
  }
}

/**
 * Capture a JPEG frame from the active <video> element.
 */
export function captureVideoFrame(videoEl) {
  const w = videoEl.videoWidth || 640;
  const h = videoEl.videoHeight || 480;
  const scale = Math.min(1, 960 / w);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);

  const ctx = canvas.getContext('2d');
  ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

  return canvasToJpeg(canvas);
}

/**
 * Demo-Mode-only synthetic capture when testing without a physical camera.
 */
export function createDemoSimulatedPhoto(partnerName, city) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');

  // Calm dark forest gradient card
  const grad = ctx.createLinearGradient(0, 0, 640, 480);
  grad.addColorStop(0, '#234730');
  grad.addColorStop(1, '#1F2923');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 640, 480);

  // Inner frame
  ctx.strokeStyle = '#F4C7AB';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, 592, 432);

  // Minimalist icon circle
  ctx.fillStyle = 'rgba(244, 199, 171, 0.16)';
  ctx.beginPath();
  ctx.arc(320, 175, 58, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#F4C7AB';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(320, 175, 42, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#FAF8F5';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DEMO SAFETY VAULT CAPTURE', 320, 275);

  ctx.fillStyle = '#F4C7AB';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText(`Meeting: ${partnerName || 'Meetup Partner'} · ${city || 'In-person'}`, 320, 312);

  ctx.fillStyle = '#C9D3CC';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`Simulated camera check-in · ${new Date().toLocaleTimeString()}`, 320, 346);
  ctx.fillText('Private vault only · Auto-expires in 48h unless flagged', 320, 376);

  return canvasToJpeg(canvas);
}

function canvasToJpeg(canvas) {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        resolve({ blob, dataUrl });
      },
      'image/jpeg',
      0.82
    );
  });
}

