import { DISCOVERY_CATEGORIES, HIDDEN_CATEGORIES, MAX_CATEGORY_LENGTH, escapeHtml } from '../constants.js';
import { getCategoryTone, normalizeCategoryTag, searchCategories } from '../categories.js';
import { HELP_REQUEST_TAG, isHelpRequest } from '../activity-intent.js';
import { renderCategoryDot, renderCategoryWheel, renderSelectedCategoryPill, renderWheelPill } from './category-wheel.js';
import { mountLoopingCategoryStrip } from './looping-category-strip.js';
import { registerCategoryPickerCleanup } from './category-picker.js';

const key = value => String(value || '').trim().toLowerCase();
const hidden = new Set([...HIDDEN_CATEGORIES].map(key));
const dictionary = new Map(DISCOVERY_CATEGORIES.filter(category => !hidden.has(key(category))).map(category => [key(category), category]));
const candidateTag = query => normalizeCategoryTag(String(query || '').replace(/^\s*#+/, '').trim());
const SEARCH_ICON = '<svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
const CLOSE_ICON = '<svg class="icon-svg icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';

export function getCreateCategoryChoices(query, selected = new Set(), { limit = 8, extraCategories = [] } = {}) {
  const raw = String(query || '').trim();
  const maximum = Math.max(0, Math.floor(Number(limit) || 0));
  if (!raw || !maximum) return [];
  const candidate = candidateTag(raw);
  if (candidate && isHelpRequest({ categories: [candidate] })) {
    return [{ value: HELP_REQUEST_TAG, custom: false, intent: true }];
  }
  const selectedKeys = new Set([...selected].map(key));
  const extras = extraCategories.map(normalizeCategoryTag).filter(Boolean);
  const matches = searchCategories(raw.replace(/^#+/, '').trim(), extras).filter(category => !selectedKeys.has(key(category)) && !hidden.has(key(category)) && !isHelpRequest({ categories: [category] }));
  const custom = candidate && !dictionary.has(key(candidate)) && !extras.some(category => key(category) === key(candidate)) && !hidden.has(key(candidate)) && !selectedKeys.has(key(candidate));
  const choices = matches.slice(0, maximum - Number(Boolean(custom))).map(value => ({ value, custom: false, intent: false }));
  if (custom) choices.push({ value: candidate, custom: true, intent: false });
  return choices;
}

/** Create assigns real category tags; its caller owns the selected Set and Help intent. */
export function mountCreateCategoryInput(container, {
  id, selected, limit = () => Infinity, onChange = () => {}, onIntent = () => false, signal: parentSignal,
}) {
  const controller = new AbortController();
  const { signal } = controller;
  const unregister = registerCategoryPickerCleanup(() => controller.abort());
  const destroy = () => { controller.abort(); unregister(); };
  parentSignal?.addEventListener('abort', destroy, { once: true, signal });
  signal.addEventListener('abort', unregister, { once: true });
  container.classList.add('create-category-input');
  container.innerHTML = `
    <div class="search-bar-wrap discovery-search create-category-search">
      <label for="${id}-search" class="sr-only">Search or add a category</label>
      ${SEARCH_ICON}
      <input id="${id}-search" class="input search-input" type="search" placeholder="Search or add a category" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}-suggestions" aria-describedby="${id}-error" />
      <button type="button" class="search-clear-btn hidden" data-category-search-clear aria-label="Clear category search">${CLOSE_ICON}</button>
      <div id="${id}-suggestions" class="discovery-search-suggestions hidden" role="listbox" aria-label="Matching categories"></div>
    </div>
    <div data-create-category-wheel></div>
    <div class="category-selection create-category-selection hidden" data-category-selection aria-label="Selected categories"></div>
    <p class="hint comments-error compact-copy hidden" id="${id}-error" data-create-category-error role="status"></p>`;
  const input = container.querySelector(`#${id}-search`);
  const searchWrap = container.querySelector('.create-category-search');
  const clearButton = container.querySelector('[data-category-search-clear]');
  const options = container.querySelector(`#${id}-suggestions`);
  const selection = container.querySelector('[data-category-selection]');
  const error = container.querySelector('[data-create-category-error]');
  const wheelHost = container.querySelector('[data-create-category-wheel]');
  const knownCustom = new Map([...selected].filter(category => !dictionary.has(key(category)) && !hidden.has(key(category)) && !isHelpRequest({ categories: [category] })).map(category => [key(category), category]));
  let wheel;
  let wheelController;
  let wheelOffset = 0;
  function mountWheel() {
    wheelController?.abort();
    wheelController = new AbortController();
    wheelHost.innerHTML = renderCategoryWheel({ id: `${id}-wheel`, pills: [...dictionary.values(), ...knownCustom.values()].filter(category => !isHelpRequest({ categories: [category] })).map(category => renderWheelPill(category)).join('') });
    wheel = mountLoopingCategoryStrip(wheelHost.querySelector(`#${id}-wheel`), {
      signal: wheelController.signal, offset: wheelOffset, onScroll: offset => { wheelOffset = offset; },
    });
  }
  signal.addEventListener('abort', () => wheelController?.abort(), { once: true });
  mountWheel();
  let choices = [];
  let activeChoice = -1;
  let dismissed = false;

  function showError(message = '') {
    error.textContent = message;
    error.classList.toggle('hidden', !message);
  }
  function closeSuggestions() {
    choices = [];
    activeChoice = -1;
    options.innerHTML = '';
    options.classList.add('hidden');
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }
  function renderSuggestions() {
    clearButton.classList.toggle('hidden', !input.value);
    if (dismissed || document.activeElement !== input) { closeSuggestions(); return; }
    choices = getCreateCategoryChoices(input.value, selected, { extraCategories: [...knownCustom.values()] });
    activeChoice = -1;
    input.removeAttribute('aria-activedescendant');
    if (!choices.length) { closeSuggestions(); return; }
    options.innerHTML = choices.map((choice, index) => `<button type="button" role="option" tabindex="-1" aria-selected="false" aria-label="${choice.intent ? 'Choose' : 'Add'} ${escapeHtml(choice.value)}" id="${id}-suggestion-${index}" class="pill discovery-suggestion category-choice tone-${getCategoryTone(choice.value)}" data-category-suggestion="${index}">${renderCategoryDot()}<span class="category-pill-label">${choice.custom ? `Add “${escapeHtml(choice.value)}”` : escapeHtml(choice.value)}</span><span aria-hidden="true">+</span></button>`).join('');
    options.classList.remove('hidden');
    input.setAttribute('aria-expanded', 'true');
  }
  function refresh() {
    const selectedKeys = new Set([...selected].map(key));
    selection.innerHTML = [...selected].map(category => renderSelectedCategoryPill(category)).join('');
    selection.classList.toggle('hidden', !selected.size);
    wheel.setAvailable(chip => !selectedKeys.has(key(chip.dataset.category)));
    renderSuggestions();
  }
  function add(raw) {
    const normalized = candidateTag(raw);
    if (!normalized || hidden.has(key(normalized))) {
      showError(String(raw).includes('#') ? 'Leave out # in custom categories.' : `Use a category name up to ${MAX_CATEGORY_LENGTH} characters.`);
      return false;
    }
    const tag = dictionary.get(key(normalized)) || knownCustom.get(key(normalized)) || normalized;
    if (isHelpRequest({ categories: [tag] })) return onIntent();
    if ([...selected].some(value => key(value) === key(tag))) { showError(); return true; }
    if (selected.size >= limit()) { showError(`Choose up to ${limit()} categories. Remove one to add another.`); return false; }
    selected.add(tag);
    if (!dictionary.has(key(tag)) && !knownCustom.has(key(tag))) {
      knownCustom.set(key(tag), tag);
      mountWheel();
    }
    showError();
    onChange(selected);
    refresh();
    return true;
  }
  function choose(choice) {
    if (!choice || !add(choice.value)) return;
    input.value = '';
    dismissed = false;
    closeSuggestions();
    clearButton.classList.add('hidden');
    input.focus({ preventScroll: true });
  }
  function paintChoice() {
    [...options.children].forEach((button, index) => {
      const active = index === activeChoice;
      button.classList.toggle('is-highlighted', active);
      button.setAttribute('aria-selected', String(active));
    });
    if (activeChoice >= 0) {
      input.setAttribute('aria-activedescendant', `${id}-suggestion-${activeChoice}`);
      options.children[activeChoice]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
  input.addEventListener('input', () => { dismissed = false; showError(); renderSuggestions(); }, { signal });
  input.addEventListener('focus', () => { dismissed = false; renderSuggestions(); }, { signal });
  input.addEventListener('keydown', event => {
    if (event.isComposing) {
      if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); }
      return;
    }
    if (event.key === 'Tab') { dismissed = true; closeSuggestions(); }
    else if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation(); dismissed = true; closeSuggestions();
    } else if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      if (options.classList.contains('hidden')) { dismissed = false; renderSuggestions(); }
      if (!choices.length) return;
      activeChoice = event.key === 'ArrowDown' ? (activeChoice + 1) % choices.length : activeChoice < 0 ? choices.length - 1 : (activeChoice - 1 + choices.length) % choices.length;
      paintChoice();
    } else if (event.key === 'Enter') {
      event.preventDefault(); event.stopPropagation();
      if (options.classList.contains('hidden')) { dismissed = false; renderSuggestions(); }
      if (activeChoice >= 0) choose(choices[activeChoice]);
      else if (input.value.trim()) choose({ value: input.value });
    }
  }, { signal });
  options.addEventListener('mousedown', event => { if (event.target.closest('[data-category-suggestion]')) event.preventDefault(); }, { signal });
  options.addEventListener('click', event => {
    const button = event.target.closest('[data-category-suggestion]');
    if (button) choose(choices[Number(button.dataset.categorySuggestion)]);
  }, { signal });
  wheelHost.addEventListener('click', event => {
    const button = event.target.closest('[data-category]');
    if (button) add(button.dataset.category);
  }, { signal });
  selection.addEventListener('click', event => {
    const button = event.target.closest('[data-category-remove]');
    if (!button) return;
    const nextKey = button.nextElementSibling?.dataset.categoryRemove || button.previousElementSibling?.dataset.categoryRemove;
    for (const value of selected) if (key(value) === key(button.dataset.categoryRemove)) selected.delete(value);
    showError();
    onChange(selected);
    refresh();
    const next = [...selection.children].find(chip => chip.dataset.categoryRemove === nextKey);
    (next || input).focus({ preventScroll: true });
  }, { signal });
  clearButton.addEventListener('click', () => {
    input.value = ''; dismissed = false; showError(); renderSuggestions(); input.focus({ preventScroll: true });
  }, { signal });
  searchWrap.addEventListener('focusout', event => {
    if (event.relatedTarget && !searchWrap.contains(event.relatedTarget)) { dismissed = true; closeSuggestions(); }
  }, { signal });
  document.addEventListener('pointerdown', event => {
    if (!searchWrap.contains(event.target)) { dismissed = true; closeSuggestions(); }
  }, { signal });
  refresh();
  if (parentSignal?.aborted) destroy();
  return { refresh, destroy };
}
