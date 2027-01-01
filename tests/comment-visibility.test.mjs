import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

// Exercise the actual viewport/read guard with DOM geometry ports. No browser,
// account or network is involved, and hidden comments must never be acknowledged.
const source = await readFile(new URL('../public/js/ui/comments.js', import.meta.url), 'utf8');
const start = source.indexOf('  const atLatest = () => {');
const end = source.indexOf('  function jumpToLatest()', start);
assert.ok(start >= 0 && end > start, 'the comment visibility/read guard is available');
const guardSource = source.slice(start, end);

function fixture({ bottom = 600, headingBottom = 150, navTop = 712, viewport = 780, empty = false, mounted = true, inline = false, headerBottom = 72 } = {}) {
  const calls = [];
  const rows = empty ? [] : [{ id: 'latest', created_at: '2027-01-01T12:00:00.123456+00:00' }];
  const ports = {
    rows, inline,
    list: { lastElementChild: mounted ? { getBoundingClientRect: () => ({ top: bottom - 60, bottom }) } : null },
    container: { querySelector: () => ({ getBoundingClientRect: () => ({ bottom: headingBottom }) }) },
    document: { hidden: false, querySelector: selector => selector === '.app-header' ? { getBoundingClientRect: () => ({ bottom: headerBottom }) } : navTop == null ? null : { getBoundingClientRect: () => ({ top: navTop }) } },
    innerHeight: viewport,
    current: () => true,
    initialLoaded: true,
    activityId: 'activity-a',
    store: { markActivityCommentsRead: async (...args) => calls.push(args) },
  };
  const guard = vm.runInNewContext(`${guardSource}\n({ atLatest, markRead });`, ports);
  return { ...guard, calls };
}

test('comments below the fold or behind the bottom navigation remain unread', async () => {
  for (const bottom of [800, 740]) {
    const f = fixture({ bottom });
    assert.equal(f.atLatest(), false);
    await f.markRead();
    assert.deepEqual(f.calls, []);
  }
});

test('a latest comment visible above navigation permits one read acknowledgement with its exact timestamp', async () => {
  const f = fixture({ bottom: 710 });
  assert.equal(f.atLatest(), true);
  await f.markRead();
  await f.markRead();
  assert.deepEqual(f.calls, [['activity-a', '2027-01-01T12:00:00.123456+00:00']]);
});

test('a latest comment scrolled above or behind the sticky heading does not count as visible', async () => {
  for (const bottom of [-10, 149, 150]) {
    const f = fixture({ bottom, headingBottom: 150 });
    assert.equal(f.atLatest(), false);
    await f.markRead();
    assert.deepEqual(f.calls, []);
  }
});

test('without navigation the viewport is the lower bound, even if a navigation element is offscreen', async () => {
  for (const navTop of [null, 900]) {
    const visible = fixture({ bottom: 780, navTop, viewport: 780 });
    assert.equal(visible.atLatest(), true);
    await visible.markRead();
    assert.equal(visible.calls.length, 1);
    const below = fixture({ bottom: 782, navTop, viewport: 780 });
    assert.equal(below.atLatest(), false);
    await below.markRead();
    assert.deepEqual(below.calls, []);
  }
});

test('an empty thread is at the end but never writes a read acknowledgement', async () => {
  const f = fixture({ empty: true, mounted: false });
  assert.equal(f.atLatest(), true);
  await f.markRead();
  assert.deepEqual(f.calls, []);
});


test('inline comments must be below the app header and above navigation before acknowledging', async () => {
  for (const bottom of [50, 72, 740]) {
    const hidden = fixture({ inline: true, headingBottom: 0, headerBottom: 72, bottom });
    await hidden.markRead();
    assert.deepEqual(hidden.calls, []);
  }
  const visible = fixture({ inline: true, headingBottom: 0, headerBottom: 72, bottom: 600 });
  await visible.markRead();
  assert.deepEqual(visible.calls, [['activity-a', '2027-01-01T12:00:00.123456+00:00']]);
});
