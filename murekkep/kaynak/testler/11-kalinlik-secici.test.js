// Kalınlık seçici: sayı ile değer verme (100, 200 gibi), hazır değerler, + / −, ön izleme ve ayarın hatırlanması.
const test = require('node:test');
const assert = require('node:assert');
const h = require('./yardimci');

// Ön izleme tuvalinde boyalı sütunun en kalın yerini ölçer (CSS pikseli).
async function previewThickness(page) {
  return page.$eval('#width-preview', (c) => {
    const ctx = c.getContext('2d');
    const { width, height } = c;
    const d = ctx.getImageData(0, 0, width, height).data;
    const x = Math.round(width / 4); // dalganın tepe noktası
    let top = -1, bottom = -1;
    for (let y = 0; y < height; y++) {
      const i = (y * width + x) * 4;
      const dark = d[i] + d[i + 1] + d[i + 2] < 600;
      if (dark) {
        if (top < 0) top = y;
        bottom = y;
      }
    }
    return top < 0 ? 0 : (bottom - top + 1) / (width / c.clientWidth);
  });
}

test('kalınlık seçici: sayı, hazır değer, ön izleme ve hatırlama', async () => {
  const dir = h.tempDir('kalinlik');
  let { app, page, errors } = await h.launch(dir);
  await h.newNote(page);
  await page.click('.tool[data-tool="pen"]');
  assert.strictEqual(await page.textContent('#width-value'), '30', 'kalem başlangıçta 30');

  // Menü açılır, ön izleme görünür.
  await page.click('#btn-width');
  assert.ok(await page.isVisible('#width-pop'));
  assert.ok(await page.isVisible('#width-preview'));
  const t30 = await previewThickness(page);

  // Sayı yazarak 200 seç.
  await page.fill('#width-num', '200');
  await page.press('#width-num', 'Enter');
  assert.strictEqual(await page.textContent('#width-value'), '200');
  assert.strictEqual(await page.evaluate(() => window.__murekkep.ed.penWidth), 20);
  const t200 = await previewThickness(page);
  console.log('ön izleme kalınlığı (px): 30 →', t30.toFixed(1), ' 200 →', t200.toFixed(1));
  assert.ok(t200 > t30 * 3, 'ön izleme kalınlaşmalı');
  await page.screenshot({ path: `${h.OUT}/11-kalinlik-200.png`, clip: await page.$eval('#width-pop', (e) => { const r = e.getBoundingClientRect(); return { x: r.x - 4, y: r.y - 4, width: r.width + 8, height: r.height + 8 }; }) });

  // Hazır değer düğmesi ve + / −.
  await page.click('.wp-chip:text-is("100")');
  assert.strictEqual(await page.textContent('#width-value'), '100');
  assert.ok(await page.$eval('.wp-chip.active', (b) => b.textContent === '100'));
  await page.click('#wp-plus');
  assert.strictEqual(await page.textContent('#width-value'), '110');
  await page.click('#wp-minus');
  await page.click('#wp-minus');
  assert.strictEqual(await page.textContent('#width-value'), '90');

  // Sınır dışı değer en yakın sınıra çekilir.
  await page.fill('#width-num', '9999');
  await page.press('#width-num', 'Enter');
  assert.strictEqual(await page.textContent('#width-value'), '300');
  await page.fill('#width-num', '120');
  await page.press('#width-num', 'Enter');

  // Dışarı tıklayınca kapanır; çizilen çizgi seçilen kalınlıkta (120 → 12 px).
  await page.mouse.click(5, 5);
  assert.ok(!(await page.isVisible('#width-pop')), 'dışarı tıklayınca kapanmalı');
  await h.drawLine(page, 0, h.line(100, 300, 600, 300));
  let n = await h.cur(page);
  assert.strictEqual(n.pages[0].strokes.at(-1).width, 12);

  // Fosforlu ve silginin kendi aralıkları ve kendi değerleri var.
  await page.click('.tool[data-tool="highlighter"]');
  assert.strictEqual(await page.textContent('#width-value'), '180');
  await page.click('#btn-width');
  assert.strictEqual(await page.textContent('#wp-range'), '40 – 600');
  await page.click('.wp-chip:text-is("350")');
  await page.click('.tool[data-tool="eraser"]');
  assert.strictEqual(await page.textContent('#wp-title'), 'Silgi boyutu');
  assert.strictEqual(await page.textContent('#width-value'), '140');
  await page.screenshot({ path: `${h.OUT}/11-kalinlik-silgi.png` });
  await page.keyboard.press('Escape');
  assert.ok(!(await page.isVisible('#width-pop')), 'Esc ile kapanmalı');
  await page.click('.tool[data-tool="pen"]');
  assert.strictEqual(await page.textContent('#width-value'), '120', 'kalem değeri korunmalı');

  // Uygulama kapatılıp açılınca kalınlıklar hatırlanır.
  await page.waitForTimeout(900);
  await h.closeApp(app);
  ({ app, page, errors } = await h.launch(dir));
  await page.click('.tool[data-tool="pen"]');
  assert.strictEqual(await page.textContent('#width-value'), '120');
  await page.click('.tool[data-tool="highlighter"]');
  assert.strictEqual(await page.textContent('#width-value'), '350');
  assert.deepStrictEqual(errors, []);
  await h.closeApp(app);
});
