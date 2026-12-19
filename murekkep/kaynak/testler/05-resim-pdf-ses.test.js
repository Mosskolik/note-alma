// Resim ekleme, PDF açıp üzerine yazma, ses kaydı ekleme.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const fs = require('fs');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const h = require('./yardimci');

async function makePdf(file) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 2; i++) {
    const p = pdf.addPage([595, 842]);
    p.drawRectangle({ x: 40, y: 700, width: 515, height: 100, color: rgb(0.1, 0.3, 0.7) });
    p.drawText('Deneme PDF sayfa ' + i, { x: 60, y: 600, size: 32, font });
  }
  fs.writeFileSync(file, await pdf.save());
}

test('resim ekle, taşı; PDF aç ve üzerine yaz; ses kaydı ekle', async () => {
  const dir = h.tempDir('icerik');
  const files = h.tempDir('dosyalar');
  const imgFile = path.join(h.ROOT, 'app', 'icon.png');
  const pdfFile = path.join(files, 'ders-notu.pdf');
  await makePdf(pdfFile);

  let { app, page, errors } = await h.launch(dir);
  await h.newNote(page);

  // --- Resim ---
  await h.setDialog(app, { open: imgFile });
  await page.click('#btn-image');
  await page.waitForSelector('.page .img-layer img');
  let n = await h.cur(page);
  assert.strictEqual(n.pages[0].images.length, 1);
  const im = n.pages[0].images[0];
  assert.match(im.asset, /\.png$/);
  assert.ok(fs.existsSync(path.join(dir, 'veri', 'ekler', im.asset)), 'resim dosyası veri klasörüne kopyalanmalı');
  await page.waitForFunction(() => { const e = document.querySelector('.page .img-layer img'); return e.complete && e.naturalWidth > 0; }, null, { timeout: 10000 }).catch(() => {});
  const loaded = await page.$eval('.page .img-layer img', (e) => e.complete && e.naturalWidth);
  assert.strictEqual(loaded, 256, 'resim ekranda yüklenmeli');
  assert.strictEqual(await page.getAttribute('.tool.active', 'data-tool'), 'select');
  // Resmi seçim aracıyla sürükle.
  await h.drawLine(page, 0, h.line(im.x + 50, im.y + 50, im.x + 150, im.y + 80, 8), 'mouse');
  n = await h.cur(page);
  assert.deepStrictEqual([n.pages[0].images[0].x, n.pages[0].images[0].y], [im.x + 100, im.y + 30]);
  await page.screenshot({ path: h.OUT + '/05-resim.png' });

  // --- PDF ---
  await h.setDialog(app, { open: pdfFile });
  await page.click('#btn-open-pdf');
  await page.waitForFunction(() => window.__murekkep.current() && window.__murekkep.current().title === 'ders-notu');
  n = await h.cur(page);
  assert.strictEqual(n.pages.length, 2);
  assert.strictEqual(n.pages[0].bg.type, 'pdf');
  assert.strictEqual(n.pages[1].bg.index, 1);
  assert.strictEqual(n.pages[0].h, Math.round((794 * 842) / 595));
  // PDF sayfası çizilmiş olmalı (mavi dikdörtgen bölgesi).
  await page.waitForFunction(() => {
    const c = document.querySelector('.page canvas.bg');
    const s = c.width / 794;
    const d = c.getContext('2d').getImageData(Math.round(200 * s), Math.round(90 * s), 1, 1).data;
    return d[2] > 120 && d[0] < 80;
  }, null, { timeout: 15000 });
  // Üzerine kalemle yaz.
  assert.strictEqual(await page.getAttribute('.tool.active', 'data-tool'), 'pen');
  await h.drawLine(page, 1, h.line(100, 500, 500, 520, 20, 0.4, 0.8));
  n = await h.cur(page);
  assert.strictEqual(n.pages[1].strokes.length, 1);
  await page.waitForTimeout(700);
  await page.screenshot({ path: h.OUT + '/05-pdf.png' });

  // --- Ses kaydı (testte Chromium'un sahte mikrofonu kullanılır) ---
  await page.click('#btn-record');
  await page.waitForSelector('#rec-indicator');
  await page.waitForTimeout(1500);
  await page.click('#btn-record');
  await page.waitForSelector('.audio-item');
  n = await h.cur(page);
  assert.strictEqual(n.audio.length, 1);
  const a = n.audio[0];
  assert.strictEqual(a.name, 'Ses kaydı 1');
  const size = fs.statSync(path.join(dir, 'veri', 'ekler', a.asset)).size;
  console.log('ses kaydı dosyası:', a.asset, size, 'bayt,', a.duration, 'sn');
  assert.ok(size > 1000, 'ses dosyası boş olmamalı');
  // Kayıt oynatılabilir mi?
  const dur = await page.$eval('.audio-item audio', (au) =>
    new Promise((res) => {
      if (au.readyState >= 1) return res(au.duration);
      au.addEventListener('loadedmetadata', () => res(au.duration), { once: true });
      au.addEventListener('error', () => res('hata'), { once: true });
    }),
  );
  assert.notStrictEqual(dur, 'hata', 'ses çalınabilmeli');
  await page.screenshot({ path: h.OUT + '/05-ses.png' });
  assert.deepStrictEqual(errors, []);
  await h.closeApp(app);

  // Yeniden açınca PDF notu, çizim ve ses kaydı duruyor.
  ({ app, page, errors } = await h.launch(dir));
  const all = await page.evaluate(() => [...window.__murekkep.state.notes.values()].map((x) => ({ t: x.title, pages: x.pages.length, audio: x.audio.length, imgs: x.pages[0].images.length })));
  all.sort((x, y) => x.t.localeCompare(y.t));
  assert.deepStrictEqual(all, [
    { t: '', pages: 1, audio: 0, imgs: 1 },
    { t: 'ders-notu', pages: 2, audio: 1, imgs: 0 },
  ]);
  await h.closeApp(app);
});
