// Derlenmiş (paketlenmiş) programı açar: not yazar, kapatır, yeniden açar ve notun durduğunu kontrol eder.
// Kullanım: node testler/paket-acilis.js <programın yolu>
const { _electron: electron } = require('playwright-core');
const fs = require('fs');
const os = require('os');
const path = require('path');

(async () => {
  const exe = process.argv[2];
  if (!exe || !fs.existsSync(exe)) throw new Error('Program bulunamadı: ' + exe);
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'murekkep-paket-'));
  const env = { ...process.env, MUREKKEP_TEST: '1', MUREKKEP_DATA_DIR: dataDir };
  const args = process.platform === 'linux' ? ['--no-sandbox'] : [];
  const open = async () => {
    const app = await electron.launch({ executablePath: exe, args, env, timeout: 60000 });
    const page = await app.firstWindow();
    await page.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
    return { app, page };
  };
  const close = async (app) => {
    const closed = new Promise((r) => app.once('close', r));
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.close()));
    await closed;
  };
  let { app, page } = await open();
  console.log('Pencere başlığı:', await page.title());
  await page.click('#btn-new-note');
  await page.fill('#note-title', 'Paket denemesi');
  await page.click('.page .text-layer');
  await page.keyboard.type('Paketlenmiş program çalışıyor');
  await page.click('.tool[data-tool="pen"]');
  const b = await page.locator('.page .overlay').first().boundingBox();
  await page.mouse.move(b.x + 100, b.y + 300);
  await page.mouse.down();
  await page.mouse.move(b.x + 400, b.y + 320, { steps: 10 });
  await page.mouse.up();
  // PDF okuyucu da paket içinden yükleniyor mu?
  const pdfOk = await page.evaluate(async () => (await fetch('app://local/pdf.worker.min.mjs')).ok);
  await page.screenshot({ path: path.join(os.tmpdir(), 'murekkep-paket.png') });
  await close(app);
  ({ app, page } = await open());
  const n = await page.evaluate(() => window.__murekkep.current());
  await close(app);
  const ok = n && n.title === 'Paket denemesi' && /Paketlenmiş program çalışıyor/.test(n.pages[0].html) && n.pages[0].strokes.length === 1 && pdfOk;
  console.log(ok ? 'BAŞARILI: not kapatıp açınca duruyor, PDF okuyucu yüklendi.' : 'BAŞARISIZ: ' + JSON.stringify(n));
  process.exit(ok ? 0 : 1);
})().catch((e) => {
  console.error('BAŞARISIZ:', e);
  process.exit(1);
});
