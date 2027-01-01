import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { nearestStripItem } from '../public/js/ui/looping-category-strip.js';

test('centering chooses the nearest variable-width pill across either looping seam', () => {
  const centers = [35, 140, 285];
  assert.deepEqual(nearestStripItem(centers, 120, 350), { index: 1, delta: 20 });
  assert.deepEqual(nearestStripItem(centers, 345, 350), { index: 0, delta: 40 });
  assert.deepEqual(nearestStripItem(centers, 2, 350), { index: 0, delta: 33 });
  assert.deepEqual(nearestStripItem(centers, 285, 350), { index: 2, delta: 0 });
  assert.deepEqual(nearestStripItem([], 100, 350), { index: -1, delta: 0 });
  assert.deepEqual(nearestStripItem(centers, 100, 0), { index: -1, delta: 0 });
});

function mount({ reducedMotion = false, count = 3, viewportWidth = 160 } = {}) {
  const timers = new Map(), frames = new Map();
  const offsets = [];
  const resizeObservers = [];
  let serial = 0, now = 0;
  class Node {
    constructor() {
      this.children = []; this.dataset = {}; this.attributes = new Map(); this.handlers = new Map(); this.style = {};
      this.classes = new Set(); this.isConnected = true; this.offsetWidth = 80;
      this.classList = { add: value => this.classes.add(value), remove: value => this.classes.delete(value) };
    }
    addEventListener(type, handler) { this.handlers.set(type, [...(this.handlers.get(type) || []), handler]); }
    fire(type, data = {}) { const event = { type, target: this, preventDefault() {}, ...data }; for (const handler of this.handlers.get(type) || []) handler(event); }
    setAttribute(name, value) { this.attributes.set(name, value); }
    removeAttribute(name) { this.attributes.delete(name); }
    prepend(node) { this.children.unshift(node); }
    append(node) { this.children.push(node); }
    replaceChildren(...nodes) { this.children = nodes; }
    contains(node) { return this === node || this.children.some(child => child.contains(node)); }
    querySelector() { return content; }
    querySelectorAll(selector) { const key = selector.match(/data-loop-index="(\d+)"/)?.[1]; return this.children.flatMap(child => child.children).filter(item => String(item.dataset.loopIndex) === key); }
    cloneNode() { const clone = new Node(); clone.dataset = { ...this.dataset }; clone.attributes = new Map(this.attributes); clone.classes = new Set(this.classes); clone.offsetWidth = this.offsetWidth; return clone; }
    closest() { return this.dataset.loopIndex == null ? null : this; }
    focus() { document.activeElement = this; }
    setPointerCapture() {}
    hasPointerCapture() { return false; }
  }
  const scroller = new Node(), content = new Node(), window = new Node();
  scroller.clientWidth = viewportWidth; scroller.scrollLeft = 0; scroller.children = [content];
  content.children = Array.from({ length: count }, () => { const item = new Node(); Object.defineProperty(item, 'offsetLeft', { get: () => content.children.slice(0, Math.max(0, content.children.indexOf(item))).reduce((sum, sibling) => sum + sibling.offsetWidth + 7, 0) }); item.setAttribute('aria-pressed', 'false'); return item; });
  const originals = [...content.children];
  const cycleWidth = node => node.children.reduce((sum, item) => sum + item.offsetWidth + 7, 0);
  scroller.getBoundingClientRect = () => ({ left: 0, width: scroller.clientWidth });
  content.getBoundingClientRect = () => ({ left: cycleWidth(scroller.children[0]) - scroller.scrollLeft, width: cycleWidth(content) });
  window.matchMedia = () => ({ matches: reducedMotion });
  const document = { createElement: () => new Node(), activeElement: null };
  const controller = new AbortController();
  const context = vm.createContext({ window, document, getComputedStyle: () => ({ columnGap: '7' }),
    performance: { now: () => now }, ResizeObserver: class { constructor(callback) { resizeObservers.push(callback); } observe() {} disconnect() {} },
    setTimeout: fn => { const id = ++serial; timers.set(id, fn); return id; }, clearTimeout: id => timers.delete(id),
    requestAnimationFrame: fn => { const id = ++serial; frames.set(id, fn); return id; }, cancelAnimationFrame: id => frames.delete(id),
  });
  vm.runInContext(readFileSync(new URL('../public/js/ui/looping-category-strip.js', import.meta.url), 'utf8').replaceAll('export function ', 'function '), context);
  const wheel = context.mountLoopingCategoryStrip(scroller, { signal: controller.signal, onScroll: offset => offsets.push(offset) });
  const flushTimers = () => { const pending = [...timers.values()]; timers.clear(); pending.forEach(fn => fn()); };
  const flushFrame = () => { now += 16; const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn(now)); };
  const flushFrames = () => { for (let count = 0; frames.size && count < 200; count++) flushFrame(); assert.equal(frames.size, 0); };
  const centeredDelta = index => {
    const width = cycleWidth(content), start = cycleWidth(scroller.children[0]);
    const center = originals[index].offsetLeft + originals[index].offsetWidth / 2;
    const difference = center - (scroller.scrollLeft - start + scroller.clientWidth / 2);
    return ((difference + width / 2) % width + width) % width - width / 2;
  };
  return { scroller, content, originals, window, document, frames, timers, offsets, controller, wheel, flushTimers, flushFrame, flushFrames, centeredDelta,
    triggerResize: () => resizeObservers.forEach(callback => callback()),
  };
}

test('scroll settles at the centered pill without selecting a filter or duplicating keyboard entries', () => {
  const f = mount();
  f.scroller.scrollLeft += 30; f.scroller.fire('scroll');
  const before = f.scroller.scrollLeft;
  f.flushTimers();
  assert.equal(f.frames.size, 1);
  f.flushFrames();
  assert.ok(Math.abs(f.scroller.scrollLeft - before - 17) < 0.001);
  assert.ok(f.content.children[1].classes.has('is-centered'));
  assert.ok(f.content.children.every(item => item.attributes.get('aria-pressed') === 'false'));
  assert.equal(f.content.children.filter(item => item.tabIndex === 0).length, 1);
  for (const buffer of [f.scroller.children[0], f.scroller.children[2]]) {
    assert.equal(buffer.attributes.get('aria-hidden'), 'true');
    assert.ok(buffer.children.every(item => item.tabIndex === -1));
  }
});

test('touch holds off snapping until release and reduced motion settles without animation', () => {
  const f = mount({ reducedMotion: true });
  f.scroller.fire('touchstart');
  f.scroller.scrollLeft += 30; f.scroller.fire('scroll');
  const before = f.scroller.scrollLeft;
  f.flushTimers();
  assert.equal(f.scroller.scrollLeft, before);
  f.window.fire('touchend', { touches: [] }); f.flushTimers();
  assert.equal(f.scroller.scrollLeft - before, 17);
  assert.equal(f.frames.size, 0);
});

test('keyboard arrows center the focused pill without selecting it and abort cancels settling', () => {
  const f = mount();
  f.scroller.fire('keydown', { target: f.content.children[0], key: 'ArrowRight' });
  assert.equal(f.document.activeElement, f.content.children[1]);
  assert.ok(f.content.children[1].classes.has('is-centered'));
  assert.equal(f.content.children[1].attributes.get('aria-pressed'), 'false');
  f.scroller.scrollLeft += 10; f.scroller.fire('scroll'); f.flushTimers();
  assert.equal(f.frames.size, 1);
  f.controller.abort();
  assert.equal(f.frames.size, 0);
  assert.equal(f.timers.size, 0);
});

test('a dragged pill suppresses its trailing click instead of choosing a filter', () => {
  const f = mount();
  f.scroller.fire('pointerdown', { pointerType: 'mouse', button: 0, pointerId: 1, clientX: 100 });
  f.window.fire('pointermove', { pointerId: 1, clientX: 60 });
  f.window.fire('pointerup', { pointerId: 1 });
  let prevented = false, stopped = false;
  f.scroller.fire('click', { target: f.content.children[0], detail: 1, preventDefault() { prevented = true; }, stopImmediatePropagation() { stopped = true; } });
  assert.equal(prevented, true); assert.equal(stopped, true);
  assert.ok(f.content.children.every(item => item.attributes.get('aria-pressed') === 'false'));
  f.controller.abort();
});

test('an off-center tap animates that pill to center after its selected width changes', () => {
  const f = mount();
  const before = f.scroller.scrollLeft;
  f.scroller.fire('click', { target: f.content.children[1], detail: 1 });
  // The filter handler runs after capture and may make selected text wider.
  f.content.children[1].offsetWidth = 92;
  assert.equal(f.scroller.scrollLeft, before);
  f.flushFrame();
  assert.ok(f.frames.size > 0);
  f.flushFrames();
  assert.ok(Math.abs(f.centeredDelta(1)) < 0.001);
  assert.equal(f.document.activeElement, f.content.children[1]);
  assert.equal(f.content.children[1].attributes.get('aria-pressed'), 'false');
});

test('tapping a visual seam copy centers its category and focuses the original only', () => {
  const f = mount();
  f.scroller.scrollLeft += 240; f.scroller.fire('scroll');
  const clone = f.scroller.children[2].children[0];
  assert.equal(Number(clone.dataset.loopIndex), 0);
  f.scroller.fire('click', { target: clone, detail: 1 });
  f.flushFrames();
  assert.ok(Math.abs(f.centeredDelta(0)) < 0.001);
  assert.equal(f.document.activeElement, f.content.children[0]);
  assert.equal(clone.tabIndex, -1);
  assert.equal(f.content.children.filter(item => item.tabIndex === 0).length, 1);
});

test('a tapped selection leaves the wheel immediately and its pending animation cannot restore it', () => {
  const f = mount();
  let calls = 0;
  const selected = new Set();
  f.scroller.addEventListener('click', event => {
    calls++;
    selected.add(Number(event.target.dataset.loopIndex));
    f.wheel.setAvailable(item => !selected.has(Number(item.dataset.loopIndex)));
  });
  f.scroller.fire('click', { target: f.originals[1], detail: 1 });
  assert.equal(f.content.children.includes(f.originals[1]), false);
  assert.equal(f.scroller.querySelectorAll('[data-loop-index="1"]').length, 0);
  assert.notEqual(f.document.activeElement, f.originals[1]);
  assert.ok(f.content.children.includes(f.document.activeElement));
  f.flushFrames(); f.flushTimers(); f.flushFrames();
  assert.equal(calls, 1);
  assert.equal(f.scroller.querySelectorAll('[data-loop-index="1"]').length, 0);
  assert.equal(f.originals[1].tabIndex, -1);
});

test('reduced-motion taps center after measurement without an animation frame loop', () => {
  const f = mount({ reducedMotion: true });
  f.scroller.fire('click', { target: f.content.children[1], detail: 1 });
  f.flushFrame();
  assert.equal(f.frames.size, 0);
  assert.ok(Math.abs(f.centeredDelta(1)) < 0.001);
});

test('remeasurement during tap centering preserves the tapped target', () => {
  const f = mount();
  f.scroller.fire('click', { target: f.content.children[1], detail: 1 });
  f.flushFrame(); f.flushFrame();
  f.content.children[0].offsetWidth = 110;
  f.triggerResize(); f.flushFrames();
  assert.ok(Math.abs(f.centeredDelta(1)) < 0.001);
  assert.equal(f.document.activeElement, f.content.children[1]);
  assert.equal(f.content.children[1].attributes.get('aria-pressed'), 'false');
});

test('available categories retain source order and a surviving scroll anchor through removal and restoration', () => {
  const f = mount();
  f.scroller.scrollLeft += 120; f.scroller.fire('scroll');
  const anchorBefore = f.centeredDelta(2);
  assert.equal(f.wheel.setAvailable(item => Number(item.dataset.loopIndex) !== 0), 2);
  assert.deepEqual(f.content.children.map(item => Number(item.dataset.loopIndex)), [1, 2]);
  assert.ok(Math.abs(f.centeredDelta(2) - anchorBefore) < 0.001);
  assert.equal(f.scroller.querySelectorAll('[data-loop-index="0"]').length, 0);
  assert.equal(f.originals[0].tabIndex, -1);
  f.wheel.setAvailable(() => true);
  assert.deepEqual(f.content.children, f.originals);
  assert.ok(Math.abs(f.centeredDelta(2) - anchorBefore) < 0.001);
  assert.equal(new Set(f.content.children).size, 3);
  assert.equal(f.content.children.filter(item => item.tabIndex === 0).length, 1);
  for (const buffer of [f.scroller.children[0], f.scroller.children[2]]) {
    assert.equal(buffer.attributes.get('aria-hidden'), 'true');
    assert.ok(buffer.children.every(item => item.tabIndex === -1));
  }
});

test('restoring with the selected-pill remove button or search focused never steals focus', () => {
  const f = mount();
  const searchOrRemoveButton = { id: 'outside-wheel' };
  f.document.activeElement = searchOrRemoveButton;
  f.wheel.setAvailable(item => Number(item.dataset.loopIndex) !== 1);
  assert.equal(f.document.activeElement, searchOrRemoveButton);
  f.wheel.setAvailable(() => true);
  f.flushTimers(); f.flushFrames();
  assert.equal(f.document.activeElement, searchOrRemoveButton);
  assert.deepEqual(f.content.children, f.originals);
});

test('keyboard navigation skips unavailable categories and one or zero choices stay safe', () => {
  const f = mount();
  f.wheel.setAvailable(item => Number(item.dataset.loopIndex) !== 1);
  f.scroller.fire('keydown', { target: f.originals[0], key: 'ArrowRight' });
  assert.equal(f.document.activeElement, f.originals[2]);
  f.wheel.setAvailable(item => Number(item.dataset.loopIndex) === 0);
  assert.deepEqual(f.content.children, [f.originals[0]]);
  assert.equal(f.document.activeElement, f.originals[0]);
  assert.equal(f.scroller.children[0].children.length + f.scroller.children[2].children.length, 0);
  f.scroller.fire('keydown', { target: f.originals[0], key: 'ArrowRight' });
  assert.equal(f.document.activeElement, f.originals[0]);
  f.wheel.setAvailable(() => false);
  assert.equal(f.content.children.length, 0);
  assert.equal(f.document.activeElement, f.scroller);
  assert.equal(f.scroller.scrollLeft, 0);
  f.scroller.fire('wheel', { deltaX: 80, deltaY: 0, deltaMode: 0 });
  f.flushTimers(); f.flushFrames();
  f.wheel.setAvailable(() => true);
  assert.equal(f.content.children.length, 3);
  assert.equal(f.document.activeElement, f.originals[0]);
  assert.ok(Number.isFinite(f.scroller.scrollLeft));
});

test('unchanged availability does not rebuild clones, move focus, or interrupt scrolling', () => {
  const f = mount();
  const copies = [...f.scroller.children[2].children];
  f.scroller.scrollLeft += 30; f.scroller.fire('scroll');
  const before = f.scroller.scrollLeft;
  f.wheel.setAvailable(() => true);
  assert.equal(f.scroller.scrollLeft, before);
  assert.deepEqual(f.scroller.children[2].children, copies);
  assert.equal(f.document.activeElement, null);
  f.flushTimers(); f.flushFrames();
  assert.ok(Math.abs(f.centeredDelta(1)) < 0.001);
});

test('replacing every available item uses fresh geometry and keeps focus on an available category', () => {
  const f = mount({ count: 4 });
  f.originals[0].focus();
  f.wheel.setAvailable(item => Number(item.dataset.loopIndex) < 2);
  f.scroller.scrollLeft += 40; f.scroller.fire('scroll');
  f.originals[2].offsetWidth = 130;
  f.wheel.setAvailable(item => Number(item.dataset.loopIndex) >= 2);
  assert.deepEqual(f.content.children, f.originals.slice(2));
  assert.equal(f.scroller.querySelectorAll('[data-loop-index="0"]').length, 0);
  assert.equal(f.scroller.querySelectorAll('[data-loop-index="1"]').length, 0);
  assert.equal(f.document.activeElement, f.originals[2]);
  assert.ok(Number.isFinite(f.scroller.scrollLeft));
  f.flushTimers(); f.flushFrames();
  assert.ok([2, 3].some(index => Math.abs(f.centeredDelta(index)) < 0.001));
  f.scroller.fire('keydown', { target: f.originals[2], key: 'ArrowRight' });
  assert.equal(f.document.activeElement, f.originals[3]);
});

test('programmatic centering crosses either seam by the shortest path without focusing or selecting', () => {
  const f = mount({ count: 4 });
  const calendarButton = { id: 'outside-wheel' };
  f.document.activeElement = calendarButton;
  f.wheel.center(item => item === f.originals[0], { smooth: false });
  assert.ok(Math.abs(f.centeredDelta(0)) < 0.001);
  for (const [index, direction] of [[1, 1], [0, -1]]) {
    const before = f.scroller.scrollLeft;
    let remaining = direction * f.centeredDelta(index);
    assert.ok(Math.abs(remaining - 87) < 0.001);
    f.wheel.center(item => item === f.originals[index]);
    assert.ok(f.frames.size > 0);
    for (let frame = 0; f.frames.size && frame < 200; frame++) {
      f.flushFrame();
      const next = direction * f.centeredDelta(index);
      assert.ok(next >= -0.001 && next <= remaining + 0.001);
      remaining = next;
    }
    assert.equal(f.frames.size, 0);
    assert.ok(Math.abs(f.centeredDelta(index)) < 0.001);
    assert.ok(direction * (f.scroller.scrollLeft - before) < 0, 'physical scroll position wraps at the seam');
    assert.equal(f.document.activeElement, calendarButton);
    assert.ok(f.originals.every(item => item.attributes.get('aria-pressed') === 'false'));
    assert.equal(f.originals.filter(item => item.tabIndex === 0).length, 1);
    assert.equal(f.originals[index].tabIndex, 0);
  }
});

test('programmatic centering respects reduced motion and an explicit immediate request', () => {
  for (const reducedMotion of [false, true]) {
    const f = mount({ reducedMotion });
    const options = reducedMotion ? undefined : { smooth: false };
    f.wheel.center(item => item === f.originals[2], options);
    assert.ok(Math.abs(f.centeredDelta(2)) < 0.001);
    assert.equal(f.frames.size, 0);
    assert.equal(f.timers.size, 0);
    assert.equal(f.document.activeElement, null);
    assert.ok(f.originals.every(item => item.attributes.get('aria-pressed') === 'false'));
  }
});

test('a hidden wheel retains programmatic centering until visible geometry is measured', () => {
  const f = mount({ count: 4, viewportWidth: 0 });
  const flexibleButton = { id: 'flexible-mode' };
  f.document.activeElement = flexibleButton;
  f.wheel.center(item => item === f.originals[3]);
  f.wheel.refresh();
  assert.equal(f.scroller.scrollLeft, 0);
  assert.equal(f.frames.size, 0);
  assert.equal(f.scroller.children[0].children.length, 0);
  f.scroller.clientWidth = 160;
  f.triggerResize();
  f.flushFrames();
  assert.ok(Math.abs(f.centeredDelta(3)) < 0.001);
  assert.equal(f.document.activeElement, flexibleButton);
  assert.equal(f.originals[3].tabIndex, 0);
  assert.ok(f.scroller.children[0].children.length > 0);
  assert.ok(f.originals.every(item => item.attributes.get('aria-pressed') === 'false'));
});

test('hidden scroll events preserve the visible wheel offset until it is refreshed', () => {
  const f = mount();
  f.scroller.scrollLeft += 30; f.scroller.fire('scroll');
  const before = f.scroller.scrollLeft;
  const offsetsBefore = [...f.offsets];
  // display:none can clear the browser's physical scroll offset and emit scroll.
  f.scroller.clientWidth = 0;
  f.scroller.scrollLeft = 0;
  f.scroller.fire('scroll');
  f.wheel.refresh();
  assert.deepEqual(f.offsets, offsetsBefore);
  f.scroller.clientWidth = 160;
  f.wheel.refresh();
  assert.equal(f.scroller.scrollLeft, before);
  assert.equal(f.content.children.filter(item => item.tabIndex === 0).length, 1);
  f.controller.abort();
});

test('collapsing while settle or momentum is pending stops hidden motion and restores the offset', () => {
  for (const motion of ['settle timer', 'snap animation', 'drag momentum']) {
    const f = mount();
    if (motion === 'drag momentum') {
      f.scroller.fire('pointerdown', { pointerType: 'mouse', button: 0, pointerId: 1, clientX: 100 });
      f.window.fire('pointermove', { pointerId: 1, clientX: 60 });
      f.window.fire('pointerup', { pointerId: 1 });
    } else {
      f.scroller.scrollLeft += 30; f.scroller.fire('scroll');
      if (motion === 'snap animation') f.flushTimers();
    }
    assert.ok(f.timers.size || f.frames.size, motion);
    const before = f.scroller.scrollLeft;
    const offsetsBefore = [...f.offsets];
    f.scroller.clientWidth = 0;
    f.scroller.scrollLeft = 0;
    f.flushTimers(); f.flushFrames();
    assert.deepEqual(f.offsets, offsetsBefore, motion);
    assert.equal(f.frames.size, 0, motion);
    f.scroller.clientWidth = 160;
    f.wheel.refresh();
    assert.equal(f.scroller.scrollLeft, before, motion);
    f.controller.abort();
  }
});

test('removing a category while hidden preserves the previous visible scroll anchor', () => {
  const f = mount();
  f.scroller.scrollLeft += 120; f.scroller.fire('scroll');
  const anchorBefore = f.centeredDelta(2);
  f.scroller.clientWidth = 0;
  f.scroller.scrollLeft = 0;
  f.wheel.setAvailable(item => item !== f.originals[0]);
  f.flushTimers(); f.flushFrames();
  f.scroller.clientWidth = 160;
  f.wheel.refresh();
  assert.deepEqual(f.content.children, f.originals.slice(1));
  assert.ok(Math.abs(f.centeredDelta(2) - anchorBefore) < 0.001);
  f.controller.abort();
});

test('successive hidden category changes preserve a surviving item from the last visible geometry', () => {
  const f = mount({ count: 5 });
  f.scroller.scrollLeft += 120; f.scroller.fire('scroll');
  const anchorBefore = f.centeredDelta(2);
  f.scroller.clientWidth = 0;
  f.scroller.scrollLeft = 0;
  f.wheel.setAvailable(item => item !== f.originals[0]);
  f.wheel.setAvailable(item => ![f.originals[0], f.originals[1]].includes(item));
  f.wheel.setAvailable(item => item !== f.originals[1]);
  f.flushTimers(); f.flushFrames();
  f.scroller.clientWidth = 160;
  f.wheel.refresh();
  assert.deepEqual(f.content.children, [f.originals[0], ...f.originals.slice(2)]);
  assert.ok(Math.abs(f.centeredDelta(2) - anchorBefore) < 0.001);
  f.controller.abort();
});

test('refresh preserves the focused center through width changes and updates visual copies', () => {
  const f = mount();
  f.scroller.fire('keydown', { target: f.originals[0], key: 'ArrowRight' });
  const focused = f.originals[1];
  const oldCopies = [...f.scroller.children[0].children, ...f.scroller.children[2].children];
  assert.ok(Math.abs(f.centeredDelta(1)) < 0.001);
  f.originals[0].offsetWidth = 120;
  focused.setAttribute('aria-pressed', 'true');
  focused.classList.add('is-active');
  f.wheel.refresh();
  assert.equal(f.document.activeElement, focused);
  assert.ok(Math.abs(f.centeredDelta(1)) < 0.001);
  assert.equal(focused.tabIndex, 0);
  assert.equal(f.originals.filter(item => item.tabIndex === 0).length, 1);
  const copies = [...f.scroller.children[0].children, ...f.scroller.children[2].children];
  assert.ok(copies.every(item => !oldCopies.includes(item)));
  const focusedCopies = copies.filter(item => item.dataset.loopIndex === focused.dataset.loopIndex);
  assert.ok(focusedCopies.length > 0);
  assert.ok(focusedCopies.every(item => item.attributes.get('aria-pressed') === 'true' && item.classes.has('is-active') && item.classes.has('is-centered')));
  assert.ok(copies.every(item => item.tabIndex === -1));
  assert.equal(f.scroller.children[0].attributes.get('aria-hidden'), 'true');
  assert.equal(f.scroller.children[2].attributes.get('aria-hidden'), 'true');
});

test('programmatic centering preserves restored keyboard focus and repairs its roving tab stop', () => {
  const f = mount();
  // A caller can restore focus after replacing and remounting the date content.
  f.originals[1].focus();
  f.wheel.center(item => item === f.originals[2], { smooth: false });
  assert.ok(Math.abs(f.centeredDelta(2)) < 0.001);
  assert.equal(f.document.activeElement, f.originals[1]);
  assert.deepEqual(f.originals.map(item => item.tabIndex), [-1, 0, -1]);
  f.scroller.fire('keydown', { target: f.originals[1], key: 'ArrowLeft' });
  assert.equal(f.document.activeElement, f.originals[0]);
  assert.ok(Math.abs(f.centeredDelta(0)) < 0.001);
  assert.ok(f.originals.every(item => item.attributes.get('aria-pressed') === 'false'));
});
