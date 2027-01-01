import test from 'node:test';
import assert from 'node:assert/strict';
import { renderTimeWheel, mountTimeWheel } from '../public/js/ui/time-wheel.js';

function classes() {
  const items = new Set();
  return {
    add: name => items.add(name), remove: name => items.delete(name),
    contains: name => items.has(name),
    toggle(name, force) { if (force ?? !items.has(name)) items.add(name); else items.delete(name); },
  };
}

// Narrow browser ports exercise the real controller: scroll geometry, native
// input events, pointer capture and pending lifecycle work, with no app/network.
function fixture(t, { count = 60, value = 0, hidden = false, onChange } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const frames = new Map();
  let frameId = 0;
  const previousRAF = globalThis.requestAnimationFrame;
  const previousCancel = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = callback => { frames.set(++frameId, callback); return frameId; };
  globalThis.cancelAnimationFrame = id => frames.delete(id);
  const input = new EventTarget();
  const attributes = new Map();
  input.value = String(value);
  input.setAttribute = (name, next) => attributes.set(name, next);
  input.getAttribute = name => attributes.get(name);
  input.focus = () => { input.focused = true; };
  const scroller = new EventTarget();
  scroller.classList = classes();
  scroller.clientHeight = hidden ? 0 : 200;
  scroller.children = Array.from({ length: count * 5 }, () => ({ style: {}, classList: classes() }));
  let scrollTop = 0;
  let scrollWrites = 0;
  Object.defineProperty(scroller, 'scrollTop', {
    get: () => scrollTop,
    set: next => { scrollTop = Math.max(0, Math.min(count * 5 * 40 - 40, next)); scrollWrites++; },
  });
  const captured = new Set();
  scroller.setPointerCapture = id => captured.add(id);
  scroller.hasPointerCapture = id => captured.has(id);
  scroller.releasePointerCapture = id => captured.delete(id);
  scroller.getBoundingClientRect = () => ({ top: 100 });
  const element = {
    dataset: { count: String(count), unit: count === 24 ? 'hours' : 'minutes' }, isConnected: true,
    querySelector: selector => selector === '.time-wheel-range' ? input : scroller,
  };
  const changes = [];
  const abort = new AbortController();
  const controls = mountTimeWheel(element, {
    signal: abort.signal,
    onChange(next) { changes.push(next); onChange?.(next, controls); },
  });
  function event(target, type, props = {}) {
    const ev = Object.assign(new Event(type, { cancelable: true }), props);
    target.dispatchEvent(ev);
    return ev;
  }
  const scroll = top => { scroller.scrollTop = top; event(scroller, 'scroll'); };
  function tick() {
    const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(callback => callback(0));
    t.mock.timers.tick(160);
  }
  t.after(() => {
    controls.cleanup();
    globalThis.requestAnimationFrame = previousRAF;
    globalThis.cancelAnimationFrame = previousCancel;
  });
  return { count, controls, input, attributes, scroller, element, abort, event, scroll, tick, frames, captured, changes,
    middle: count * 80, get scrollWrites() { return scrollWrites; } };
}

test('renderer exposes one exact-value native range and bounded visual cycles with escaped labels', () => {
  const html = renderTimeWheel({ id: 'minutes"', label: '<Duration minutes>', count: 60, value: 7, unit: 'minutes' });
  assert.equal((html.match(/type="range"/g) || []).length, 1);
  assert.equal((html.match(/class="time-wheel-value"/g) || []).length, 300);
  assert.match(html, /aria-hidden="true"/);
  assert.match(html, /value="7" aria-label="&lt;Duration minutes&gt;" aria-valuetext="7 minutes"/);
  assert.match(html, /for="minutes&quot;"/);
  assert.throws(() => renderTimeWheel({ id: 'bad', count: 0 }), RangeError);
});

test('native scrolling crosses both minute seams and settles once on the visual center', t => {
  const f = fixture(t, { value: 59 });
  assert.equal(f.scroller.scrollTop, f.middle + 59 * 40);
  f.scroll(f.scroller.scrollTop + 40);
  assert.deepEqual(f.changes, [], 'scrolling alone has not committed');
  f.tick();
  assert.equal(f.input.value, '0');
  assert.equal(f.scroller.scrollTop, f.middle);
  f.scroll(f.scroller.scrollTop - 40);
  f.tick();
  assert.equal(f.input.value, '59');
  assert.deepEqual(f.changes, [0, 59]);
  assert.equal(f.scroller.children.filter(row => row.classList.contains('is-centered')).length, 1);
});

test('far buffer rebases retain partial center offset before explicit mid-scroll flush', t => {
  const f = fixture(t, { count: 24, value: 10 });
  f.scroll(24 * 40 - 17);
  assert.equal(f.scroller.scrollTop, f.middle + 24 * 40 - 17);
  assert.equal(f.controls.flush(), 0);
  f.scroll(4 * 24 * 40 + 45);
  assert.equal(f.scroller.scrollTop, f.middle + 45);
  assert.equal(f.controls.flush(), 1);
  assert.deepEqual(f.changes, [0, 1]);
  f.tick();
  assert.deepEqual(f.changes, [0, 1], 'the settled timer must not duplicate a flush');
});

test('hidden mount, delayed show and hidden external changes preserve selected values', t => {
  const f = fixture(t, { hidden: true, value: 37 });
  assert.equal(f.scrollWrites, 0);
  f.event(f.scroller, 'scroll');
  assert.equal(f.controls.flush(), 37);
  f.controls.setVisible(false);
  f.controls.setValue(42);
  assert.equal(f.input.value, '42');
  f.controls.setVisible(true);
  f.scroller.clientHeight = 200;
  f.tick();
  assert.equal(f.scroller.scrollTop, f.middle + 42 * 40);
  assert.deepEqual(f.changes, []);
  f.scroll(f.middle + 43 * 40);
  f.controls.setVisible(false);
  assert.deepEqual(f.changes, [43], 'collapse commits the current visible center');
  f.scroller.clientHeight = 0;
  f.scroll(0);
  f.tick();
  assert.equal(f.input.value, '43');
  f.scroller.clientHeight = 200;
  f.controls.setVisible(true);
  assert.equal(f.scroller.scrollTop, f.middle + 43 * 40);
});

test('keyboard arrows wrap independently and native assistive input updates the same value', t => {
  const f = fixture(t, { count: 24, value: 23 });
  assert.equal(f.event(f.input, 'keydown', { key: 'ArrowUp' }).defaultPrevented, true);
  assert.equal(f.input.value, '0');
  f.event(f.input, 'keydown', { key: 'ArrowLeft' });
  assert.equal(f.input.value, '23');
  f.event(f.input, 'keydown', { key: 'Home' });
  assert.equal(f.input.value, '0');
  f.event(f.input, 'keydown', { key: 'End' });
  f.input.value = '7'; f.event(f.input, 'input');
  assert.equal(f.input.getAttribute('aria-valuetext'), '7 hours');
  assert.equal(f.scroller.scrollTop, f.middle + 7 * 40);
  assert.deepEqual(f.changes, [0, 23, 0, 23, 7]);
  assert.equal(f.event(f.input, 'keydown', { key: 'ArrowUp', ctrlKey: true }).defaultPrevented, false);
  assert.equal(f.input.value, '7');
});

test('mouse dragging across a buffer seam keeps its anchor and cancellation commits without tapping', t => {
  const f = fixture(t, { count: 24, value: 0 });
  const props = { pointerId: 1, pointerType: 'mouse', button: 0, clientY: 200 };
  f.event(f.scroller, 'pointerdown', props);
  assert.equal(f.captured.has(1), true);
  f.event(f.scroller, 'pointermove', { ...props, clientY: 1240 });
  assert.equal(f.scroller.scrollTop, f.middle + 22 * 40);
  f.event(f.scroller, 'pointermove', { ...props, clientY: 1280 });
  assert.equal(f.scroller.scrollTop, f.middle + 21 * 40, 'rebase does not make the next drag jump');
  f.event(f.scroller, 'pointercancel', { ...props, clientY: 1280 });
  assert.equal(f.captured.size, 0);
  assert.equal(f.scroller.classList.contains('is-dragging'), false);
  assert.equal(f.input.value, '21');
  assert.deepEqual(f.changes, [21]);
});

test('touch tap selects a visible neighbor and native pan cancellation waits for settling', t => {
  const f = fixture(t, { value: 59 });
  const props = { pointerId: 2, pointerType: 'touch', clientY: 240 };
  assert.equal(f.event(f.scroller, 'pointerdown', props).defaultPrevented, false);
  assert.equal(f.captured.size, 0, 'touch remains browser-owned');
  f.event(f.scroller, 'pointerup', props);
  assert.equal(f.input.value, '0', 'the next visual row wraps 59 to 00');
  f.event(f.scroller, 'pointerdown', { ...props, clientY: 200 });
  f.event(f.scroller, 'pointermove', { ...props, clientY: 160 });
  f.event(f.scroller, 'pointercancel', { ...props, clientY: 160 });
  f.scroll(f.middle + 4 * 40);
  assert.deepEqual(f.changes, [0]);
  f.tick();
  assert.deepEqual(f.changes, [0, 4]);
});

test('flush ends an active drag before collapse and hidden cancellation never reads zero geometry', t => {
  const f = fixture(t, { value: 10 });
  const props = { pointerId: 1, pointerType: 'mouse', button: 0, clientY: 200 };
  f.event(f.scroller, 'pointerdown', props);
  f.event(f.scroller, 'pointermove', { ...props, clientY: 135 });
  assert.equal(f.controls.flush(), 12);
  assert.equal(f.captured.size, 0);
  assert.deepEqual(f.changes, [12]);
  f.event(f.scroller, 'pointerdown', props);
  f.scroller.clientHeight = 0;
  f.scroller.scrollTop = 0;
  f.controls.setVisible(false);
  assert.equal(f.captured.size, 0, 'hide cancels capture even if layout has already disappeared');
  assert.equal(f.input.value, '12');
  f.tick();
  assert.deepEqual(f.changes, [12]);
});

test('programmatic sync and generated scroll events never loop callbacks', t => {
  const f = fixture(t, { value: 5, onChange(next, controls) { controls.setValue(next); controls.flush(); } });
  f.controls.setValue(15);
  assert.deepEqual(f.changes, []);
  f.event(f.scroller, 'scroll'); f.event(f.scroller, 'scrollend'); f.tick();
  assert.deepEqual(f.changes, []);
  f.scroll(f.middle + 16 * 40); f.tick();
  for (let i = 0; i < 4; i++) { f.event(f.scroller, 'scroll'); f.event(f.scroller, 'scrollend'); f.tick(); }
  assert.deepEqual(f.changes, [16]);
});

test('abort cancels captured drag, queued settle and frames without late callbacks', t => {
  const f = fixture(t, { value: 5 });
  f.scroll(f.middle + 9 * 40);
  f.controls.setVisible(true);
  f.event(f.scroller, 'pointerdown', { pointerId: 1, pointerType: 'mouse', button: 0, clientY: 200 });
  f.abort.abort();
  assert.equal(f.frames.size, 0);
  assert.equal(f.captured.size, 0);
  assert.equal(f.scroller.classList.contains('is-dragging'), false);
  f.tick();
  f.event(f.input, 'keydown', { key: 'ArrowUp' });
  f.scroll(f.middle + 40); f.event(f.scroller, 'scrollend'); f.tick();
  f.controls.setValue(50); f.controls.setVisible(true); f.controls.cleanup();
  assert.deepEqual(f.changes, []);
  assert.equal(f.input.value, '5');
});

test('already-aborted mounting never positions the wheel or installs live behavior', t => {
  const f = fixture(t);
  f.controls.cleanup();
  f.abort.abort();
  const writes = f.scrollWrites;
  const second = mountTimeWheel(f.element, { signal: f.abort.signal, onChange: next => f.changes.push(next) });
  assert.equal(f.scrollWrites, writes);
  f.event(f.input, 'keydown', { key: 'ArrowUp' });
  second.cleanup();
  assert.deepEqual(f.changes, []);
});
