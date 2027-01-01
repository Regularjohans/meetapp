import { escapeHtml } from '../constants.js';

const ROW_HEIGHT = 40;
const CYCLES = 5;
const wrap = (value, count) => ((value % count) + count) % count;

function numberValue(value, count) {
  return wrap(Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0, count);
}

// One accessible range, with repeated visual values for both looping seams.
export function renderTimeWheel({ id, label, count, value = 0, unit = '' }) {
  if (!Number.isInteger(count) || count < 1 || count > 60) throw new RangeError('A time wheel needs 1–60 values.');
  const selected = numberValue(value, count);
  return `<div class="time-wheel-column" data-time-wheel data-count="${count}" data-unit="${escapeHtml(unit)}">
    <label class="time-wheel-label" for="${escapeHtml(id)}">${escapeHtml(label)}</label>
    <input type="range" class="time-wheel-range" id="${escapeHtml(id)}" min="0" max="${count - 1}" step="1" value="${selected}" aria-label="${escapeHtml(label)}" aria-valuetext="${escapeHtml(`${selected} ${unit}`.trim())}">
    <div class="time-wheel-scroller" aria-hidden="true">${Array.from({ length: count * CYCLES }, (_, index) => {
      const number = index % count;
      return `<span class="time-wheel-value" data-value="${number}">${String(number).padStart(2, '0')}</span>`;
    }).join('')}</div>
  </div>`;
}

export function mountTimeWheel(element, { onChange = () => {}, signal } = {}) {
  const input = element.querySelector('.time-wheel-range');
  const scroller = element.querySelector('.time-wheel-scroller');
  const rows = [...scroller.children];
  const count = Number(element.dataset.count);
  const unit = element.dataset.unit || '';
  const cycleHeight = count * ROW_HEIGHT;
  const middle = cycleHeight * 2;
  const controller = new AbortController();
  const listeners = { signal: controller.signal };
  let value = numberValue(input.value, count);
  let visible = true;
  let positioned = false;
  let disposed = false;
  let pointer = null;
  let timer = 0;
  let frame = 0;
  let showFrame = 0;

  const usable = () => !disposed && visible && element.isConnected && scroller.clientHeight > 0;
  const centeredValue = () => wrap(Math.round(scroller.scrollTop / ROW_HEIGHT), count);
  function syncInput() {
    input.value = String(value);
    input.setAttribute('aria-valuetext', `${value} ${unit}`.trim());
  }
  function cancelSettle() { clearTimeout(timer); timer = 0; }
  function paint() {
    frame = 0;
    if (!usable() || !positioned) return;
    const center = scroller.scrollTop / ROW_HEIGHT;
    rows.forEach((row, index) => {
      const distance = Math.abs(index - center);
      row.style.transform = `scale(${Math.max(.72, 1.04 - distance * .12)})`;
      row.style.opacity = String(Math.max(.18, 1 - distance * .27));
      row.classList.toggle('is-centered', index === Math.round(center));
    });
  }
  function schedulePaint() { if (!frame) frame = requestAnimationFrame(paint); }
  function stopPointer() {
    const previous = pointer;
    pointer = null;
    scroller.classList.remove('is-dragging');
    if (previous && scroller.hasPointerCapture?.(previous.id)) scroller.releasePointerCapture(previous.id);
  }
  function centerSavedValue() {
    cancelSettle();
    syncInput();
    if (!usable()) { positioned = false; return; }
    positioned = true;
    scroller.scrollTop = middle + value * ROW_HEIGHT;
    paint();
  }
  function normalizePosition() {
    if (!usable() || !positioned) return;
    const top = scroller.scrollTop;
    // Leave several complete cycles for native flings before rebasing. Both
    // sides show identical neighbours, including a partially centered value.
    if (top < cycleHeight || top >= cycleHeight * (CYCLES - 1)) {
      const next = middle + wrap(top, cycleHeight);
      scroller.scrollTop = next;
      if (pointer?.type === 'mouse') pointer.top += next - top;
    }
  }
  function commit(force = false) {
    cancelSettle();
    if (force) stopPointer();
    if (!usable() || !positioned || pointer) return value;
    const next = centeredValue();
    const changed = next !== value;
    value = next;
    centerSavedValue();
    if (changed && !disposed) onChange(value);
    return value;
  }
  function scheduleSettle() {
    cancelSettle();
    if (!pointer) timer = setTimeout(() => commit(), 140);
  }
  function choose(next) {
    cancelSettle();
    stopPointer();
    const selected = numberValue(next, count);
    const changed = selected !== value;
    value = selected;
    centerSavedValue();
    if (changed && !disposed) onChange(value);
  }

  scroller.addEventListener('scroll', () => {
    if (!usable() || !positioned) return;
    normalizePosition();
    schedulePaint();
    scheduleSettle();
  }, { ...listeners, passive: true });
  scroller.addEventListener('scrollend', () => commit(), listeners);
  input.addEventListener('input', () => {
    if (usable()) choose(Number(input.value));
    else syncInput();
  }, listeners);
  input.addEventListener('keydown', event => {
    if (!usable() || event.altKey || event.ctrlKey || event.metaKey) return;
    const steps = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 };
    let next;
    if (event.key in steps) next = value + steps[event.key];
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = count - 1;
    else return;
    event.preventDefault();
    choose(next);
  }, listeners);
  scroller.addEventListener('pointerdown', event => {
    if (!usable() || pointer || (event.pointerType === 'mouse' && event.button !== 0)) return;
    if (!positioned) centerSavedValue();
    cancelSettle();
    pointer = { id: event.pointerId, type: event.pointerType, y: event.clientY, top: scroller.scrollTop, moved: false };
    if (event.pointerType === 'mouse') {
      scroller.classList.add('is-dragging');
      input.focus({ preventScroll: true });
      scroller.setPointerCapture(event.pointerId);
      event.preventDefault();
    }
  }, listeners);
  scroller.addEventListener('pointermove', event => {
    if (!pointer || pointer.id !== event.pointerId) return;
    const distance = event.clientY - pointer.y;
    if (Math.abs(distance) > 4) pointer.moved = true;
    if (pointer.type === 'mouse') {
      scroller.scrollTop = pointer.top - distance;
      normalizePosition();
      schedulePaint();
    }
  }, listeners);
  function release(event) {
    if (!pointer || pointer.id !== event.pointerId) return;
    const previous = pointer;
    const tapped = !previous.moved && Math.abs(scroller.scrollTop - previous.top) < 4;
    stopPointer();
    if (event.type === 'pointerup' && tapped && usable()) {
      const padding = (scroller.clientHeight - ROW_HEIGHT) / 2;
      const offset = event.clientY - scroller.getBoundingClientRect().top;
      choose(Math.floor((scroller.scrollTop + offset - padding) / ROW_HEIGHT));
    } else if (previous.type === 'mouse') commit();
    else scheduleSettle(); // A native touch pan cancels its pointer before inertia ends.
  }
  scroller.addEventListener('pointerup', release, listeners);
  scroller.addEventListener('pointercancel', release, listeners);
  scroller.addEventListener('lostpointercapture', event => {
    if (pointer?.id === event.pointerId) { stopPointer(); scheduleSettle(); }
  }, listeners);

  function cleanup() {
    if (disposed) return;
    disposed = true;
    cancelSettle();
    cancelAnimationFrame(frame);
    cancelAnimationFrame(showFrame);
    stopPointer();
    controller.abort();
    signal?.removeEventListener('abort', cleanup);
  }
  signal?.addEventListener('abort', cleanup, { once: true });
  if (signal?.aborted) cleanup();
  else centerSavedValue();

  return {
    setValue(next) {
      if (disposed) return;
      stopPointer();
      value = numberValue(next, count);
      centerSavedValue();
    },
    flush: () => commit(true),
    setVisible(next) {
      if (disposed) return;
      if (!next) commit(true);
      visible = Boolean(next);
      positioned = false;
      cancelSettle();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(showFrame);
      frame = 0;
      if (visible) {
        centerSavedValue();
        // Also covers a parent revealing its panel immediately after this call.
        showFrame = requestAnimationFrame(centerSavedValue);
      }
    },
    cleanup,
  };
}
