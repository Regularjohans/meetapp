import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = (await readFile(new URL('../public/js/ui/location-picker.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '').replaceAll('export function ', 'function ');

function classList() {
  const values = new Set();
  return { add: value => values.add(value), contains: value => values.has(value) };
}
function environment(t) {
  const created = [], sessions = [], timers = new Map(), aborts = [];
  let timerId = 0;
  const document = {
    activeElement: null,
    createElement(tag) {
      const attributes = new Map();
      const el = { tagName: tag.toUpperCase(), classList: classList(), setAttribute: (key, value) => attributes.set(key, value) };
      created.push(el);
      return el;
    },
  };
  const attachAddressAutocomplete = (input, options) => {
    const session = { input, options, disposed: false };
    options.signal.addEventListener('abort', () => { session.disposed = true; input.setAttribute('aria-expanded', 'false'); }, { once: true });
    sessions.push(session);
  };
  const deps = { document, attachAddressAutocomplete,
    setTimeout: callback => { const id = ++timerId; timers.set(id, callback); return id; },
    clearTimeout: id => timers.delete(id),
  };
  const mount = new Function(...Object.keys(deps), `${source}\nreturn mountLocationPicker;`)(...Object.values(deps));
  const event = (input, type, extra = {}) => {
    const e = Object.assign(new Event(type, { cancelable: true }), extra);
    input.dispatchEvent(e); return e;
  };
  function picker({ value = 'Oslo', mode = 'city', onOpen, onSelect } = {}) {
    const attributes = new Map();
    const children = [];
    const host = { classList: classList(), prepend: el => children.unshift(el), contains: el => children.includes(el) };
    const input = Object.assign(new EventTarget(), {
      value, parentElement: host, classList: classList(),
      setAttribute: (key, value) => attributes.set(key, value),
      getAttribute: key => attributes.get(key),
      focus() {
        if (document.activeElement === input) return;
        document.activeElement = input; event(input, 'focus');
      },
    });
    children.push(input);
    const commits = [];
    const abort = new AbortController(); aborts.push(abort);
    const controls = mount(input, { mode, icon: '<svg></svg>', getBias: () => ({lat:59.91,lng:10.75}), getCity: () => 'Oslo',
      onOpen, onSelect: item => { commits.push(item); onSelect?.(item); }, signal: abort.signal });
    return { input, host, children, controls, commits, abort,
      type(value) { input.value = value; event(input, 'input'); },
      blur() { document.activeElement = null; event(input, 'blur'); },
      escape() { return event(input, 'keydown', { key: 'Escape' }); },
    };
  }
  const runTimers = () => { const callbacks = [...timers.values()]; timers.clear(); callbacks.forEach(fn => fn()); };
  t.after(() => aborts.forEach(a => a.abort()));
  return { picker, sessions, created, document, timers, runTimers };
}

test('existing input is directly editable; mount adds only a decorative icon', t => {
  const e = environment(t), f = e.picker();
  assert.equal(f.input.value, 'Oslo');
  assert.deepEqual(e.created.map(el => el.tagName), ['SPAN']);
  assert.equal(f.children.filter(el => el === f.input).length, 1);
  assert.equal(f.input.classList.contains('hidden'), false);
  f.input.focus();
  assert.equal(e.sessions[0].input, f.input);
  assert.equal(f.commits.length, 0);
});

test('selecting a result commits its pin, stops lookup and retains the same input', t => {
  const e = environment(t), f = e.picker({ value: '', mode: 'place' });
  f.input.focus();
  const item = { spotLabel: 'Kirkeveien 20', city: 'Oslo', lat:59.92, lng:10.70 };
  e.sessions[0].options.onSelect(item);
  assert.equal(f.input.value, item.spotLabel);
  assert.deepEqual(f.commits, [item]);
  assert.equal(e.sessions[0].disposed, true);
  assert.equal(e.sessions.length, 1, 'selection must not immediately reopen suggestions');
  assert.equal(e.document.activeElement, f.input);
});

test('manual edits commit once on blur, explicitly clearing stale coordinates', t => {
  const e = environment(t), f = e.picker({ value: 'Old gate', mode: 'place' });
  f.input.focus(); f.type('  Blue bench  ');
  assert.equal(f.commits.length, 0);
  f.blur(); e.runTimers();
  assert.deepEqual(f.commits, [{ spotLabel:'Blue bench', city:'', lat:null, lng:null }]);
  assert.equal(f.input.value, 'Blue bench');
  f.controls.flush();
  assert.equal(f.commits.length, 1);
});

test('submit flush commits pending city text before native validation or payload read', t => {
  const e = environment(t), f = e.picker();
  f.input.focus(); f.type('Bergen'); f.controls.flush();
  assert.deepEqual(f.commits, [{ spotLabel:'Bergen', city:'Bergen', lat:null, lng:null }]);
  assert.equal(e.sessions[0].disposed, true);
});

test('Escape restores the committed place without publishing edited text or clearing its pin', t => {
  const e = environment(t), f = e.picker({ value:'Old gate', mode:'place' });
  f.input.focus();
  const pin = { spotLabel:'Chosen gate', city:'Oslo', lat:59.9, lng:10.7 };
  e.sessions[0].options.onSelect(pin);
  f.type('Different place');
  const event = f.escape();
  assert.equal(event.defaultPrevented, true);
  assert.equal(f.input.value, 'Chosen gate');
  f.blur(); e.runTimers();
  assert.deepEqual(f.commits, [pin]);
  assert.equal(e.sessions.at(-1).disposed, true);
});

test('typing after selection or Escape restarts suggestions in the same focused input', t => {
  const e = environment(t), f = e.picker();
  f.input.focus();
  e.sessions[0].options.onSelect({spotLabel:'Bergen',city:'Bergen',lat:60.3,lng:5.3});
  f.type('Drammen');
  assert.equal(e.sessions.length, 2);
  assert.equal(e.sessions[1].input, f.input);
  f.escape(); f.type('Oslo');
  assert.equal(e.sessions.length, 3);
  assert.equal(e.created.length, 1);
});

test('opening the other picker commits and closes the previous field once', t => {
  const e = environment(t);
  let city, place;
  city = e.picker({onOpen:() => place?.controls.close()});
  place = e.picker({value:'',mode:'place',onOpen:() => city.controls.close()});
  city.input.focus(); city.type('Bergen'); place.input.focus();
  assert.equal(city.commits.length, 1);
  assert.equal(city.commits[0].city, 'Bergen');
  assert.equal(e.sessions[0].disposed, true);
  assert.equal(e.sessions.at(-1).input, place.input);
});

test('abort cancels blur timers and searches without committing an abandoned draft', t => {
  const e = environment(t), f = e.picker();
  f.input.focus(); f.type('Bergen'); f.blur();
  assert.equal(e.timers.size, 1);
  f.abort.abort(); e.runTimers();
  assert.equal(e.timers.size, 0);
  assert.equal(f.commits.length, 0);
  assert.equal(e.sessions[0].disposed, true);
  f.input.focus(); f.type('Drammen');
  assert.equal(e.sessions.length, 1);
});

test('refresh accepts a map-selected value as the new Escape snapshot', t => {
  const e = environment(t), f = e.picker({value:'Old place',mode:'place'});
  f.input.value = 'Pin by the gate'; f.controls.refresh();
  f.input.focus(); f.type('Discarded draft'); f.escape();
  assert.equal(f.input.value, 'Pin by the gate');
  assert.equal(f.commits.length, 0);
});
