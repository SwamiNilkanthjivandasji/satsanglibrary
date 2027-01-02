import { esc } from './util.js';
import { DriveHighlights } from './drive.js';
import { locateAnnotation } from './annotation-data.js';
import { requestPersistence } from './store.js';

const noteIcon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const noteDate = new Intl.DateTimeFormat('gu', { day: 'numeric', month: 'short' });

export function renderHighlightList(items, { query = '', filter = 'all' } = {}) {
  const q = query.trim().toLocaleLowerCase('gu');
  const shown = items.filter((item) => (filter !== 'notes' || item.note?.trim()) &&
    (!q || [item.bookTitle, item.title, item.quote, item.note].some((text) => String(text || '').toLocaleLowerCase('gu').includes(q))))
    .sort((a, b) => b.updatedAt - a.updatedAt);
  if (!shown.length) return `<div class="highlights-empty">${noteIcon(filter === 'notes' ? 'note' : 'highlight')}<p>${q ? 'કોઈ પરિણામ નથી' : filter === 'notes' ? 'હજુ નોંધો નથી' : 'હજુ હાઇલાઇટ્સ નથી'}</p></div>`;
  return shown.map((item) => {
    const date = new Date(item.updatedAt), validDate = Number.isFinite(date.getTime());
    return `
    <article class="highlight-card highlight-card--${['yellow', 'green', 'pink'].includes(item.color) ? item.color : 'yellow'}">
      <header class="highlight-card__head">${noteIcon('book-open')}<h3>${esc(item.bookTitle)}</h3><button type="button" data-note-edit="${esc(item.id)}" aria-label="નોંધમાં ફેરફાર" title="નોંધમાં ફેરફાર">${noteIcon('edit')}</button></header>
      <a class="highlight-card__link" href="${esc(item.route)}" data-note-open="${esc(item.id)}"><blockquote>${esc(item.quote)}</blockquote><span class="highlight-card__chapter">${esc(item.title)}${noteIcon('chevron-right')}</span></a>
      ${item.note?.trim() ? `<div class="highlight-card__note">${noteIcon('note')}<p>${esc(item.note)}</p></div>` : ''}
      <footer class="highlight-card__foot"><span class="highlight-card__color" aria-label="${item.color === 'green' ? 'લીલો' : item.color === 'pink' ? 'ગુલાબી' : 'પીળો'}"></span>${validDate ? `<time datetime="${date.toISOString()}">${esc(noteDate.format(date))}</time>` : ''}</footer>
    </article>`;
  }).join('');
}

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
  let draft = null, editing = null, selectionTimer, pendingFocus = '', filter = 'all', returnToList = false;
  let drive;
  const currentItems = () => drive.items.filter((item) => item.key === getContext()?.key);
  function paint() { paintHighlights(document.querySelector('#reader-body'), currentItems()); }
  function updateList() {
    const items = drive.items;
    const busy = drive.syncing || drive.connecting;
    const cloudSaved = drive.connected && drive.status === 'Google Driveમાં સેવ છે';
    document.querySelector('#drive-status').textContent = busy ? 'સેવ થાય છે…' : cloudSaved ? 'Driveમાં સેવ' : drive.profile ? 'સિંક બાકી' : 'ઉપકરણમાં સેવ';
    document.querySelector('.notes-sync').dataset.state = drive.error ? 'error' : busy ? 'busy' : cloudSaved ? 'cloud' : 'local';
    document.querySelector('#drive-connect span').textContent = drive.connected ? 'સિંક કરો' : 'Google જોડો';
    document.querySelector('#drive-connect').setAttribute('aria-label', drive.connected ? 'હવે sync કરો' : 'Google સાથે જોડાઓ');
    document.querySelector('#drive-connect').disabled = drive.syncing || drive.connecting;
    document.querySelector('#drive-disconnect').hidden = !drive.profile;
    document.querySelector('#drive-email').textContent = drive.profile?.email || '';
    document.querySelector('#drive-email').hidden = !drive.profile?.email;
    document.querySelector('#drive-error').textContent = drive.error || '';
    document.querySelector('#drive-error').hidden = !drive.error;
    document.querySelector('#highlights-count').textContent = items.length;
    document.querySelector('#notes-all-count').textContent = items.length;
    document.querySelector('#notes-written-count').textContent = items.filter((item) => item.note?.trim()).length;
    document.querySelectorAll('[data-note-filter]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.noteFilter === filter)));
    document.querySelector('#highlight-list').innerHTML = renderHighlightList(items, { query: document.querySelector('#highlight-search').value, filter });
  }
  drive = new DriveHighlights({ onChange: () => { if (drive) { paint(); if (listDialog.open) updateList(); } } });
  window.addEventListener('online', () => { if (drive.connected) drive.sync().catch(() => {}); });

  function openEditor(item) {
    returnToList = listDialog.open;
    editing = item;
    document.querySelector('#highlight-error').textContent = '';
    document.querySelector('#highlight-quote').textContent = item.quote;
    document.querySelector('#highlight-quote').dataset.color = item.color || 'yellow';
    document.querySelector('#highlight-editor-context').textContent = `${item.bookTitle} · ${item.title}`;
    document.querySelector('#highlight-note').value = item.note || '';
    editor.querySelector(`input[name="highlight-color"][value="${item.color || 'yellow'}"]`).checked = true;
    document.querySelector('#highlight-delete').hidden = !drive.items.some((x) => x.id === item.id);
    listDialog.close(); toolbar.hidden = true;
    editor.showModal();
  }
  async function save(item) {
    try {
      await drive.put(item);
      requestPersistence();
      window.getSelection()?.removeAllRanges(); draft = null; toolbar.hidden = true;
      paint();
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
    try { await drive.remove(editing.id); editor.close(); editing = null; paint(); } catch (error) { document.querySelector('#highlight-error').textContent = error.message; }
  });
  document.querySelector('#drive-connect').addEventListener('click', () => {
    const work = drive.connected ? drive.sync() : drive.connect();
    work.catch((error) => { document.querySelector('#drive-error').textContent = error.message; document.querySelector('#drive-error').hidden = false; });
  });
  document.querySelector('#drive-disconnect').addEventListener('click', () => drive.disconnect().then(() => { document.querySelector('.notes-account').open = false; }).catch((error) => toast(error.message)));
  document.querySelector('#highlight-search').addEventListener('input', updateList);
  document.querySelectorAll('[data-note-filter]').forEach((button) => button.addEventListener('click', () => { filter = button.dataset.noteFilter; updateList(); }));
  editor.addEventListener('change', (event) => { if (event.target.name === 'highlight-color') document.querySelector('#highlight-quote').dataset.color = event.target.value; });
  editor.addEventListener('close', () => {
    editing = null;
    if (returnToList) { returnToList = false; updateList(); listDialog.showModal(); }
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
