// Test yardımcıları: programı ayrı bir veri klasörüyle açar.
const { _electron: electron } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const os = require('os');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'ciktilar');
fs.mkdirSync(OUT, { recursive: true });

function tempDir(name) {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'murekkep-' + name + '-'));
}

// Test hata verse bile açık kalan programlar kapatılır.
const running = new Set();
let hooked = false;
function hookCleanup() {
  if (hooked) return;
  hooked = true;
  require('node:test').after(async () => {
    for (const a of running) await a.close().catch(() => {});
  });
}

async function launch(dataDir) {
  hookCleanup();
  const app = await electron.launch({
    executablePath: require('electron'),
    args: [ROOT, '--no-sandbox'],
    env: { ...process.env, MUREKKEP_TEST: '1', MUREKKEP_DATA_DIR: dataDir },
  });
  running.add(app);
  app.once('close', () => running.delete(app));
  const page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  // Her bilgisayarda aynı pencere boyutu (küçük ekranlı test makinelerinde de).
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    w.setContentSize(+(process.env.TEST_W || 1280), +(process.env.TEST_H || 820));
    w.center();
  });
  await page.waitForTimeout(150);
  return { app, page, errors };
}

// Programı pencereyi kapatarak kapatır (kapatırken kayıt yapılır).
async function closeApp(app) {
  const closed = new Promise((r) => app.once('close', r));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.close()));
  await closed;
}

async function setDialog(app, opts) {
  await app.evaluate((_e, o) => {
    global.__testDialog = o;
  }, opts);
}

// Sayfa üzerinde kalemle çizgi çizer (basınç değerleriyle).
async function drawLine(page, pageIndex, pts, pointerType = 'pen') {
  await page.evaluate(
    ({ pageIndex, pts, pointerType }) => {
      const ov = document.querySelectorAll('.page .overlay')[pageIndex];
      const r = ov.getBoundingClientRect();
      const z = window.__murekkep.ed.zoom;
      const mk = (type, [x, y, p], buttons) =>
        new PointerEvent(type, {
          bubbles: true, cancelable: true, pointerId: 7, pointerType, isPrimary: true,
          clientX: r.left + x * z, clientY: r.top + y * z, pressure: p ?? 0.5, buttons, button: type === 'pointermove' ? -1 : 0,
        });
      ov.dispatchEvent(mk('pointerdown', pts[0], 1));
      for (const p of pts.slice(1)) ov.dispatchEvent(mk('pointermove', p, 1));
      ov.dispatchEvent(mk('pointerup', pts[pts.length - 1], 0));
    },
    { pageIndex, pts, pointerType },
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

module.exports = { launch, closeApp, setDialog, drawLine, line, tempDir, cur, OUT, ROOT };

// Bir tuvalde verilen dikdörtgendeki (sayfa birimi) boyalı piksel sayısı ve ortalama saydamlık.
async function inkStats(page, pageIndex, cls, rect) {
  return page.evaluate(
    ({ pageIndex, cls, rect }) => {
      const c = document.querySelectorAll('.page')[pageIndex].querySelector('canvas.' + cls);
      const s = c.width / parseFloat(c.style.width) * window.__murekkep.ed.zoom;
      const x = Math.round(rect[0] * s), y = Math.round(rect[1] * s), w = Math.round(rect[2] * s), h = Math.round(rect[3] * s);
      const d = c.getContext('2d').getImageData(x, y, w, h).data;
      let n = 0, a = 0, cov = 0;
      for (let i = 3; i < d.length; i += 4) {
        cov += d[i] / 255;
        if (d[i] > 20) { n++; a += d[i]; }
      }
      // coverage: boyanan alan (piksel cinsinden, sayfa ölçeğine göre düzeltilmiş)
      return { painted: n, avgAlpha: n ? a / n : 0, coverage: cov / (s * s), scale: s };
    },
    { pageIndex, cls, rect },
  );
}

async function modalOk(page, text) {
  await page.waitForSelector('#modal:not([hidden])');
  if (text !== undefined) await page.fill('#modal-input', text);
  await page.click('#modal-ok');
  await page.waitForSelector('#modal', { state: 'hidden' });
}

async function newNote(page) {
  await page.click('#btn-new-note');
  await page.waitForSelector('#editor:not([hidden])');
}

module.exports.inkStats = inkStats;
module.exports.modalOk = modalOk;
module.exports.newNote = newNote;
