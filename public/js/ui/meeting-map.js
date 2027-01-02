import { attachAddressAutocomplete } from '../address-search.js';
import { requestLiveGPS } from '../safety.js';
import { getAreaFilter, cityCoordinates } from '../distance-filter.js';

const OSLO = { lat: 59.9139, lng: 10.7522 };
let leafletTask;

function stylesheet(path) {
  return new Promise((resolve, reject) => {
    const href = new URL(path, import.meta.url).href;
    const existing = document.querySelector(`link[href="${href}"]`);
    if (existing?.sheet) return resolve();
    const link = existing || document.createElement('link');
    link.rel = 'stylesheet'; link.href = href;
    link.onload = resolve;
    link.onerror = () => { link.remove(); reject(new Error('Could not open the map. Please try again.')); };
    if (!existing) document.head.append(link);
  });
}

async function loadLeaflet() {
  if (!leafletTask) leafletTask = Promise.all([
    import('../../vendor/leaflet/leaflet.js'),
    stylesheet('../../vendor/leaflet/leaflet.css'),
    stylesheet('../../meeting-map.css'),
  ]).then(() => window.L).catch(error => { leafletTask = null; throw error; });
  return leafletTask;
}

function validMeetingPoint(point) {
  return point && Number.isFinite(point.lat) && Number.isFinite(point.lng) && Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180;
}

export async function chooseMeetingPoint({ initialPin, city = '', ctx, isCurrent = () => true }) {
  const L = await loadLeaflet();
  if (!isCurrent()) return undefined;
  return new Promise(resolve => {
    let selected = validMeetingPoint(initialPin) ? { ...initialPin } : null;
    let selectedMeta = null;
    let closed = false, locating = false, marker;
    const searchAbort = new AbortController();
    ctx.showModal(`<div id="meeting-map-picker" class="stack-sm">
      <h3 class="modal-title" id="meeting-map-title">Choose meeting point</h3>
      <p class="hint compact-copy">Search an address or tap the map to place a pin.</p>
      <div class="address-input-wrap">
        <input id="meeting-map-search" class="input" type="search" placeholder="Search address or place…" autocomplete="off" aria-label="Search address or place" />
      </div>
      <div id="meeting-map-canvas" class="meeting-map-canvas" role="application" aria-label="Meeting point map. Use arrow keys to move, plus or minus to zoom, and Enter to place a pin."></div>
      <p id="meeting-map-error" class="hint comments-error hidden" role="alert"></p>
      <button type="button" id="meeting-map-locate" class="btn btn-outline btn-sm">Use my location</button>
      <div class="row-between meeting-map-actions"><button type="button" id="meeting-map-cancel" class="btn btn-outline">Cancel</button><button type="button" id="meeting-map-confirm" class="btn btn-primary" ${selected ? '' : 'disabled'}>Use this pin</button></div>
    </div>`);
    const picker = document.getElementById('meeting-map-picker');
    const dialog = picker.closest('[role="dialog"]');
    dialog.classList.add('meeting-map-dialog');
    dialog.setAttribute('aria-labelledby', 'meeting-map-title');
    const canvas = picker.querySelector('#meeting-map-canvas');
    const confirm = picker.querySelector('#meeting-map-confirm');
    const locate = picker.querySelector('#meeting-map-locate');
    const error = picker.querySelector('#meeting-map-error');
    const savedArea = getAreaFilter();
    const fallbackCenter = cityCoordinates(city) || (validMeetingPoint(savedArea) ? { lat: savedArea.lat, lng: savedArea.lng } : OSLO);
    const map = L.map(canvas, { scrollWheelZoom: true, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }).setView(selected || fallbackCenter, selected ? 16 : 12);
    // Tiles use ordinary browser HTTP caching; never prefetch or cache them in
    // the app's service worker. Native app identification is set in Capacitor.
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, keepBuffer: 0, updateWhenIdle: true,
      referrerPolicy: window.Capacitor?.isNativePlatform?.() ? 'no-referrer' : 'origin',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>',
    }).on('tileerror', () => {
      if (closed) return;
      error.textContent = 'Map could not load. Check your connection, or use a written meeting place.';
      error.classList.remove('hidden');
    }).addTo(map);
    const icon = L.divIcon({ className: 'meeting-map-marker', iconSize: [28, 38], iconAnchor: [14, 38],
      html: '<svg viewBox="0 0 28 38" aria-hidden="true"><path d="M14 1a13 13 0 0 0-13 13c0 10 13 23 13 23s13-13 13-23A13 13 0 0 0 14 1Z"/><circle cx="14" cy="14" r="5"/></svg>' });
    function select(point, meta = null) {
      if (closed || !validMeetingPoint(point)) return;
      selected = { lat: point.lat, lng: point.lng };
      selectedMeta = meta;
      if (marker) marker.setLatLng(selected);
      else {
        marker = L.marker(selected, { icon, draggable: true, title: 'Meeting point', alt: 'Meeting point' }).addTo(map);
        marker.on('dragend', () => select(marker.getLatLng().wrap(), null));
      }
      confirm.disabled = false;
    }
    const searchInput = picker.querySelector('#meeting-map-search');
    if (searchInput) {
      attachAddressAutocomplete(searchInput, {
        mode: 'place',
        getCity: () => city,
        getBias: () => {
          const center = map.getCenter();
          return { lat: center.lat, lng: center.lng };
        },
        signal: searchAbort.signal,
        onSelect: (item) => {
          searchInput.value = item.spotLabel;
          select({ lat: item.lat, lng: item.lng }, { label: item.spotLabel, city: item.city });
          map.setView([item.lat, item.lng], 16, { animate: false });
        },
      });
    }
    if (selected) select(selected, null);
    map.on('click', event => select(event.latlng.wrap(), null));
    canvas.addEventListener('keydown', event => {
      if (event.target === canvas && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); select(map.getCenter().wrap(), null); }
    });
    function finish(value, close = true) {
      if (closed) return;
      closed = true; searchAbort.abort(); observer.disconnect(); document.removeEventListener('keydown', keyboard);
      map.remove();
      if (close && picker.isConnected) ctx.closeModal();
      resolve(value);
    }
    function keyboard(event) {
      if (event.key === 'Escape') { event.preventDefault(); finish(undefined); }
      if (event.key !== 'Tab') return;
      const focusable = [...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), a[href], [tabindex="0"]')];
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    // Backdrop dismissal, Android Back, and navigation all use the shared
    // modal close. Dispose the map and ignore any later GPS response too.
    const observer = new MutationObserver(() => { if (!picker.isConnected) finish(undefined, false); });
    observer.observe(document.getElementById('modal-root'), { childList: true, subtree: true });
    document.addEventListener('keydown', keyboard);
    picker.querySelector('#meeting-map-cancel').onclick = () => finish(undefined);
    confirm.onclick = () => { if (selected) finish({ ...selected, ...(selectedMeta || {}) }); };
    locate.onclick = async () => {
      if (locating) return;
      locating = true; locate.disabled = true; locate.textContent = 'Getting location…'; error.classList.add('hidden');
      try {
        const point = await requestLiveGPS();
        if (closed || !isCurrent()) return;
        if (!validMeetingPoint(point)) throw new Error('Could not determine your location. Try again.');
        select(point); map.setView(point, 16, { animate: false });
      } catch (failure) {
        if (closed) return;
        error.textContent = [failure.title || failure.message || 'Could not get your location.', failure.recovery].filter(Boolean).join('. ');
        error.classList.remove('hidden');
      } finally {
        locating = false;
        if (!closed) { locate.disabled = false; locate.textContent = 'Use my location'; }
      }
    };
    canvas.focus();
  });
}
