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

function mount({ reducedMotion = false } = {}) {
  const timers = new Map(), frames = new Map();
  let serial = 0, now = 0;
  class Node {
    constructor() {
      this.children = []; this.dataset = {}; this.attributes = new Map(); this.handlers = new Map();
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
    querySelector() { return content; }
    querySelectorAll(selector) { const key = selector.match(/data-loop-index="(\d+)"/)?.[1]; return this.children.flatMap(child => child.children).filter(item => String(item.dataset.loopIndex) === key); }
    cloneNode() { const clone = new Node(); clone.dataset = { ...this.dataset }; clone.classes = new Set(this.classes); return clone; }
    closest() { return this.dataset.loopIndex == null ? null : this; }
    focus() { document.activeElement = this; }
    setPointerCapture() {}
    hasPointerCapture() { return false; }
  }
  const scroller = new Node(), content = new Node(), window = new Node();
  scroller.clientWidth = 160; scroller.scrollLeft = 0; scroller.children = [content];
  content.children = Array.from({ length: 3 }, (_, index) => { const item = new Node(); item.offsetLeft = index * 87; item.setAttribute('aria-pressed', 'false'); return item; });
  scroller.getBoundingClientRect = () => ({ left: 0, width: 160 });
  content.getBoundingClientRect = () => ({ left: scroller.children[0].children.length * 87 - scroller.scrollLeft, width: 261 });
  window.matchMedia = () => ({ matches: reducedMotion });
  const document = { createElement: () => new Node(), activeElement: null };
  const controller = new AbortController();
  const context = vm.createContext({ window, document, getComputedStyle: () => ({ columnGap: '7' }),
    performance: { now: () => now }, ResizeObserver: class { observe() {} disconnect() {} },
    setTimeout: fn => { const id = ++serial; timers.set(id, fn); return id; }, clearTimeout: id => timers.delete(id),
    requestAnimationFrame: fn => { const id = ++serial; frames.set(id, fn); return id; }, cancelAnimationFrame: id => frames.delete(id),
  });
  vm.runInContext(readFileSync(new URL('../public/js/ui/looping-category-strip.js', import.meta.url), 'utf8').replaceAll('export function ', 'function '), context);
  const wheel = context.mountLoopingCategoryStrip(scroller, { signal: controller.signal });
  const flushTimers = () => { const pending = [...timers.values()]; timers.clear(); pending.forEach(fn => fn()); };
  const flushFrames = () => { for (let count = 0; frames.size && count < 200; count++) { now += 16; const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn(now)); } assert.equal(frames.size, 0); };
  return { scroller, content, window, document, frames, timers, controller, wheel, flushTimers, flushFrames };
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
