import test from 'node:test';
import assert from 'node:assert/strict';
import {shouldCapturePatientBackSwipe, shouldCompletePatientBackSwipe} from '../src/domain/backSwipe.js';

test('patient Back recognizes a rightward single-finger edge swipe', () => {
  assert.equal(shouldCapturePatientBackSwipe({startX: 8, dx: 30, dy: 4}), true);
  assert.equal(shouldCompletePatientBackSwipe({startX: 8, dx: 120, dy: 10, vx: 0.2}), true);
  assert.equal(shouldCompletePatientBackSwipe({startX: 8, dx: 35, dy: 2, vx: 0.9}), true);
});

test('short, reversed and cancelled swipes do not navigate', () => {
  assert.equal(shouldCompletePatientBackSwipe({startX: 8, dx: 20, dy: 2, vx: 0.1}), false);
  assert.equal(shouldCompletePatientBackSwipe({startX: 8, dx: 50, dy: 2, vx: 0.1}), false);
  assert.equal(shouldCompletePatientBackSwipe({startX: 8, dx: 110, dy: 2, vx: -0.8}), false);
  assert.equal(shouldCompletePatientBackSwipe({startX: 8, dx: -60, dy: 2, vx: -0.8}), false);
});

test('scrolling, horizontal controls, multiple fingers and missing touch data retain their gestures', () => {
  for (const gesture of [{startX: 120, dx: 120, dy: 2}, {startX: 8, dx: 20, dy: 80}, {startX: 8, dx: 70, dy: 2, touches: 2}, {startX: undefined, dx: 90, dy: 0}]) {
    assert.equal(shouldCapturePatientBackSwipe(gesture), false);
  }
});
