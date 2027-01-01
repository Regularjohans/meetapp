import test from 'node:test';
import assert from 'node:assert/strict';
import { startFirstVisitTour } from '../public/js/ui/first-visit-tour.js';

const KEY = 'wannajoin_first_visit_tour_v1';

class Events {
  listeners = new Map();
  addEventListener(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(handler);
  }
  removeEventListener(type, handler) { this.listeners.get(type)?.delete(handler); }
  emit(type, props = {}) {
    const event = { target: this, prevented: false, stopped: false,
      preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...props };
    for (const handler of [...(this.listeners.get(type) || [])]) handler(event);
    return event;
  }
  listenerCount() { return [...this.listeners.values()].reduce((sum, handlers) => sum + handlers.size, 0); }
}

// Native modal mechanics and actual CSS are covered in browser checks. These
// doubles exercise the controller's storage, focus, positioning and teardown.
class Element extends Events {
  constructor(doc, tag) {
    super();
    this.ownerDocument = doc;
    this.tagName = tag;
    this.children = [];
    this.attributes = {};
    this.style = {};
    this.hidden = false;
    this.rect = { left: 16, top: 140, width: 288, height: 48, right: 304, bottom: 188 };
    this.classList = { toggle: () => {} };
    if (tag === 'dialog') {
      this.showModal = () => {
        this.open = true;
        this.modalCalls = (this.modalCalls || 0) + 1;
        this.all().find(element => element.autofocus)?.focus();
      };
      this.close = () => { this.open = false; this.emit('close'); };
    }
  }
  get isConnected() { return this === this.ownerDocument.body || Boolean(this.parent?.isConnected); }
  get offsetWidth() { return parseFloat(this.style.width) || this.rect.width; }
  get offsetHeight() { return Math.min(222, parseFloat(this.style.maxHeight) || 222); }
  setAttribute(name, value) { this.attributes[name] = value; }
  append(...elements) { elements.forEach(element => { element.parent = this; this.children.push(element); }); }
  remove() { this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; }
  all() { return this.children.flatMap(child => [child, ...child.all()]); }
  contains(element) { return element === this || this.all().includes(element); }
  querySelector(selector) {
    const element = this.ownerDocument.querySelector(selector);
    return this.contains(element) ? element : null;
  }
  getClientRects() { return this.isConnected && !this.hidden ? [this.rect] : []; }
  getBoundingClientRect() { return this.rect; }
  focus() { this.ownerDocument.activeElement = this; this.ownerDocument.emit('focusin', { target: this }); }
}

function fixture({ stored, blocked = false, writeBlocked = false, missing = false, native = false } = {}) {
  const doc = new Events();
  doc.body = new Element(doc, 'body');
  const lookup = new Map();
  doc.querySelector = selector => selector === 'dialog[open], #modal-backdrop'
    ? doc.body.all().find(element => element.tagName === 'dialog' && element.open) || null
    : lookup.get(selector) || null;
  doc.createElement = tag => new Element(doc, tag);
  const values = new Map(stored === undefined ? [] : [[KEY, stored]]);
  const writes = [];
  const win = new Events();
  doc.defaultView = win;
  win.innerWidth = 320;
  win.innerHeight = 568;
  win.localStorage = {
    getItem(key) { if (blocked) throw new Error('Storage denied'); return values.get(key) ?? null; },
    setItem(key, value) { if (writeBlocked) throw new Error('Quota exceeded'); writes.push([key, value]); values.set(key, value); },
  };
  win.Capacitor = { isNativePlatform: () => native };
  win.getComputedStyle = () => ({ paddingLeft: '12px', paddingTop: '12px', paddingRight: '12px', paddingBottom: '12px' });
  win.visualViewport = Object.assign(new Events(), { width: 320, height: 568, offsetLeft: 0, offsetTop: 0 });
  const frames = new Map();
  let nextFrame = 0;
  win.requestAnimationFrame = fn => { frames.set(++nextFrame, fn); return nextFrame; };
  win.cancelAnimationFrame = id => frames.delete(id);
  const observers = [];
  win.ResizeObserver = class {
    constructor(callback) { this.callback = callback; this.observed = []; observers.push(this); }
    observe(element) { this.observed.push(element); }
    disconnect() { this.disconnected = true; }
  };
  const add = (selector, parent = doc.body) => {
    const element = new Element(doc, 'button');
    lookup.set(selector, element);
    parent.append(element);
    return element;
  };
  const container = add('#app-view');
  const invoker = add('.explore-filters-btn', container);
  doc.activeElement = invoker;
  const search = add('.discovery-search-row', container);
  add('#create-activity', container);
  const nav = add('.bottom-nav');
  nav.rect = { left: 0, right: 320, top: 500, bottom: 568, width: 320, height: 68 };
  const active = add('.bottom-nav [data-tab="active"]', nav);
  active.rect = { left: 107, right: 214, top: 500, bottom: 568, width: 107, height: 68 };
  add('.bottom-nav [data-tab="feed"]', nav).rect = { ...active.rect, left: 214, right: 320, width: 106 };
  add('#calendar-button').rect = { left: 210, right: 254, top: 12, bottom: 56, width: 44, height: 44 };
  if (missing) lookup.delete('#calendar-button');
  const signal = new Events();
  const dialog = () => doc.body.all().find(element => element.tagName === 'dialog');
  const find = className => dialog()?.all().find(element => element.className === className);
  return {
    doc, win, container, invoker, signal, values, writes, observers, frames, search, nav,
    dialog, find,
    start: () => startFirstVisitTour({ container, signal }),
    click: kind => find(`first-visit-tour-${kind}`).onclick(),
    key: (key, shiftKey = false) => doc.emit('keydown', { key, shiftKey }),
    flush() { const queued = [...frames.values()]; frames.clear(); queued.forEach(callback => callback()); },
  };
}

test('starts a named five-step modal without marking a first visit complete', () => {
  const f = fixture();
  const cleanup = f.start();
  assert.equal(f.dialog().modalCalls, 1);
  assert.equal(f.dialog().attributes['aria-labelledby'], f.find('first-visit-tour-title').id);
  assert.equal(f.find('first-visit-tour-progress').textContent, 'Quick tour · 1 of 5');
  assert.equal(f.find('first-visit-tour-back').hidden, true);
  assert.equal(f.doc.activeElement, f.find('first-visit-tour-title'));
  assert.equal(f.writes.length, 0);
  f.start();
  assert.equal(f.doc.body.all().filter(element => element.tagName === 'dialog').length, 1);
  cleanup();
});

test('Next and Back retain progress; only Got it stores completed', () => {
  const f = fixture();
  f.start();
  for (let index = 0; index < 4; index++) f.click('next');
  assert.equal(f.find('first-visit-tour-next').textContent, 'Got it');
  assert.match(f.find('first-visit-tour-copy').textContent, /story or photo/);
  assert.equal(f.writes.length, 0);
  f.click('back');
  assert.equal(f.find('first-visit-tour-title').textContent, 'See what’s coming up');
  f.click('next');
  f.click('next');
  assert.deepEqual(f.writes, [[KEY, 'completed']]);
  assert.equal(f.dialog(), undefined);
  assert.equal(f.doc.activeElement, f.invoker);
  f.start();
  assert.equal(f.dialog(), undefined);
});

test('Skip and Escape dismiss explicitly and remember skipped', () => {
  for (const dismiss of ['skip', 'Escape']) {
    const f = fixture();
    f.start();
    if (dismiss === 'skip') f.click('skip');
    else {
      const event = f.key('Escape');
      assert.equal(event.prevented, true);
      assert.equal(event.stopped, true);
    }
    assert.deepEqual(f.writes, [[KEY, 'skipped']]);
    assert.equal(f.dialog(), undefined);
    assert.equal(f.doc.activeElement, f.invoker);
  }
});

test('keyboard focus stays within visible tour controls', () => {
  const f = fixture();
  f.start();
  assert.equal(f.key('Tab').prevented, true);
  assert.equal(f.doc.activeElement, f.find('first-visit-tour-skip'));
  f.key('Tab', true);
  assert.equal(f.doc.activeElement, f.find('first-visit-tour-next'));
  f.key('Tab');
  assert.equal(f.doc.activeElement, f.find('first-visit-tour-skip'));
  f.invoker.focus();
  assert.equal(f.doc.activeElement, f.find('first-visit-tour-title'));
  f.click('next');
  assert.equal(f.find('first-visit-tour-back').hidden, false);
  f.click('skip');
});

test('route abort clears listeners and observers without recording completion', () => {
  const f = fixture();
  const cleanup = f.start();
  f.win.emit('resize');
  assert.equal(f.frames.size, 1);
  f.signal.aborted = true;
  f.signal.emit('abort');
  cleanup();
  assert.equal(f.dialog(), undefined);
  assert.equal(f.writes.length, 0);
  assert.equal(f.frames.size, 0);
  for (const events of [f.doc, f.win, f.win.visualViewport, f.container, f.signal]) assert.equal(events.listenerCount(), 0);
  assert.ok(f.observers.every(observer => observer.disconnected));
  f.signal.aborted = false;
  f.start();
  assert.ok(f.dialog(), 'an interrupted tour remains eligible with usable storage');
  f.click('skip');
});

test('blocked storage shows at most once per document, including after abort', () => {
  const f = fixture({ blocked: true });
  f.start()();
  f.start();
  assert.equal(f.dialog(), undefined);
  assert.equal(f.writes.length, 0);
  const g = fixture({ writeBlocked: true });
  g.start();
  g.click('skip');
  g.start();
  assert.equal(g.dialog(), undefined, 'a failed preference write still remembers explicit dismissal in this document');
});

test('recorded visits, missing anchors, aborted routes and native shells do not launch', () => {
  for (const options of [{ stored: 'completed' }, { stored: 'skipped' }, { missing: true }, { native: true }]) {
    const f = fixture(options);
    f.start();
    assert.equal(f.dialog(), undefined);
    assert.equal(f.writes.length, 0);
  }
  const f = fixture();
  f.signal.aborted = true;
  f.start();
  assert.equal(f.dialog(), undefined);
});

test('tooltip stays within 320px margins and above navigation across all five anchors', () => {
  const f = fixture();
  f.start();
  for (let step = 0; step < 5; step++) {
    const panel = f.find('first-visit-tour-panel');
    assert.ok(parseFloat(panel.style.left) >= 12);
    assert.ok(parseFloat(panel.style.left) + panel.offsetWidth <= 308);
    assert.ok(parseFloat(panel.style.top) >= 12);
    assert.ok(parseFloat(panel.style.top) + panel.offsetHeight <= f.nav.rect.top - 12);
    if (step < 4) f.click('next');
  }
  f.win.visualViewport.height = 360;
  f.win.visualViewport.emit('resize');
  f.flush();
  const panel = f.find('first-visit-tour-panel');
  assert.ok(parseFloat(panel.style.top) + panel.offsetHeight <= 348);
  f.click('skip');
});

test('detached activity view closes on the next positioning update without completion', () => {
  const f = fixture();
  f.start();
  f.container.remove();
  f.win.emit('resize');
  f.flush();
  assert.equal(f.dialog(), undefined);
  assert.equal(f.writes.length, 0);
});
