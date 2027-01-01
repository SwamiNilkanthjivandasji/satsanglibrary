export const HIGHLIGHT_COLORS = ['yellow', 'green', 'pink'];

export function validAnnotation(value) {
  if (!value || typeof value !== 'object' || !/^[\w-]{1,100}$/.test(value.id || '') ||
    !Number.isSafeInteger(value.updatedAt) || value.updatedAt < 0) return null;
  if (value.deleted) return { id: value.id, updatedAt: value.updatedAt, deleted: true };
  if (typeof value.key !== 'string' || value.key.length > 2000 || typeof value.route !== 'string' ||
    !/^#\/b\/[^?#]+$/.test(value.route) || typeof value.quote !== 'string' || !value.quote.trim() || value.quote.length > 15000 ||
    !Number.isInteger(value.start) || !Number.isInteger(value.end) || value.start < 0 || value.end <= value.start) return null;
  return { id: value.id, updatedAt: value.updatedAt, key: value.key, route: value.route,
    bookTitle: String(value.bookTitle || '').slice(0, 500), title: String(value.title || '').slice(0, 1500),
    start: value.start, end: value.end, quote: value.quote,
    prefix: String(value.prefix || '').slice(-60), suffix: String(value.suffix || '').slice(0, 60),
    color: HIGHLIGHT_COLORS.includes(value.color) ? value.color : 'yellow', note: String(value.note || '').slice(0, 2000) };
}

// Deletions remain as tombstones so a second device cannot resurrect them.
export function mergeAnnotations(...groups) {
  const merged = new Map();
  for (const group of groups) for (const input of Array.isArray(group) ? group : []) {
    const item = validAnnotation(input);
    if (!item) continue;
    const old = merged.get(item.id);
    if (!old || item.updatedAt > old.updatedAt || (item.updatedAt === old.updatedAt && item.deleted)) merged.set(item.id, item);
  }
  return [...merged.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function locateAnnotation(text, item) {
  const contextMatches = (p) => (!item.prefix || text.slice(Math.max(0, p - item.prefix.length), p) === item.prefix) &&
    (!item.suffix || text.slice(p + item.quote.length, p + item.quote.length + item.suffix.length) === item.suffix);
  if (text.slice(item.start, item.end) === item.quote && contextMatches(item.start)) return { start: item.start, end: item.end };
  const candidates = [];
  let from = 0, pos;
  while ((pos = text.indexOf(item.quote, from)) !== -1) {
    candidates.push(pos);
    from = pos + Math.max(1, item.quote.length);
  }
  if (candidates.length === 1) return { start: candidates[0], end: candidates[0] + item.quote.length };
  const exact = candidates.filter(contextMatches);
  return exact.length === 1 ? { start: exact[0], end: exact[0] + item.quote.length } : null;
}
