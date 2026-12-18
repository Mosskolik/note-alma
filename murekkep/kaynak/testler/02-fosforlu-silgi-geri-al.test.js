// Fosforlu kalem, iki tür silgi, geri al / yinele.
const test = require('node:test');
const assert = require('node:assert');
const h = require('./yardimci');

test('fosforlu kalem, silgi, geri al ve yinele', async () => {
  const { app, page, errors } = await h.launch(h.tempDir('silgi'));
  await h.newNote(page);
  await page.click('.tool[data-tool="pen"]');
  await h.drawLine(page, 0, h.line(100, 200, 600, 200));
  await h.drawLine(page, 0, h.line(100, 300, 600, 300));

  // Fosforlu kalem: yarı saydam çizer.
  await page.click('.tool[data-tool="highlighter"]');
  await h.drawLine(page, 0, h.line(100, 450, 600, 450), 'mouse');
  let n = await h.cur(page);
  assert.strictEqual(n.pages[0].strokes.length, 3);
  const hl = n.pages[0].strokes[2];
  assert.strictEqual(hl.tool, 'highlighter');
  assert.strictEqual(hl.width, 18);
  const hs = await h.inkStats(page, 0, 'ink', [300, 440, 20, 20]);
  console.log('fosforlu ortalama saydamlık (0-255):', Math.round(hs.avgAlpha));
  assert.ok(hs.painted > 50 && hs.avgAlpha < 140, 'fosforlu kalem yarı saydam olmalı');

  // Çizgi silgisi: dokunduğu çizgiyi bütünüyle siler.
  await page.click('.tool[data-tool="eraser"]');
  await h.drawLine(page, 0, h.line(350, 190, 350, 210, 4), 'mouse');
  n = await h.cur(page);
  assert.strictEqual(n.pages[0].strokes.length, 2, 'ilk çizgi silinmeli');
  assert.ok(!n.pages[0].strokes.some((s) => s.points[0][1] === 200));

  // Alan silgisi: yalnız dokunduğu kısmı siler, çizgi ikiye bölünür.
  await page.selectOption('#eraser-mode', 'area');
  await h.drawLine(page, 0, h.line(350, 290, 350, 310, 4), 'mouse');
  n = await h.cur(page);
  const at300 = n.pages[0].strokes.filter((s) => s.points[0][1] === 300);
  assert.strictEqual(at300.length, 2, 'çizgi ikiye bölünmeli');
  assert.strictEqual((await h.inkStats(page, 0, 'ink', [345, 295, 10, 10])).painted, 0, 'silinen yer boş olmalı');
  assert.ok((await h.inkStats(page, 0, 'ink', [150, 295, 10, 10])).painted > 0, 'kalan kısım durmalı');
  await page.screenshot({ path: h.OUT + '/02-silgi.png' });

  // Geri al (düğme) iki kez: iki silme geri gelir.
  await page.click('#btn-undo');
  await page.click('#btn-undo');
  n = await h.cur(page);
  assert.strictEqual(n.pages[0].strokes.length, 3);
  // Yinele (Ctrl+Y): ilk silme yeniden yapılır.
  await page.locator('#pages-scroll').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+y');
  n = await h.cur(page);
  assert.strictEqual(n.pages[0].strokes.length, 2);
  // Ctrl+Z ile tekrar geri al.
  await page.keyboard.press('Control+z');
  assert.strictEqual((await h.cur(page)).pages[0].strokes.length, 3);
  // Metin yazımı da geri alınır.
  await page.click('.tool[data-tool="text"]');
  await page.click('.page .text-layer', { position: { x: 200, y: 80 } });
  await page.keyboard.type('geri alınacak yazı');
  await page.waitForTimeout(900);
  await page.click('#btn-undo');
  assert.doesNotMatch((await h.cur(page)).pages[0].html, /geri alınacak/);
  await page.click('#btn-redo');
  assert.match((await h.cur(page)).pages[0].html, /geri alınacak/);
  assert.deepStrictEqual(errors, []);
  await h.closeApp(app);
});
