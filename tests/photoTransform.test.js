import test from 'node:test';
import assert from 'node:assert/strict';
import {boundPhotoTransform, photoGeometry, pinchPhoto} from '../src/domain/photoTransform.js';

test('fit respects image aspect ratio and centers axes smaller than the viewport', () => {
  const geometry = photoGeometry({width: 400, height: 700}, {width: 1200, height: 800});
  assert.equal(geometry.imageWidth, 400); assert.ok(Math.abs(geometry.imageHeight - 800 / 3) < 0.001);
  const fit = boundPhotoTransform({scale: 1, x: 500, y: -500}, geometry);
  assert.deepEqual(fit, {scale: 1, x: 0, y: 0});
  assert.equal(boundPhotoTransform({scale: 2, x: 80, y: 80}, geometry).y, 0);
});
test('pinching keeps the image point beneath a moving finger midpoint', () => {
  const geometry = photoGeometry({width: 400, height: 400}, {width: 1000, height: 1000});
  const initial = {scale: 2, x: 20, y: -30}; const start = {x: 40, y: 60}; const end = {x: 70, y: 100};
  const result = pinchPhoto(initial, 3, start, end, geometry);
  assert.equal((end.x - result.x) / result.scale, (start.x - initial.x) / initial.scale);
  assert.equal((end.y - result.y) / result.scale, (start.y - initial.y) / initial.scale);
});
test('pan and zoom limits prevent a photo from being moved entirely off screen', () => {
  const geometry = photoGeometry({width: 400, height: 700}, {width: 1200, height: 800});
  for (const scale of [-10, 1, 2, 3, 5, 100]) for (const x of [-1e6, 0, 1e6]) for (const y of [-1e6, 0, 1e6]) {
    const result = boundPhotoTransform({scale, x, y}, geometry);
    assert.ok(result.scale >= 1 && result.scale <= 5);
    assert.ok(Math.abs(result.x) <= Math.max(0, (geometry.imageWidth * result.scale - geometry.width) / 2));
    assert.ok(Math.abs(result.y) <= Math.max(0, (geometry.imageHeight * result.scale - geometry.height) / 2));
  }
  assert.deepEqual(boundPhotoTransform({scale: NaN, x: Infinity, y: NaN}, geometry), {scale: 1, x: 0, y: 0});
});
