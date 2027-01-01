import { escapeHtml } from '../constants.js';
import { mountLoopingCategoryStrip } from './looping-category-strip.js';

const dateISO = date => `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const fullDate = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
const month = new Intl.DateTimeFormat('en-GB', { month: 'long' });
const shortMonth = new Intl.DateTimeFormat('en-GB', { month: 'short' });

export function buildDateChoices({ today = new Date(), days = 365, selectedDate = 'ALL', fixedDates = false } = {}) {
  const origin = new Date(today);
  if (!Number.isFinite(origin.getTime())) throw new RangeError('A valid starting date is required.');
  // Calendar arithmetic at local noon preserves real days across DST changes.
  origin.setHours(12, 0, 0, 0);
  const count = Math.max(2, Number.isFinite(Number(days)) ? Math.trunc(Number(days)) : 365);
  const choices = new Map();
  const choice = (date, key = dateISO(date), relativeLabel = '') => {
    const anotherYear = date.getFullYear() !== origin.getFullYear();
    const dayLabel = `${weekday.format(date)} ${date.getDate()}`;
    const monthLabel = `${month.format(date)}${anotherYear ? ` ${date.getFullYear()}` : ''}`;
    const shortMonthLabel = anotherYear || date.getMonth() !== origin.getMonth() ? ` ${shortMonth.format(date)}` : '';
    return {
      key,
      label: relativeLabel || `${dayLabel}${shortMonthLabel}${anotherYear ? ` ${date.getFullYear()}` : ''}`,
      monthLabel,
      dayLabel,
      relativeLabel,
      ariaLabel: `${relativeLabel ? `${relativeLabel}, ` : ''}${fullDate.format(date)}`,
    };
  };
  for (let index = 0; index < count; index++) {
    const date = new Date(origin);
    date.setDate(origin.getDate() + index);
    const relativeLabel = index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : '';
    const key = !fixedDates && relativeLabel ? relativeLabel.toUpperCase() : dateISO(date);
    choices.set(dateISO(date), choice(date, key, relativeLabel));
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(selectedDate) && !choices.has(selectedDate)) {
    const date = new Date(`${selectedDate}T12:00:00`);
    if (Number.isFinite(date.getTime()) && dateISO(date) === selectedDate) choices.set(selectedDate, choice(date));
  }
  const ordered = [...choices].sort(([a], [b]) => a.localeCompare(b)).map(([, value]) => value);
  // A plan needs one actual date; only browsing can use a relative day or Any day.
  return fixedDates ? ordered : [{ key: 'ALL', label: 'Any day', ariaLabel: 'Any day' }, ...ordered];
}

export function renderDateChoices(choices, selectedKey) {
  return `<div class="discovery-interest-cycle" data-loop-content>${choices.map(({ key, label, monthLabel, dayLabel, relativeLabel, ariaLabel }) => {
    const active = key === selectedKey;
    const lines = key === 'ALL'
      ? `<span class="date-any">${escapeHtml(label)}</span>`
      : `<span class="date-month">${escapeHtml(monthLabel)}</span><span class="date-day">${escapeHtml(dayLabel)}${relativeLabel ? ` <span class="date-relative">${escapeHtml(relativeLabel)}</span>` : ''}</span>`;
    return `<button type="button" class="explore-day-chip${active ? ' is-active' : ''}" data-quick-day="${escapeHtml(key)}" aria-label="${escapeHtml(ariaLabel)}" aria-pressed="${active}" tabindex="-1">${lines}</button>`;
  }).join('')}</div>`;
}

export function mountDateStrip(scroller, { signal } = {}) {
  let content = null;
  let wheel = null;
  let controller = null;

  function unmount() {
    controller?.abort();
    controller = null;
    wheel = null;
    content = null;
    scroller.querySelectorAll('[data-loop-copy]').forEach(copy => copy.remove());
  }
  function ensureWheel() {
    if (signal?.aborted) return;
    const nextContent = scroller.querySelector('[data-loop-content]');
    if (nextContent === content && wheel) return;
    unmount();
    content = nextContent;
    if (!content) return;
    controller = new AbortController();
    wheel = mountLoopingCategoryStrip(scroller, { signal: controller.signal });
  }
  function syncCopies() {
    if (!content) return;
    const originals = new Map([...content.querySelectorAll('[data-quick-day]')].map(button => [button.dataset.quickDay, button]));
    scroller.querySelectorAll('[data-loop-copy] [data-quick-day]').forEach(copy => {
      const original = originals.get(copy.dataset.quickDay);
      if (!original) return;
      copy.classList.toggle('is-active', original.classList.contains('is-active'));
      copy.setAttribute('aria-pressed', original.getAttribute('aria-pressed'));
      copy.tabIndex = -1;
    });
  }
  function refresh() {
    if (signal?.aborted) return;
    ensureWheel();
    wheel?.refresh();
    syncCopies();
  }
  function center(key, { smooth = true } = {}) {
    if (signal?.aborted) return;
    ensureWheel();
    wheel?.center(button => button.dataset.quickDay === key, { smooth });
    syncCopies();
  }

  signal?.addEventListener('abort', unmount, { once: true });
  refresh();
  return { center, refresh };
}
