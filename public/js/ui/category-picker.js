import { DISCOVERY_CATEGORIES, HIDDEN_CATEGORIES, MAX_CATEGORY_LENGTH, escapeHtml } from '../constants.js';
import { MAIN_PICKER_CATEGORIES, PICKER_TONE_TABS, buildCategoryPickerSections, getCategoryFilterTones, getCategoryTone, normalizeCategoryTag, searchCategories } from '../categories.js';

const mountedPickers = new Set();
const CHEVRON_ICON = '<svg class="icon-svg picker-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const CLOSE_ICON = '<svg class="icon-svg icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
const SEARCH_ICON = '<svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
const CHEVRON_LEFT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';
const CHEVRON_RIGHT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';

export function cleanupCategoryPickers() {
  for (const destroy of [...mountedPickers]) destroy();
}

export function registerCategoryPickerCleanup(destroy) {
  mountedPickers.add(destroy);
  return () => mountedPickers.delete(destroy);
}

/** A shared, searchable checkbox picker. The caller owns the selected Set. */
export function mountCategoryPicker(container, {
  id, selected, label = 'Add category', exclude = [], limit = () => Infinity,
  onChange = () => {}, clearable = false, allowCustom = false, showSelection = true, extraCategories = () => [],
}) {
  const controller = new AbortController();
  const { signal } = controller;
  let open = false;
  let activeTone = '';
  let customOpen = false;
  const excluded = new Set([...HIDDEN_CATEGORIES, ...exclude]);
  const predefinedLower = new Set(DISCOVERY_CATEGORIES.map(category => category.toLowerCase()));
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
      <div class="quick-vibe-bar picker-vibe-bar" data-category-tone-tabs role="group" aria-label="Filter categories by color group">
        ${(() => {
          const [allTab, ...scrollTabs] = PICKER_TONE_TABS;
          return `<button type="button" class="vibe-chip vibe-tone-all vibe-pinned-all is-active" data-picker-tone="${allTab.key}" aria-pressed="true"><span>${escapeHtml(allTab.label)}</span></button>
            <div class="quick-vibe-scroll-wrap" data-picker-vibe-wrap>
              <button type="button" class="vibe-nav-btn vibe-nav-left" data-picker-vibe-left aria-label="Scroll categories left">${CHEVRON_LEFT_ICON}</button>
              <div class="quick-vibe-strip" data-picker-vibe-scroll>
                ${[0, 1, 2].map((copyIdx) => scrollTabs.map((tab) => {
                  const tabAttr = copyIdx === 1 ? '' : ' tabindex="-1"';
                  return `<button type="button" class="vibe-chip vibe-tone-${tab.tone}" data-picker-tone="${tab.key}" aria-pressed="false"${tabAttr}><span class="vibe-dot" aria-hidden="true"></span><span>${escapeHtml(tab.label)}</span></button>`;
                }).join('')).join('')}
              </div>
              <button type="button" class="vibe-nav-btn vibe-nav-right" data-picker-vibe-right aria-label="Scroll categories right">${CHEVRON_RIGHT_ICON}</button>
            </div>`;
        })()}
      </div>
      <div class="category-options" data-category-options></div>
      <p class="hint compact-copy hidden" data-category-limit role="status"></p>
    </div>`;

  const trigger = container.querySelector(`#${id}-toggle`);
  const panel = container.querySelector(`#${id}-panel`);
  const input = container.querySelector(`#${id}-search`);
  const searchClear = container.querySelector('[data-category-search-clear]');
  const selection = container.querySelector('[data-category-selection]');
  const toneTabs = container.querySelector('[data-category-tone-tabs]');
  const vibeWrap = container.querySelector('[data-picker-vibe-wrap]');
  const vibeScroll = container.querySelector('[data-picker-vibe-scroll]');
  const vibeLeftBtn = container.querySelector('[data-picker-vibe-left]');
  const vibeRightBtn = container.querySelector('[data-picker-vibe-right]');
  const options = container.querySelector('[data-category-options]');
  const clearButton = container.querySelector('[data-category-clear]');
  const limitNotice = container.querySelector('[data-category-limit]');

  let suppressToneClick = false;
  let lastScrollLeft = 0;
  let momentumRaf = null;
  let velocity = 0;
  let startScroll = 0;
  let dragging = false;
  let startX = 0;
  let lastX = 0;
  let lastTime = 0;
  let dragVelocity = 0;
  let moved = false;
  const litTimers = new WeakMap();
  const pulseBtn = (btn) => {
    if (!btn) return;
    btn.classList.add('is-lit');
    clearTimeout(litTimers.get(btn));
    litTimers.set(btn, setTimeout(() => { btn.classList.remove('is-lit'); }, 260));
  };
  const getSetWidth = () => vibeScroll.scrollWidth / 3;
  const stopMomentum = () => {
    if (momentumRaf !== null) {
      cancelAnimationFrame(momentumRaf);
      momentumRaf = null;
    }
    velocity = 0;
  };
  const wrapLoop = () => {
    const w = getSetWidth();
    if (!w) return;
    if (vibeScroll.scrollLeft < w * 0.5) {
      vibeScroll.scrollLeft += w;
      lastScrollLeft += w;
      if (dragging) startScroll += w;
    } else if (vibeScroll.scrollLeft >= w * 1.5) {
      vibeScroll.scrollLeft -= w;
      lastScrollLeft -= w;
      if (dragging) startScroll -= w;
    }
  };
  const syncScrollFades = (fromScroll = false) => {
    const overflows = vibeScroll.scrollWidth > vibeScroll.clientWidth + 4;
    vibeWrap.classList.toggle('can-scroll-left', overflows);
    vibeWrap.classList.toggle('can-scroll-right', overflows);
    if (vibeLeftBtn) vibeLeftBtn.disabled = !overflows;
    if (vibeRightBtn) vibeRightBtn.disabled = !overflows;
    if (fromScroll) {
      wrapLoop();
      if (vibeScroll.scrollLeft < lastScrollLeft - 2) pulseBtn(vibeLeftBtn);
      else if (vibeScroll.scrollLeft > lastScrollLeft + 2) pulseBtn(vibeRightBtn);
    }
    lastScrollLeft = vibeScroll.scrollLeft;
  };
  const centerWheel = () => {
    const w = getSetWidth();
    if (w && (vibeScroll.scrollLeft < w * 0.5 || vibeScroll.scrollLeft >= w * 1.5 || vibeScroll.scrollLeft === 0)) {
      vibeScroll.scrollLeft = w;
      lastScrollLeft = w;
    }
    syncScrollFades(false);
  };
  const startMomentum = (initialVelocity) => {
    stopMomentum();
    velocity = Math.max(-3.2, Math.min(3.2, initialVelocity));
    let prevTime = performance.now();
    const step = (now) => {
      if (signal.aborted || !vibeScroll.isConnected) {
        momentumRaf = null;
        return;
      }
      const dt = Math.min(32, Math.max(1, now - prevTime));
      prevTime = now;
      vibeScroll.scrollLeft += velocity * dt;
      wrapLoop();
      velocity *= Math.pow(0.94, dt / 16.67);
      if (Math.abs(velocity) < 0.025) {
        momentumRaf = null;
        velocity = 0;
        return;
      }
      momentumRaf = requestAnimationFrame(step);
    };
    momentumRaf = requestAnimationFrame(step);
  };

  vibeScroll.addEventListener('scroll', () => syncScrollFades(true), { signal, passive: true });
  vibeScroll.addEventListener('touchstart', stopMomentum, { signal, passive: true });
  window.addEventListener('resize', () => { if (open) syncScrollFades(false); }, { signal, passive: true });
  signal.addEventListener('abort', stopMomentum);
  vibeLeftBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    pulseBtn(vibeLeftBtn);
    startMomentum(Math.min(-1.05, velocity - 0.65));
  }, { signal });
  vibeRightBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    pulseBtn(vibeRightBtn);
    startMomentum(Math.max(1.05, velocity + 0.65));
  }, { signal });
  vibeScroll.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    stopMomentum();
    dragging = true;
    moved = false;
    startX = e.clientX;
    lastX = e.clientX;
    lastTime = performance.now();
    dragVelocity = 0;
    startScroll = vibeScroll.scrollLeft;
  }, { signal });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const now = performance.now();
    const dt = Math.max(1, now - lastTime);
    const stepVel = (lastX - e.clientX) / dt;
    dragVelocity = dragVelocity * 0.4 + stepVel * 0.6;
    lastX = e.clientX;
    lastTime = now;
    const dx = e.clientX - startX;
    if (!moved && Math.abs(dx) > 6) {
      moved = true;
      vibeScroll.classList.add('is-dragging');
    }
    if (moved) {
      vibeScroll.scrollLeft = startScroll - dx;
      wrapLoop();
    }
  }, { signal });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    vibeScroll.classList.remove('is-dragging');
    if (moved) {
      suppressToneClick = true;
      setTimeout(() => { suppressToneClick = false; }, 0);
      if (Math.abs(dragVelocity) > 0.08) startMomentum(dragVelocity);
    }
  };
  window.addEventListener('pointerup', endDrag, { signal });
  window.addEventListener('pointercancel', endDrag, { signal });
  vibeScroll.addEventListener('wheel', (e) => {
    if (vibeScroll.scrollWidth > vibeScroll.clientWidth) {
      stopMomentum();
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      e.preventDefault();
      vibeScroll.scrollLeft += delta;
      wrapLoop();
    }
  }, { signal, passive: false });

  function renderSelection() {
    if (!showSelection) {
      selection.classList.add('hidden');
      selection.innerHTML = '';
      clearButton?.classList.toggle('hidden', selected.size === 0);
      return;
    }
    selection.classList.toggle('hidden', selected.size === 0);
    selection.innerHTML = [...selected].map(category => `
      <button type="button" class="pill category-selected-pill tone-${getCategoryTone(category)}" data-category-remove="${escapeHtml(category)}" aria-label="Remove ${escapeHtml(category)}">
        ${escapeHtml(category)}${CLOSE_ICON}
      </button>`).join('');
    clearButton?.classList.toggle('hidden', selected.size === 0);
  }

  function syncToneTabs() {
    const wasHidden = toneTabs.classList.contains('hidden');
    const shouldHide = Boolean(input.value.trim());
    toneTabs.classList.toggle('hidden', shouldHide);
    toneTabs.querySelectorAll('[data-picker-tone]').forEach(btn => {
      const active = btn.dataset.pickerTone === activeTone;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    if (open && wasHidden && !shouldHide) requestAnimationFrame(centerWheel);
  }

  function renderOptions() {
    const focused = options.contains(document.activeElement) ? document.activeElement.value : null;
    const rawQuery = input.value.replace(/\s+/g, ' ').trim();
    const effectiveTone = rawQuery ? '' : activeTone;
    const extraRaw = typeof extraCategories === 'function' ? extraCategories() : extraCategories;
    const extraPool = [];
    const extraSeen = new Set();
    for (const raw of [...(Array.isArray(extraRaw) ? extraRaw : []), ...selected]) {
      const tag = normalizeCategoryTag(raw);
      if (!tag || predefinedLower.has(tag.toLowerCase()) || MAIN_PICKER_CATEGORIES.has(tag.toLowerCase()) || excluded.has(tag)) continue;
      const key = tag.toLowerCase();
      if (extraSeen.has(key)) continue;
      extraSeen.add(key);
      extraPool.push(tag);
    }
    const matches = new Set(searchCategories(input.value, extraPool).filter(category => !excluded.has(category)));
    const maximum = limit();
    const atLimit = selected.size >= maximum;
    const selectedLower = new Set([...selected].map(category => category.toLowerCase()));
    const stripped = rawQuery.replace(/^#+/, '').trim();
    const candidate = allowCustom ? normalizeCategoryTag(stripped) : null;
    const showCustomAdd = Boolean(
      allowCustom && candidate && !atLimit &&
      !predefinedLower.has(candidate.toLowerCase()) &&
      !MAIN_PICKER_CATEGORIES.has(candidate.toLowerCase()) &&
      !selectedLower.has(candidate.toLowerCase()) &&
      !excluded.has(candidate)
    );
    const customInvalid = allowCustom && rawQuery && !candidate && (rawQuery.includes('#') || stripped.length > MAX_CATEGORY_LENGTH);
    const addMarkup = showCustomAdd
      ? `<button type="button" class="category-custom-add" data-category-add="${escapeHtml(candidate)}">
          <span class="category-option-label"><span class="category-option-dot tone-${getCategoryTone(candidate)}" aria-hidden="true"></span><span>+ Add “${escapeHtml(candidate)}”</span></span>
        </button>`
      : customInvalid
        ? `<p class="hint compact-copy category-no-options">${rawQuery.includes('#') ? 'Leave out # in custom categories.' : `Keep custom categories within ${MAX_CATEGORY_LENGTH} characters.`}</p>`
        : '';
    const sections = buildCategoryPickerSections(matches, effectiveTone);
    const predefinedHtml = sections.map((section, groupIndex) => {
      const hasMain = Boolean(section.mainCategory && !excluded.has(section.mainCategory));
      const rest = hasMain ? section.categories.filter(c => c !== section.mainCategory) : section.categories;
      const headerHtml = hasMain
        ? `<legend class="sr-only">${escapeHtml(section.label)}</legend>
        <label class="category-group-banner category-group-pickable tone-${section.tone} option-tone-${section.tone}" for="${id}-option-${groupIndex}-main">
          <span class="category-option-label">
            <span class="category-option-dot tone-${section.tone}" aria-hidden="true"></span>
            <span>${escapeHtml(section.mainCategory)}</span>
          </span>
          <span class="category-group-right">
            <span class="category-group-count" aria-hidden="true">${section.categories.length}</span>
            <input id="${id}-option-${groupIndex}-main" type="checkbox" value="${escapeHtml(section.mainCategory)}" aria-label="${escapeHtml(section.mainCategory)}" data-category-option="${escapeHtml(section.mainCategory)}" ${selectedLower.has(section.mainCategory.toLowerCase()) ? 'checked' : ''} ${atLimit && !selectedLower.has(section.mainCategory.toLowerCase()) ? 'disabled' : ''} />
          </span>
        </label>`
        : `<legend class="category-group-banner tone-${section.tone}">
          <span class="category-option-label">
            <span class="category-option-dot tone-${section.tone}" aria-hidden="true"></span>
            <span>${escapeHtml(section.label)}</span>
          </span>
          <span class="category-group-count">${section.categories.length}</span>
        </legend>`;
      return `<fieldset class="category-option-group">
        ${headerHtml}
        ${rest.map((category, index) => `<label class="category-option option-tone-${getCategoryTone(category)}" for="${id}-option-${groupIndex}-${index}">
          <span class="category-option-label"><span class="category-option-dot tone-${getCategoryTone(category)}" aria-hidden="true"></span><span>${escapeHtml(category)}</span></span>
          <input id="${id}-option-${groupIndex}-${index}" type="checkbox" value="${escapeHtml(category)}" data-category-option="${escapeHtml(category)}" ${selectedLower.has(category.toLowerCase()) ? 'checked' : ''} ${atLimit && !selectedLower.has(category.toLowerCase()) ? 'disabled' : ''} />
        </label>`).join('')}
      </fieldset>`;
    }).join('');
    const customHtml = allowCustom && !effectiveTone && !rawQuery
      ? (customOpen
        ? `<div class="category-option-group category-custom-editor-wrap">
            <div class="post-custom-pill-editor">
              <span class="vibe-dot post-custom-dot" aria-hidden="true"></span>
              <input type="text" class="post-custom-input" data-picker-custom-input maxlength="${MAX_CATEGORY_LENGTH}" placeholder="Type your custom category…" autocomplete="off" aria-label="Custom category name" />
              <button type="button" class="post-custom-confirm" data-picker-custom-add>Add</button>
              <button type="button" class="post-custom-cancel" data-picker-custom-cancel aria-label="Cancel custom category">×</button>
            </div>
            <p class="hint compact-copy hidden" data-picker-custom-error role="alert"></p>
          </div>`
        : `<div class="category-option-group">
            <button type="button" class="category-group-banner category-group-pickable category-custom-banner tone-rainbow" data-picker-custom-open ${atLimit ? 'disabled' : ''}>
              <span class="category-option-label"><span class="category-option-dot tone-rainbow" aria-hidden="true"></span><span>Custom</span></span>
              <span class="category-group-count">+ Type your own</span>
            </button>
          </div>`)
      : '';
    options.innerHTML = `${addMarkup}${predefinedHtml}${customHtml}` || '<p class="hint category-no-options">No categories found.</p>';
    searchClear.classList.toggle('hidden', !input.value);
    syncToneTabs();
    limitNotice.classList.toggle('hidden', !atLimit);
    limitNotice.textContent = atLimit ? `Choose up to ${maximum} categories.` : '';
    if (focused) options.querySelector(`input[value="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  function setOpen(value, returnFocus = false) {
    open = value;
    if (!open) {
      activeTone = '';
      customOpen = false;
      stopMomentum();
    }
    trigger.setAttribute('aria-expanded', String(open));
    panel.classList.toggle('hidden', !open);
    if (open) {
      renderOptions();
      requestAnimationFrame(centerWheel);
      input.focus({ preventScroll: true });
    } else if (returnFocus) trigger.focus({ preventScroll: true });
  }

  function change(category, checked) {
    const existing = [...selected].filter(value => value.toLowerCase() === category.toLowerCase());
    if (checked && existing.length) return;
    if (checked && selected.size >= limit()) return;
    if (checked) selected.add(category);
    else existing.forEach(value => selected.delete(value));
    renderSelection();
    renderOptions();
    onChange(selected);
  }

  trigger.addEventListener('click', () => setOpen(!open), { signal });
  toneTabs.addEventListener('click', event => {
    if (suppressToneClick) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const btn = event.target.closest('[data-picker-tone]');
    if (!btn) return;
    const tone = btn.dataset.pickerTone;
    activeTone = tone && activeTone === tone ? '' : tone;
    renderOptions();
    options.scrollTop = 0;
    if (vibeScroll.contains(btn)) {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, { signal });
  input.addEventListener('input', () => {
    if (input.value.trim() && activeTone) activeTone = '';
    renderOptions();
  }, { signal });
  searchClear.addEventListener('click', () => {
    input.value = '';
    renderOptions();
    input.focus();
  }, { signal });
  options.addEventListener('change', event => {
    if (event.target.matches('[data-category-option]')) change(event.target.value, event.target.checked);
  }, { signal });
  options.addEventListener('click', event => {
    const openCustomBtn = event.target.closest('[data-picker-custom-open]');
    if (openCustomBtn) {
      customOpen = true;
      renderOptions();
      const customEl = options.querySelector('[data-picker-custom-input]');
      customEl?.scrollIntoView({ block: 'nearest' });
      customEl?.focus({ preventScroll: true });
      return;
    }
    const cancelCustomBtn = event.target.closest('[data-picker-custom-cancel]');
    if (cancelCustomBtn) {
      customOpen = false;
      renderOptions();
      options.querySelector('[data-picker-custom-open]')?.focus({ preventScroll: true });
      return;
    }
    const confirmCustomBtn = event.target.closest('[data-picker-custom-add]');
    if (confirmCustomBtn) {
      const customEl = options.querySelector('[data-picker-custom-input]');
      const errEl = options.querySelector('[data-picker-custom-error]');
      const stripped = String(customEl?.value || '').replace(/\s+/g, ' ').trim().replace(/^#+/, '').trim();
      const tag = normalizeCategoryTag(stripped);
      if (!tag) {
        if (errEl) {
          errEl.textContent = stripped.includes('#')
            ? 'Leave out # in custom categories.'
            : `Name your pill (max ${MAX_CATEGORY_LENGTH} characters).`;
          errEl.classList.remove('hidden');
        }
        customEl?.focus({ preventScroll: true });
        return;
      }
      if (selected.size >= limit()) {
        customOpen = false;
        renderOptions();
        return;
      }
      const already = [...selected].some(c => c.toLowerCase() === tag.toLowerCase());
      customOpen = false;
      if (already) renderOptions();
      else change(tag, true);
      input.focus({ preventScroll: true });
      return;
    }
    const addBtn = event.target.closest('[data-category-add]');
    if (!addBtn) return;
    const tag = addBtn.dataset.categoryAdd;
    input.value = '';
    change(tag, true);
    input.focus({ preventScroll: true });
  }, { signal });
  options.addEventListener('input', event => {
    if (event.target.matches('[data-picker-custom-input]')) {
      const errEl = options.querySelector('[data-picker-custom-error]');
      if (errEl && !errEl.classList.contains('hidden')) {
        errEl.textContent = '';
        errEl.classList.add('hidden');
      }
    }
  }, { signal });
  options.addEventListener('keydown', event => {
    if (!event.target.matches('[data-picker-custom-input]')) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      options.querySelector('[data-picker-custom-add]')?.click();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      options.querySelector('[data-picker-custom-cancel]')?.click();
    }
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
    activeTone = '';
    customOpen = false;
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
    if (event.target.matches?.('[data-picker-custom-input]')) return;
    const choices = [...options.querySelectorAll('input:not(:disabled)')];
    if (event.target === input && event.key === 'Enter') {
      event.preventDefault();
      const addBtn = options.querySelector('[data-category-add]');
      const exactMatch = choices.find(choice => choice.value.toLowerCase() === input.value.trim().toLowerCase());
      if (exactMatch) {
        change(exactMatch.value, !exactMatch.checked);
      } else if (addBtn) {
        const tag = addBtn.dataset.categoryAdd;
        input.value = '';
        change(tag, true);
      } else if (input.value.trim() && choices.length === 1) {
        change(choices[0].value, !choices[0].checked);
      }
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
  return { clear, toggle: (category) => change(category, ![...selected].some(value => value.toLowerCase() === category.toLowerCase())), refresh: () => { renderSelection(); renderOptions(); }, destroy };
}
