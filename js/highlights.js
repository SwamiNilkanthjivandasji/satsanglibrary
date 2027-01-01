import { esc } from './util.js';
import { DriveHighlights } from './drive.js';
import { locateAnnotation } from './annotation-data.js';

export function paintHighlights(body, records) {
  if (!body) return;
  body.querySelectorAll('mark[data-note-id]').forEach((mark) => { const parent = mark.parentNode; mark.replaceWith(...mark.childNodes); parent.normalize(); });
  const text = body.textContent;
  const intervals = records.map((item) => ({ item, range: locateAnnotation(text, item) })).filter((x) => x.range);
  if (!intervals.length) return;
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const nodes = []; let node, position = 0;
  while ((node = walker.nextNode())) { nodes.push({ node, start: position, end: position + node.length }); position += node.length; }
  for (const { node, start, end } of nodes) {
    const hits = intervals.filter((x) => x.range.start < end && x.range.end > start);
    if (!hits.length) continue;
    const cuts = [...new Set([start, end, ...hits.flatMap((x) => [Math.max(start, x.range.start), Math.min(end, x.range.end)])])].sort((a, b) => a - b);
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < cuts.length - 1; i++) {
      const from = cuts[i], to = cuts[i + 1];
      const active = hits.filter((x) => x.range.start <= from && x.range.end >= to).sort((a, b) => b.item.updatedAt - a.item.updatedAt)[0];
      const piece = document.createTextNode(node.textContent.slice(from - start, to - start));
      if (active) {
        const mark = document.createElement('mark'); mark.dataset.noteId = active.item.id;
        mark.className = `user-highlight user-highlight--${active.item.color}`;
        mark.title = active.item.note || 'હાઇલાઇટમાં નોંધ ઉમેરો અથવા ફેરફાર કરો';
        mark.append(piece); fragment.append(mark);
      } else fragment.append(piece);
    }
    node.replaceWith(fragment);
  }
}

export function initHighlights({ getContext, toast }) {
  const toolbar = document.querySelector('#selection-tools');
  const listDialog = document.querySelector('#highlights-dialog');
  const editor = document.querySelector('#highlight-editor');
  let draft = null, editing = null, selectionTimer, pendingFocus = '';
  let drive;
  const currentItems = () => drive.items.filter((item) => item.key === getContext()?.key);
  function paint() { paintHighlights(document.querySelector('#reader-body'), currentItems()); }
  function updateList() {
    const items = [...drive.items].sort((a, b) => b.updatedAt - a.updatedAt);
    document.querySelector('#drive-status').textContent = `${drive.profile?.email ? `${drive.profile.email} · ` : ''}${drive.status}`;
    document.querySelector('#drive-connect').textContent = drive.connected ? 'હવે sync કરો' : 'Google સાથે જોડાઓ';
    document.querySelector('#drive-connect').disabled = drive.syncing || drive.connecting;
    document.querySelector('#drive-disconnect').hidden = !drive.profile;
    document.querySelector('#highlight-list').innerHTML = items.length ? items.map((item) => `
      <article class="saved-highlight saved-highlight--${item.color}">
        <a href="${esc(item.route)}" data-note-open="${esc(item.id)}"><span class="saved-highlight__book">${esc(item.bookTitle)} · ${esc(item.title)}</span><blockquote>${esc(item.quote)}</blockquote>${item.note ? `<p>${esc(item.note)}</p>` : ''}</a>
        <button type="button" data-note-edit="${esc(item.id)}">નોંધ / ફેરફાર</button>
      </article>`).join('') : '<p class="highlights-empty">વાંચતી વખતે લખાણ પસંદ કરો અને રંગ પસંદ કરીને હાઇલાઇટ કરો. તમારી નોંધો અહીં દેખાશે.</p>';
  }
  drive = new DriveHighlights({ onChange: () => { if (drive) { paint(); if (listDialog.open) updateList(); } } });
  window.addEventListener('online', () => { if (drive.connected) drive.sync().catch(() => {}); });

  function openEditor(item) {
    editing = item;
    document.querySelector('#highlight-error').textContent = '';
    document.querySelector('#highlight-quote').textContent = item.quote;
    document.querySelector('#highlight-note').value = item.note || '';
    editor.querySelector(`input[name="highlight-color"][value="${item.color || 'yellow'}"]`).checked = true;
    document.querySelector('#highlight-delete').hidden = !drive.items.some((x) => x.id === item.id);
    listDialog.close(); toolbar.hidden = true;
    editor.showModal();
  }
  async function save(item) {
    try {
      await drive.put(item);
      window.getSelection()?.removeAllRanges(); draft = null; toolbar.hidden = true;
      paint(); toast(drive.connected ? 'હાઇલાઇટ સેવ થયું · Drive sync ચાલુ છે' : 'હાઇલાઇટ આ ઉપકરણમાં સેવ થયું');
      return true;
    } catch (error) { if (editor.open) document.querySelector('#highlight-error').textContent = error.message; toast(error.message); return false; }
  }
  function captureSelection() {
    const body = document.querySelector('#reader-body'), context = getContext(), selection = window.getSelection();
    if (!body || !context || !selection || selection.isCollapsed || !selection.rangeCount || editor.open || listDialog.open) { toolbar.hidden = true; draft = null; return; }
    const range = selection.getRangeAt(0);
    if (!body.contains(range.startContainer) || !body.contains(range.endContainer)) { toolbar.hidden = true; draft = null; return; }
    const prefixRange = document.createRange(); prefixRange.selectNodeContents(body); prefixRange.setEnd(range.startContainer, range.startOffset);
    const start = prefixRange.toString().length;
    const quote = range.toString();
    if (!quote.trim() || quote.length > 15000) { toolbar.hidden = true; draft = null; return; }
    const text = body.textContent, end = start + quote.length;
    draft = { ...context, id: crypto.randomUUID(), start, end, quote, prefix: text.slice(Math.max(0, start - 60), start), suffix: text.slice(end, end + 60), note: '', color: 'yellow' };
    toolbar.hidden = false;
  }
  document.addEventListener('selectionchange', () => { clearTimeout(selectionTimer); selectionTimer = setTimeout(captureSelection, 100); });
  toolbar.addEventListener('pointerdown', (event) => event.preventDefault());
  toolbar.addEventListener('click', (event) => {
    const color = event.target.closest('[data-highlight-color]')?.dataset.highlightColor;
    if (!draft) return;
    if (color) save({ ...draft, color });
    if (event.target.closest('[data-highlight-note]')) openEditor({ ...draft });
  });
  document.addEventListener('click', async (event) => {
    if (event.target.closest('[data-action="show-highlights"]')) {
      document.querySelector('.reading-settings')?.removeAttribute('open');
      await drive.ready; updateList(); listDialog.showModal();
    }
    const editId = event.target.closest('[data-note-edit], [data-note-id]');
    if (editId && window.getSelection()?.isCollapsed) {
      const item = drive.items.find((x) => x.id === (editId.dataset.noteEdit || editId.dataset.noteId));
      if (item) openEditor(item);
    }
    const open = event.target.closest('[data-note-open]');
    if (open) {
      pendingFocus = open.dataset.noteOpen; listDialog.close();
      if (location.hash.split('?')[0] === open.getAttribute('href')) { event.preventDefault(); focusMark(); }
    }
    if (event.target.closest('[data-close-highlights]')) listDialog.close();
    if (event.target.closest('[data-close-editor]')) editor.close();
  });
  document.querySelector('#highlight-save').addEventListener('click', async () => {
    if (!editing) return;
    const item = { ...editing, note: document.querySelector('#highlight-note').value,
      color: editor.querySelector('input[name="highlight-color"]:checked').value };
    if (await save(item)) { editing = null; editor.close(); }
  });
  document.querySelector('#highlight-delete').addEventListener('click', async () => {
    if (!editing) return;
    try { await drive.remove(editing.id); editor.close(); editing = null; paint(); toast('હાઇલાઇટ દૂર થયું'); } catch (error) { toast(error.message); }
  });
  document.querySelector('#drive-connect').addEventListener('click', () => {
    const work = drive.connected ? drive.sync() : drive.connect();
    work.catch((error) => { document.querySelector('#drive-status').textContent = error.message; toast(error.message); });
  });
  document.querySelector('#drive-disconnect').addEventListener('click', () => drive.disconnect().catch((error) => toast(error.message)));
  document.querySelector('#highlight-export').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, highlights: drive.records }, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = 'satsang-highlights.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  function focusMark() {
    if (!pendingFocus) return;
    const mark = [...document.querySelectorAll('[data-note-id]')].find((el) => el.dataset.noteId === pendingFocus);
    if (mark) { mark.scrollIntoView({ block: 'center' }); mark.classList.add('is-flash'); }
    else toast('લખાણ બદલાયું હોવાથી હાઇલાઇટની જગ્યા મળી નથી. નોંધોની યાદીમાં મૂળ લખાણ ઉપલબ્ધ છે.');
    pendingFocus = '';
  }
  return { attach() { toolbar.hidden = true; draft = null; paint(); if (pendingFocus && document.querySelector('#reader-body')) focusMark(); } };
}
