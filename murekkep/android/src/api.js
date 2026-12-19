// Android sürümü için veri köprüsü: Windows sürümündeki window.murekkepApi ile aynı işleri
// telefonun/tabletin kendi uygulama klasöründe yapar. İnternete hiçbir şey gönderilmez.
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { App } from '@capacitor/app';
import { Share } from '@capacitor/share';

document.documentElement.classList.add('mobil');

const NATIVE = Capacitor.isNativePlatform();
const DATA = Directory.Data;
const NOTES = 'veri/notlar';
const ASSETS = 'veri/ekler';
const META = 'veri/ayarlar.json';
const EXPORT_DIR = 'MurekkepNot';

const ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const ASSET_RE = /^[a-zA-Z0-9_-]{1,64}\.(png|jpg|jpeg|gif|webp|bmp|pdf|webm|ogg|m4a|mp3|wav)$/;
const MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp',
  pdf: 'application/pdf', webm: 'audio/webm', ogg: 'audio/ogg', m4a: 'audio/mp4', mp3: 'audio/mpeg', wav: 'audio/wav',
};
const BACKUP_KIND = 'murekkep-not-yedek';

// ---------- yardımcılar ----------
function toBytes(data) {
  if (typeof data === 'string') return new TextEncoder().encode(data);
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  throw new Error('Desteklenmeyen veri');
}

function bytesToB64(bytes) {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(s);
}

function b64ToBytes(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function newId() {
  const b = crypto.getRandomValues(new Uint8Array(9));
  return bytesToB64(b).replace(/[^a-zA-Z0-9]/g, 'x');
}

function extOf(name) {
  const m = /\.([a-z0-9]+)$/i.exec(name || '');
  return m ? m[1].toLowerCase() : '';
}

async function exists(path, directory = DATA) {
  try {
    await Filesystem.stat({ path, directory });
    return true;
  } catch (_) {
    return false;
  }
}

async function ensureDirs() {
  for (const p of [NOTES, ASSETS]) {
    if (!(await exists(p))) {
      try {
        await Filesystem.mkdir({ path: p, directory: DATA, recursive: true });
      } catch (e) {
        if (!(await exists(p))) throw e;
      }
    }
  }
}

async function readText(path) {
  const r = await Filesystem.readFile({ path, directory: DATA, encoding: Encoding.UTF8 });
  return typeof r.data === 'string' ? r.data : await r.data.text();
}

async function readJson(path, fallback) {
  if (!(await exists(path))) return fallback;
  return JSON.parse(await readText(path));
}

// Önce geçici dosyaya yazıp sonra adını değiştirir: yarıda kalan yazma eski kaydı bozmaz.
async function writeAtomic(path, data, binary = false) {
  const tmp = path + '.tmp';
  const opts = binary ? { data: bytesToB64(toBytes(data)) } : { data, encoding: Encoding.UTF8 };
  await Filesystem.writeFile({ path: tmp, directory: DATA, recursive: true, ...opts });
  if (await exists(path)) await Filesystem.deleteFile({ path, directory: DATA });
  await Filesystem.rename({ from: tmp, to: path, directory: DATA, toDirectory: DATA });
}

async function listNames(path) {
  const r = await Filesystem.readdir({ path, directory: DATA });
  return r.files.map((f) => (typeof f === 'string' ? f : f.name));
}

function assetsOfNote(note) {
  const out = new Set();
  for (const p of note.pages || []) {
    if (p.bg && p.bg.asset) out.add(p.bg.asset);
    for (const im of p.images || []) if (im.asset) out.add(im.asset);
  }
  for (const a of note.audio || []) if (a.asset) out.add(a.asset);
  return [...out];
}

// ---------- ek dosyalarının adresi ----------
// Telefonda: dosyanın kendisi WebView'e yerel adresle verilir. Tarayıcı denemesinde: bellekteki blob adresi.
let assetBase = null;
const blobUrls = new Map();

async function prepareAssetUrls() {
  if (NATIVE) {
    const { uri } = await Filesystem.getUri({ path: ASSETS, directory: DATA });
    assetBase = Capacitor.convertFileSrc(uri).replace(/\/?$/, '/');
    return;
  }
  for (const name of await listNames(ASSETS)) {
    if (!ASSET_RE.test(name) || blobUrls.has(name)) continue;
    const r = await Filesystem.readFile({ path: ASSETS + '/' + name, directory: DATA });
    rememberBlob(name, b64ToBytes(r.data));
  }
}

function rememberBlob(name, bytes) {
  if (NATIVE) return;
  if (blobUrls.has(name)) URL.revokeObjectURL(blobUrls.get(name));
  blobUrls.set(name, URL.createObjectURL(new Blob([bytes], { type: MIME[extOf(name)] || 'application/octet-stream' })));
}

function assetUrl(name) {
  if (!ASSET_RE.test(name || '')) return '';
  if (NATIVE) return assetBase + encodeURIComponent(name);
  return blobUrls.get(name) || '';
}

// ---------- dosya seçme (Android dosya seçicisi) ----------
let pickerOpen = null;
function pickFile(accept) {
  if (pickerOpen) pickerOpen(null);
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    if (accept) input.accept = accept;
    input.style.display = 'none';
    let done = false;
    const finish = (f) => {
      if (done) return;
      done = true;
      pickerOpen = null;
      window.removeEventListener('focus', onFocus);
      input.remove();
      resolve(f);
    };
    pickerOpen = finish;
    // Seçici kapatılıp hiçbir dosya seçilmediyse.
    const onFocus = () => setTimeout(() => !input.files.length && finish(null), 1500);
    input.addEventListener('change', () => finish(input.files[0] || null));
    input.addEventListener('cancel', () => finish(null));
    window.addEventListener('focus', onFocus);
    document.body.appendChild(input);
    input.click();
  });
}

const ACCEPT = {
  image: 'image/*',
  pdf: 'application/pdf,.pdf',
  backup: '',
};

async function openFile(kind) {
  const f = await pickFile(ACCEPT[kind] ?? '');
  if (!f) return null;
  if (f.size > 300 * 1024 * 1024) throw new Error('Dosya çok büyük (300 MB üstü).');
  let ext = extOf(f.name);
  if (!ext && f.type) ext = Object.keys(MIME).find((k) => MIME[k] === f.type) || '';
  return { name: f.name, ext, data: await f.arrayBuffer() };
}

// ---------- dışa aktarma: Belgeler/MurekkepNot klasörüne, var olan dosyanın üzerine yazmadan ----------
async function uniqueName(dir, directory, name) {
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  let candidate = name;
  for (let i = 2; await exists(dir + '/' + candidate, directory); i++) candidate = `${stem} (${i})${ext}`;
  return candidate;
}

async function writeExport(name, bytes) {
  const safe = String(name || 'not').replace(/[\\/:*?"<>|\n\r]/g, '_').slice(0, 120) || 'not';
  const b64 = bytesToB64(bytes);
  try {
    const finalName = await uniqueName(EXPORT_DIR, Directory.Documents, safe);
    await Filesystem.writeFile({ path: EXPORT_DIR + '/' + finalName, directory: Directory.Documents, data: b64, recursive: true });
    return 'Belgeler/' + EXPORT_DIR + '/' + finalName;
  } catch (e) {
    // Belgeler klasörüne yazılamazsa (bazı cihazlarda izin yok) paylaşma penceresi açılır.
    if (!NATIVE) throw e;
    const { uri } = await Filesystem.writeFile({ path: 'paylas/' + safe, directory: Directory.Cache, data: b64, recursive: true });
    await Share.share({ title: safe, files: [uri] });
    return safe + ' (paylaşıldı)';
  }
}

async function saveFile(name, _kind, data) {
  return writeExport(name, toBytes(data));
}

// ---------- yedek ----------
async function loadAll() {
  await ensureDirs();
  await prepareAssetUrls();
  const meta = await readJson(META, null);
  const notes = [];
  const broken = [];
  for (const f of await listNames(NOTES)) {
    if (!f.endsWith('.json')) continue;
    try {
      notes.push(JSON.parse(await readText(NOTES + '/' + f)));
    } catch (e) {
      broken.push(f);
    }
  }
  return { meta, notes, broken, dataDir: 'Uygulama verisi/veri' };
}

async function createBackupText() {
  const { meta, notes } = await loadAll();
  const assets = {};
  for (const n of notes) {
    for (const a of assetsOfNote(n)) {
      if (assets[a] || !ASSET_RE.test(a)) continue;
      try {
        assets[a] = (await Filesystem.readFile({ path: ASSETS + '/' + a, directory: DATA })).data;
      } catch (_) {
        /* eksik ek dosyası atlanır */
      }
    }
  }
  return JSON.stringify({ kind: BACKUP_KIND, version: 1, createdAt: new Date().toISOString(), meta, notes, assets });
}

function parseBackup(text) {
  let b;
  try {
    b = JSON.parse(text);
  } catch (e) {
    throw new Error('Bu dosya bir Mürekkep Not yedeği değil (okunamadı).');
  }
  if (!b || b.kind !== BACKUP_KIND || !Array.isArray(b.notes)) throw new Error('Bu dosya bir Mürekkep Not yedeği değil.');
  return b;
}

// Geri yükleme hiçbir notu silmez ya da üzerine yazmaz: aynı kimlikte not varsa yeni kimlikle eklenir.
async function restoreBackup(b) {
  await ensureDirs();
  for (const [name, b64] of Object.entries(b.assets || {})) {
    if (!ASSET_RE.test(name) || typeof b64 !== 'string') continue;
    const path = ASSETS + '/' + name;
    if (!(await exists(path))) {
      await Filesystem.writeFile({ path, directory: DATA, data: b64, recursive: true });
      rememberBlob(name, b64ToBytes(b64));
    }
  }
  let added = 0;
  const folderMap = {};
  const meta = (await readJson(META, null)) || { folders: [], settings: {} };
  meta.folders = meta.folders || [];
  for (const f of (b.meta && b.meta.folders) || []) {
    if (!f || !ID_RE.test(f.id || '')) continue;
    const same = meta.folders.find((x) => x.id === f.id) || meta.folders.find((x) => x.name === f.name);
    if (same) folderMap[f.id] = same.id;
    else {
      meta.folders.push({ id: f.id, name: String(f.name || 'Klasör').slice(0, 80) });
      folderMap[f.id] = f.id;
    }
  }
  for (const n of b.notes) {
    if (!n || !ID_RE.test(n.id || '')) continue;
    let id = n.id;
    if (await exists(NOTES + '/' + id + '.json')) id = newId();
    const copy = { ...n, id, folderId: n.folderId ? folderMap[n.folderId] || null : null };
    await writeAtomic(NOTES + '/' + id + '.json', JSON.stringify(copy));
    added++;
  }
  await writeAtomic(META, JSON.stringify(meta));
  return added;
}

let pendingBackup = null;

// ---------- kayıtları bekletmeden yazma (uygulama arka plana atılınca) ----------
let flushFn = null;
let flushing = null;
function flushNow() {
  if (!flushFn || flushing) return flushing;
  flushing = Promise.resolve()
    .then(flushFn)
    .catch((e) => console.error(e))
    .finally(() => (flushing = null));
  return flushing;
}
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flushNow());
window.addEventListener('pagehide', () => flushNow());

if (NATIVE) {
  App.addListener('pause', () => flushNow());
  // Android geri tuşu: önce açık pencere/menü/not kapanır; kapatacak bir şey yoksa uygulama arka plana alınır.
  App.addListener('backButton', () => {
    if (window.__murekkepBack && window.__murekkepBack()) return;
    flushNow();
    App.minimizeApp();
  });
}

window.murekkepApi = {
  platform: 'android',
  loadAll,
  async saveNote(note) {
    if (!note || !ID_RE.test(note.id || '')) throw new Error('Geçersiz not kimliği');
    await ensureDirs();
    await writeAtomic(NOTES + '/' + note.id + '.json', JSON.stringify(note));
    return true;
  },
  async deleteNoteForever(id) {
    if (!ID_RE.test(id || '')) throw new Error('Geçersiz not kimliği');
    const file = NOTES + '/' + id + '.json';
    const note = await readJson(file, null);
    if (await exists(file)) await Filesystem.deleteFile({ path: file, directory: DATA });
    if (!note) return true;
    const mine = assetsOfNote(note);
    if (!mine.length) return true;
    // Ek dosyası başka bir notta da kullanılıyorsa silinmez.
    const stillUsed = new Set();
    for (const f of await listNames(NOTES)) {
      if (!f.endsWith('.json')) continue;
      const other = await readJson(NOTES + '/' + f, null).catch(() => null);
      if (other) for (const a of assetsOfNote(other)) stillUsed.add(a);
    }
    for (const a of mine) {
      if (stillUsed.has(a) || !ASSET_RE.test(a)) continue;
      if (await exists(ASSETS + '/' + a)) await Filesystem.deleteFile({ path: ASSETS + '/' + a, directory: DATA });
      if (blobUrls.has(a)) {
        URL.revokeObjectURL(blobUrls.get(a));
        blobUrls.delete(a);
      }
    }
    return true;
  },
  async saveMeta(meta) {
    await ensureDirs();
    await writeAtomic(META, JSON.stringify(meta));
    return true;
  },
  async saveAsset(ext, data) {
    ext = String(ext || '').toLowerCase();
    const name = newId() + '.' + ext;
    if (!ASSET_RE.test(name)) throw new Error('Geçersiz ek dosyası adı');
    await ensureDirs();
    const bytes = toBytes(data);
    await Filesystem.writeFile({ path: ASSETS + '/' + name, directory: DATA, data: bytesToB64(bytes), recursive: true });
    rememberBlob(name, bytes);
    return name;
  },
  assetUrl,
  openFile,
  saveFile,
  async createBackup() {
    const stamp = new Date().toISOString().slice(0, 10);
    return writeExport(`murekkep-yedek-${stamp}.mnyedek`, new TextEncoder().encode(await createBackupText()));
  },
  async readBackup() {
    const f = await pickFile('');
    if (!f) return null;
    const b = parseBackup(await f.text());
    pendingBackup = b;
    return { file: f.name, notes: b.notes.length, createdAt: b.createdAt || null };
  },
  async applyBackup() {
    if (!pendingBackup) throw new Error('Önce bir yedek dosyası seçin.');
    const b = pendingBackup;
    pendingBackup = null;
    return restoreBackup(b);
  },
  onFlush(fn) {
    flushFn = fn;
  },
};
