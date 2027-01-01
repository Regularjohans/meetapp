import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import { buildDateChoices } from '../public/js/ui/date-strip.js';

test('date choices cross month/year boundaries in local calendar order without changing today', () => {
  const today = new Date(2026, 11, 30, 23, 59);
  const before = today.getTime();
  const choices = buildDateChoices({ today, days: 4 });
  assert.deepEqual(choices.map(choice => choice.key), ['ALL', 'TODAY', 'TOMORROW', '2027-01-01', '2027-01-02']);
  assert.deepEqual(choices.map(choice => choice.label), ['Any day', 'Today', 'Tomorrow', 'Fri 1 Jan 2027', 'Sat 2 Jan 2027']);
  assert.match(choices[3].ariaLabel, /Friday.*1 January 2027/);
  assert.equal(today.getTime(), before);
  const leap = buildDateChoices({ today: new Date(2028, 1, 27, 23), days: 4 });
  assert.deepEqual(leap.map(choice => choice.key), ['ALL', 'TODAY', 'TOMORROW', '2028-02-29', '2028-03-01']);
});

test('selected dates outside the default window stay chronological and invalid or duplicate days are excluded', () => {
  const today = new Date(2027, 0, 1, 12);
  const keys = selectedDate => buildDateChoices({ today, days: 3, selectedDate }).map(choice => choice.key);
  assert.deepEqual(keys('2027-02-03'), ['ALL', 'TODAY', 'TOMORROW', '2027-01-03', '2027-02-03']);
  assert.deepEqual(keys('2026-12-31'), ['ALL', '2026-12-31', 'TODAY', 'TOMORROW', '2027-01-03']);
  for (const selected of ['2027-01-01', '2027-01-02', '2027-01-03', '2027-02-30', 'WEEK', 'MONTH', 'not-a-date']) {
    assert.deepEqual(keys(selected), ['ALL', 'TODAY', 'TOMORROW', '2027-01-03']);
  }
  assert.equal(buildDateChoices({ today }).length, 15);
});

test('dates in another month or year have unambiguous short labels', () => {
  const today = new Date(2027, 0, 1, 12);
  const selectedLabel = selectedDate => buildDateChoices({ today, selectedDate }).find(choice => choice.key === selectedDate).label;
  assert.equal(selectedLabel('2027-01-29'), 'Fri 29');
  assert.equal(selectedLabel('2027-02-05'), 'Fri 5 Feb');
  assert.equal(selectedLabel('2028-02-05'), 'Sat 5 Feb 2028');
});

test('creation dates are fixed ISO days with no Any day, while retaining friendly labels', () => {
  const today = new Date(2026, 11, 31, 23, 59);
  const choices = buildDateChoices({ today, days: 4, fixedDates: true });
  assert.deepEqual(choices.map(choice => choice.key), ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
  assert.deepEqual(choices.map(choice => choice.label), ['Today', 'Tomorrow', 'Sat 2 Jan 2027', 'Sun 3 Jan 2027']);
  assert.match(choices[1].ariaLabel, /Tomorrow, Friday.*1 January 2027/);
  assert.equal(buildDateChoices({ today, fixedDates: true }).length, 14);
  assert.equal(buildDateChoices({ today })[0].key, 'ALL');
});

test('creation retains an edited past date or calendar-picked later date exactly once', () => {
  const today = new Date(2027, 0, 1, 12);
  const keys = selectedDate => buildDateChoices({ today, days: 3, selectedDate, fixedDates: true }).map(choice => choice.key);
  assert.deepEqual(keys('2026-12-20'), ['2026-12-20', '2027-01-01', '2027-01-02', '2027-01-03']);
  assert.deepEqual(keys('2028-02-05'), ['2027-01-01', '2027-01-02', '2027-01-03', '2028-02-05']);
  for (const selected of ['2027-01-01', '2027-01-02', '2027-02-30', 'ALL', '']) {
    assert.deepEqual(keys(selected), ['2027-01-01', '2027-01-02', '2027-01-03']);
  }
});

test('Oslo daylight-saving transitions neither skip nor duplicate a local day', () => {
  const moduleURL = new URL('../public/js/ui/date-strip.js', import.meta.url).href;
  const script = `import { buildDateChoices } from ${JSON.stringify(moduleURL)};
    console.log(JSON.stringify(['2027-03-27T23:30:00','2027-10-30T23:30:00'].map(value => buildDateChoices({today:new Date(value),days:5}).map(choice=>choice.key))));`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, TZ: 'Europe/Oslo' }, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [
    ['ALL', 'TODAY', 'TOMORROW', '2027-03-29', '2027-03-30', '2027-03-31'],
    ['ALL', 'TODAY', 'TOMORROW', '2027-11-01', '2027-11-02', '2027-11-03'],
  ]);
});

function mount({ reducedMotion = false } = {}) {
  let resizeCallback, disconnected = false;
  const scrollCalls = [], focusCalls = [];
  const document = { activeElement: null };
  class Node {
    constructor() {
      this.children = []; this.dataset = {}; this.attributes = new Map(); this.handlers = new Map(); this.classes = new Set(); this.captures = new Set();
      this.classList = { add: key => this.classes.add(key), remove: key => this.classes.delete(key), toggle: (key, yes) => yes ? this.classes.add(key) : this.classes.delete(key) };
    }
    addEventListener(type, handler, options = {}) { this.handlers.set(type, [...(this.handlers.get(type) || []), { handler, signal: options.signal }]); }
    fire(type, data = {}) {
      const event = { type, target: this, prevented: false, stopped: false, preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; }, ...data };
      for (const { handler, signal } of this.handlers.get(type) || []) { if (!signal?.aborted) handler(event); if (event.stopped) break; }
      return event;
    }
    getAttribute(key) { return this.attributes.get(key); }
    setAttribute(key, value) { this.attributes.set(key, value); }
    querySelectorAll() { return this.children; }
    closest() { return this.dataset.quickDay ? this : null; }
    contains(node) { return this === node || this.children.includes(node); }
    focus() { document.activeElement = this; focusCalls.push(this); }
    setPointerCapture(id) { this.captures.add(id); }
    hasPointerCapture(id) { return this.captures.has(id); }
    releasePointerCapture(id) { this.captures.delete(id); }
  }
  const scroller = new Node(), window = new Node();
  scroller.scrollLeft = 0; scroller.clientWidth = 160; scroller.scrollWidth = 360;
  scroller.getBoundingClientRect = () => ({ left: 20, width: scroller.clientWidth });
  scroller.scrollTo = options => { scrollCalls.push(options); scroller.scrollLeft = options.left; scroller.fire('scroll'); };
  const replace = (keys, selected = 'TODAY') => {
    scroller.children = keys.map((key, index) => {
      const button = new Node(); button.dataset.quickDay = key; button.setAttribute('aria-pressed', String(key === selected));
      button.getBoundingClientRect = () => ({ left: 20 + index * 90 - scroller.scrollLeft, width: 80 });
      return button;
    });
    scroller.scrollWidth = keys.length * 90;
  };
  replace(['ALL', 'TODAY', 'TOMORROW', '2027-01-03']);
  window.matchMedia = () => ({ matches: reducedMotion });
  const controller = new AbortController();
  const context = vm.createContext({ window, document, ResizeObserver: class { constructor(callback) { resizeCallback = callback; } observe() {} disconnect() { disconnected = true; } } });
  vm.runInContext(readFileSync(new URL('../public/js/ui/date-strip.js', import.meta.url), 'utf8').replaceAll('export function ', 'function '), context);
  const strip = context.mountDateStrip(scroller, { signal: controller.signal });
  return { scroller, window, document, controller, strip, replace, scrollCalls, focusCalls, resize: () => resizeCallback(), disconnected: () => disconnected };
}

test('centering clamps to real ends, respects reduced motion and never changes date selection', () => {
  const f = mount();
  assert.ok(f.scroller.classes.has('is-at-start'));
  f.strip.center('TODAY');
  assert.equal(f.scroller.scrollLeft, 50);
  assert.equal(f.scrollCalls.at(-1).behavior, 'smooth');
  assert.equal(f.scroller.children[1].getAttribute('aria-pressed'), 'true');
  f.strip.center('2027-01-03');
  assert.equal(f.scroller.scrollLeft, 200);
  assert.ok(f.scroller.classes.has('is-at-end'));
  assert.equal(f.scroller.children[3].getAttribute('aria-pressed'), 'false');
  f.strip.center('ALL', { smooth: false });
  assert.equal(f.scroller.scrollLeft, 0);
  assert.equal(f.scrollCalls.at(-1).behavior, 'auto');
  const reduced = mount({ reducedMotion: true });
  reduced.strip.center('TODAY');
  assert.equal(reduced.scrollCalls.at(-1).behavior, 'auto');
});

test('keyboard navigation is finite, preserves selection and keeps a single roving tab stop', () => {
  const f = mount();
  const buttons = f.scroller.children;
  assert.deepEqual(buttons.map(button => button.tabIndex), [-1, 0, -1, -1]);
  f.scroller.fire('keydown', { target: buttons[1], key: 'ArrowRight' });
  assert.equal(f.document.activeElement, buttons[2]);
  assert.equal(buttons[1].getAttribute('aria-pressed'), 'true');
  f.scroller.fire('keydown', { target: buttons[2], key: 'End' });
  f.scroller.fire('keydown', { target: buttons[3], key: 'ArrowRight' });
  assert.equal(f.document.activeElement, buttons[3]);
  f.scroller.fire('keydown', { target: buttons[3], key: 'Home' });
  f.scroller.fire('keydown', { target: buttons[0], key: 'ArrowLeft' });
  assert.equal(f.document.activeElement, buttons[0]);
  assert.equal(buttons.filter(button => button.tabIndex === 0).length, 1);
});

test('mouse drag suppresses its trailing click while touch scrolling and keyboard clicks stay native', () => {
  const f = mount();
  let selections = 0;
  f.scroller.addEventListener('click', () => selections++);
  f.scroller.fire('pointerdown', { pointerType: 'mouse', button: 0, pointerId: 1, clientX: 100 });
  f.window.fire('pointermove', { pointerId: 1, clientX: 40 });
  assert.equal(f.scroller.scrollLeft, 60);
  f.window.fire('pointerup', { pointerId: 1 });
  const click = f.scroller.fire('click', { target: f.scroller.children[1], detail: 1 });
  assert.equal(click.prevented, true); assert.equal(selections, 0);
  f.scroller.fire('click', { target: f.scroller.children[1], detail: 0 });
  assert.equal(selections, 1);
  const touch = f.scroller.fire('pointerdown', { pointerType: 'touch', button: 0, pointerId: 2, clientX: 100 });
  f.window.fire('pointermove', { pointerId: 2, clientX: 40 });
  assert.equal(touch.prevented, false);
  assert.equal(f.scroller.scrollLeft, 60);
});

test('pointer clicks retain native focus behavior instead of reapplying keyboard-style focus', () => {
  const f = mount();
  const button = f.scroller.children[2];
  assert.equal(f.scroller.fire('mousedown', { target: button, button: 0 }).prevented, false);
  // The browser focuses the clicked button before click dispatch.
  f.document.activeElement = button;
  f.scroller.fire('click', { target: button, detail: 1 });
  assert.equal(f.focusCalls.length, 0);
  assert.equal(button.tabIndex, 0);
  assert.equal(f.scroller.children.filter(item => item.tabIndex === 0).length, 1);
});

test('wheel input respects units and zoom, and releases page scrolling at the finite boundary', () => {
  const f = mount();
  const wheel = overrides => f.scroller.fire('wheel', { deltaX: 0, deltaY: 2, deltaMode: 1, ...overrides });
  assert.equal(wheel({}).prevented, true);
  assert.equal(f.scroller.scrollLeft, 32);
  assert.equal(wheel({ ctrlKey: true }).prevented, false);
  assert.equal(f.scroller.scrollLeft, 32);
  wheel({ deltaY: 1, deltaMode: 2 });
  assert.equal(f.scroller.scrollLeft, 192);
  wheel({ deltaY: 100, deltaMode: 0 });
  assert.equal(f.scroller.scrollLeft, 200);
  assert.equal(wheel({}).prevented, false);
});

test('refresh repairs replaced buttons, handles no selected strip day and updates finite edges on resize', () => {
  const f = mount();
  const outsideFocus = { id: 'native-date-picker' };
  f.document.activeElement = outsideFocus;
  f.replace(['ALL', 'TODAY', 'TOMORROW', '2027-02-03'], '2027-02-03');
  f.strip.refresh();
  assert.deepEqual(f.scroller.children.map(button => button.tabIndex), [-1, -1, -1, 0]);
  assert.equal(f.document.activeElement, outsideFocus);
  f.strip.center('2027-02-03');
  assert.equal(f.scroller.scrollLeft, 200);
  f.replace(['ALL', 'TODAY'], 'WEEK'); f.scroller.scrollLeft = 0; f.scroller.clientWidth = 400;
  f.strip.refresh(); f.resize();
  assert.deepEqual(f.scroller.children.map(button => button.tabIndex), [0, -1]);
  assert.ok(f.scroller.classes.has('is-at-start') && f.scroller.classes.has('is-at-end'));
  f.replace([], 'ALL'); f.strip.refresh(); f.strip.center('ALL');
  assert.equal(f.scroller.children.length, 0);
  f.controller.abort();
  assert.equal(f.disconnected(), true);
});
