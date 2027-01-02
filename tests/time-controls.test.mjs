import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { escapeHtml } from '../public/js/constants.js';
import * as values from '../public/js/time-values.js';
import { renderTimeControls } from '../public/js/ui/time-controls.js';

const source = (await readFile(new URL('../public/js/ui/time-controls.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '').replaceAll('export function ', 'function ');
const inlineSource = (await readFile(new URL('../public/js/ui/inline-time-input.js', import.meta.url), 'utf8'))
  .replaceAll('export function ', 'function ');

function field(key, value, document) {
  const captures = new Set();
  const input = Object.assign(new EventTarget(), {
    value, disabled: false, required: true, validationMessage: '', selections: 0,
    selectionStart: 0, selectionEnd: 0,
    setCustomValidity(message) { this.validationMessage = message; },
    getBoundingClientRect: () => ({ left: 100, width: 100 }),
    setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; },
    select() { this.selections++; this.setSelectionRange(0, this.value.length); },
    focus() { document.activeElement = this; },
    blur() { document.activeElement = null; this.dispatchEvent(new Event('blur')); },
    setPointerCapture(id) { captures.add(id); },
    hasPointerCapture: id => captures.has(id),
    releasePointerCapture(id) { captures.delete(id); },
  });
  const element = {
    dataset: { timeControl: key },
    querySelector: selector => selector === '.post-time-entry' ? input : null,
  };
  return { input, element, captures };
}

function fixture(t, { start = '18:00', duration = '1:00' } = {}) {
  const document = { activeElement: null };
  const fields = { start: field('start', start, document), duration: field('duration', duration, document) };
  const changes = [];
  const mountInlineTimeInput = new Function('document', `${inlineSource}\nreturn mountInlineTimeInput;`)(document);
  const dependencies = { escapeHtml, ...values, mountInlineTimeInput };
  const mount = new Function(...Object.keys(dependencies), `${source}\nreturn mountTimeControls;`)(...Object.values(dependencies));
  const abort = new AbortController();
  const controls = mount({ querySelectorAll: () => Object.values(fields).map(field => field.element) }, {
    signal: abort.signal, onChange: result => changes.push(result),
  });
  let timeStamp = 0;
  const event = (target, type, properties = {}) => {
    const event = new Event(type, { cancelable: true });
    for (const [key, value] of Object.entries({
      deltaX: 0, deltaY: 0, deltaMode: 0, clientX: 175, clientY: 100,
      pointerId: 1, pointerType: 'touch', button: 0, isPrimary: true,
      timeStamp: timeStamp += 16, ...properties,
    })) Object.defineProperty(event, key, { value });
    target.dispatchEvent(event);
    return event;
  };
  const type = (key, value) => { fields[key].input.value = value; event(fields[key].input, 'input'); };
  t.after(() => controls.cleanup());
  return { ...fields, controls, abort, changes, event, type, get result() { return changes.at(-1); } };
}

test('renderer has one labelled editable digit field per value, without expanded controls', () => {
  const html = renderTimeControls({ start: '07:05', duration: 14 });
  assert.match(html, /id="post-start"[^>]+type="text"[^>]+inputmode="numeric"[^>]+value="07:05"/);
  assert.match(html, /id="post-duration"[^>]+value="0:14"/);
  assert.equal((html.match(/<input\b/g) || []).length, 2);
  assert.match(html, /for="post-start">Meetup time/);
  assert.match(html, /for="post-duration">Duration <small>h:mm<\/small>/);
  assert.match(html, /aria-label="Duration in hours and minutes"/);
  assert.match(html, /aria-describedby="post-end-label post-time-help"/);
  assert.match(html, /Scroll or swipe up and down/);
  assert.doesNotMatch(html, /<select|<button|data-quick-duration|post-time-toggle|time-wheel-pair|aria-expanded/);
  assert.match(renderTimeControls({ start: '"><unsafe>', duration: 60 }), /value="&quot;&gt;&lt;unsafe&gt;"/);
});

test('typing updates the end without replacing a partial draft; blur normalizes valid input', t => {
  const f = fixture(t);
  f.controls.sync();
  assert.equal(f.result.endTime, '19:00');
  f.type('start', '1:');
  assert.equal(f.start.input.value, '1:');
  assert.equal(f.result.valid, false);
  assert.match(f.start.input.validationMessage, /18:30/);
  assert.equal(f.duration.input.validationMessage, '');
  f.event(f.start.input, 'wheel', { deltaY: 40 });
  assert.equal(f.start.input.value, '1:', 'scroll must not erase an incomplete typed value');
  f.type('start', '938');
  assert.equal(f.start.input.value, '938');
  assert.equal(f.result.endTime, '10:38');
  f.event(f.start.input, 'blur');
  assert.equal(f.start.input.value, '09:38');
});

test('start and typed duration change independently and Enter normalizes without submitting', t => {
  const f = fixture(t);
  f.type('duration', '147');
  assert.equal(f.result.endTime, '19:47');
  f.type('start', '1707');
  assert.equal(f.result.endTime, '18:54');
  assert.equal(f.duration.input.value, '147');
  const enter = f.event(f.duration.input, 'keydown', { key: 'Enter' });
  assert.equal(enter.defaultPrevented, true);
  assert.equal(f.duration.input.value, '1:47');
  assert.equal(f.start.input.value, '17:07');
  f.type('duration', '0:14');
  assert.equal(f.result.endTime, '17:21');
});

test('zero duration stays invalid and recovers; crossing midnight wraps cleanly to the next day', t => {
  const f = fixture(t);
  f.type('duration', '0:00');
  assert.equal(f.result.endTime, null);
  assert.match(f.duration.input.validationMessage, /duration/);
  f.type('duration', '030');
  f.type('start', '23:30');
  assert.equal(f.result.valid, true);
  assert.equal(f.result.endTime, '00:00');
  assert.equal(f.result.endsNextDay, true);
  assert.equal(f.duration.input.validationMessage, '');
  f.type('duration', '2:00');
  assert.equal(f.result.valid, true);
  assert.equal(f.result.endTime, '01:30');
  assert.equal(f.result.endsNextDay, true);
  assert.equal(f.duration.input.validationMessage, '');
  f.type('start', '23:29');
  assert.equal(f.result.endTime, '01:29');
  assert.equal(f.result.endsNextDay, true);
});

test('scrolling the visible digits updates the end immediately and preserves the other field', t => {
  const f = fixture(t, { start: '18:59', duration: '1:47' });
  f.event(f.start.input, 'wheel', { deltaY: 40 });
  assert.equal(f.start.input.value, '18:00');
  assert.equal(f.duration.input.value, '1:47');
  assert.equal(f.result.endTime, '19:47');
  f.event(f.duration.input, 'wheel', { clientX: 125, deltaY: -40 });
  assert.equal(f.duration.input.value, '0:47');
  assert.equal(f.result.endTime, '18:47');
  f.event(f.duration.input, 'wheel', { deltaY: 40 });
  assert.equal(f.duration.input.value, '0:48');
  assert.equal(f.result.endTime, '18:48');
});

test('zero duration stays editable and can become valid using the same minute digits', t => {
  const f = fixture(t, { duration: '0:00' });
  f.controls.sync();
  assert.equal(f.result.valid, false);
  f.event(f.duration.input, 'wheel', { deltaY: 40 });
  assert.equal(f.duration.input.value, '0:01');
  assert.equal(f.result.endTime, '18:01');
  assert.equal(f.duration.input.validationMessage, '');
});

test('flush and date-driven setValues stop a gesture so stale movement cannot overwrite values', t => {
  const f = fixture(t);
  f.event(f.duration.input, 'pointerdown');
  f.event(f.duration.input, 'pointermove', { clientY: 68 });
  assert.equal(f.duration.input.value, '1:02');
  assert.equal(f.controls.flush().endTime, '19:02');
  assert.equal(f.duration.captures.size, 0);
  f.event(f.duration.input, 'pointermove', { clientY: 36 });
  assert.equal(f.duration.input.value, '1:02');
  f.event(f.start.input, 'pointerdown', { clientX: 125 });
  f.controls.setValues({ start: '9', duration: 14 });
  f.event(f.start.input, 'pointermove', { clientY: 52 });
  assert.equal(f.start.input.value, '09:00');
  assert.equal(f.duration.input.value, '0:14');
  assert.equal(f.result.endTime, '09:14');
  assert.equal(f.start.captures.size, 0);
});

test('flexible mode disables exact validation and gestures, preserving values when returning', t => {
  const f = fixture(t);
  f.type('duration', '0:00');
  f.event(f.start.input, 'pointerdown');
  f.controls.setEnabled(false);
  for (const field of [f.start, f.duration]) {
    assert.equal(field.input.disabled, true);
    assert.equal(field.input.required, false);
    assert.equal(field.input.validationMessage, '');
    assert.equal(field.captures.size, 0);
  }
  f.event(f.start.input, 'pointermove', { clientY: 52 });
  f.event(f.start.input, 'wheel', { deltaY: 40 });
  assert.equal(f.start.input.value, '18:00');
  f.controls.setEnabled(true);
  assert.equal(f.duration.input.value, '0:00');
  assert.match(f.duration.input.validationMessage, /duration/);
  assert.equal(f.duration.input.required, true);
  f.controls.setValues({ start: '15:45', duration: 1 });
  assert.equal(f.duration.input.value, '0:01');
  assert.equal(f.result.endTime, '15:46');
  assert.equal(f.duration.input.validationMessage, '');
});

test('aborting removes field and gesture listeners and releases an active pointer', t => {
  const f = fixture(t);
  f.event(f.duration.input, 'pointerdown');
  f.abort.abort();
  const before = f.changes.length;
  f.type('start', '12:30');
  f.event(f.duration.input, 'pointermove', { clientY: 52 });
  f.event(f.duration.input, 'wheel', { deltaY: 40 });
  f.event(f.start.input, 'keydown', { key: 'Enter' });
  assert.equal(f.changes.length, before);
  assert.equal(f.duration.input.value, '1:00');
  assert.equal(f.duration.captures.size, 0);
  f.controls.cleanup();
});
