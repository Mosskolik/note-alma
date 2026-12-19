// Tablette kalınlık seçici: dokunarak açma, sayı ile 200 verme, ön izleme, kalemle çizilen çizginin kalınlığı,
// dikey ekranda panelin ekrana sığması, geri tuşuyla kapanma, uygulama yeniden açılınca hatırlanma.
const test = require('node:test');
const assert = require('node:assert');
const h = require('./yardimci');

test.after(async () => {
  for (const x of [...h.open]) await h.close(x);
});

const inView = (page) =>
  page.$eval('#width-pop', (p) => {
    const r = p.getBoundingClientRect();
    return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
  });

for (const [name, size] of [['yatay', { width: 1280, height: 800 }], ['dikey', { width: 800, height: 1280 }]]) {
  test(`${name} tablet: kalınlık paneli, sayı değeri ve ön izleme`, async () => {
    const x = await h.launch(size);
    const { page } = x;
    await h.newNote(page);
    await page.tap('.tool[data-tool="pen"]');
    await page.tap('#btn-width');
    assert.ok(await page.isVisible('#width-pop'), 'panel açılmalı');
    assert.ok(await inView(page), 'panel ekranın içinde olmalı');
    // Dokunma hedefleri parmakla basılabilecek büyüklükte.
    const chipH = await page.$eval('.wp-chip', (b) => b.getBoundingClientRect().height);
    const stepH = await page.$eval('#wp-plus', (b) => b.getBoundingClientRect().height);
    assert.ok(chipH >= 36 && stepH >= 40, `düğmeler büyük olmalı (${chipH}, ${stepH})`);

    // Önizleme tuvali boş değil ve değerle birlikte kalınlaşıyor.
    const ink = () =>
      page.$eval('#width-preview', (c) => {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 300) n++;
        return n;
      });
    const before = await ink();
    await page.tap('#width-num');
    await page.fill('#width-num', '200');
    await page.tap('#wp-done');
    assert.ok(!(await page.isVisible('#width-pop')), 'Tamam paneli kapatmalı');
    assert.strictEqual(await page.textContent('#width-value'), '200');
    await page.tap('#btn-width');
    const after = await ink();
    assert.ok(after > before * 3, `ön izleme kalınlaşmalı (${before} → ${after})`);
    await page.screenshot({ path: `${h.OUT}/03-kalinlik-${name}.png` });

    // Android geri tuşu paneli kapatır, notu kapatmaz.
    assert.strictEqual(await page.evaluate(() => window.__murekkepBack()), true);
    assert.ok(!(await page.isVisible('#width-pop')));
    assert.ok(await page.isVisible('#editor'));

    // Kalemle çizilen çizgi seçilen kalınlıkta.
    await h.gesture(page, 0, [{ id: 41, type: 'pen', pts: h.line(100, 300, 500, 300, 20, 0.5) }]);
    const n = await h.cur(page);
    assert.strictEqual(n.pages[0].strokes.at(-1).width, 20);

    // Yeniden açılınca hatırlanır.
    await page.waitForTimeout(700);
    await h.reload(x);
    await page.tap('.tool[data-tool="pen"]').catch(() => {});
    assert.strictEqual(await page.evaluate(() => window.__murekkep.ed.penWidth), 20);
    await h.close(x);
  });
}

test('son hareket olayları gelmese de çizgi kalemin kalktığı yere kadar uzanır', async () => {
  const x = await h.launch({ width: 1280, height: 800 });
  const { page } = x;
  await h.newNote(page);
  await page.tap('.tool[data-tool="pen"]');
  // Yavaş cihaz taklidi: yalnız ilk 4 hareket gelir, kalem 400 birim ileride kalkar.
  await page.evaluate(() => {
    const ov = document.querySelector('.page .overlay');
    const r = ov.getBoundingClientRect();
    const z = window.__murekkep.ed.zoom;
    const mk = (type, X, p) => new PointerEvent(type, { bubbles: true, pointerId: 51, pointerType: 'pen', isPrimary: true,
      clientX: r.left + X * z, clientY: r.top + 300 * z, pressure: p, buttons: type === 'pointerup' ? 0 : 1, button: type === 'pointermove' ? -1 : 0 });
    ov.dispatchEvent(mk('pointerdown', 100, 0.6));
    for (const X of [105, 110, 115, 120]) ov.dispatchEvent(mk('pointermove', X, 0.6));
    ov.dispatchEvent(mk('pointerup', 500, 0));
  });
  const s = (await h.cur(page)).pages[0].strokes.at(-1);
  const xs = s.points.map((p) => p[0]);
  assert.ok(Math.max(...xs) - Math.min(...xs) >= 399, 'çizgi kalkış noktasına kadar uzanmalı');
  assert.ok(s.points.at(-1)[2] > 0, 'son noktanın basıncı sıfır olmamalı');
  await h.close(x);
});
