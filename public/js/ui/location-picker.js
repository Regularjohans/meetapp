import { attachAddressAutocomplete } from '../address-search.js';

// One visible input is both the current value and the search field. Keep a
// committed snapshot so Escape cancels typing without moving an existing pin.
export function mountLocationPicker(input, { mode, icon, getBias, getCity, onSelect, onOpen, signal }) {
  const host = input.parentElement;
  host.classList.add('location-picker');
  input.classList.add('location-picker-input');
  input.placeholder = mode === 'city' ? 'Search city…' : 'Search address or meeting place…';
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'false');
  const marker = document.createElement('span');
  marker.className = 'location-picker-icon';
  marker.setAttribute('aria-hidden', 'true');
  marker.innerHTML = icon;
  host.prepend(marker);
  let committed = input.value;
  let searchAbort;
  let blurTimer;
  let selecting = false;
  const stop = () => {
    clearTimeout(blurTimer);
    searchAbort?.abort();
    searchAbort = null;
  };
  function commit(item) {
    const value = item?.spotLabel ?? input.value.trim();
    if (!item && value === committed) return;
    input.value = value;
    committed = value;
    onSelect(item ?? { spotLabel: value, city: mode === 'city' ? value : '', lat: null, lng: null });
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function close() {
    stop();
    commit();
  }
  function select(item) {
    stop();
    commit(item);
    selecting = true;
    input.focus({ preventScroll: true });
    selecting = false;
  }
  function open() {
    if (selecting || signal?.aborted) return;
    onOpen?.();
    stop();
    searchAbort = new AbortController();
    attachAddressAutocomplete(input, { mode, getBias, getCity, onSelect: select, signal: searchAbort.signal });
    if (input.value) input.dispatchEvent(new Event('input'));
  }
  input.addEventListener('focus', open, { signal });
  // After selection/Escape the input can stay focused: the next keystroke
  // reattaches autocomplete without requiring another field or tap.
  input.addEventListener('input', () => { if (!searchAbort) open(); }, { signal });
  input.addEventListener('blur', () => {
    blurTimer = setTimeout(() => { if (!host.contains(document.activeElement)) close(); }, 120);
  }, { signal });
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      stop();
      input.value = committed;
    }
  }, { capture: true, signal });
  signal?.addEventListener('abort', stop, { once: true });
  return {
    open,
    close,
    flush: close,
    refresh() { stop(); committed = input.value; },
  };
}
