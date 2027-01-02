export function swipeDirection({ dx, dy, elapsed, selected = false, fingers = 1, width = 0, lockedDirection = null }) {
  if (selected || fingers !== 1) return null;
  if (lockedDirection === 'next' || lockedDirection === 'prev') return lockedDirection;
  if (width > 0 && Math.abs(dx) / width >= 0.7 && Math.abs(dx) > Math.abs(dy) * 1.5) return dx < 0 ? 'next' : 'prev';
  if (elapsed > 650 || elapsed < 30 || Math.abs(dx) < 85 || Math.abs(dx) < Math.abs(dy) * 2.2) return null;
  return dx < 0 ? 'next' : 'prev';
}

// A flat page rolls around a cylinder, then its paper back travels offscreen.
// Each narrow strip follows the cylinder's tangent rather than rotating as one card.
export function curlGeometry(sourceX, width, progress, direction = 'next') {
  const p = Math.min(1, Math.max(0, progress)), w = Math.max(1, width);
  const u = direction === 'prev' ? w - sourceX : sourceX;
  const fold = w * (1 - 2 * p);
  const radius = w * (0.065 + 0.11 * Math.sin(Math.PI * p));
  const distance = Math.max(0, u - fold), angle = Math.min(Math.PI, distance / radius);
  const x = distance === 0 ? u : fold + radius * Math.sin(angle) - Math.max(0, distance - Math.PI * radius);
  return { x: direction === 'prev' ? w - x : x, z: radius * (1 - Math.cos(angle)),
    angle: (direction === 'prev' ? 1 : -1) * angle * 180 / Math.PI,
    shade: Math.sin(angle) * 0.18 + (1 - Math.cos(angle)) * 0.045, fold: direction === 'prev' ? w - fold : fold, radius };
}

export function initReaderSwipe({ getPreview = () => '', rootSelector = '.reader', paperSelector = '.paper', allowLinks = false, navigate = (to) => location.replace(to) } = {}) {
  let start = null, activeTurn = null, suppressClickUntil = 0;
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function dispose(turn = activeTurn) {
    if (!turn) return;
    clearTimeout(turn.timeout);
    cancelAnimationFrame(turn.frame); turn.stage.remove();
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
    const paper = reader.querySelector(paperSelector);
    if (!paper || reducedMotion()) return null;
    const rect = paper.getBoundingClientRect();
    const toolbar = reader.querySelector('.reader__toolbar')?.getBoundingClientRect();
    const top = Math.max(0, toolbar?.bottom || 0, rect.top);
    const height = Math.min(window.innerHeight - top, rect.bottom - top);
    if (height <= 0 || rect.width <= 0) return null;
    const stage = document.createElement('div'); stage.className = `page-turn-stage page-turn-stage--${direction}`;
    if (reader.classList.contains('book-index')) stage.classList.add('book-index', 'book-index--paged');
    stage.setAttribute('aria-hidden', 'true'); stage.inert = true;
    Object.assign(stage.style, { left: `${rect.left}px`, top: `${top}px`, width: `${rect.width}px`, height: `${height}px` });
    const under = document.createElement('div'); under.className = 'page-turn-under';
    const template = document.createElement('template');
    template.innerHTML = getPreview(reader.dataset[direction]);
    const incoming = template.content.querySelector(paperSelector);
    if (incoming) under.append(paperCopy(incoming));
    const shadow = document.createElement('div'); shadow.className = 'page-turn-shadow';
    const sheet = document.createElement('div'); sheet.className = 'page-turn-sheet';
    const outgoing = paperCopy(paper);
    Object.assign(outgoing.style, { position: 'absolute', top: `${rect.top - top}px`, left: '0', width: '100%', margin: '0' });
    // Offscreen text contributes its original height without duplicating its glyphs in every strip.
    const sourceBlocks = [...paper.querySelectorAll('.reader-body > *')];
    const copyBlocks = [...outgoing.querySelectorAll('.reader-body > *')];
    sourceBlocks.forEach((block, index) => {
      const bounds = block.getBoundingClientRect();
      if ((bounds.bottom < top || bounds.top > top + height) && copyBlocks[index]) {
        copyBlocks[index].textContent = ''; copyBlocks[index].style.height = `${bounds.height}px`;
      }
    });
    const strips = [], count = Math.min(28, Math.max(18, Math.ceil(rect.width / 16))), step = rect.width / count;
    for (let i = 0; i < count; i++) {
      const x = i * step, strip = document.createElement('div'); strip.className = 'page-curl-strip';
      strip.style.width = `${step + 0.6}px`;
      const front = document.createElement('div'); front.className = 'page-curl-face page-curl-front';
      const content = outgoing.cloneNode(true); content.style.width = `${rect.width}px`; content.style.left = `${-x}px`;
      front.append(content);
      const back = document.createElement('div'); back.className = 'page-curl-face page-curl-back';
      strip.append(front, back); sheet.append(strip); strips.push({ strip, x: x + step / 2, half: step / 2 });
    }
    stage.append(under, shadow, sheet); document.body.append(stage);
    document.body.classList.add('page-turning');
    activeTurn = { stage, sheet, shadow, strips, width: rect.width, height, direction, progress: 0, reader, to: reader.dataset[direction] };
    moveTurn(activeTurn, 0);
    return activeTurn;
  }
  function moveTurn(turn, progress) {
    turn.progress = Math.min(1, Math.max(0, progress));
    for (const piece of turn.strips) {
      const shape = curlGeometry(piece.x, turn.width, turn.progress, turn.direction);
      const curve = Math.sin(Math.abs(shape.angle) * Math.PI / 180);
      const taper = (1 - shape.z / 1800) * (1 - curve * 0.045);
      piece.strip.style.transform = `translate3d(${shape.x - piece.half}px,${curve * turn.height * 0.008}px,${shape.z}px) rotateY(${shape.angle}deg) scaleY(${taper})`;
      piece.strip.style.setProperty('--curl-shade', shape.shade);
    }
    const crease = curlGeometry(turn.width / 2, turn.width, turn.progress, turn.direction);
    turn.shadow.style.left = `${crease.fold - crease.radius}px`;
    turn.shadow.style.width = `${crease.radius * 2}px`;
    turn.shadow.style.opacity = Math.sin(Math.PI * turn.progress) * 0.38;
    turn.stage.style.setProperty('--turn-progress', turn.progress);
  }
  function finishTurn(turn, commit) {
    if (!turn || turn.finishing) return;
    turn.finishing = true;
    const from = turn.progress, to = commit ? 1 : 0, began = performance.now();
    const duration = commit ? Math.max(170, 480 * (1 - from)) : 230;
    const tick = (now) => {
      if (activeTurn !== turn) return;
      const t = Math.min(1, (now - began) / duration), eased = 1 - (1 - t) ** 3;
      moveTurn(turn, from + (to - from) * eased);
      if (t < 1) { turn.frame = requestAnimationFrame(tick); return; }
      if (commit && turn.reader.isConnected) {
        turn.committed = true;
        turn.timeout = setTimeout(() => dispose(turn), 1200);
        navigate(turn.to);
      } else dispose(turn);
    };
    turn.frame = requestAnimationFrame(tick);
  }
  document.addEventListener('touchstart', (event) => {
    const reader = event.target.closest(rootSelector);
    start = null;
    if (activeTurn || !reader || event.touches.length !== 1 || document.querySelector('dialog[open], .reading-settings[open]') ||
      document.body.classList.contains('reader-selecting') || event.target.closest(`${allowLinks ? '' : 'a, '}button, input, select, textarea, summary, [data-note-id]`) || !window.getSelection()?.isCollapsed) return;
    const touch = event.touches[0];
    start = { x: touch.clientX, y: touch.clientY, time: performance.now(), reader,
      width: reader.querySelector(paperSelector)?.getBoundingClientRect().width || reader.getBoundingClientRect().width };
  }, { passive: true });
  document.addEventListener('touchmove', (event) => {
    if (!start) return;
    if (event.touches.length !== 1 || document.body.classList.contains('reader-selecting') || !window.getSelection()?.isCollapsed) { start = null; dispose(); return; }
    const touch = event.touches[0], dx = touch.clientX - start.x, dy = touch.clientY - start.y;
    if (!activeTurn && Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { start = null; return; }
    if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (allowLinks) suppressClickUntil = performance.now() + 700;
    const direction = start.lockedDirection || (dx < 0 ? 'next' : 'prev');
    if (!start.reader.dataset[direction]) return;
    const progress = Math.abs(dx) / Math.max(1, start.width);
    if (progress >= 0.7) start.lockedDirection = direction;
    if (activeTurn?.direction !== direction) dispose();
    const turn = activeTurn || createTurn(start.reader, direction);
    if (turn) moveTurn(turn, start.lockedDirection ? Math.max(0.7, progress) : progress);
  }, { passive: true });
  document.addEventListener('touchcancel', () => { start = null; if (activeTurn) finishTurn(activeTurn, false); }, { passive: true });
  document.addEventListener('touchend', (event) => {
    const gesture = start;
    start = null;
    if (!gesture || !gesture.reader.isConnected || !event.changedTouches[0]) { dispose(); return; }
    const touch = event.changedTouches[0];
    const direction = swipeDirection({ dx: touch.clientX - gesture.x, dy: touch.clientY - gesture.y,
      elapsed: performance.now() - gesture.time, selected: document.body.classList.contains('reader-selecting') || !window.getSelection()?.isCollapsed,
      width: gesture.width, lockedDirection: gesture.lockedDirection });
    const to = direction && gesture.reader.dataset[direction];
    if (!to) { if (activeTurn) finishTurn(activeTurn, false); return; }
    if (activeTurn?.direction !== direction) dispose();
    const turn = activeTurn || createTurn(gesture.reader, direction);
    if (turn) finishTurn(turn, true);
    else navigate(to);
  }, { passive: true });
  if (allowLinks) document.addEventListener('click', (event) => {
    if (performance.now() < suppressClickUntil && event.target.closest(rootSelector)) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);
  window.addEventListener('resize', () => { start = null; dispose(); });
  return {
    rendered() { if (activeTurn) { const turn = activeTurn; requestAnimationFrame(() => dispose(turn)); } },
    turnTo(reader, direction) {
      if (activeTurn || !reader?.dataset[direction]) return;
      const turn = createTurn(reader, direction);
      if (turn) finishTurn(turn, true);
      else navigate(reader.dataset[direction]);
    },
  };
}
