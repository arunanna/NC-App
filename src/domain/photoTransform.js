export const MAX_PHOTO_ZOOM = 5;
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export function photoGeometry(viewport, image) {
  const width = Math.max(1, finite(viewport.width, 1)); const height = Math.max(1, finite(viewport.height, 1));
  const imageWidth = Math.max(1, finite(image.width, width)); const imageHeight = Math.max(1, finite(image.height, height));
  const fit = Math.min(width / imageWidth, height / imageHeight);
  return {width, height, imageWidth: imageWidth * fit, imageHeight: imageHeight * fit};
}
export function boundPhotoTransform(transform, geometry) {
  const scale = clamp(finite(transform.scale, 1), 1, MAX_PHOTO_ZOOM);
  const maxX = Math.max(0, (geometry.imageWidth * scale - geometry.width) / 2);
  const maxY = Math.max(0, (geometry.imageHeight * scale - geometry.height) / 2);
  return {scale, x: clamp(finite(transform.x), -maxX, maxX) || 0, y: clamp(finite(transform.y), -maxY, maxY) || 0};
}
// Keep the same image point under the fingers as their distance and midpoint
// change. Coordinates are relative to the fixed viewport's center.
export function pinchPhoto(transform, nextScale, startFocus, focus, geometry) {
  const scale = clamp(finite(nextScale, 1), 1, MAX_PHOTO_ZOOM);
  const ratio = scale / Math.max(1, finite(transform.scale, 1));
  return boundPhotoTransform({scale, x: focus.x - (startFocus.x - transform.x) * ratio, y: focus.y - (startFocus.y - transform.y) * ratio}, geometry);
}
