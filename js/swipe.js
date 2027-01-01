export function swipeDirection({ dx, dy, elapsed, selected = false, fingers = 1 }) {
  if (selected || fingers !== 1 || elapsed > 650 || elapsed < 30 || Math.abs(dx) < 85 || Math.abs(dx) < Math.abs(dy) * 2.2) return null;
  return dx < 0 ? 'next' : 'prev';
}

export function pageTurnTransform(direction, progress) {
  const value = Math.min(1, Math.max(0, progress));
  const sign = direction === 'next' ? -1 : 1;
  return `rotateY(${sign * 155 * value}deg)`;
}

export function initReaderSwipe({ getPreview = () => '' } = {}) {
  let start = null, activeTurn = null;
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function dispose(turn = activeTurn) {
    if (!turn) return;
    clearTimeout(turn.timeout);
    turn.animation?.cancel(); turn.stage.remove();
    if (activeTurn === turn) { activeTurn = null; document.body.classList.remove('page-turning'); }
  }
  function paperCopy(paper) {
    const clone = paper.cloneNode(true);
    clone.removeAttribute('id');
    clone.querySelectorAll('[id]').forEach((item) => item.removeAttribute('id'));
    clone.setAttribute('aria-hidden', 'true');
    clone.inert = true;
    return clone;
  }
  function createTurn(reader, direction) {
    const paper = reader.querySelector('.paper');
    if (!paper || reducedMotion()) return null;
    const rect = paper.getBoundingClientRect();
    const toolbar = reader.querySelector('.reader__toolbar')?.getBoundingClientRect();
    const top = Math.max(0, toolbar?.bottom || 0, rect.top);
    const height = Math.min(window.innerHeight - top, rect.bottom - top);
    if (height <= 0 || rect.width <= 0) return null;
    const stage = document.createElement('div'); stage.className = `page-turn-stage page-turn-stage--${direction}`;
    stage.setAttribute('aria-hidden', 'true'); stage.inert = true;
    Object.assign(stage.style, { left: `${rect.left}px`, top: `${top}px`, width: `${rect.width}px`, height: `${height}px` });
    const under = document.createElement('div'); under.className = 'page-turn-under';
    const template = document.createElement('template');
    template.innerHTML = getPreview(reader.dataset[direction]);
    const incoming = template.content.querySelector('.paper');
    if (incoming) under.append(paperCopy(incoming));
    const sheet = document.createElement('div'); sheet.className = 'page-turn-sheet';
    sheet.style.transformOrigin = direction === 'next' ? 'left center' : 'right center';
    const outgoing = paperCopy(paper);
    Object.assign(outgoing.style, { position: 'absolute', top: `${rect.top - top}px`, left: '0', width: '100%', margin: '0' });
    sheet.append(outgoing); stage.append(under, sheet); document.body.append(stage);
    document.body.classList.add('page-turning');
    activeTurn = { stage, sheet, direction, progress: 0, reader };
    return activeTurn;
  }
  function moveTurn(turn, progress) {
    turn.progress = Math.min(0.95, Math.max(0, progress));
    turn.sheet.style.transform = pageTurnTransform(turn.direction, turn.progress);
    turn.stage.style.setProperty('--turn-progress', turn.progress);
  }
  async function finishTurn(turn, commit) {
    if (!turn) return;
    const from = pageTurnTransform(turn.direction, turn.progress);
    const to = pageTurnTransform(turn.direction, commit ? 1 : 0);
    turn.animation = turn.sheet.animate([{ transform: from }, { transform: to }], {
      duration: commit ? Math.max(180, 400 * (1 - turn.progress)) : 180,
      easing: 'cubic-bezier(.2,.65,.3,1)', fill: 'forwards',
    });
    try { await turn.animation.finished; } catch { return; }
    if (activeTurn !== turn) return;
    if (commit && turn.reader.isConnected) {
      turn.committed = true;
      turn.timeout = setTimeout(() => dispose(turn), 1000);
      location.replace(turn.reader.dataset[turn.direction]);
    } else dispose(turn);
  }
  document.addEventListener('touchstart', (event) => {
    const reader = event.target.closest('.reader');
    start = null;
    if (activeTurn || !reader || event.touches.length !== 1 || document.querySelector('dialog[open], .reading-settings[open]') ||
      event.target.closest('a, button, input, select, textarea, summary, [data-note-id]') || !window.getSelection()?.isCollapsed) return;
    const touch = event.touches[0];
    start = { x: touch.clientX, y: touch.clientY, time: performance.now(), reader };
  }, { passive: true });
  document.addEventListener('touchmove', (event) => {
    if (!start) return;
    if (event.touches.length !== 1 || !window.getSelection()?.isCollapsed) { start = null; dispose(); return; }
    const touch = event.touches[0], dx = touch.clientX - start.x, dy = touch.clientY - start.y;
    if (!activeTurn && Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { start = null; return; }
    if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const direction = dx < 0 ? 'next' : 'prev';
    if (!start.reader.dataset[direction]) return;
    if (activeTurn?.direction !== direction) dispose();
    const turn = activeTurn || createTurn(start.reader, direction);
    if (turn) moveTurn(turn, Math.abs(dx) / Math.max(1, turn.stage.getBoundingClientRect().width));
  }, { passive: true });
  document.addEventListener('touchcancel', () => { start = null; if (activeTurn) finishTurn(activeTurn, false); }, { passive: true });
  document.addEventListener('touchend', (event) => {
    const gesture = start;
    start = null;
    if (!gesture || !gesture.reader.isConnected || !event.changedTouches[0]) { dispose(); return; }
    const touch = event.changedTouches[0];
    const direction = swipeDirection({ dx: touch.clientX - gesture.x, dy: touch.clientY - gesture.y,
      elapsed: performance.now() - gesture.time, selected: !window.getSelection()?.isCollapsed });
    const to = direction && gesture.reader.dataset[direction];
    if (!to) { if (activeTurn) finishTurn(activeTurn, false); return; }
    if (activeTurn?.direction !== direction) dispose();
    const turn = activeTurn || createTurn(gesture.reader, direction);
    if (turn) finishTurn(turn, true);
    else location.replace(to);
  }, { passive: true });
  window.addEventListener('resize', () => { start = null; dispose(); });
  return { rendered() { if (activeTurn) { const turn = activeTurn; requestAnimationFrame(() => dispose(turn)); } } };
}
