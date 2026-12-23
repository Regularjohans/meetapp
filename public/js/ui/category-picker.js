import { CATEGORY_GROUPS, escapeHtml } from '../constants.js';
import { getCategoryTone, searchCategories } from '../categories.js';

const mountedPickers = new Set();
const CHEVRON_ICON = '<svg class="icon-svg picker-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const CLOSE_ICON = '<svg class="icon-svg icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
const SEARCH_ICON = '<svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';

export function cleanupCategoryPickers() {
  for (const destroy of [...mountedPickers]) destroy();
}

/** A shared, searchable checkbox picker. The caller owns the selected Set. */
export function mountCategoryPicker(container, {
  id, selected, label = 'Add category', exclude = [], limit = () => Infinity,
  onChange = () => {}, clearable = false,
}) {
  const controller = new AbortController();
  const { signal } = controller;
  let open = false;
  const excluded = new Set(exclude);
  container.classList.add('category-picker');
  container.innerHTML = `
    <div class="category-selection hidden" data-category-selection></div>
    <div class="category-picker-actions">
      <button type="button" id="${id}-toggle" class="category-picker-toggle" aria-expanded="false" aria-controls="${id}-panel">
        <span>${escapeHtml(label)}</span>${CHEVRON_ICON}
      </button>
      ${clearable ? '<button type="button" class="btn-link hidden" data-category-clear>Clear</button>' : ''}
    </div>
    <div id="${id}-panel" class="category-picker-panel hidden" role="region" aria-label="Choose categories">
      <div class="search-bar-wrap">
        <label for="${id}-search" class="sr-only">Search categories</label>
        ${SEARCH_ICON}
        <input id="${id}-search" class="input search-input" type="search" placeholder="Search categories" autocomplete="off" />
        <button type="button" class="search-clear-btn hidden" data-category-search-clear aria-label="Clear category search">${CLOSE_ICON}</button>
      </div>
      <div class="category-options" data-category-options></div>
      <p class="hint compact-copy hidden" data-category-limit role="status"></p>
    </div>`;

  const trigger = container.querySelector(`#${id}-toggle`);
  const panel = container.querySelector(`#${id}-panel`);
  const input = container.querySelector(`#${id}-search`);
  const searchClear = container.querySelector('[data-category-search-clear]');
  const selection = container.querySelector('[data-category-selection]');
  const options = container.querySelector('[data-category-options]');
  const clearButton = container.querySelector('[data-category-clear]');
  const limitNotice = container.querySelector('[data-category-limit]');

  function renderSelection() {
    selection.classList.toggle('hidden', selected.size === 0);
    selection.innerHTML = [...selected].map(category => `
      <button type="button" class="pill category-selected-pill tone-${getCategoryTone(category)}" data-category-remove="${escapeHtml(category)}" aria-label="Remove ${escapeHtml(category)}">
        ${escapeHtml(category)}${CLOSE_ICON}
      </button>`).join('');
    clearButton?.classList.toggle('hidden', selected.size === 0);
  }

  function renderOptions() {
    const focused = options.contains(document.activeElement) ? document.activeElement.value : null;
    const matches = new Set(searchCategories(input.value).filter(category => !excluded.has(category)));
    const maximum = limit();
    const atLimit = selected.size >= maximum;
    options.innerHTML = CATEGORY_GROUPS.map((group, groupIndex) => {
      const categories = group.categories.filter(category => matches.has(category));
      if (!categories.length) return '';
      return `<fieldset class="category-option-group"><legend>${escapeHtml(group.label)}</legend>
        ${categories.map((category, index) => `<label class="category-option" for="${id}-option-${groupIndex}-${index}">
          <span class="category-option-label"><span class="category-option-dot tone-${getCategoryTone(category)}" aria-hidden="true"></span><span>${escapeHtml(category)}</span></span>
          <input id="${id}-option-${groupIndex}-${index}" type="checkbox" value="${escapeHtml(category)}" data-category-option="${escapeHtml(category)}" ${selected.has(category) ? 'checked' : ''} ${atLimit && !selected.has(category) ? 'disabled' : ''} />
        </label>`).join('')}</fieldset>`;
    }).join('') || '<p class="hint category-no-options">No categories found.</p>';
    searchClear.classList.toggle('hidden', !input.value);
    limitNotice.classList.toggle('hidden', !atLimit);
    limitNotice.textContent = atLimit ? `Choose up to ${maximum} categories.` : '';
    if (focused) options.querySelector(`input[value="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  function setOpen(value, returnFocus = false) {
    open = value;
    trigger.setAttribute('aria-expanded', String(open));
    panel.classList.toggle('hidden', !open);
    if (open) {
      renderOptions();
      input.focus({ preventScroll: true });
    } else if (returnFocus) trigger.focus({ preventScroll: true });
  }

  function change(category, checked) {
    if (checked && selected.size >= limit()) return;
    if (checked) selected.add(category);
    else selected.delete(category);
    renderSelection();
    renderOptions();
    onChange(selected);
  }

  trigger.addEventListener('click', () => setOpen(!open), { signal });
  input.addEventListener('input', renderOptions, { signal });
  searchClear.addEventListener('click', () => {
    input.value = '';
    renderOptions();
    input.focus();
  }, { signal });
  options.addEventListener('change', event => {
    if (event.target.matches('[data-category-option]')) change(event.target.value, event.target.checked);
  }, { signal });
  selection.addEventListener('click', event => {
    const button = event.target.closest('[data-category-remove]');
    if (!button) return;
    const next = button.nextElementSibling?.dataset.categoryRemove || button.previousElementSibling?.dataset.categoryRemove;
    change(button.dataset.categoryRemove, false);
    const focusTarget = next ? selection.querySelector(`[data-category-remove="${CSS.escape(next)}"]`) : trigger;
    focusTarget?.focus({ preventScroll: true });
  }, { signal });
  function clear() {
    selected.clear();
    input.value = '';
    renderSelection();
    renderOptions();
    onChange(selected);
  }
  clearButton?.addEventListener('click', () => { clear(); trigger.focus(); }, { signal });
  container.addEventListener('keydown', event => {
    if (event.key === 'Escape' && open) {
      event.preventDefault(); event.stopPropagation(); setOpen(false, true); return;
    }
    if (event.target === trigger && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault(); setOpen(true); return;
    }
    if (!open) return;
    const choices = [...options.querySelectorAll('input:not(:disabled)')];
    if (event.target === input && event.key === 'Enter') {
      event.preventDefault();
      if (input.value.trim() && choices.length === 1) change(choices[0].value, !choices[0].checked);
      return;
    }
    if (event.target === input && event.key === 'ArrowDown') {
      event.preventDefault(); choices[0]?.focus(); return;
    }
    const index = choices.indexOf(event.target);
    if (index < 0) return;
    if (event.key === 'Enter') {
      event.preventDefault(); change(choices[index].value, !choices[index].checked);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = index + (event.key === 'ArrowDown' ? 1 : -1);
      (next < 0 ? input : choices[Math.min(next, choices.length - 1)])?.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault(); choices[event.key === 'Home' ? 0 : choices.length - 1]?.focus();
    }
  }, { signal });
  container.addEventListener('focusout', event => {
    if (event.relatedTarget && !container.contains(event.relatedTarget)) setOpen(false);
  }, { signal });
  document.addEventListener('pointerdown', event => {
    if (open && !container.contains(event.target)) setOpen(false);
  }, { signal });

  function destroy() {
    controller.abort();
    mountedPickers.delete(destroy);
  }
  mountedPickers.add(destroy);
  renderSelection();
  renderOptions();
  return { clear, refresh: renderOptions, destroy };
}
