import test from 'node:test';
import assert from 'node:assert/strict';
import { DriveHighlights } from '../js/drive.js';

const note = (id = 'note-one') => ({ id, key: 'book', route: '#/b/book/0', start: 0, end: 4, quote: 'text', color: 'yellow', bookTitle: 'Book', title: 'Chapter' });
function cacheStore() {
  const map = new Map();
  return { get: async (key) => structuredClone(map.get(key)), set: async (key, value) => { map.set(key, structuredClone(value)); return true; } };
}
function environment() {
  const local = new Map();
  globalThis.localStorage = { getItem: (key) => local.get(key) ?? null, setItem: (key, value) => local.set(key, value) };
  let user = 'A', counter = 0;
  const accounts = new Map(), calls = [];
  globalThis.google = { accounts: { oauth2: {
    hasGrantedAllScopes: () => true,
    initTokenClient: (options) => ({ requestAccessToken: () => queueMicrotask(() => options.callback({ access_token: user, expires_in: 3600 })) }),
  } } };
  const response = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  const request = async (url, options = {}) => {
    calls.push({ url, options });
    const account = options.headers.Authorization.replace('Bearer ', '');
    if (url.includes('/userinfo')) return response({ sub: account, email: `${account}@example.test` });
    if (!accounts.has(account)) accounts.set(account, new Map());
    const files = accounts.get(account), parsed = new URL(url);
    if (options.method === 'POST') {
      const boundary = options.headers['Content-Type'].split('boundary=')[1];
      const parts = options.body.split(`--${boundary}`).filter((part) => part.includes('Content-Type:'));
      const metadata = JSON.parse(parts[0].split('\r\n\r\n')[1].trim());
      const record = JSON.parse(parts[1].split('\r\n\r\n')[1].trim());
      assert.deepEqual(metadata.parents, ['appDataFolder']);
      const id = `file-${++counter}`; files.set(id, { metadata, record }); return response({ id });
    }
    const id = parsed.pathname.split('/').at(-1);
    if (options.method === 'PATCH') { files.get(id).record = JSON.parse(options.body); return response({ id }); }
    if (parsed.searchParams.get('alt') === 'media') return response(files.get(id).record);
    assert.equal(parsed.searchParams.get('spaces'), 'appDataFolder');
    return response({ files: [...files].map(([id, value]) => ({ id, appProperties: value.metadata.appProperties })) });
  };
  return { request, calls, accounts, select: (account) => { user = account; } };
}
async function idle(drive) { while (drive.syncing) await new Promise((resolve) => setTimeout(resolve, 1)); }

test('without configuration annotations persist locally and no Google request is sent', async () => {
  environment(); const cache = cacheStore(); let requests = 0;
  const drive = new DriveHighlights({ clientId: '', cache, request: () => { requests++; } });
  await drive.put(note());
  await assert.rejects(drive.connect(), /સેટઅપ/);
  const reload = new DriveHighlights({ clientId: '', cache }); await reload.ready;
  assert.equal(reload.items[0].quote, 'text'); assert.equal(requests, 0);
});
test('Google app-data sync migrates guest notes and keeps accounts isolated', async () => {
  const env = environment(), cache = cacheStore();
  const drive = new DriveHighlights({ clientId: 'test', cache, request: env.request });
  await drive.put(note()); await drive.connect();
  assert.equal(env.accounts.get('A').size, 1);
  assert.equal((await cache.get('annotations.v1.guest')).length, 0);
  env.select('B'); await drive.connect(); assert.equal(drive.items.length, 0);
  assert.equal(env.accounts.get('B').size, 0);
  await drive.put(note('b-note')); await idle(drive);
  assert.equal(env.accounts.get('B').size, 1);
  env.select('A'); await drive.connect(); assert.deepEqual(drive.items.map((x) => x.id), ['note-one']);
  await drive.disconnect(); assert.equal(drive.items.length, 0);
});
test('another device downloads notes; tombstones prevent offline copies resurrecting deleted notes', async () => {
  const env = environment();
  const first = new DriveHighlights({ clientId: 'test', cache: cacheStore(), request: env.request });
  await first.put(note()); await first.connect();
  const second = new DriveHighlights({ clientId: 'test', cache: cacheStore(), request: env.request });
  await second.connect(); assert.equal(second.items.length, 1);
  await first.remove('note-one'); await idle(first);
  await second.sync(); assert.equal(second.items.length, 0);
  assert.equal(second.records[0].deleted, true);
});
test('after browser data is cleared, reconnecting restores notes previously synced to the same Google account', async () => {
  const env = environment();
  const original = new DriveHighlights({ clientId: 'test', cache: cacheStore(), request: env.request });
  await original.put(note()); await original.connect();
  localStorage.setItem('sp.google.profile', '');
  const fresh = new DriveHighlights({ clientId: 'test', cache: cacheStore(), request: env.request });
  await fresh.ready; assert.equal(fresh.items.length, 0);
  await fresh.connect(); assert.equal(fresh.items[0].id, 'note-one');
});
test('failed uploads retain the local record and report failure instead of successful sync', async () => {
  const env = environment(); let fail = false;
  const drive = new DriveHighlights({ clientId: 'test', cache: cacheStore(), request: (url, options) => fail && options?.method === 'POST' ? Promise.resolve(new Response('', { status: 503 })) : env.request(url, options) });
  await drive.put(note()); fail = true;
  await assert.rejects(drive.connect(), /503/);
  assert.equal(drive.items.length, 1); assert.match(drive.status, /sync ન થયું/);
  fail = false; await drive.sync(); assert.equal(env.accounts.get('A').size, 1);
});
test('revoked/expired Google token offers reconnection without discarding notes', async () => {
  const env = environment(); let expired = false;
  const drive = new DriveHighlights({ clientId: 'test', cache: cacheStore(), request: (url, options) => expired ? Promise.resolve(new Response('', { status: 401 })) : env.request(url, options) });
  await drive.put(note()); await drive.connect(); expired = true;
  await assert.rejects(drive.sync(), /ફરી જોડાઓ/);
  assert.equal(drive.connected, false); assert.equal(drive.items.length, 1);
});
test('a synchronous OAuth popup failure does not leave the connect button locked', async () => {
  environment();
  google.accounts.oauth2.initTokenClient = () => { throw new Error('invalid client'); };
  const drive = new DriveHighlights({ clientId: 'test', cache: cacheStore() });
  await assert.rejects(drive.connect(), /invalid client/);
  assert.equal(drive.connecting, false);
});
test('logout while guest cache is loading cannot migrate the previous account to a new account', async () => {
  const env = environment(), cache = cacheStore();
  const drive = new DriveHighlights({ clientId: 'test', cache, request: env.request });
  await drive.put(note()); await drive.connect();
  let finishRead;
  const originalGet = cache.get;
  cache.get = (key) => key === 'annotations.v1.guest' ? new Promise((resolve) => { finishRead = resolve; }) : originalGet(key);
  const loggingOut = drive.disconnect();
  assert.equal(drive.items.length, 0);
  env.select('B'); await drive.connect(); finishRead([]); await loggingOut;
  assert.equal(drive.items.length, 0); assert.equal(env.accounts.get('B').size, 0);
});
