import { CONFIG } from './config.js';
import * as localCache from './store.js';
import { prefs } from './util.js';
import { mergeAnnotations, validAnnotation } from './annotation-data.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const KIND = 'satsang-highlight-v1';
const cacheKey = (owner) => `annotations.v1.${owner}`;

export class DriveHighlights {
  constructor({ onChange = () => {}, cache = localCache, request = (...args) => fetch(...args), clientId = CONFIG.googleClientId } = {}) {
    this.onChange = onChange; this.cache = cache; this.request = request; this.clientId = clientId;
    try { this.profile = JSON.parse(prefs.get('sp.google.profile', 'null')); } catch { this.profile = null; }
    if (!this.profile?.sub || !/^[\w-]+$/.test(this.profile.sub)) this.profile = null;
    this.owner = this.profile ? `google.${this.profile.sub}` : 'guest';
    this.records = []; this.token = ''; this.expires = 0; this.epoch = 0; this.syncing = false; this.again = false; this.error = '';
    // Keep an unexpired grant across reloads in this tab, never in localStorage.
    try {
      const session = JSON.parse(sessionStorage.getItem('sp.google.session') || 'null');
      if (this.profile && session?.sub === this.profile.sub && typeof session.token === 'string' && Number.isFinite(session.expires) && session.expires > Date.now()) {
        this.token = session.token; this.expires = session.expires;
      }
    } catch {}
    this.status = this.clientId ? (this.profile ? 'ફરી જોડાઓ' : 'આ ઉપકરણમાં સેવ થાય છે') : 'Google સેટઅપ બાકી છે · આ ઉપકરણમાં સેવ થાય છે';
    const initialOwner = this.owner;
    this.ready = this.cache.get(cacheKey(initialOwner)).then((items) => {
      if (this.owner === initialOwner && this.epoch === 0) this.records = mergeAnnotations(items);
      this.changed();
    });
    this.prepareIdentity();
    this.ready.then(() => { if (this.connected) this.sync().catch(() => {}); });
  }
  prepareIdentity() {
    if (!this.clientId || typeof document === 'undefined' || globalThis.google?.accounts?.oauth2 || this.identityLoading) return;
    this.identityLoading = true;
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client'; script.async = true;
    script.onload = () => { this.identityLoading = false; this.changed(); };
    script.onerror = () => { this.identityLoading = false; script.remove(); this.status = 'Google લોડ થયું નથી · ઇન્ટરનેટ તપાસીને ફરી જોડાઓ'; this.changed(); };
    document.head.append(script);
  }
  changed() { this.onChange(); }
  get connected() { return !!this.token && Date.now() < this.expires; }
  get items() { return this.records.filter((x) => !x.deleted); }
  async persist() {
    if (!await this.cache.set(cacheKey(this.owner), this.records)) throw new Error('આ ઉપકરણમાં સેવ થઈ શક્યું નહીં. સ્ટોરેજ તપાસો.');
    this.changed();
  }
  async put(record) {
    await this.ready;
    const safe = validAnnotation({ ...record, updatedAt: Math.max(Date.now(), (this.records.find((x) => x.id === record.id)?.updatedAt || 0) + 1) });
    if (!safe) throw new Error('હાઇલાઇટ સેવ થઈ શક્યું નહીં.');
    this.records = mergeAnnotations(this.records, [safe]);
    await this.persist();
    if (this.connected) this.sync().catch(() => {});
    else { this.status = this.clientId ? 'ઉપકરણમાં સેવ છે · Google સાથે જોડાઈને sync કરો' : 'Google સેટઅપ બાકી છે · ઉપકરણમાં સેવ છે'; this.changed(); }
    return safe;
  }
  remove(id) { return this.put({ id, deleted: true }); }
  connect() {
    if (!this.clientId) return Promise.reject(new Error('Google Drive માટે એપનું Google સેટઅપ હજી બાકી છે. તમારા હાઇલાઇટ્સ આ ઉપકરણમાં સેવ રહેશે.'));
    if (!globalThis.google?.accounts?.oauth2) {
      this.prepareIdentity();
      return Promise.reject(new Error('Google લોડ થઈ રહ્યું છે. થોડી ક્ષણ પછી ફરી જોડાઓ.'));
    }
    if (this.connecting) return Promise.reject(new Error('Google સાથે જોડાઈ રહ્યું છે. થોડી રાહ જુઓ.'));
    this.connecting = true; this.error = ''; this.status = 'Google સાથે જોડાઈ રહ્યું છે…'; this.changed();
    const version = ++this.epoch;
    return new Promise((resolve, reject) => {
      const client = google.accounts.oauth2.initTokenClient({ client_id: this.clientId, scope: `openid email ${SCOPE}`,
        include_granted_scopes: false,
        callback: async (response) => {
          try {
            if (version !== this.epoch) throw new Error('એકાઉન્ટ બદલાઈ ગયું છે. ફરી જોડાઓ.');
            if (response.error || !response.access_token || !google.accounts.oauth2.hasGrantedAllScopes(response, SCOPE)) throw new Error('Google Driveની પરવાનગી મળી નથી.');
            await this.ready;
            const token = response.access_token;
            const user = await this.request('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${token}` } });
            if (!user.ok) throw new Error('Google એકાઉન્ટ વાંચી શકાયું નહીં.');
            const profile = await user.json();
            if (!/^[\w-]+$/.test(profile.sub || '')) throw new Error('Google એકાઉન્ટ મળ્યું નહીં.');
            const nextOwner = `google.${profile.sub}`;
            const saved = await this.cache.get(cacheKey(nextOwner));
            if (version !== this.epoch) throw new Error('એકાઉન્ટ બદલાઈ ગયું છે.');
            const guest = this.owner === 'guest' ? this.records : [];
            const previousOwner = this.owner;
            const nextRecords = mergeAnnotations(saved, nextOwner === this.owner ? this.records : [], guest);
            if (!await this.cache.set(cacheKey(nextOwner), nextRecords)) throw new Error('હાઇલાઇટ્સ આ ઉપકરણમાં સેવ થઈ શક્યાં નહીં.');
            if (version !== this.epoch) throw new Error('એકાઉન્ટ બદલાઈ ગયું છે.');
            this.profile = { sub: profile.sub, email: String(profile.email || '') };
            this.owner = nextOwner; this.records = nextRecords;
            this.token = token; this.expires = Date.now() + Math.max(0, Number(response.expires_in) - 60) * 1000;
            prefs.set('sp.google.profile', JSON.stringify(this.profile));
            try { sessionStorage.setItem('sp.google.session', JSON.stringify({ sub: profile.sub, token: this.token, expires: this.expires })); } catch {}
            if (previousOwner === 'guest') await this.cache.set(cacheKey('guest'), []);
            this.changed();
            await this.sync(); resolve();
          } catch (error) { if (version === this.epoch) this.status = error.message; reject(error); }
        },
        error_callback: () => {
          reject(new Error('Google લોગિન બંધ થયું અથવા popup ખૂલ્યું નહીં. ફરી પ્રયત્ન કરો.'));
        },
      });
      client.requestAccessToken(this.profile ? { prompt: '', hint: this.profile.email || this.profile.sub } : { prompt: 'select_account' });
    }).catch((error) => {
      if (version === this.epoch) { this.status = error.message; this.error = error.message; }
      throw error;
    }).finally(() => {
      if (version === this.epoch) { this.connecting = false; this.changed(); }
    });
  }
  async disconnect() {
    ++this.epoch; this.token = ''; this.expires = 0; this.profile = null;
    try { sessionStorage.removeItem('sp.google.session'); } catch {}
    this.connecting = false; this.error = '';
    const version = this.epoch;
    this.owner = 'guest'; this.records = []; prefs.set('sp.google.profile', '');
    const guest = await this.cache.get(cacheKey('guest'));
    if (version !== this.epoch) return;
    this.records = mergeAnnotations(guest);
    this.status = 'આ ઉપકરણમાં સેવ થાય છે'; this.changed();
  }
  async sync() {
    if (this.syncing) { this.again = true; return; }
    if (!this.connected) { this.status = 'sync કરવા Google સાથે ફરી જોડાઓ'; this.changed(); return; }
    this.syncing = true; this.error = ''; this.status = 'Google Driveમાં sync થાય છે…'; this.changed();
    const epoch = this.epoch, token = this.token;
    const call = async (url, options = {}) => {
      if (epoch !== this.epoch) throw new Error('એકાઉન્ટ બદલાઈ ગયું છે.');
      const response = await this.request(url, { ...options, headers: { ...options.headers, Authorization: `Bearer ${token}` } });
      if (response.status === 401) {
        if (epoch === this.epoch) { this.token = ''; this.expires = 0; }
        if (epoch === this.epoch) { try { sessionStorage.removeItem('sp.google.session'); } catch {} }
        throw new Error('Google સત્ર પૂરું થયું · ફરી જોડાઓ');
      }
      if (!response.ok) throw new Error(`Google Drive sync ન થયું (${response.status}) · સ્થાનિક હાઇલાઇટ્સ સુરક્ષિત છે`);
      return response;
    };
    try {
      const files = [];
      let pageToken = '';
      do {
        const params = new URLSearchParams({ spaces: 'appDataFolder', q: `trashed = false and appProperties has { key='kind' and value='${KIND}' }`,
          fields: 'nextPageToken,files(id,appProperties)', pageSize: '1000', ...(pageToken ? { pageToken } : {}) });
        const data = await (await call(`${API}?${params}`)).json();
        files.push(...(data.files || [])); pageToken = data.nextPageToken || '';
      } while (pageToken);
      const remote = [], byId = new Map();
      for (let i = 0; i < files.length; i += 5) {
        await Promise.all(files.slice(i, i + 5).map(async (file) => {
          const data = await (await call(`${API}/${encodeURIComponent(file.id)}?alt=media`)).json();
          const item = validAnnotation(data);
          if (!item || item.id !== file.appProperties?.annotationId) throw new Error('Driveની એક હાઇલાઇટ વાંચી શકાઈ નહીં. સ્થાનિક નોંધો સુરક્ષિત છે; ફરી sync કરો.');
          remote.push(item);
          const current = byId.get(item.id);
          if (!current || current.item.updatedAt < item.updatedAt) byId.set(item.id, { fileId: file.id, item });
        }));
      }
      if (epoch !== this.epoch) return;
      this.records = mergeAnnotations(this.records, remote);
      await this.persist();
      // One file per annotation avoids overwriting unrelated changes from another device.
      for (const item of [...this.records]) {
        const existing = byId.get(item.id);
        if (existing && existing.item.updatedAt >= item.updatedAt) continue;
        if (existing) {
          await call(`${UPLOAD}/${encodeURIComponent(existing.fileId)}?uploadType=media`, { method: 'PATCH',
            headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(item) });
        } else {
          const boundary = `satsang_${crypto.randomUUID().replaceAll('-', '')}`;
          const metadata = { name: `highlight-${item.id}.json`, parents: ['appDataFolder'], mimeType: 'application/json', appProperties: { kind: KIND, annotationId: item.id } };
          const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(item)}\r\n--${boundary}--`;
          await call(`${UPLOAD}?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body });
        }
      }
      if (epoch === this.epoch) { this.status = 'Google Driveમાં સેવ છે'; this.changed(); }
    } catch (error) {
      if (epoch === this.epoch) { this.status = error.message; this.error = error.message; this.changed(); }
      throw error;
    } finally {
      this.syncing = false;
      if (this.again) { this.again = false; if (this.connected) this.sync().catch(() => {}); }
    }
  }
}
