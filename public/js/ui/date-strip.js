const dateISO = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export function buildDateChoices({ today = new Date(), days = 14, selectedDate = 'ALL', fixedDates = false } = {}) {
  const origin = new Date(today);
  if (!Number.isFinite(origin.getTime())) throw new RangeError('A valid starting date is required.');
  origin.setHours(12, 0, 0, 0);
  const count = Math.max(2, Number.isFinite(Number(days)) ? Math.trunc(Number(days)) : 14);
  const choices = new Map();
  const fullDate = date => date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const shortDate = date => {
    const anotherYear = date.getFullYear() !== origin.getFullYear();
    const month = anotherYear || date.getMonth() !== origin.getMonth() ? ` ${date.toLocaleDateString('en-GB', { month: 'short' })}` : '';
    return `${date.toLocaleDateString('en-GB', { weekday: 'short' })} ${date.getDate()}${month}${anotherYear ? ` ${date.getFullYear()}` : ''}`;
  };
  const choice = (date, key = dateISO(date), label = shortDate(date)) => ({
    key, label, ariaLabel: ['Today', 'Tomorrow'].includes(label) ? `${label}, ${fullDate(date)}` : fullDate(date),
  });
  for (let index = 0; index < count; index++) {
    const date = new Date(origin);
    date.setDate(origin.getDate() + index);
    choices.set(dateISO(date), index === 0 ? choice(date, fixedDates ? dateISO(date) : 'TODAY', 'Today') : index === 1 ? choice(date, fixedDates ? dateISO(date) : 'TOMORROW', 'Tomorrow') : choice(date));
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(selectedDate) && !choices.has(selectedDate)) {
    const date = new Date(`${selectedDate}T12:00:00`);
    if (Number.isFinite(date.getTime()) && dateISO(date) === selectedDate) choices.set(selectedDate, choice(date));
  }
  const ordered = [...choices].sort(([a], [b]) => a.localeCompare(b)).map(([, value]) => value);
  // A plan needs one actual date; only browsing can use a relative day or Any day.
  return fixedDates ? ordered : [{ key: 'ALL', label: 'Any day', ariaLabel: 'Any day' }, ...ordered];
}

export function mountDateStrip(scroller, { signal } = {}) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const buttons = () => [...scroller.querySelectorAll('[data-quick-day]')];
  const clamp = left => Math.max(0, Math.min(left, Math.max(0, scroller.scrollWidth - scroller.clientWidth)));
  let pointer = null;
  let suppressClick = false;

  function rove(target) {
    buttons().forEach(button => { button.tabIndex = button === target ? 0 : -1; });
  }
  function updateEdges() {
    scroller.classList.toggle('is-at-start', scroller.scrollLeft <= 1);
    scroller.classList.toggle('is-at-end', scroller.scrollLeft >= Math.max(0, scroller.scrollWidth - scroller.clientWidth) - 1);
  }
  function refresh() {
    const current = buttons();
    rove(current.find(button => button === document.activeElement) || current.find(button => button.getAttribute('aria-pressed') === 'true') || current[0]);
    updateEdges();
  }
  function center(key, { smooth = true } = {}) {
    if (signal?.aborted) return;
    const button = buttons().find(item => item.dataset.quickDay === key);
    if (!button) return;
    rove(button);
    const rect = button.getBoundingClientRect();
    const bounds = scroller.getBoundingClientRect();
    const left = key === 'ALL' ? 0 : clamp(scroller.scrollLeft + rect.left - bounds.left + rect.width / 2 - scroller.clientWidth / 2);
    scroller.scrollTo({ left, behavior: smooth && !reducedMotion.matches ? 'smooth' : 'auto' });
  }
  scroller.addEventListener('scroll', updateEdges, { signal, passive: true });
  scroller.addEventListener('wheel', event => {
    if (event.ctrlKey || event.metaKey) return;
    const delta = (Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY)
      * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? scroller.clientWidth : 1);
    const left = clamp(scroller.scrollLeft + delta);
    if (left === scroller.scrollLeft) return;
    event.preventDefault();
    scroller.scrollTo({ left, behavior: 'auto' });
  }, { signal, passive: false });
  scroller.addEventListener('pointerdown', event => {
    suppressClick = false;
    if (event.pointerType === 'touch' || event.button !== 0) return;
    scroller.scrollTo({ left: scroller.scrollLeft, behavior: 'auto' });
    pointer = { id: event.pointerId, x: event.clientX, lastX: event.clientX, dragged: false };
  }, { signal });
  window.addEventListener('pointermove', event => {
    if (!pointer || event.pointerId !== pointer.id) return;
    if (!pointer.dragged && Math.abs(event.clientX - pointer.x) > 6) {
      pointer.dragged = true;
      scroller.classList.add('is-dragging');
      scroller.setPointerCapture(event.pointerId);
    }
    if (!pointer.dragged) return;
    event.preventDefault();
    scroller.scrollLeft = clamp(scroller.scrollLeft + pointer.lastX - event.clientX);
    pointer.lastX = event.clientX;
  }, { signal });
  function endDrag(event) {
    if (!pointer || event.pointerId !== pointer.id) return;
    suppressClick = pointer.dragged;
    pointer = null;
    scroller.classList.remove('is-dragging');
    if (scroller.hasPointerCapture(event.pointerId)) scroller.releasePointerCapture(event.pointerId);
  }
  window.addEventListener('pointerup', endDrag, { signal });
  window.addEventListener('pointercancel', endDrag, { signal });
  scroller.addEventListener('click', event => {
    if (suppressClick && event.detail !== 0) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    const button = event.target.closest('[data-quick-day]');
    if (button && scroller.contains(button)) {
      rove(button);
      if (document.activeElement !== button) button.focus({ preventScroll: true });
    }
  }, { signal, capture: true });
  scroller.addEventListener('keydown', event => {
    const button = event.target.closest('[data-quick-day]');
    if (!button || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const current = buttons();
    const index = current.indexOf(button);
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? current.length - 1 : Math.max(0, Math.min(current.length - 1, index + (event.key === 'ArrowRight' ? 1 : -1)));
    current[next].focus({ preventScroll: true });
    center(current[next].dataset.quickDay);
  }, { signal });
  const observer = new ResizeObserver(updateEdges);
  observer.observe(scroller);
  signal?.addEventListener('abort', () => {
    observer.disconnect();
    if (pointer && scroller.hasPointerCapture(pointer.id)) scroller.releasePointerCapture(pointer.id);
    pointer = null;
    scroller.classList.remove('is-dragging');
  }, { once: true });
  refresh();
  return { center, refresh };
}
