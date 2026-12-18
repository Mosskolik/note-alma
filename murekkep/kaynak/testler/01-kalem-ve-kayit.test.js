// Kalem (basınç), metin, otomatik kayıt ve kapatıp açınca notun durması.
const test = require('node:test');
const assert = require('node:assert');
const h = require('./yardimci');

test('not yaz, kalemle çiz, programı kapatıp aç: not duruyor', async () => {
  const dir = h.tempDir('kayit');
  let { app, page, errors } = await h.launch(dir);
  await h.newNote(page);
  await page.fill('#note-title', 'Alışveriş listesi');
  await page.click('.page .text-layer', { position: { x: 200, y: 80 } });
  await page.keyboard.type('Süt, yumurta, ekmek');
  await page.click('.tool[data-tool="pen"]');
  // Basınç 0.05'ten 1'e çıkan çizgi: sol uç ince, sağ uç kalın olmalı.
  await h.drawLine(page, 0, h.line(150, 400, 650, 400, 40, 0.05, 1));
  const thin = await h.inkStats(page, 0, 'ink', [160, 380, 20, 40]);
  const thick = await h.inkStats(page, 0, 'ink', [620, 380, 20, 40]);
  console.log('ince uç boya miktarı:', thin.coverage.toFixed(1), 'kalın uç boya miktarı:', thick.coverage.toFixed(1), 'ölçek:', thin.scale.toFixed(2));
  // Basınç 0.05 → kalınlık 0.84; basınç 1 → kalınlık 5.4 (yaklaşık 6 kat).
  assert.ok(thick.coverage > thin.coverage * 3, 'bastırınca çizgi kalınlaşmalı');
  await page.screenshot({ path: h.OUT + '/01-kalem.png' });
  assert.deepStrictEqual(errors, []);
  await h.closeApp(app);

  ({ app, page, errors } = await h.launch(dir));
  await page.waitForSelector('.note-card');
  const titles = await page.$$eval('.note-card .t', (els) => els.map((e) => e.textContent));
  assert.deepStrictEqual(titles, ['Alışveriş listesi']);
  const n = await h.cur(page);
  assert.strictEqual(n.title, 'Alışveriş listesi');
  assert.match(n.pages[0].html, /Süt, yumurta, ekmek/);
  assert.strictEqual(n.pages[0].strokes.length, 1);
  const ps = n.pages[0].strokes[0].points.map((p) => p[2]);
  assert.ok(Math.min(...ps) <= 0.06 && Math.max(...ps) >= 0.99, 'basınç değerleri saklanmalı');
  const again = await h.inkStats(page, 0, 'ink', [620, 380, 20, 40]);
  assert.ok(again.painted > 0, 'çizgi yeniden açınca görünmeli');
  assert.strictEqual(await page.textContent('.page .text-layer'), 'Süt, yumurta, ekmek');
  await page.screenshot({ path: h.OUT + '/01-yeniden-acilis.png' });
  assert.deepStrictEqual(errors, []);
  await h.closeApp(app);
});

test('yazıp hemen kapatınca bile kaydediliyor', async () => {
  const dir = h.tempDir('hizli');
  let { app, page } = await h.launch(dir);
  await h.newNote(page);
  await page.click('.page .text-layer', { position: { x: 200, y: 80 } });
  await page.keyboard.type('Son anda yazılan satır');
  await h.closeApp(app); // 500 ms beklemeden kapat
  ({ app, page } = await h.launch(dir));
  const n = await h.cur(page);
  assert.match(n.pages[0].html, /Son anda yazılan satır/);
  await h.closeApp(app);
});
