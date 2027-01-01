import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { escapeHtml } from '../public/js/constants.js';
import * as values from '../public/js/time-values.js';
import { renderTimeControls } from '../public/js/ui/time-controls.js';

const source = (await readFile(new URL('../public/js/ui/time-controls.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '').replaceAll('export function ', 'function ');

function field(key, value) {
  const input = Object.assign(new EventTarget(), {
    value, disabled: false, required: true, validationMessage: '', selections: 0,
    setCustomValidity(message) { this.validationMessage = message; },
    select() { this.selections++; },
    blur() { this.dispatchEvent(new Event('blur')); },
  });
  const attributes = new Map([['aria-expanded', 'false']]);
  const toggle = Object.assign(new EventTarget(), {
    disabled: false,
    setAttribute: (name, next) => attributes.set(name, next),
    getAttribute: name => attributes.get(name),
  });
  const total = values.parseMeetupTime(value) ?? 0;
  const nodes = [Math.floor(total / 60), total % 60].map(value => ({ value, disabled: false }));
  const panel = { hidden: true, querySelectorAll: () => nodes };
  const element = {
    dataset: { timeControl: key },
    querySelector: selector => ({ '.post-time-entry': input, '.post-time-toggle': toggle, '.time-wheel-pair': panel })[selector],
  };
  return { input, toggle, panel, element, nodes };
}

function fixture(t, { start = '18:00', duration = '1:00' } = {}) {
  const fields = { start: field('start', start), duration: field('duration', duration) };
  const changes = [];
  function mountTimeWheel(element, { signal, onChange }) {
    let disposed = false;
    const wheel = {
      value: element.value, pending: null, visible: true,
      setValue(value) { if (!disposed) { this.value = value; this.pending = null; } },
      flush() {
        if (!disposed && this.visible && this.pending !== null) {
          const next = this.pending;
          this.pending = null;
          const changed = next !== this.value;
          this.value = next;
          if (changed) onChange(next);
        }
        return this.value;
      },
      setVisible(visible) { if (!visible) this.flush(); this.visible = visible; },
      choose(value) { this.pending = value; this.flush(); },
    };
    signal.addEventListener('abort', () => { disposed = true; }, { once: true });
    element.wheel = wheel;
    return wheel;
  }
  const dependencies = { escapeHtml, ...values, mountTimeWheel };
  const mount = new Function(...Object.keys(dependencies), `${source}\nreturn mountTimeControls;`)(...Object.values(dependencies));
  const abort = new AbortController();
  const controls = mount({ querySelectorAll: () => Object.values(fields).map(field => field.element) }, {
    signal: abort.signal, onChange: result => changes.push(result),
  });
  const event = (target, type, properties = {}) => {
    const event = Object.assign(new Event(type, { cancelable: true }), properties);
    target.dispatchEvent(event);
    return event;
  };
  const type = (key, value) => { fields[key].input.value = value; event(fields[key].input, 'input'); };
  t.after(() => controls.cleanup());
  return { ...fields, controls, abort, changes, event, type, get result() { return changes.at(-1); } };
}

test('renderer provides compact editable values and two collapsed labelled wheel pairs', () => {
  const html = renderTimeControls({ start: '07:05', duration: 14 });
  assert.match(html, /id="post-start"[^>]+type="text"[^>]+inputmode="numeric"[^>]+value="07:05"/);
  assert.match(html, /id="post-duration"[^>]+value="0:14"/);
  assert.equal((html.match(/class="post-time-toggle"/g) || []).length, 2);
  assert.equal((html.match(/aria-expanded="false"/g) || []).length, 2);
  assert.equal((html.match(/class="time-wheel-pair"[^>]+ hidden/g) || []).length, 2);
  assert.match(html, /Duration <small>h:mm<\/small>/);
  assert.match(html, /for="post-duration">Duration in hours and minutes/);
  assert.doesNotMatch(html, /<select|data-quick-duration/);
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
  f.type('start', '938');
  assert.equal(f.start.input.value, '938');
  assert.equal(f.result.endTime, '10:38');
  f.event(f.start.input, 'blur');
  assert.equal(f.start.input.value, '09:38');
  assert.equal(f.start.nodes[0].wheel.value, 9);
  assert.equal(f.start.nodes[1].wheel.value, 38);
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

test('zero duration and midnight show invalid state and recover without losing the chosen duration', t => {
  const f = fixture(t);
  f.type('duration', '0:00');
  assert.equal(f.result.endTime, null);
  assert.match(f.duration.input.validationMessage, /duration/);
  f.type('duration', '030');
  f.type('start', '23:30');
  assert.equal(f.result.valid, false);
  assert.match(f.duration.input.validationMessage, /before midnight/);
  f.type('start', '23:29');
  assert.equal(f.result.endTime, '23:59');
  assert.equal(f.duration.input.validationMessage, '');
  assert.equal(f.duration.input.value, '030');
});

test('one pair opens at a time; focusing the editable value closes wheels and selects its text', t => {
  const f = fixture(t);
  f.event(f.start.toggle, 'click');
  assert.equal(f.start.panel.hidden, false);
  assert.equal(f.start.toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(f.duration.panel.hidden, true);
  f.event(f.duration.toggle, 'click');
  assert.equal(f.start.panel.hidden, true);
  assert.equal(f.duration.panel.hidden, false);
  assert.equal(f.start.toggle.getAttribute('aria-expanded'), 'false');
  f.event(f.duration.input, 'focus');
  assert.equal(f.duration.panel.hidden, true);
  assert.equal(f.duration.input.selections, 1);
  f.event(f.start.toggle, 'click');
  f.event(f.start.toggle, 'click');
  assert.equal(f.start.panel.hidden, true);
});

test('wheel changes keep typed fields, duration and end time in sync', t => {
  const f = fixture(t);
  f.event(f.start.toggle, 'click');
  f.start.nodes[1].wheel.choose(38);
  assert.equal(f.start.input.value, '18:38');
  assert.equal(f.duration.input.value, '1:00');
  assert.equal(f.result.endTime, '19:38');
  f.event(f.duration.toggle, 'click');
  f.duration.nodes[1].wheel.choose(47);
  assert.equal(f.duration.input.value, '1:47');
  assert.equal(f.result.endTime, '20:25');
  f.duration.nodes[0].wheel.choose(0);
  assert.equal(f.duration.input.value, '0:47');
  assert.equal(f.result.endTime, '19:25');
});

test('flushing pending hour and minute wheels preserves both visible choices', t => {
  const f = fixture(t);
  f.event(f.duration.toggle, 'click');
  f.duration.nodes[0].wheel.pending = 2;
  f.duration.nodes[1].wheel.pending = 47;
  const result = f.controls.flush();
  assert.equal(f.duration.input.value, '2:47');
  assert.equal(result.durationMinutes, 167);
  assert.equal(result.endTime, '20:47');
});

test('flexible mode disables exact validation and preserves values when returning', t => {
  const f = fixture(t);
  f.type('duration', '0:00');
  f.event(f.start.toggle, 'click');
  f.controls.setEnabled(false);
  for (const field of [f.start, f.duration]) {
    assert.equal(field.input.disabled, true);
    assert.equal(field.input.required, false);
    assert.equal(field.input.validationMessage, '');
    assert.equal(field.toggle.disabled, true);
    assert.equal(field.panel.hidden, true);
    assert.ok(field.nodes.every(node => node.disabled));
  }
  f.event(f.start.toggle, 'click');
  assert.equal(f.start.panel.hidden, true);
  f.controls.setEnabled(true);
  assert.equal(f.start.input.value, '18:00');
  assert.equal(f.duration.input.value, '0:00');
  assert.match(f.duration.input.validationMessage, /duration/);
  assert.equal(f.duration.input.required, true);
  f.controls.setValues({ start: '15:45', duration: 1 });
  assert.equal(f.duration.input.value, '0:01');
  assert.equal(f.result.endTime, '15:46');
  assert.equal(f.duration.input.validationMessage, '');
});

test('aborting removes input and toggle listeners and prevents pending wheel callbacks', t => {
  const f = fixture(t);
  f.event(f.duration.toggle, 'click');
  f.duration.nodes[1].wheel.pending = 45;
  f.abort.abort();
  const before = f.changes.length;
  f.type('start', '12:30');
  f.event(f.start.toggle, 'click');
  f.duration.nodes[1].wheel.flush();
  assert.equal(f.changes.length, before);
  assert.equal(f.start.panel.hidden, true);
  f.controls.cleanup();
});
