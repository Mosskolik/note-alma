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
