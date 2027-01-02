import { initReaderSwipe } from './swipe.js';

export function initIndexPages() {
  let current = null, resizeFrame = 0;
  const positions = new Map();
  const numbers = new Intl.NumberFormat('gu', { useGrouping: false });
  const swipe = initReaderSwipe({
    rootSelector: '.book-index', paperSelector: '.book-index__page', allowLinks: true,
    navigate: (to) => { if (current) show(Number(to)); },
    getPreview: (to) => {
      if (!current) return '';
      const clone = current.paper.cloneNode(true), target = Number(to);
      const list = clone.querySelector('.book-index__contents');
      list.replaceChildren(...(current.pages[target] || []).map((row) => row.cloneNode(true)));
      updateControls(clone, target);
      return clone.outerHTML;
    },
  });
  function updateControls(paper, page) {
    const count = current.pages.length;
    paper.querySelector('.book-index__position').textContent = `${numbers.format(page + 1)} / ${numbers.format(count)}`;
    paper.querySelector('[data-index-page="prev"]').disabled = page === 0;
    paper.querySelector('[data-index-page="next"]').disabled = page >= count - 1;
  }
  function show(page) {
    const item = current;
    if (!item || !item.root.isConnected) return;
    item.page = Math.max(0, Math.min(page, item.pages.length - 1));
    item.list.replaceChildren(...item.pages[item.page]);
    item.window.scrollTop = 0;
    positions.set(item.key, item.pages[item.page][0]?.getAttribute('href'));
    if (item.page > 0) item.root.dataset.prev = String(item.page - 1); else delete item.root.dataset.prev;
    if (item.page < item.pages.length - 1) item.root.dataset.next = String(item.page + 1); else delete item.root.dataset.next;
    updateControls(item.paper, item.page);
    swipe.rendered();
  }
  function layout() {
    const item = current;
    if (!item?.root.isConnected) return;
    swipe.rendered();
    const anchor = positions.get(item.key);
    const viewport = window.visualViewport?.height || innerHeight;
    const top = item.paper.getBoundingClientRect().top;
    item.paper.style.height = `${Math.max(180, viewport - Math.max(0, top) - 22)}px`;
    item.list.replaceChildren(...item.rows);
    const available = Math.max(1, item.window.clientHeight - 2);
    const pages = []; let page = [], height = 0;
    for (const row of item.rows) {
      const rowHeight = Math.ceil(row.getBoundingClientRect().height);
      if (page.length && height + rowHeight > available) { pages.push(page); page = []; height = 0; }
      page.push(row); height += rowHeight;
    }
    if (page.length) pages.push(page);
    item.pages = pages.length ? pages : [[]];
    const savedPage = item.pages.findIndex((rows) => rows.some((row) => row.getAttribute('href') === anchor));
    show(savedPage < 0 ? 0 : savedPage);
  }
  function scheduleLayout() { cancelAnimationFrame(resizeFrame); resizeFrame = requestAnimationFrame(layout); }
  window.addEventListener('resize', scheduleLayout);
  window.visualViewport?.addEventListener('resize', scheduleLayout);
  document.fonts?.addEventListener('loadingdone', scheduleLayout);
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-index-page]');
    if (button && current?.root.contains(button)) swipe.turnTo(current.root, button.dataset.indexPage);
  });
  document.addEventListener('keydown', (event) => {
    if (!current?.root.isConnected || document.querySelector('dialog[open]') || event.altKey || event.ctrlKey || event.metaKey ||
      event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault(); swipe.turnTo(current.root, event.key === 'ArrowLeft' ? 'next' : 'prev');
  });
  return { attach() {
    cancelAnimationFrame(resizeFrame); swipe.rendered(); current = null;
    const root = document.querySelector('#view .book-index');
    document.body.classList.toggle('index-open', !!root);
    if (!root) return;
    const list = root.querySelector('.book-index__contents');
    const rows = [...list.children];
    if (!rows.some((row) => row.matches('a.list-item'))) return;
    current = { root, list, rows, pages: [], page: 0,
      paper: root.querySelector('.book-index__page'), window: root.querySelector('.book-index__window'),
      key: `${location.hash.split('?')[0]}|${document.querySelector('#search-input')?.value || ''}` };
    root.classList.add('book-index--paged');
    root.querySelector('.book-index__pagination').hidden = false;
    layout();
  } };
}
