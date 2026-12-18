// Seçim aracı: kementle seç, taşı, boyutlandır, rengini değiştir, çoğalt, sil.
const test = require('node:test');
const assert = require('node:assert');
const h = require('./yardimci');

test('seçim aracıyla taşıma, boyutlandırma, renk değiştirme', async () => {
  const { app, page, errors } = await h.launch(h.tempDir('secim'));
  await h.newNote(page);
  await page.click('.tool[data-tool="pen"]');
  await h.drawLine(page, 0, h.line(200, 200, 300, 200));
  await h.drawLine(page, 0, h.line(200, 230, 300, 230));
  await h.drawLine(page, 0, h.line(200, 600, 300, 600)); // seçim dışında kalacak

  await page.click('.tool[data-tool="select"]');
  // Kement: iki üst çizgiyi çevreleyen kapalı alan.
  const lasso = [[180, 180], [320, 180], [320, 250], [180, 250], [180, 181]];
  const dense = [];
  for (let i = 1; i < lasso.length; i++) dense.push(...h.line(...lasso[i - 1], ...lasso[i], 10));
  await h.drawLine(page, 0, dense, 'mouse');
  await page.waitForSelector('.sel-bar');
  assert.match(await page.textContent('.sel-bar'), /2 öge seçili/);

  // Taşı: seçimin içinden sürükle (+100, +50).
  await h.drawLine(page, 0, h.line(250, 215, 350, 265, 10), 'mouse');
  let n = await h.cur(page);
  const [a, b, c] = n.pages[0].strokes;
  assert.deepStrictEqual([a.points[0][0], a.points[0][1]], [300, 250]);
  assert.deepStrictEqual([b.points[0][0], b.points[0][1]], [300, 280]);
  assert.deepStrictEqual([c.points[0][0], c.points[0][1]], [200, 600], 'seçilmeyen çizgi yerinde kalmalı');

  // Boyutlandır: sağ alt tutamacı sürükle → 2 kat büyüt.
  const r = await page.evaluate(() => window.__murekkep.ed.sel.rect);
  const ax = r.x, ay = r.y; // sol üst köşe sabit kalır
  await h.drawLine(page, 0, h.line(r.x + r.w, r.y + r.h, ax + r.w * 2, ay + r.h * 2, 10), 'mouse');
  n = await h.cur(page);
  const r2 = await page.evaluate(() => window.__murekkep.ed.sel.rect);
  console.log('seçim genişliği önce/sonra:', Math.round(r.w), Math.round(r2.w));
  assert.ok(Math.abs((r2.w - 12) - (r.w - 12) * 2) < 4, 'seçim iki kat büyümeli');
  const w1 = n.pages[0].strokes[0];
  assert.ok(Math.abs(w1.points[w1.points.length - 1][0] - w1.points[0][0] - 200) < 3, 'çizgi boyu 100 → 200 olmalı');

  // Renk değiştir: paletten mavi.
  await page.click('#palette .swatch[data-color="#1f4fbf"]');
  n = await h.cur(page);
  assert.strictEqual(n.pages[0].strokes[0].color, '#1f4fbf');
  assert.strictEqual(n.pages[0].strokes[1].color, '#1f4fbf');
  assert.strictEqual(n.pages[0].strokes[2].color, '#1b1b1b');
  await page.screenshot({ path: h.OUT + '/03-secim.png' });

  // Çoğalt ve sil.
  await page.click('.sel-bar button:has-text("Çoğalt")');
  assert.strictEqual((await h.cur(page)).pages[0].strokes.length, 5);
  await page.keyboard.press('Delete');
  assert.strictEqual((await h.cur(page)).pages[0].strokes.length, 3);
  await page.click('#btn-undo');
  assert.strictEqual((await h.cur(page)).pages[0].strokes.length, 5);
  assert.deepStrictEqual(errors, []);
  await h.closeApp(app);
});
