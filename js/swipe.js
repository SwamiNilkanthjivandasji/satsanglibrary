export function swipeDirection({ dx, dy, elapsed, selected = false, fingers = 1 }) {
  if (selected || fingers !== 1 || elapsed > 650 || elapsed < 30 || Math.abs(dx) < 85 || Math.abs(dx) < Math.abs(dy) * 2.2) return null;
  return dx < 0 ? 'next' : 'prev';
}

export function initReaderSwipe() {
  let start = null;
  document.addEventListener('touchstart', (event) => {
    const reader = event.target.closest('.reader');
    start = null;
    if (!reader || event.touches.length !== 1 || document.querySelector('dialog[open], .reading-settings[open]') ||
      event.target.closest('a, button, input, select, textarea, summary, [data-note-id]') || !window.getSelection()?.isCollapsed) return;
    const touch = event.touches[0];
    start = { x: touch.clientX, y: touch.clientY, time: performance.now(), reader };
  }, { passive: true });
  document.addEventListener('touchmove', (event) => {
    if (event.touches.length !== 1) start = null;
  }, { passive: true });
  document.addEventListener('touchcancel', () => { start = null; }, { passive: true });
  document.addEventListener('touchend', (event) => {
    const gesture = start;
    start = null;
    if (!gesture || !gesture.reader.isConnected || !event.changedTouches[0]) return;
    const touch = event.changedTouches[0];
    const direction = swipeDirection({ dx: touch.clientX - gesture.x, dy: touch.clientY - gesture.y,
      elapsed: performance.now() - gesture.time, selected: !window.getSelection()?.isCollapsed });
    const to = direction && gesture.reader.dataset[direction];
    if (to) location.replace(to);
  }, { passive: true });
}
