// Preserve the selection visually without leaving the platform action menu open.
export function paintReaderSelection(body, selection) {
  if (!body) return;
  body.querySelectorAll('[data-reader-selection]').forEach((span) => {
    const parent = span.parentNode;
    span.replaceWith(...span.childNodes); parent.normalize();
  });
  if (!selection) return;
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT), nodes = [];
  let node, position = 0;
  while ((node = walker.nextNode())) {
    nodes.push({ node, start: position, end: position + node.length }); position += node.length;
  }
  for (const { node, start, end } of nodes) {
    if (end <= selection.start || start >= selection.end) continue;
    const from = Math.max(0, selection.start - start), to = Math.min(node.length, selection.end - start);
    const selected = node.splitText(from); selected.splitText(to - from);
    const span = document.createElement('span'); span.dataset.readerSelection = '';
    selected.replaceWith(span); span.append(selected);
  }
}

export function initSelectionTools({ getContext, onColor, onNote, toast }) {
  const toolbar = document.querySelector('#selection-tools');
  let draft = null, pressed = false, timer;
  const body = () => document.querySelector('#reader-body');
  function clear() {
    clearTimeout(timer); draft = null; toolbar.hidden = true;
    document.body.classList.remove('reader-selecting');
    paintReaderSelection(body(), null);
  }
  function show(start, end) {
    const content = body(), context = getContext();
    if (!content || !context) return;
    const text = content.textContent, quote = text.slice(start, end);
    if (!quote.trim()) return;
    draft = { ...context, id: crypto.randomUUID(), start, end, quote,
      prefix: text.slice(Math.max(0, start - 60), start), suffix: text.slice(end, end + 60), note: '', color: 'yellow' };
    toolbar.hidden = false;
    document.body.classList.add('reader-selecting');
  }
  function capture(finish = false) {
    const content = body(), selection = window.getSelection();
    if (!content || document.querySelector('dialog[open]')) return;
    if (!selection?.rangeCount || selection.isCollapsed) return;
    const range = selection.getRangeAt(0);
    if (!content.contains(range.startContainer) || !content.contains(range.endContainer)) return;
    const prefix = document.createRange(); prefix.selectNodeContents(content);
    prefix.setEnd(range.startContainer, range.startOffset);
    const start = prefix.toString().length;
    show(start, start + range.toString().length);
    if (finish && draft) {
      // Clear the actual browser selection, then render an equivalent app selection.
      selection.removeAllRanges(); repaint();
    }
  }
  function repaint() { paintReaderSelection(body(), draft); }
  document.addEventListener('selectionchange', () => {
    clearTimeout(timer);
    timer = setTimeout(() => capture(!pressed), 80);
  });
  document.addEventListener('pointerdown', (event) => {
    if (event.target.closest('#selection-tools')) return;
    pressed = true; clear();
  });
  function finish() { pressed = false; clearTimeout(timer); timer = setTimeout(() => capture(true), 0); }
  document.addEventListener('pointerup', finish);
  document.addEventListener('pointercancel', finish);
  document.addEventListener('contextmenu', (event) => {
    if (!event.target.closest('#reader-body, #selection-tools')) return;
    event.preventDefault(); capture(true);
    // Some Android versions finalize their long-press range after contextmenu.
    clearTimeout(timer); timer = setTimeout(() => capture(true), 100);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') clear();
  });
  document.addEventListener('copy', (event) => {
    if (!draft || document.querySelector('dialog[open]') || event.target.closest('input, textarea, [contenteditable="true"]')) return;
    if (event.clipboardData) { event.clipboardData.setData('text/plain', draft.quote); event.preventDefault(); }
  });
  toolbar.addEventListener('pointerdown', (event) => event.preventDefault());
  toolbar.addEventListener('click', async (event) => {
    if (event.target.closest('[data-selection-close]')) { clear(); return; }
    if (!draft) return;
    if (event.target.closest('[data-selection-all]')) {
      show(0, body().textContent.length); repaint(); return;
    }
    if (event.target.closest('[data-selection-copy]')) {
      try {
        if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(draft.quote);
        else {
          const input = document.createElement('textarea'); input.value = draft.quote;
          input.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
          document.body.append(input);
          let copied;
          try { input.select(); copied = document.execCommand('copy'); }
          finally { input.remove(); window.getSelection()?.removeAllRanges(); }
          if (!copied) throw new Error();
        }
        toast('કોપી થઈ ગયું');
      } catch { toast('કોપી થઈ શક્યું નથી. ફરી પ્રયત્ન કરો.'); }
      return;
    }
    const color = event.target.closest('[data-highlight-color]')?.dataset.highlightColor;
    if ((color || event.target.closest('[data-highlight-note]')) && draft.quote.length > 15000) {
      toast('હાઇલાઇટ માટે થોડું ઓછું લખાણ પસંદ કરો.'); return;
    }
    if (color) onColor({ ...draft, color });
    if (event.target.closest('[data-highlight-note]')) onNote({ ...draft });
  });
  return { clear, repaint };
}
