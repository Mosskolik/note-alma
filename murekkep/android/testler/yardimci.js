// Android sürümünün tarayıcıda (tablet ekranı boyutunda, dokunmatik) denenmesi için yardımcılar.
// Capacitor'un tarayıcı yedekleri kullanılır: dosyalar IndexedDB'de tutulur.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'www');
const OUT = path.join(__dirname, 'ciktilar');
fs.mkdirSync(OUT, { recursive: true });

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p === '/_eski-sil.mjs') {
        res.writeHead(200, { 'content-type': 'text/javascript' });
        return res.end(ESKI_SIL);
      }
      if (p === '/pdf.worker.min.mjs') {
        // İş parçacığında da eski WebView taklidi: önce özellikler silinir, sonra worker (tamamlamalarıyla) yüklenir.
        res.writeHead(200, { 'content-type': 'text/javascript' });
        return res.end("import './_eski-sil.mjs';\n" + fs.readFileSync(path.join(WWW, 'pdf.worker.min.mjs'), 'utf8'));
      }
      const file = path.normalize(path.join(WWW, p === '/' ? 'index.html' : p));
      if (!file.startsWith(WWW) || !fs.existsSync(file)) {
        res.writeHead(404);
        return res.end();
      }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

// Eski WebView'de olmayan özellikleri silen kod (sayfada ve PDF okuyucu iş parçacığında çalışır).
const ESKI_SIL = `(() => {
  for (const [obj, names] of [
    [globalThis, ['Iterator', 'Float16Array']],
    [Promise, ['withResolvers', 'try']],
    [Array, ['fromAsync']],
    [Object, ['groupBy']],
    [Map, ['groupBy']],
    [URL, ['canParse', 'parse']],
    [RegExp, ['escape']],
    [Math, ['sumPrecise']],
    [Uint8Array, ['fromBase64', 'fromHex']],
    [Uint8Array.prototype, ['toBase64', 'toHex', 'setFromBase64', 'setFromHex']],
    [Set.prototype, ['union', 'intersection', 'difference', 'symmetricDifference', 'isSubsetOf', 'isSupersetOf', 'isDisjointFrom']],
    [Map.prototype, ['getOrInsert', 'getOrInsertComputed']],
    [WeakMap.prototype, ['getOrInsert', 'getOrInsertComputed']],
  ]) {
    for (const n of names) {
      try { delete obj[n]; } catch (_) {}
    }
  }
})();`;

const open = [];

// Tablet: yatay 1280x800, dikey 800x1280 (Xiaomi Pad sınıfı ekranların CSS boyutlarına yakın).
async function launch({ width = 1280, height = 800 } = {}) {
  const srv = await serve();
  const browser = await chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, permissions: ['microphone'] });
  // Eski Android WebView'i taklit et (Chrome 113 civarı): yeni JavaScript özellikleri yokmuş gibi.
  await context.addInitScript(ESKI_SIL);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
  const url = `http://127.0.0.1:${srv.address().port}/index.html`;
  await page.goto(url);
  await page.waitForSelector('body[data-ready="1"]');
  const h = { srv, browser, context, page, errors, url };
  open.push(h);
  return h;
}

async function close(h) {
  await h.browser.close().catch(() => {});
  h.srv.close();
  const i = open.indexOf(h);
  if (i >= 0) open.splice(i, 1);
}

async function reload(h) {
  await h.page.reload();
  await h.page.waitForSelector('body[data-ready="1"]');
}

// Sayfa koordinatlarında (sayfa birimi) işaretçi olayları üretir.
// pointers: [{id, type, pts:[[x,y,p],...]}] — hepsi aynı anda ilerler (çoklu dokunma için).
async function gesture(page, pageIndex, pointers, opts = {}) {
  await page.evaluate(
    ({ pageIndex, pointers, opts }) => {
      const ov = document.querySelectorAll('.page .overlay')[pageIndex];
      const r = ov.getBoundingClientRect();
      const z = window.__murekkep.ed.zoom;
      const mk = (type, ptr, [x, y, p]) =>
        new PointerEvent(type, {
          bubbles: true, cancelable: true, pointerId: ptr.id, pointerType: ptr.type, isPrimary: ptr.id === pointers[0].id,
          clientX: opts.screen ? x : r.left + x * z, clientY: opts.screen ? y : r.top + y * z,
          pressure: type === 'pointerup' ? 0 : p ?? 0.5, buttons: type === 'pointerup' ? 0 : 1, button: type === 'pointermove' ? -1 : 0,
        });
      for (const ptr of pointers) ov.dispatchEvent(mk('pointerdown', ptr, ptr.pts[0]));
      const n = Math.max(...pointers.map((p) => p.pts.length));
      for (let i = 1; i < n; i++) for (const ptr of pointers) if (ptr.pts[i]) ov.dispatchEvent(mk('pointermove', ptr, ptr.pts[i]));
      if (!opts.keepDown) for (const ptr of pointers) ov.dispatchEvent(mk('pointerup', ptr, ptr.pts[ptr.pts.length - 1]));
    },
    { pageIndex, pointers, opts },
  );
}

function line(x1, y1, x2, y2, n = 20, p1 = 0.5, p2 = p1) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, p1 + (p2 - p1) * t]);
  }
  return out;
}

const cur = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__murekkep.current())));

async function newNote(page) {
  await openDrawer(page);
  await page.click('#btn-new-note');
  await page.waitForSelector('#editor:not([hidden])');
}

// Tablette kenar menü çekmecedir: kapalıysa ☰ ile açılır.
async function openDrawer(page) {
  if (!(await page.isVisible('#btn-drawer'))) return;
  if (await page.evaluate(() => document.body.classList.contains('drawer-open'))) return;
  await page.click('#btn-drawer');
  await page.waitForFunction(() => document.querySelector('#sidebar').getBoundingClientRect().left >= 0);
}

// Uygulamanın kendi dosya seçicisine dosya verir.
async function pickWith(page, clickSelector, file) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click(clickSelector)]);
  await chooser.setFiles(file);
}

async function lastToast(page) {
  await page.waitForSelector('#toast:not([hidden]), .toast', { timeout: 10000 });
  return page.evaluate(() => (document.querySelector('#toast') || document.querySelector('.toast')).textContent);
}

module.exports = { openDrawer, launch, close, reload, gesture, line, cur, newNote, pickWith, lastToast, OUT, ROOT, open };
