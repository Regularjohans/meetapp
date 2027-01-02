import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stepClockPart } from '../public/js/ui/inline-time-input.js';
import { parseMeetupTime, formatMeetupTime } from '../public/js/time-values.js';

const source = (await readFile(new URL('../public/js/ui/inline-time-input.js', import.meta.url), 'utf8'))
  .replaceAll('export function ', 'function ');

function fixture(t, value = '12:30', { aborted = false } = {}) {
  const document = { activeElement: null };
  const captures = new Set(), changes = [];
  const input = Object.assign(new EventTarget(), {
    value, disabled: false, selectionStart: 0, selectionEnd: 0, focuses: 0, selections: 0,
    getBoundingClientRect: () => ({ left: 100, width: 100 }),
    setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; },
    focus() { this.focuses++; document.activeElement = this; },
    select() { this.selections++; this.setSelectionRange(0, this.value.length); },
    setPointerCapture(id) { captures.add(id); },
    hasPointerCapture: id => captures.has(id),
    releasePointerCapture(id) { captures.delete(id); },
  });
  const abort = new AbortController();
  if (aborted) abort.abort();
  const mount = new Function('document', `${source}\nreturn mountInlineTimeInput;`)(document);
  const control = mount(input, {
    signal: abort.signal,
    getValue: () => parseMeetupTime(input.value),
    onChange(total) { changes.push(total); input.value = formatMeetupTime(total); },
  });
  let timeStamp = 0;
  const event = (type, properties = {}) => {
    const event = new Event(type, { cancelable: true });
    for (const [key, value] of Object.entries({
      deltaX: 0, deltaY: 0, deltaMode: 0, clientX: 175, clientY: 100,
      pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0,
      timeStamp: timeStamp += 16, ...properties,
    })) Object.defineProperty(event, key, { value });
    input.dispatchEvent(event);
    return event;
  };
  t.after(() => control.cleanup());
  return { input, document, control, abort, captures, changes, event };
}

test('each part loops independently in either direction, including multiple turns', () => {
  assert.equal(stepClockPart(23 * 60 + 59, 'hours', 1), 59);
  assert.equal(stepClockPart(59, 'hours', -1), 23 * 60 + 59);
  assert.equal(stepClockPart(23 * 60 + 59, 'minutes', 1), 23 * 60);
  assert.equal(stepClockPart(23 * 60, 'minutes', -1), 23 * 60 + 59);
  assert.equal(stepClockPart(12 * 60 + 30, 'hours', 49), 13 * 60 + 30);
  assert.equal(stepClockPart(12 * 60 + 30, 'minutes', -121), 12 * 60 + 29);
});

test('small wheel deltas accumulate only for the same part, direction and gesture', t => {
  const f = fixture(t);
  for (let count = 0; count < 3; count++) f.event('wheel', { deltaY: 10 });
  assert.equal(f.input.value, '12:30');
  f.event('wheel', { deltaY: 10 });
  assert.equal(f.input.value, '12:31');
  f.event('wheel', { deltaY: 30 });
  f.event('wheel', { clientX: 125, deltaY: 10 });
  assert.equal(f.input.value, '12:31', 'changing parts must not use the old remainder');
  f.event('wheel', { clientX: 125, deltaY: -30 });
  assert.equal(f.input.value, '12:31', 'reversing direction starts a new remainder');
  f.event('wheel', { clientX: 125, deltaY: -10, timeStamp: 1000 });
  assert.equal(f.input.value, '12:31', 'a later gesture starts a new remainder');
});

test('pixel, line and page wheel modes adjust the same digits without large accidental jumps', t => {
  const f = fixture(t, '23:59');
  assert.equal(f.event('wheel', { clientX: 125, deltaY: 40 }).defaultPrevented, true);
  assert.equal(f.input.value, '00:59');
  f.event('wheel', { deltaY: 3, deltaMode: 1 });
  assert.equal(f.input.value, '00:00');
  f.event('wheel', { deltaY: -1, deltaMode: 2 });
  assert.equal(f.input.value, '00:59');
  f.event('wheel', { clientX: 125, deltaY: -10000 });
  assert.equal(f.input.value, '23:59');
});

test('zoom, horizontal scrolling, disabled inputs and partial drafts are left alone', t => {
  const f = fixture(t);
  for (const properties of [{ deltaY: 40, ctrlKey: true }, { deltaX: 100, deltaY: 40 }]) {
    assert.equal(f.event('wheel', properties).defaultPrevented, false);
  }
  f.input.disabled = true;
  assert.equal(f.event('wheel', { deltaY: 40 }).defaultPrevented, false);
  assert.equal(f.event('keydown', { key: 'ArrowUp' }).defaultPrevented, false);
  f.input.disabled = false;
  f.input.value = '1:';
  assert.equal(f.event('wheel', { deltaY: 40 }).defaultPrevented, false);
  assert.equal(f.event('keydown', { key: 'ArrowDown' }).defaultPrevented, false);
  assert.equal(f.input.value, '1:');
  assert.deepEqual(f.changes, []);
});

test('arrow keys adjust the caret part and keep that part selected after formatting', t => {
  const f = fixture(t, '23:59');
  f.input.setSelectionRange(1, 1);
  assert.equal(f.event('keydown', { key: 'ArrowUp' }).defaultPrevented, true);
  assert.equal(f.input.value, '00:59');
  assert.equal(f.input.selectionStart, 0);
  f.input.setSelectionRange(4, 4);
  f.event('keydown', { key: 'ArrowUp' });
  assert.equal(f.input.value, '00:00');
  assert.equal(f.input.selectionStart, 3);
  f.event('keydown', { key: 'ArrowDown' });
  assert.equal(f.input.value, '00:59');
  f.input.setSelectionRange(0, 5);
  f.event('keydown', { key: 'ArrowDown' });
  assert.equal(f.input.value, '00:58', 'a whole-field selection adjusts minutes');
  for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
    assert.equal(f.event('keydown', { key: 'ArrowUp', [modifier]: true }).defaultPrevented, false);
  }
  assert.equal(f.event('keydown', { key: 'ArrowLeft' }).defaultPrevented, false);
  assert.equal(f.input.value, '00:58');
  f.input.setSelectionRange(0, 2);
  f.event('keydown', { key: 'ArrowUp' });
  assert.equal(f.input.value, '01:58', 'selecting only the hour digits adjusts hours');
  assert.equal(f.input.selectionStart, 0);
});

test('compact typed digits can be adjusted without losing their hour or minute', t => {
  const f = fixture(t, '938');
  f.input.setSelectionRange(0, 0);
  f.event('keydown', { key: 'ArrowUp' });
  assert.equal(f.input.value, '10:38');
  f.input.value = '147';
  f.input.setSelectionRange(3, 3);
  f.event('keydown', { key: 'ArrowDown' });
  assert.equal(f.input.value, '01:46');
});

test('a vertical finger drag adjusts its original part and never opens the keyboard', t => {
  const f = fixture(t, '23:59');
  assert.equal(f.event('pointerdown', { clientX: 125 }).defaultPrevented, true);
  assert.equal(f.captures.has(1), true);
  f.event('pointermove', { clientX: 175, clientY: 84 });
  assert.equal(f.input.value, '00:59', 'crossing sideways must not change which digits are adjusted');
  f.event('pointermove', { clientY: 68 });
  assert.equal(f.input.value, '01:59');
  f.event('pointermove', { clientY: 116 });
  assert.equal(f.input.value, '22:59', 'drag updates are relative to the initial value');
  f.event('pointerup');
  assert.equal(f.captures.size, 0);
  assert.equal(f.input.focuses, 0);
  assert.equal(f.event('click').defaultPrevented, true);
  assert.equal(f.event('click').defaultPrevented, false, 'only the synthesized click is consumed');
});

test('touch tap selects the field first, then the tapped part; mouse editing remains native', t => {
  const f = fixture(t);
  f.event('pointerdown');
  f.event('pointermove', { clientY: 96 });
  f.event('pointerup');
  assert.equal(f.document.activeElement, f.input);
  assert.equal(f.input.selections, 1);
  assert.deepEqual([f.input.selectionStart, f.input.selectionEnd], [0, 5]);
  assert.deepEqual(f.changes, []);
  f.event('pointerdown', { clientX: 125 });
  f.event('pointerup');
  assert.deepEqual([f.input.selectionStart, f.input.selectionEnd], [0, 2]);
  f.event('pointerdown', { clientX: 175 });
  f.event('pointerup');
  assert.deepEqual([f.input.selectionStart, f.input.selectionEnd], [3, 5]);
  assert.equal(f.input.selections, 1, 'subsequent taps select their part instead of the whole field');
  for (const properties of [{ pointerType: 'mouse' }, { isPrimary: false }, { button: 2 }]) {
    assert.equal(f.event('pointerdown', properties).defaultPrevented, false);
    assert.equal(f.captures.size, 0);
  }
});

test('invalid drafts survive touch drags and unrelated pointers cannot drive a gesture', t => {
  const f = fixture(t, '1:');
  f.event('pointerdown');
  f.event('pointermove', { clientY: 52 });
  f.event('pointerup');
  assert.equal(f.input.value, '1:');
  assert.deepEqual(f.changes, []);
  f.input.value = '12:30';
  f.event('pointerdown');
  f.event('pointermove', { pointerId: 2, clientY: 52 });
  f.event('pointerup', { pointerId: 2 });
  assert.equal(f.captures.has(1), true);
  assert.equal(f.input.value, '12:30');
  f.event('pointercancel');
});

test('reset, typing, blur and cancelled capture stop stale drags and accumulated scrolling', t => {
  const f = fixture(t);
  for (const reset of [() => f.control.reset(), ...['input', 'blur', 'pointercancel', 'lostpointercapture'].map(type => () => f.event(type))]) {
    f.event('pointerdown');
    f.event('wheel', { deltaY: 30 });
    reset();
    assert.equal(f.captures.size, 0);
    f.event('pointermove', { clientY: 52 });
    f.event('wheel', { deltaY: 10 });
    assert.equal(f.input.value, '12:30');
    f.control.reset();
  }
});

test('disabling during a gesture prevents changes, and cleanup removes all handlers', t => {
  const f = fixture(t);
  f.event('pointerdown');
  f.input.disabled = true;
  f.event('pointermove', { clientY: 52 });
  assert.equal(f.input.value, '12:30');
  f.abort.abort();
  assert.equal(f.captures.size, 0);
  f.input.disabled = false;
  assert.equal(f.event('wheel', { deltaY: 40 }).defaultPrevented, false);
  assert.equal(f.event('keydown', { key: 'ArrowUp' }).defaultPrevented, false);
  assert.equal(f.event('pointerdown').defaultPrevented, false);
  f.event('pointermove', { clientY: 52 });
  f.event('pointerup');
  assert.equal(f.input.focuses, 0);
  assert.deepEqual(f.changes, []);
  f.control.cleanup();
});

test('an already-aborted owner never activates the input handlers', t => {
  const f = fixture(t, '12:30', { aborted: true });
  assert.equal(f.event('wheel', { deltaY: 40 }).defaultPrevented, false);
  assert.equal(f.event('pointerdown').defaultPrevented, false);
  assert.deepEqual(f.changes, []);
});
