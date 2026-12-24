// Keep the custom patient return gesture at the screen edge so horizontal file
// filters and vertical scrolling retain their own gestures.
export function shouldCapturePatientBackSwipe({startX, dx, dy, touches = 1}) {
  return [startX, dx, dy].every(Number.isFinite) && touches === 1
    && startX >= 0 && startX <= 28 && dx >= 12 && Math.abs(dy) <= dx * 0.55;
}

export function shouldCompletePatientBackSwipe({startX, dx, dy, vx = 0}) {
  return shouldCapturePatientBackSwipe({startX, dx, dy}) && Number.isFinite(vx)
    && vx > -0.3 && (dx >= 72 || (dx >= 24 && vx >= 0.6));
}
