import test from 'node:test';
import assert from 'node:assert/strict';
import { store } from '../public/js/store.js';
import { bindActivityLike, renderActivityLike } from '../public/js/ui/activity-likes.js';

function fixture({ user = { id: 'visitor' }, from = 'explore', id = 'walk' } = {}) {
  const activity = { id, title: 'Riverside walk', like_count: 2, liked_by_me: false, my_participation: null };
  const attributes = new Map([
    ['aria-pressed', 'false'],
    ['aria-label', 'Like Riverside walk. 2 likes'],
  ]);
  const button = {
    disabled: false,
    innerHTML: '<span>2</span>',
    setAttribute: (name, value) => attributes.set(name, value),
    getAttribute: name => attributes.get(name),
    removeAttribute: name => attributes.delete(name),
  };
  const calls = [];
  const ctx = {
    requireAuth: (...args) => calls.push(['auth', ...args]),
    showToast: (...args) => calls.push(['toast', ...args]),
    onJoined: () => calls.push(['push']),
  };
  bindActivityLike(button, activity, user, ctx, { from });
  const click = () => {
    const event = new Event('click', { bubbles: true, cancelable: true });
    const pending = button.onclick(event);
    return { event, pending };
  };
  return { activity, button, calls, click };
}

test('a card like cancels the summary default action and stops propagation before waiting', async t => {
  let resolveLike;
  const writes = t.mock.method(store, 'setActivityLiked', () => new Promise(resolve => { resolveLike = resolve; }));
  const { button, click } = fixture();
  const first = click();
  assert.equal(first.event.defaultPrevented, true);
  assert.equal(first.event.cancelBubble, true);
  assert.equal(button.disabled, false, 'The control must remain focusable during its request');
  assert.equal(button.getAttribute('aria-disabled'), 'true');
  assert.equal(button.getAttribute('aria-busy'), 'true');
  assert.equal(writes.mock.callCount(), 1);

  const second = click();
  await second.pending;
  assert.equal(second.event.defaultPrevented, true);
  assert.equal(writes.mock.callCount(), 1, 'Repeated activation must not send a second request while pending');
  resolveLike({ liked_by_me: true, like_count: 3 });
  await first.pending;
  assert.equal(button.disabled, false);
  assert.equal(button.getAttribute('aria-disabled'), undefined);
  assert.equal(button.getAttribute('aria-busy'), undefined);
});

test('successful likes and unlikes update the same button with server counts without joining', async t => {
  const writes = t.mock.method(store, 'setActivityLiked', async (_id, liked) => ({ liked_by_me: liked, like_count: liked ? 7 : 6 }));
  const { activity, button, calls, click } = fixture();
  await click().pending;
  assert.deepEqual(writes.mock.calls[0].arguments, ['walk', true]);
  assert.equal(activity.like_count, 7);
  assert.equal(activity.liked_by_me, true);
  assert.equal(activity.my_participation, null);
  assert.match(button.innerHTML, /<span>7<\/span>/);
  assert.equal(button.getAttribute('aria-pressed'), 'true');
  assert.equal(button.getAttribute('aria-label'), 'Unlike Riverside walk. 7 likes');
  assert.deepEqual(calls, [['push']]);

  await click().pending;
  assert.deepEqual(writes.mock.calls[1].arguments, ['walk', false]);
  assert.equal(activity.like_count, 6);
  assert.equal(activity.liked_by_me, false);
  assert.equal(activity.my_participation, null);
  assert.match(button.innerHTML, /<span>6<\/span>/);
  assert.equal(button.getAttribute('aria-pressed'), 'false');
  assert.equal(button.getAttribute('aria-label'), 'Like Riverside walk. 6 likes');
  assert.deepEqual(calls, [['push']], 'Unliking must not request notification permission');
});

test('a failed like preserves its displayed state and allows retry', async t => {
  let fail = true;
  t.mock.method(store, 'setActivityLiked', async () => {
    if (fail) throw new Error('Offline. Try again.');
    return { liked_by_me: true, like_count: 3 };
  });
  const { activity, button, calls, click } = fixture();
  const originalHTML = button.innerHTML;
  await click().pending;
  assert.equal(button.innerHTML, originalHTML);
  assert.equal(button.getAttribute('aria-pressed'), 'false');
  assert.equal(button.getAttribute('aria-label'), 'Like Riverside walk. 2 likes');
  assert.equal(activity.like_count, 2);
  assert.equal(activity.liked_by_me, false);
  assert.equal(button.disabled, false);
  assert.equal(button.getAttribute('aria-disabled'), undefined);
  assert.equal(button.getAttribute('aria-busy'), undefined);
  assert.deepEqual(calls, [['toast', 'Offline. Try again.', true]]);

  fail = false;
  await click().pending;
  assert.equal(button.getAttribute('aria-pressed'), 'true');
  assert.equal(activity.like_count, 3);
  assert.equal(button.disabled, false);
  assert.equal(button.getAttribute('aria-disabled'), undefined);
  assert.equal(button.getAttribute('aria-busy'), undefined);
  assert.deepEqual(calls.at(-1), ['push']);
});

test('signed-out likes request sign-in without writing or activating the card summary', async t => {
  const writes = t.mock.method(store, 'setActivityLiked', async () => assert.fail('Signed-out likes must not write'));
  const { activity, button, calls, click } = fixture({ user: null, from: 'calendar' });
  const activation = click();
  await activation.pending;
  assert.equal(activation.event.defaultPrevented, true);
  assert.equal(activation.event.cancelBubble, true);
  assert.equal(writes.mock.callCount(), 0);
  assert.equal(button.disabled, false);
  assert.equal(activity.liked_by_me, false);
  assert.equal(activity.my_participation, null);
  assert.deepEqual(calls, [['auth', 'comments', { activityId: 'walk', from: 'calendar' }]]);
});


test('successful likes keep one color through rerenders and choose a new color after re-liking', async t => {
  const random = t.mock.method(Math, 'random', () => 0.5);
  t.mock.method(store, 'setActivityLiked', async (_id, liked) => ({ liked_by_me: liked, like_count: liked ? 3 : 2 }));
  const { activity, button, click } = fixture({ id: 'stable-color' });
  const color = markup => markup.match(/--like-heart-color:([^";]+)/)?.[1];
  await click().pending;
  const first = color(button.innerHTML);
  assert.match(first, /^hsl\(\d+ 72% 32%\)$/);
  assert.equal(color(renderActivityLike({ ...activity })), first);
  assert.equal(random.mock.callCount(), 1, 'Rendering the same liked plan must not shuffle its color');
  await click().pending;
  assert.equal(color(button.innerHTML), undefined, 'An unliked heart returns to its neutral outline');
  assert.equal(random.mock.callCount(), 1, 'Unliking does not choose a color');
  await click().pending;
  assert.notEqual(color(button.innerHTML), first);
  assert.equal(random.mock.callCount(), 2);
});

test('failed likes do not choose a color and first likes can span the whole spectrum', async t => {
  let draw = 0;
  const random = t.mock.method(Math, 'random', () => draw);
  const request = t.mock.method(store, 'setActivityLiked', async () => { throw new Error('Offline'); });
  await fixture({ id: 'failed-color' }).click().pending;
  assert.equal(random.mock.callCount(), 0);
  request.mock.mockImplementation(async () => ({ liked_by_me: true, like_count: 3 }));
  const hues = [];
  for (let index = 0; index < 6; index++) {
    draw = index / 6;
    const { button, click } = fixture({ id: `spectrum-${index}` });
    await click().pending;
    hues.push(Number(button.innerHTML.match(/--like-heart-color:hsl\((\d+)/)[1]));
  }
  assert.equal(new Set(hues.map(hue => Math.floor(hue / 60))).size, 6);
});
