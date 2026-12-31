import test from 'node:test';
import assert from 'node:assert/strict';
import { createModalController } from '../public/js/modal-dialog.js';

// Small DOM doubles exercise lifecycle/focus behavior without launching a browser.
// The app's rendered HTML and actual browser layout are checked separately.
class Events {
  listeners = new Map();
  addEventListener(type, fn) {
    const handlers = this.listeners.get(type) || new Set();
    handlers.add(fn);
    this.listeners.set(type, handlers);
  }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  emit(type, props = {}) {
    const event = { target: this, prevented: false, stopped: false,
      preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...props };
    for (const fn of [...(this.listeners.get(type) || [])]) fn(event);
    return event;
  }
}

class Element extends Events {
  constructor(doc, tag, attributes = {}) {
    super();
    this.ownerDocument = doc;
    this.tag = tag;
    this.attributes = { ...attributes };
    this.children = [];
    this.isConnected = true;
    this.focusCalls = 0;
  }
  get id() { return this.attributes.id || ''; }
  set id(value) { this.attributes.id = value; }
  get tabIndex() { return this.attributes.tabindex === undefined ? (['button', 'input', 'summary'].includes(this.tag) ? 0 : -1) : Number(this.attributes.tabindex); }
  setAttribute(name, value) { this.attributes[name] = value; }
  append(...children) { children.forEach(child => { child.parent = this; this.children.push(child); }); }
  all() { return this.children.flatMap(child => [child, ...child.all()]); }
  contains(element) { return element === this || this.all().includes(element); }
  matches(selector) { return selector === ':disabled' && Boolean(this.disabled); }
  closest() {
    for (let node = this; node; node = node.parent) {
      if (node.hidden || node.attributes.inert !== undefined || node.attributes['aria-hidden'] === 'true') return node;
    }
    return null;
  }
  getClientRects() { return this.isConnected && !this.hidden ? [{}] : []; }
  querySelector(selector) {
    const nodes = this.all();
    if (selector.startsWith('#')) return nodes.find(node => node.id === selector.slice(1)) || null;
    if (selector === '[role="dialog"]') return nodes.find(node => node.attributes.role === 'dialog') || null;
    if (selector.startsWith('h1,')) return nodes.find(node => /^h[1-6]$/.test(node.tag) || node.attributes.role === 'heading') || null;
    if (selector.startsWith('[data-modal-initial-focus]')) return nodes.find(node => node.attributes['data-modal-initial-focus'] !== undefined || node.attributes.autofocus !== undefined) || null;
    throw new Error(`Unexpected selector: ${selector}`);
  }
  querySelectorAll() { return this.all().filter(node => ['button', 'input', 'summary'].includes(node.tag) || node.attributes.tabindex !== undefined); }
  focus() {
    this.focusCalls++;
    this.ownerDocument.activeElement = this;
    this.ownerDocument.emit('focusin', { target: this });
  }
}

function fixture() {
  const doc = new Events();
  doc.defaultView = { getComputedStyle: element => ({ visibility: element.visibility || 'visible' }) };
  const root = new Element(doc, 'div');
  const invoker = new Element(doc, 'button');
  doc.activeElement = invoker;
  doc.getElementById = id => root.all().find(node => node.id === id) || null;
  root.replaceChildren = () => {
    root.all().forEach(node => { node.isConnected = false; });
    root.children = [];
  };
  let spec = {}, view;
  Object.defineProperty(root, 'innerHTML', { set(html) {
    root.replaceChildren();
    assert.match(html, /id="modal-backdrop"/);
    assert.match(html, /role="dialog" aria-modal="true" tabindex="-1"/);
    const backdrop = new Element(doc, 'div', { id: 'modal-backdrop' });
    const dialog = new Element(doc, 'div', { role: 'dialog', tabindex: '-1' });
    const heading = spec.heading === false ? null : new Element(doc, 'h3', spec.heading || {});
    const buttons = (spec.buttons ?? [{}, {}]).map(attrs => {
      const button = new Element(doc, 'button', attrs);
      button.disabled = attrs.disabled;
      button.hidden = attrs.hidden;
      return button;
    });
    if (heading) dialog.append(heading);
    dialog.append(...buttons);
    backdrop.append(dialog);
    root.append(backdrop);
    view = { backdrop, dialog, heading, buttons };
  } });
  const controller = createModalController(root);
  return {
    doc, root, invoker, controller,
    show(options = {}) { spec = options; controller.show('<h3>Modal content</h3>'); return view; },
    key(key, shiftKey = false) { return doc.emit('keydown', { key, shiftKey }); },
  };
}

test('names the dialog from its heading and focuses the first usable control', () => {
  const f = fixture();
  const { dialog, heading, buttons } = f.show({ buttons: [{ hidden: true }, { disabled: true }, {}] });
  assert.equal(dialog.attributes['aria-labelledby'], heading.id);
  assert.ok(heading.id);
  assert.equal(f.doc.activeElement, buttons[2]);
});

test('Tab and Shift+Tab wrap around usable controls, including dynamic disabling', () => {
  const f = fixture();
  const { buttons } = f.show({ buttons: [{}, {}, {}] });
  assert.equal(f.key('Tab').prevented, false);
  assert.equal(f.key('Tab', true).prevented, true);
  assert.equal(f.doc.activeElement, buttons[2]);
  assert.equal(f.key('Tab').prevented, true);
  assert.equal(f.doc.activeElement, buttons[0]);
  buttons[2].disabled = true;
  f.key('Tab', true);
  assert.equal(f.doc.activeElement, buttons[1]);
});

test('empty dialog retains focus, and outside focus returns inside', () => {
  const f = fixture();
  const { dialog } = f.show({ buttons: [] });
  assert.equal(f.doc.activeElement, dialog);
  assert.equal(f.key('Tab').prevented, true);
  f.invoker.focus();
  assert.equal(f.doc.activeElement, dialog);
});

test('Escape closes once, removes listeners and restores the connected invoker', () => {
  const f = fixture();
  f.show();
  const event = f.key('Escape');
  assert.equal(event.prevented, true);
  assert.equal(event.stopped, true);
  assert.equal(f.root.children.length, 0);
  assert.equal(f.doc.activeElement, f.invoker);
  assert.equal(f.doc.listeners.get('keydown').size, 0);
  assert.equal(f.doc.listeners.get('focusin').size, 0);
  f.controller.close();
  assert.equal(f.invoker.focusCalls, 1);
});

test('only a backdrop click closes; action callbacks can close the modal safely', () => {
  const f = fixture();
  const { backdrop, buttons } = f.show();
  let called = 0;
  buttons[0].addEventListener('click', () => { called++; f.controller.close(); });
  backdrop.emit('click', { target: buttons[1] });
  assert.equal(f.root.children.length, 1);
  buttons[0].emit('click');
  assert.equal(called, 1);
  assert.equal(f.root.children.length, 0);
  const second = f.show();
  second.backdrop.emit('click');
  assert.equal(f.root.children.length, 0);
});

test('replacement preserves the original invoker and stale backdrop cannot close it', () => {
  const f = fixture();
  const first = f.show();
  const second = f.show();
  assert.equal(f.doc.listeners.get('keydown').size, 1);
  assert.equal(f.doc.listeners.get('focusin').size, 1);
  assert.equal(f.invoker.focusCalls, 0);
  first.backdrop.emit('click');
  assert.equal(f.doc.activeElement, second.buttons[0]);
  assert.equal(f.root.children.length, 1);
  f.controller.close();
  assert.equal(f.doc.activeElement, f.invoker);
});

test('closing never focuses a detached or disabled invoker', () => {
  for (const property of ['isConnected', 'disabled']) {
    const f = fixture();
    f.show();
    f.invoker[property] = property === 'disabled';
    f.controller.close();
    assert.equal(f.invoker.focusCalls, 0);
  }
});

test('retains existing heading IDs, supports preferred focus, and names heading-free dialogs', () => {
  const f = fixture();
  const first = f.show({ heading: { id: 'confirm-title' }, buttons: [{}, { 'data-modal-initial-focus': '' }] });
  assert.equal(first.dialog.attributes['aria-labelledby'], 'confirm-title');
  assert.equal(f.doc.activeElement, first.buttons[1]);
  const second = f.show({ heading: false });
  assert.equal(second.dialog.attributes['aria-label'], 'Dialog');
});
