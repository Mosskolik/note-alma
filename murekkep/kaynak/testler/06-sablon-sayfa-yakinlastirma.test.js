// Sayfa şablonları, çok sayfalı not, yakınlaştırma.
const test = require('node:test');
const assert = require('node:assert');
const h = require('./yardimci');

// Arka plan tuvalinde boyalı piksel sayısı: şablonları birbirinden ayırmak için.
async function bgPixels(page, i = 0) {
  return (await h.inkStats(page, i, 'bg', [0, 0, 794, 1123])).painted;
}

test('çizgili, kareli, noktalı, boş şablonlar; sayfa ekle/sil; yakınlaştır', async () => {
  const dir = h.tempDir('sablon');
  let { app, page, errors } = await h.launch(dir);
  await h.newNote(page);
  const counts = {};
  for (const t of ['lined', 'grid', 'dotted', 'blank']) {
    await page.selectOption('#template', t);
    counts[t] = await bgPixels(page);
    await page.screenshot({ path: `${h.OUT}/06-sablon-${t}.png`, clip: { x: 560, y: 140, width: 500, height: 400 } });
  }
  console.log('şablon piksel sayıları:', JSON.stringify(counts));
  assert.strictEqual(counts.blank, 0, 'boş sayfada çizgi olmamalı');
  assert.ok(counts.lined > 0 && counts.grid > counts.lined && counts.dotted > 0 && counts.dotted < counts.grid);
  assert.strictEqual((await h.cur(page)).template, 'blank');
  await page.selectOption('#template', 'grid');
  // Şablon değişikliği geri alınabilir.
  await page.click('#btn-undo');
  assert.strictEqual((await h.cur(page)).template, 'blank');
  await page.click('#btn-redo');
  assert.strictEqual((await h.cur(page)).template, 'grid');

  // Çok sayfa: iki sayfa ekle, ikinciye yaz, üçüncüyü sil.
  await page.click('#btn-add-page');
  await page.click('#btn-add-page');
  assert.strictEqual(await page.locator('.page').count(), 3);
  assert.strictEqual(await page.textContent('.page:nth-child(3) .page-num'), 'Sayfa 3 / 3');
  await page.click('.tool[data-tool="pen"]');
  await h.drawLine(page, 1, h.line(100, 100, 400, 100));
  // Boş sayfa sormadan silinir.
  await page.hover('.page:nth-child(3)');
  await page.click('.page:nth-child(3) .page-del');
  assert.strictEqual(await page.locator('.page').count(), 2);
  // Dolu sayfa onay ister.
  await page.hover('.page:nth-child(2)');
  await page.click('.page:nth-child(2) .page-del');
  await page.waitForSelector('#modal:not([hidden])');
  assert.match(await page.textContent('#modal-text'), /Sayfa 2 silinsin mi/);
  await page.click('#modal-cancel');
  assert.strictEqual(await page.locator('.page').count(), 2);

  // Yakınlaştırma: düğmeler ve Ctrl + tekerlek.
  const z0 = await page.evaluate(() => window.__murekkep.ed.zoom);
  const w0 = await page.$eval('.page', (e) => e.getBoundingClientRect().width);
  await page.click('#btn-zoom-in');
  await page.click('#btn-zoom-in');
  const z1 = await page.evaluate(() => window.__murekkep.ed.zoom);
  const w1 = await page.$eval('.page', (e) => e.getBoundingClientRect().width);
  assert.ok(Math.abs(w1 / w0 - z1 / z0) < 0.02, 'sayfa yakınlaşma oranında büyümeli');
  assert.strictEqual(await page.textContent('#zoom-label'), Math.round(z1 * 100) + '%');
  // Yakınken çizilen çizgi sayfa biriminde doğru yere düşer.
  await h.drawLine(page, 0, h.line(300, 700, 400, 700, 10));
  const s = (await h.cur(page)).pages[0].strokes[0];
  assert.deepStrictEqual([Math.round(s.points[0][0]), Math.round(s.points[0][1])], [300, 700]);
  await page.mouse.move(900, 500);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, 300);
  await page.mouse.wheel(0, 300);
  await page.keyboard.up('Control');
  const z2 = await page.evaluate(() => window.__murekkep.ed.zoom);
  assert.ok(z2 < z1, 'Ctrl + tekerlek uzaklaştırmalı');
  await page.click('#zoom-label');
  assert.strictEqual(await page.textContent('#zoom-label'), '100%');
  for (let i = 0; i < 12; i++) await page.click('#btn-zoom-in');
  assert.strictEqual(await page.textContent('#zoom-label'), '300%', 'en çok %300');
  for (let i = 0; i < 12; i++) await page.click('#btn-zoom-out');
  assert.strictEqual(await page.textContent('#zoom-label'), '50%', 'en az %50');
  await page.screenshot({ path: h.OUT + '/06-yakinlastirma.png' });
  assert.deepStrictEqual(errors, []);
  await h.closeApp(app);

  ({ app, page, errors } = await h.launch(dir));
  const n = await h.cur(page);
  assert.strictEqual(n.template, 'grid');
  assert.strictEqual(n.pages.length, 2);
  assert.strictEqual(n.pages[1].strokes.length, 1);
  await h.closeApp(app);
});
