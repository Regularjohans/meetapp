import { escapeHtml } from '../constants.js';
import { getCategoryTone } from '../categories.js';

const CLOSE_ICON = '<svg class="icon-svg icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';

export function renderCategoryDot() {
  return '<span class="category-dot" aria-hidden="true"></span>';
}

function categoryContent(label) {
  return `${renderCategoryDot()}<span class="category-pill-label">${escapeHtml(label)}</span>`;
}

function dataAttribute(name, value) {
  if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new Error('Invalid category attribute');
  return `data-${name}="${escapeHtml(value)}"`;
}

export function renderWheelPill(label, { tone = getCategoryTone(label), dataName = 'category', value = label } = {}) {
  return `<button type="button" class="discovery-interest tone-${escapeHtml(tone)}" ${dataAttribute(dataName, value)} aria-label="Add ${escapeHtml(label)}">${categoryContent(label)}</button>`;
}

export function renderSelectedCategoryPill(label, { tone = getCategoryTone(label), dataName = 'category-remove', value = label } = {}) {
  return `<button type="button" class="pill category-selected-pill category-choice tone-${escapeHtml(tone)}" ${dataAttribute(dataName, value)} aria-label="Remove ${escapeHtml(label)}">${categoryContent(label)}${CLOSE_ICON}</button>`;
}

export function renderCategoryWheel({ id, label = 'Activity categories', pills }) {
  return `<div class="discovery-interests" role="group" aria-label="${escapeHtml(label)}">
    <div class="discovery-interest-window">
      <div class="discovery-interest-scroll" id="${escapeHtml(id)}" role="group" aria-label="${escapeHtml(label)} — swipe or use arrow keys">
        <div class="discovery-interest-cycle" data-loop-content>${pills}</div>
      </div>
    </div>
  </div>`;
}
