import { attachAddressAutocomplete } from '../address-search.js';

// Keep the committed form value separate from the search draft. Dismissing a
// search must never change an existing meetup or leave its old pin on new text.
export function mountLocationPicker(input, { mode, icon, getBias, getCity, onSelect, onOpen, signal }) {
  const host = input.parentElement;
  host.classList.add('location-picker');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'location-picker-value';
  button.innerHTML = `${icon}<span class="location-picker-label"></span><span aria-hidden="true">⌄</span>`;
  const label = mode === 'city' ? 'City' : 'Meeting place';
  button.setAttribute('aria-expanded', 'false');
  const panel = document.createElement('div');
  panel.className = 'location-picker-panel hidden';
  panel.id = `${input.id}-picker`;
  button.setAttribute('aria-controls', panel.id);
  const search = document.createElement('input');
  search.type = 'search';
  search.className = 'input';
  search.id = `${input.id}-search`;
  search.maxLength = input.maxLength;
  search.placeholder = mode === 'city' ? 'Search city…' : 'Search address or meeting place…';
  search.setAttribute('aria-label', search.placeholder);
  const searchHost = document.createElement('div');
  searchHost.className = 'address-input-wrap';
  searchHost.append(search);
  const manual = document.createElement('button');
  manual.type = 'button';
  manual.className = 'location-picker-manual hidden';
  panel.append(searchHost, manual);
  input.classList.add('hidden');
  input.tabIndex = -1;
  host.append(button, panel);
  const formLabel = input.closest('.field')?.querySelector('label');
  if (formLabel) formLabel.htmlFor = search.id;
  let searchAbort;
  function refresh() {
    button.querySelector('.location-picker-label').textContent = input.value.trim() || (mode === 'city' ? 'Choose city' : 'Choose a meeting place');
    button.setAttribute('aria-label', `${label}: ${input.value.trim() || 'Choose'}`);
  }
  function close(focus = false) {
    searchAbort?.abort();
    panel.classList.add('hidden');
    button.setAttribute('aria-expanded', 'false');
    if (focus) button.focus({ preventScroll: true });
  }
  function select(item) {
    input.value = item.spotLabel;
    onSelect(item);
    refresh();
    close(true);
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function open() {
    onOpen?.();
    panel.classList.remove('hidden');
    button.setAttribute('aria-expanded', 'true');
    search.value = input.value;
    manual.classList.add('hidden');
    searchAbort?.abort();
    searchAbort = new AbortController();
    attachAddressAutocomplete(search, { mode, getBias, getCity, onSelect: select, signal: searchAbort.signal });
    search.focus({ preventScroll: true });
    search.select();
    if (search.value) search.dispatchEvent(new Event('input'));
  }
  button.addEventListener('click', () => panel.classList.contains('hidden') ? open() : close(), { signal });
  search.addEventListener('input', () => {
    const text = search.value.trim();
    manual.classList.toggle('hidden', !text);
    manual.textContent = mode === 'city' ? `Use “${text}”` : `Use “${text}” without a pin`;
  }, { signal });
  manual.addEventListener('click', () => {
    const text = search.value.trim();
    if (text) select({ spotLabel: text, city: mode === 'city' ? text : '', lat: null, lng: null });
  }, { signal });
  // Capture Escape before autocomplete consumes it.
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); }
  }, { capture: true, signal });
  input.addEventListener('invalid', event => { event.preventDefault(); open(); }, { signal });
  signal?.addEventListener('abort', () => close(), { once: true });
  refresh();
  return { refresh, close, open };
}
