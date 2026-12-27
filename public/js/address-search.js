const PHOTON_ENDPOINT = 'https://photon.komoot.io/api/';
const MAX_CACHE_ENTRIES = 50;
const DEBOUNCE_MS = 220;
const MAP_PIN_ICON = '<svg class="address-suggest-pin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z"/><circle cx="12" cy="11" r="2.2"/></svg>';

const queryCache = new Map();

function escapeText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function validCoords(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

export function formatPhotonFeature(feature) {
  const coords = feature?.geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  const lng = Number(coords[0]);
  const lat = Number(coords[1]);
  if (!validCoords(lat, lng)) return null;

  const props = feature?.properties || {};
  const streetLine = [props.street, props.housenumber].filter(Boolean).join(' ').trim();
  const city = String(props.city || props.town || props.village || props.municipality || '').trim();
  const district = String(props.district || props.locality || '').trim();
  const state = String(props.state || props.county || '').trim();
  const country = String(props.country || '').trim();
  const name = String(props.name || '').trim();

  const primary = name || streetLine || district || city;
  if (!primary) return null;

  const secondarySet = new Set();
  const secondaryParts = [];
  for (const part of [streetLine, district, city, country]) {
    const clean = String(part || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (key === primary.toLowerCase() || secondarySet.has(key)) continue;
    secondarySet.add(key);
    secondaryParts.push(clean);
  }

  return {
    primary,
    secondary: secondaryParts.join(' · '),
    spotLabel: name || streetLine || primary,
    city,
    state,
    country,
    lat,
    lng,
  };
}

export function parsePhotonResults(geojson, { mode = 'place', limit = 5 } = {}) {
  const features = Array.isArray(geojson?.features) ? geojson.features : [];
  const out = [];
  const seen = new Set();
  for (const feature of features) {
    const parsed = formatPhotonFeature(feature);
    if (!parsed) continue;
    if (mode === 'city') {
      const cityName = parsed.city || parsed.primary;
      const key = `${cityName.toLowerCase()}|${parsed.country.toLowerCase()}`;
      if (!cityName || seen.has(key)) continue;
      seen.add(key);
      const regionParts = [parsed.state, parsed.country]
        .map(v => String(v || '').trim())
        .filter(v => v && v.toLowerCase() !== cityName.toLowerCase());
      out.push({
        ...parsed,
        primary: cityName,
        spotLabel: cityName,
        city: cityName,
        secondary: regionParts.join(', '),
      });
    } else {
      const key = `${parsed.primary.toLowerCase()}|${parsed.secondary.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(parsed);
    }
    if (out.length >= limit) break;
  }
  return out;
}

export async function searchAddresses(query, { bias = null, mode = 'place', limit = 5, signal, fetchImpl = globalThis.fetch } = {}) {
  const q = String(query || '').trim();
  if (q.length < 2 || typeof fetchImpl !== 'function') return [];

  const hasBias = bias && validCoords(Number(bias.lat), Number(bias.lng));
  const biasLat = hasBias ? Number(bias.lat).toFixed(4) : '';
  const biasLng = hasBias ? Number(bias.lng).toFixed(4) : '';
  const cacheKey = `${mode}|${q.toLowerCase()}|${biasLat},${biasLng}|${limit}`;
  if (queryCache.has(cacheKey)) {
    return queryCache.get(cacheKey);
  }

  const params = new URLSearchParams({ q, limit: String(limit + 4) });
  if (hasBias) {
    params.set('lat', biasLat);
    params.set('lon', biasLng);
  }
  const url = `${PHOTON_ENDPOINT}?${params.toString()}`;
  try {
    const response = await fetchImpl(url, { signal, headers: { Accept: 'application/json' } });
    if (!response?.ok) return [];
    const geojson = await response.json();
    const results = parsePhotonResults(geojson, { mode, limit });
    if (queryCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = queryCache.keys().next().value;
      if (oldestKey !== undefined) queryCache.delete(oldestKey);
    }
    queryCache.set(cacheKey, results);
    return results;
  } catch {
    return [];
  }
}

export function attachAddressAutocomplete(inputEl, { mode = 'place', getBias = () => null, onSelect, signal } = {}) {
  if (!inputEl || !inputEl.parentElement) return () => {};
  const host = inputEl.parentElement;
  let listEl = host.querySelector('.address-suggest-list');
  if (!listEl) {
    listEl = document.createElement('div');
    listEl.className = 'address-suggest-list hidden';
    listEl.setAttribute('role', 'listbox');
    host.appendChild(listEl);
  }
  const listId = `${inputEl.id || `addr-${Math.random().toString(36).slice(2, 8)}`}-listbox`;
  listEl.id = listId;
  inputEl.setAttribute('autocomplete', 'off');
  inputEl.setAttribute('role', 'combobox');
  inputEl.setAttribute('aria-autocomplete', 'list');
  inputEl.setAttribute('aria-expanded', 'false');
  inputEl.setAttribute('aria-controls', listId);

  let timer = null;
  let activeFetch = null;
  let items = [];
  let highlighted = -1;
  let suppressNextInput = false;

  const isOpen = () => !listEl.classList.contains('hidden');

  const close = () => {
    items = [];
    highlighted = -1;
    listEl.classList.add('hidden');
    listEl.innerHTML = '';
    inputEl.setAttribute('aria-expanded', 'false');
    inputEl.removeAttribute('aria-activedescendant');
  };

  const syncHighlight = () => {
    const buttons = listEl.querySelectorAll('.address-suggest-item');
    buttons.forEach((btn, idx) => {
      const active = idx === highlighted;
      btn.classList.toggle('is-highlighted', active);
      btn.setAttribute('aria-selected', String(active));
      if (active) inputEl.setAttribute('aria-activedescendant', btn.id);
    });
    if (highlighted < 0) inputEl.removeAttribute('aria-activedescendant');
  };

  const choose = (index) => {
    const item = items[index];
    if (!item) return;
    suppressNextInput = true;
    close();
    onSelect?.(item);
    setTimeout(() => { suppressNextInput = false; }, 0);
  };

  const render = (results) => {
    items = results;
    highlighted = -1;
    if (!items.length) {
      close();
      return;
    }
    listEl.innerHTML = `${items.map((item, idx) => `
      <button type="button" class="address-suggest-item" role="option" id="${listId}-opt-${idx}" aria-selected="false" data-suggest-idx="${idx}">
        ${MAP_PIN_ICON}
        <span class="address-suggest-copy">
          <span class="address-suggest-primary">${escapeText(item.primary)}</span>
          ${item.secondary ? `<span class="address-suggest-secondary">${escapeText(item.secondary)}</span>` : ''}
        </span>
      </button>
    `).join('')}<div class="address-suggest-attr">Addresses via OpenStreetMap</div>`;
    listEl.classList.remove('hidden');
    inputEl.setAttribute('aria-expanded', 'true');
    listEl.querySelectorAll('[data-suggest-idx]').forEach((btn) => {
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        choose(Number(btn.dataset.suggestIdx));
      });
    });
  };

  const cancelPending = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    if (activeFetch) { activeFetch.abort(); activeFetch = null; }
  };

  const onInput = () => {
    if (suppressNextInput) { suppressNextInput = false; return; }
    cancelPending();
    const raw = inputEl.value.trim();
    if (raw.length < 2) {
      close();
      return;
    }
    timer = setTimeout(async () => {
      timer = null;
      if (!inputEl.isConnected || inputEl.value.trim() !== raw) return;
      const controller = new AbortController();
      activeFetch = controller;
      const results = await searchAddresses(raw, { bias: getBias?.(), mode, limit: 5, signal: controller.signal });
      if (activeFetch !== controller || !inputEl.isConnected || document.activeElement !== inputEl) return;
      activeFetch = null;
      if (inputEl.value.trim() !== raw) return;
      render(results);
    }, DEBOUNCE_MS);
  };

  const onKeyDown = (e) => {
    if (!isOpen()) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      highlighted = (highlighted + 1) % items.length;
      syncHighlight();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      highlighted = highlighted <= 0 ? items.length - 1 : highlighted - 1;
      syncHighlight();
    } else if (e.key === 'Enter' && highlighted >= 0) {
      e.preventDefault();
      e.stopPropagation();
      choose(highlighted);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };

  const onBlur = () => {
    setTimeout(() => { if (!host.contains(document.activeElement)) close(); }, 120);
  };

  const onOutsidePointer = (e) => {
    if (!isOpen()) return;
    if (!host.contains(e.target)) close();
  };

  const cleanup = () => {
    cancelPending();
    close();
    inputEl.removeEventListener('input', onInput);
    inputEl.removeEventListener('keydown', onKeyDown);
    inputEl.removeEventListener('blur', onBlur);
    document.removeEventListener('pointerdown', onOutsidePointer);
  };

  inputEl.addEventListener('input', onInput, { signal });
  inputEl.addEventListener('keydown', onKeyDown, { signal });
  inputEl.addEventListener('blur', onBlur, { signal });
  document.addEventListener('pointerdown', onOutsidePointer, { signal });
  signal?.addEventListener('abort', cleanup, { once: true });

  return cleanup;
}
