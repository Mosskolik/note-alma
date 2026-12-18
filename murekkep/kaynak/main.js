'use strict';
// Mürekkep Not - ana süreç: pencere, dosya kayıtları, iletişim kutuları.
const { app, BrowserWindow, ipcMain, dialog, protocol, shell, session, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const crypto = require('crypto');

const IS_TEST = process.env.MUREKKEP_TEST === '1';
if (process.env.MUREKKEP_DATA_DIR) app.setPath('userData', path.resolve(process.env.MUREKKEP_DATA_DIR));
// Chromium'un arka plan ağ işleri (güncelleme denetimi vb.) kapalı.
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-component-update');
if (IS_TEST) {
  // Testlerde gerçek mikrofon yok: Chromium'un sahte ses aygıtı kullanılır.
  app.commandLine.appendSwitch('use-fake-device-for-media-stream');
  app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
}

const APP_DIR = path.join(__dirname, 'app');
const DATA_DIR = () => path.join(app.getPath('userData'), 'veri');
const NOTES_DIR = () => path.join(DATA_DIR(), 'notlar');
const ASSETS_DIR = () => path.join(DATA_DIR(), 'ekler');
const META_FILE = () => path.join(DATA_DIR(), 'ayarlar.json');

const ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const ASSET_RE = /^[a-zA-Z0-9_-]{1,64}\.(png|jpg|jpeg|gif|webp|bmp|pdf|webm|ogg|m4a|mp3|wav)$/;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.bmp': 'image/bmp', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.webm': 'audio/webm',
  '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.json': 'application/json',
  '.wasm': 'application/wasm', '.bcmap': 'application/octet-stream', '.pfb': 'application/octet-stream', '.ttf': 'font/ttf',
};

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

async function ensureDirs() {
  await fsp.mkdir(NOTES_DIR(), { recursive: true });
  await fsp.mkdir(ASSETS_DIR(), { recursive: true });
}

// Önce geçici dosyaya yazıp sonra adını değiştirir: yarıda kalan yazma eski kaydı bozmaz.
async function writeAtomic(file, data) {
  const tmp = file + '.' + process.pid + '.tmp';
  await fsp.writeFile(tmp, data);
  await fsp.rename(tmp, file);
}

function newId() {
  return crypto.randomBytes(9).toString('base64url').replace(/[^a-zA-Z0-9]/g, 'x');
}

function checkId(id) {
  if (typeof id !== 'string' || !ID_RE.test(id)) throw new Error('Geçersiz not kimliği');
  return id;
}

function checkAsset(name) {
  if (typeof name !== 'string' || !ASSET_RE.test(name)) throw new Error('Geçersiz ek dosyası adı');
  return name;
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fsp.readFile(file, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return fallback;
    throw e;
  }
}

async function loadAll() {
  await ensureDirs();
  const meta = await readJson(META_FILE(), null);
  const notes = [];
  const broken = [];
  for (const f of await fsp.readdir(NOTES_DIR())) {
    if (!f.endsWith('.json')) continue;
    try {
      notes.push(JSON.parse(await fsp.readFile(path.join(NOTES_DIR(), f), 'utf8')));
    } catch (e) {
      broken.push(f);
    }
  }
  return { meta, notes, broken, dataDir: DATA_DIR() };
}

async function assetsOfNote(note) {
  const out = new Set();
  for (const p of note.pages || []) {
    if (p.bg && p.bg.asset) out.add(p.bg.asset);
    for (const im of p.images || []) if (im.asset) out.add(im.asset);
  }
  for (const a of note.audio || []) if (a.asset) out.add(a.asset);
  return [...out];
}

// Ek dosyası başka bir notta da kullanılıyorsa silinmez.
async function deleteNoteFiles(id) {
  checkId(id);
  const file = path.join(NOTES_DIR(), id + '.json');
  const note = await readJson(file, null);
  await fsp.rm(file, { force: true });
  if (!note) return;
  const mine = await assetsOfNote(note);
  if (!mine.length) return;
  const stillUsed = new Set();
  for (const f of await fsp.readdir(NOTES_DIR())) {
    if (!f.endsWith('.json')) continue;
    const other = await readJson(path.join(NOTES_DIR(), f), null);
    if (other) for (const a of await assetsOfNote(other)) stillUsed.add(a);
  }
  for (const a of mine) {
    if (!stillUsed.has(a) && ASSET_RE.test(a)) await fsp.rm(path.join(ASSETS_DIR(), a), { force: true });
  }
}

// --- Testler için iletişim kutusu yerine geçen ayar (yalnız test kipinde) ---
function testDialog() {
  return IS_TEST ? global.__testDialog || null : null;
}

async function pickOpenFile(win, filters) {
  const t = testDialog();
  if (t && t.open !== undefined) return t.open;
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters });
  return r.canceled || !r.filePaths.length ? null : r.filePaths[0];
}

async function pickSaveFile(win, defaultName, filters) {
  const t = testDialog();
  if (t && t.saveDir !== undefined) return t.saveDir ? path.join(t.saveDir, defaultName) : null;
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), defaultName), filters });
  return r.canceled || !r.filePath ? null : r.filePath;
}

function toBuffer(data) {
  if (typeof data === 'string') return Buffer.from(data, 'utf8');
  if (data instanceof ArrayBuffer) return Buffer.from(data);
  if (ArrayBuffer.isView(data)) return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  throw new Error('Desteklenmeyen veri');
}

const BACKUP_KIND = 'murekkep-not-yedek';

async function createBackup() {
  const { meta, notes } = await loadAll();
  const assets = {};
  for (const n of notes) {
    for (const a of await assetsOfNote(n)) {
      if (assets[a] || !ASSET_RE.test(a)) continue;
      try {
        assets[a] = (await fsp.readFile(path.join(ASSETS_DIR(), a))).toString('base64');
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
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

// Geri yükleme hiçbir notu silmez ya da üzerine yazmaz: aynı kimlikte not varsa yedekteki yeni kimlikle eklenir.
async function restoreBackup(b) {
  await ensureDirs();
  for (const [name, b64] of Object.entries(b.assets || {})) {
    if (!ASSET_RE.test(name)) continue;
    const target = path.join(ASSETS_DIR(), name);
    if (!fs.existsSync(target)) await writeAtomic(target, Buffer.from(b64, 'base64'));
  }
  let added = 0;
  const folderMap = {};
  const meta = (await readJson(META_FILE(), null)) || { folders: [], settings: {} };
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
    if (fs.existsSync(path.join(NOTES_DIR(), id + '.json'))) id = newId();
    const copy = { ...n, id, folderId: n.folderId ? folderMap[n.folderId] || null : null };
    await writeAtomic(path.join(NOTES_DIR(), id + '.json'), JSON.stringify(copy));
    added++;
  }
  await writeAtomic(META_FILE(), JSON.stringify(meta));
  return added;
}

let mainWindow = null;

function createWindow() {
  // Pencere ekrana sığacak boyutta açılır (küçük dizüstü ekranlarında taşmaz).
  const wa = screen.getPrimaryDisplay().workAreaSize;
  mainWindow = new BrowserWindow({
    width: Math.min(1320, wa.width),
    height: Math.min(860, wa.height),
    minWidth: Math.min(960, wa.width),
    minHeight: Math.min(600, wa.height),
    title: 'Mürekkep Not',
    backgroundColor: '#f6f3ec',
    icon: path.join(APP_DIR, 'icon.png'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  mainWindow.removeMenu();
  mainWindow.once('ready-to-show', () => mainWindow.show());

  // Program kendi sayfasından başka yere gitmez; dış bağlantılar varsayılan tarayıcıda açılır.
  mainWindow.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('app://local/')) e.preventDefault();
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  // Kapatmadan önce bekleyen kayıtları yazdır.
  let flushed = false;
  mainWindow.on('close', (e) => {
    if (flushed) return;
    e.preventDefault();
    const done = () => {
      flushed = true;
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
    };
    const timer = setTimeout(done, 3000);
    ipcMain.once('app:flushed', () => {
      clearTimeout(timer);
      done();
    });
    mainWindow.webContents.send('app:flush');
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadURL('app://local/index.html');
}

function registerIpc() {
  ipcMain.handle('data:load', () => loadAll());

  ipcMain.handle('note:save', async (_e, note) => {
    checkId(note && note.id);
    await ensureDirs();
    await writeAtomic(path.join(NOTES_DIR(), note.id + '.json'), JSON.stringify(note));
    return true;
  });

  ipcMain.handle('note:deleteForever', async (_e, id) => {
    await deleteNoteFiles(id);
    return true;
  });

  ipcMain.handle('meta:save', async (_e, meta) => {
    await ensureDirs();
    await writeAtomic(META_FILE(), JSON.stringify(meta));
    return true;
  });

  ipcMain.handle('asset:save', async (_e, ext, data) => {
    ext = String(ext || '').toLowerCase();
    const name = newId() + '.' + ext;
    checkAsset(name);
    await ensureDirs();
    await writeAtomic(path.join(ASSETS_DIR(), name), toBuffer(data));
    return name;
  });

  ipcMain.handle('file:open', async (e, kind) => {
    const filters =
      kind === 'image'
        ? [{ name: 'Resimler', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'] }]
        : kind === 'pdf'
          ? [{ name: 'PDF belgeleri', extensions: ['pdf'] }]
          : [{ name: 'Mürekkep Not yedeği', extensions: ['mnyedek', 'json'] }];
    const win = BrowserWindow.fromWebContents(e.sender);
    const file = await pickOpenFile(win, filters);
    if (!file) return null;
    const stat = await fsp.stat(file);
    if (stat.size > 300 * 1024 * 1024) throw new Error('Dosya çok büyük (300 MB üstü).');
    const buf = await fsp.readFile(file);
    return { name: path.basename(file), ext: path.extname(file).slice(1).toLowerCase(), data: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
  });

  ipcMain.handle('file:save', async (e, defaultName, kind, data) => {
    const filters = kind === 'pdf' ? [{ name: 'PDF belgesi', extensions: ['pdf'] }] : [{ name: 'PNG resmi', extensions: ['png'] }];
    const safeName = String(defaultName || 'not').replace(/[\\/:*?"<>|]/g, '_').slice(0, 120);
    const file = await pickSaveFile(BrowserWindow.fromWebContents(e.sender), safeName, filters);
    if (!file) return null;
    await fsp.writeFile(file, toBuffer(data));
    return file;
  });

  ipcMain.handle('backup:create', async (e) => {
    const stamp = new Date().toISOString().slice(0, 10);
    const file = await pickSaveFile(BrowserWindow.fromWebContents(e.sender), `murekkep-yedek-${stamp}.mnyedek`, [
      { name: 'Mürekkep Not yedeği', extensions: ['mnyedek'] },
    ]);
    if (!file) return null;
    await fsp.writeFile(file, await createBackup());
    return file;
  });

  ipcMain.handle('backup:read', async (e) => {
    const file = await pickOpenFile(BrowserWindow.fromWebContents(e.sender), [{ name: 'Mürekkep Not yedeği', extensions: ['mnyedek', 'json'] }]);
    if (!file) return null;
    const b = parseBackup(await fsp.readFile(file, 'utf8'));
    pendingBackup = b;
    return { file: path.basename(file), notes: b.notes.length, createdAt: b.createdAt || null };
  });

  ipcMain.handle('backup:apply', async () => {
    if (!pendingBackup) throw new Error('Önce bir yedek dosyası seçin.');
    const b = pendingBackup;
    pendingBackup = null;
    return restoreBackup(b);
  });

}

let pendingBackup = null;

app.whenReady().then(() => {
  protocol.handle('app', async (req) => {
    const u = new URL(req.url);
    if (u.host !== 'local') return new Response('Bulunamadı', { status: 404 });
    let p = decodeURIComponent(u.pathname);
    let base = APP_DIR;
    if (p.startsWith('/__asset/')) {
      base = ASSETS_DIR();
      p = p.slice('/__asset/'.length);
      if (!ASSET_RE.test(p)) return new Response('Geçersiz', { status: 400 });
    }
    const full = path.normalize(path.join(base, p));
    if (!full.startsWith(base + path.sep)) return new Response('Yasak', { status: 403 });
    try {
      const data = await fsp.readFile(full);
      return new Response(data, { headers: { 'content-type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream' } });
    } catch (e) {
      return new Response('Bulunamadı', { status: 404 });
    }
  });

  // Program internete bağlanmaz: yazım denetimi sözlüğü indirilmez.
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setSpellCheckerDictionaryDownloadURL('https://127.0.0.1/');
  // Sayfadan dış adreslere giden her istek engellenir (yalnız app:// ve yerel veri kullanılır).
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_d, cb) => cb({ cancel: true }));

  // Yalnız mikrofon izni verilir (ses kaydı için); başka izin verilmez.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb, details) => {
    cb(permission === 'media' && (!details.mediaTypes || details.mediaTypes.every((t) => t === 'audio')));
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media');

  registerIpc();
  createWindow();
});

app.on('window-all-closed', () => app.quit());
