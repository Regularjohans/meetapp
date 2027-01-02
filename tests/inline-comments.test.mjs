import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setImmediate } from 'node:timers/promises';
import { escapeHtml } from '../public/js/constants.js';

// Exercise the real card controller with narrow DOM/renderer ports. No account,
// network, comment write, subscription or browser environment is required.
const source = (await readFile(new URL('../public/js/ui/inline-comments.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '').replace('export function bindInlineActivityComments', 'function bindInlineActivityComments');

function card(id, count = 3) {
  const attributes = new Map([['aria-expanded', 'false']]);
  const listeners = [];
  const label = { textContent: String(count) };
  const composer = { focused: 0, focus() { this.focused++; } };
  const retry = { onclick: null };
  const panel = {
    hidden: true, innerHTML: '', cleared: 0,
    replaceChildren() { this.innerHTML = ''; this.cleared++; },
    querySelector(selector) {
      if (selector === '#comment-body') return composer;
      if (selector === '[data-inline-retry]' && this.innerHTML.includes('data-inline-retry')) return retry;
      return null;
    },
  };
  const wrapper = { querySelector: selector => selector === '[data-inline-panel]' ? panel : null };
  const button = {
    dataset: { inlineComments: id }, isConnected: true, focused: 0,
    getAttribute: name => attributes.get(name),
    setAttribute: (name, value) => attributes.set(name, value),
    closest: selector => selector === '[data-inline-activity]' ? wrapper : null,
    querySelector: selector => selector === '[data-conversation-count]' ? label : null,
    focus() { this.focused++; },
    addEventListener(type, handler, options = {}) { listeners.push({ type, handler, signal: options.signal }); },
  };
  const click = () => {
    const event = {
      defaultPrevented: false, propagationStopped: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.propagationStopped = true; },
    };
    listeners.filter(item => item.type === 'click' && !item.signal?.aborted).forEach(item => item.handler(event));
    return event;
  };
  return { button, panel, composer, label, retry, click };
}

function fixture({ from = 'explore' } = {}) {
  const requests = [], calls = [];
  const renderComments = (panel, ctx, options) => new Promise((resolve, reject) => {
    requests.push({ panel, ctx, options, resolve, reject });
  });
  let cleanupCount = 0;
  const bind = new Function('escapeHtml', 'renderComments', 'cleanupCommentsResources', `${source}\nreturn bindInlineActivityComments;`)(
    escapeHtml, renderComments, () => cleanupCount++,
  );
  const activities = [
    { id: 'run', title: 'Run in the park', comment_count: 3 },
    { id: 'music', title: 'Make music', comment_count: 12 },
  ];
  const cards = activities.map(activity => card(activity.id, activity.comment_count));
  const container = { querySelectorAll: selector => selector === '[data-inline-comments]' ? cards.map(item => item.button) : [] };
  const ctx = {
    params: { selectedDate: 'TODAY' },
    requireAuth: (...args) => calls.push(['auth', ...args]),
    navigate: (...args) => calls.push(['navigate', ...args]),
  };
  const controls = bind(container, activities, ctx, { from });
  return { activities, cards, requests, calls, controls, bind, ctx, get cleanupCount() { return cleanupCount; } };
}

test('closed cards fetch nothing; Comments cancels summary activation and toggles the same panel', async () => {
  const f = fixture();
  assert.equal(f.requests.length, 0);
  assert.equal(f.controls.isOpen(), false);
  const event = f.cards[0].click();
  assert.equal(event.defaultPrevented, true);
  assert.equal(event.propagationStopped, true);
  assert.equal(f.cards[0].button.getAttribute('aria-expanded'), 'true');
  assert.equal(f.cards[0].panel.hidden, false);
  assert.equal(f.controls.isOpen(), true);
  assert.equal(f.requests.length, 1);
  assert.equal(f.requests[0].options.inline, true);
  assert.equal(f.requests[0].options.activity, f.activities[0]);
  assert.equal(f.requests[0].ctx.params.focusComments, false, 'ordinary expansion does not request the phone keyboard');
  assert.deepEqual(f.calls, [], 'expansion must not navigate');
  f.requests[0].resolve();
  await setImmediate();
  f.cards[0].click();
  assert.equal(f.cards[0].button.getAttribute('aria-expanded'), 'false');
  assert.equal(f.cards[0].panel.hidden, true);
  assert.equal(f.cards[0].panel.innerHTML, '');
  assert.equal(f.cleanupCount, 1);
  assert.equal(f.controls.isOpen(), false);
  assert.equal(f.requests.length, 1);
});

test('switching cards mounts one thread and ignores a late error from the old thread', async () => {
  const f = fixture();
  f.cards[0].click();
  f.cards[1].click();
  assert.equal(f.requests.length, 2);
  assert.equal(f.cleanupCount, 1);
  assert.deepEqual(f.cards.map(item => item.panel.hidden), [true, false]);
  assert.deepEqual(f.cards.map(item => item.button.getAttribute('aria-expanded')), ['false', 'true']);
  const loading = f.cards[1].panel.innerHTML;
  f.requests[0].reject(new Error('Old request failed'));
  await setImmediate();
  assert.equal(f.cards[0].panel.innerHTML, '');
  assert.equal(f.cards[1].panel.innerHTML, loading);
  f.requests[1].resolve();
  await setImmediate();
  f.controls.cleanup();
});

test('cleanup closes the panel, aborts activations and ignores late renderer failure', async () => {
  const f = fixture();
  f.cards[0].click();
  f.controls.cleanup();
  f.controls.cleanup();
  assert.equal(f.cleanupCount, 1, 'cleanup is idempotent');
  assert.equal(f.cards[0].panel.hidden, true);
  assert.equal(f.controls.isOpen(), false);
  f.cards[0].click();
  await f.controls.open('music');
  assert.equal(f.requests.length, 1, 'aborted list controls cannot mount a new thread');
  f.requests[0].reject(new Error('Detached load failed'));
  await setImmediate();
  assert.equal(f.cards[0].panel.innerHTML, '');
  assert.deepEqual(f.calls, []);
});

test('cleanup of an older list binding cannot close the newer list conversation', async () => {
  const f = fixture();
  f.cards[0].click();
  const nextCard = card('music');
  const nextContainer = { querySelectorAll: () => [nextCard.button] };
  const next = f.bind(nextContainer, f.activities, f.ctx, { from: 'active' });
  const opening = next.open('music');
  assert.equal(f.controls.isOpen(), false);
  assert.equal(next.isOpen(), true);
  const countAfterSwitch = f.cleanupCount;
  f.controls.cleanup();
  assert.equal(f.cleanupCount, countAfterSwitch);
  assert.equal(nextCard.panel.hidden, false);
  f.requests[0].resolve();
  f.requests[1].resolve();
  await opening;
  next.cleanup();
});

test('inline sign-in resumes the selected conversation in its original list', async () => {
  for (const from of ['explore', 'active']) {
    const f = fixture({ from });
    const opening = f.controls.open('music', { focusComments: true });
    const request = f.requests[0];
    assert.equal(request.ctx.params.activityId, 'music');
    assert.equal(request.ctx.params.from, from);
    assert.equal(request.ctx.params.focusComments, true);
    request.ctx.requireAuth();
    assert.deepEqual(f.calls, [['auth', from, { inlineActivityId: 'music' }]]);
    request.resolve();
    await opening;
    f.controls.cleanup();
  }
});

test('only the active thread can update its count and partial pages do not reduce known totals', async () => {
  const f = fixture();
  f.cards[0].click();
  const oldCountChanged = f.requests[0].ctx.onCommentCountChange;
  oldCountChanged({ loaded: 4, hasEarlier: false });
  assert.equal(f.cards[0].label.textContent, '4');
  f.cards[1].click();
  oldCountChanged({ loaded: 99, hasEarlier: false });
  assert.equal(f.activities[0].comment_count, 4);
  const countChanged = f.requests[1].ctx.onCommentCountChange;
  countChanged({ loaded: 5, hasEarlier: true });
  assert.equal(f.cards[1].label.textContent, '12');
  countChanged({ loaded: 50, hasEarlier: true });
  assert.equal(f.cards[1].label.textContent, '50');
  countChanged({ loaded: 7, hasEarlier: false });
  assert.equal(f.activities[1].comment_count, 7);
  countChanged({ loaded: 0, hasEarlier: false });
  assert.equal(f.cards[1].label.textContent, '');
  f.requests.forEach(request => request.resolve());
  await setImmediate();
  f.controls.cleanup();
});

test('load failures remain in the panel with an escaped error and working retry', async () => {
  const f = fixture();
  f.cards[0].click();
  f.requests[0].reject(new Error('Offline <try again>'));
  await setImmediate();
  assert.equal(f.cards[0].panel.hidden, false);
  assert.match(f.cards[0].panel.innerHTML, /Offline &lt;try again&gt;/);
  assert.doesNotMatch(f.cards[0].panel.innerHTML, /<try again>/);
  f.cards[0].retry.onclick();
  assert.equal(f.requests.length, 2);
  assert.equal(f.cards[0].button.getAttribute('aria-expanded'), 'true');
  assert.match(f.cards[0].panel.innerHTML, /Loading comments/);
  f.requests[1].resolve();
  await setImmediate();
  f.controls.cleanup();
});

test('reopening the already open thread does not fetch again and explicit focus targets its composer', async () => {
  const f = fixture();
  const opening = f.controls.open('run');
  f.requests[0].resolve();
  await opening;
  assert.equal(f.cards[0].composer.focused, 0);
  await f.controls.open('run', { focusComments: true });
  assert.equal(f.requests.length, 1);
  assert.equal(f.cards[0].composer.focused, 1);
  f.controls.cleanup();
});

test('compact inline comment buttons keep numeric 0 visible when empty', async () => {
  const f = fixture();
  f.cards[0].button.dataset.compactComments = 'true';
  f.cards[0].click();
  f.requests[0].ctx.onCommentCountChange({ loaded: 0, hasEarlier: false });
  assert.equal(f.cards[0].label.textContent, '0');
  f.requests[0].ctx.onCommentCountChange({ loaded: 3, hasEarlier: false });
  assert.equal(f.cards[0].label.textContent, '3');
  f.requests[0].resolve();
  await setImmediate();
  f.controls.cleanup();
});
