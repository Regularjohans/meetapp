import test from 'node:test';
import assert from 'node:assert/strict';
import { wrapStripPosition, stripWheelDelta, stripScrollDelta } from '../public/js/ui/looping-category-strip.js';

test('loop positions preserve the exact visual offset across either seam', () => {
  const start = 617.75;
  const width = 48231.625;
  for (const offset of [0, 0.25, 44, width - 0.125]) {
    for (const cycles of [-10, -1, 0, 1, 10]) {
      assert.equal(wrapStripPosition(start + offset + width * cycles, start, width), start + offset);
    }
  }
  assert.equal(wrapStripPosition(start - 12.5, start, width), start + width - 12.5);
  assert.equal(wrapStripPosition(start + width + 12.5, start, width), start + 12.5);
});

test('loop initialization tolerates an unmeasured hidden strip', () => {
  assert.equal(wrapStripPosition(100, 0, 0), 0);
  assert.equal(wrapStripPosition(-100, 25, 0), 25);
});

test('mouse wheel and horizontal trackpad keep direction and respect delta units', () => {
  const wheel = overrides => ({ deltaX: 0, deltaY: 0, deltaMode: 0, ...overrides });
  assert.equal(stripWheelDelta(wheel({deltaY: 120}), 320), 120);
  assert.equal(stripWheelDelta(wheel({deltaX: -80, deltaY: 4}), 320), -80);
  assert.equal(stripWheelDelta(wheel({deltaX: 2, deltaY: -3, deltaMode: 1}), 320), -48);
  assert.equal(stripWheelDelta(wheel({deltaY: 1, deltaMode: 2}), 320), 320);
  assert.equal(stripWheelDelta(wheel({deltaY: 120, ctrlKey: true}), 320), 0);
  assert.equal(stripWheelDelta(wheel({deltaX: 120, metaKey: true}), 320), 0);
});

// Recentring the visual buffer must not flash the opposite edge.
test('scroll direction remains correct when crossing either looping seam', () => {
  assert.equal(stripScrollDelta(90, 110, 1000), 20);
  assert.equal(stripScrollDelta(110, 90, 1000), -20);
  assert.equal(stripScrollDelta(990, 10, 1000), 20);
  assert.equal(stripScrollDelta(10, 990, 1000), -20);
  assert.equal(stripScrollDelta(100, 100, 1000), 0);
});
