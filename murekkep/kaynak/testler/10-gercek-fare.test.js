// Gerçek fare hareketleriyle çizim ve seçim (Playwright fareyi gerçekten hareket ettirir).
const test = require('node:test');
const assert = require('node:assert');
const h = require('./yardimci');

test('fareyle çiz, fareyle kement seçip sürükle, kısayol tuşları', async () => {
  const { app, page, errors } = await h.launch(h.tempDir('fare'));
  await h.newNote(page);
  await page.keyboard.press('Escape');
  await page.click('#note-title');
  await page.click('.tool[data-tool="pen"]');
  const box = await page.locator('.page .overlay').first().boundingBox();
  const z = await page.evaluate(() => window.__murekkep.ed.zoom);
  const at = (x, y) => [box.x + x * z, box.y + y * z];
  await page.mouse.move(...at(150, 250));
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) await page.mouse.move(...at(150 + i * 20, 250 + Math.sin(i / 3) * 30));
  await page.mouse.up();
  let n = await h.cur(page);
  assert.strictEqual(n.pages[0].strokes.length, 1);
  assert.ok(n.pages[0].strokes[0].points.length >= 15);
  assert.ok(n.pages[0].strokes[0].points.every((p) => p[2] === 0.5), 'farede basınç sabit 0.5');

  // Klavye kısayolu: S = seçim aracı.
  await page.locator('#pages-scroll').click({ position: { x: 3, y: 3 } });
  await page.keyboard.press('s');
  assert.strictEqual(await page.getAttribute('.tool.active', 'data-tool'), 'select');
  // Fareyle kement çiz.
  const poly = [[120, 190], [600, 190], [600, 320], [120, 320], [120, 192]];
  await page.mouse.move(...at(...poly[0]));
  await page.mouse.down();
  for (const p of poly.slice(1)) await page.mouse.move(...at(...p), { steps: 6 });
  await page.mouse.up();
  await page.waitForSelector('.sel-bar');
  // Seçimi sürükle.
  await page.mouse.move(...at(300, 250));
  await page.mouse.down();
  await page.mouse.move(...at(300, 450), { steps: 8 });
  await page.mouse.up();
  n = await h.cur(page);
  assert.strictEqual(n.pages[0].strokes[0].points[0][1], 450);
  // Ctrl+Z geri alır.
  await page.keyboard.press('Control+z');
  n = await h.cur(page);
  assert.strictEqual(n.pages[0].strokes[0].points[0][1], 250);
  // E = silgi; fareyle üstünden geç.
  await page.keyboard.press('e');
  await page.mouse.move(...at(250, 150));
  await page.mouse.down();
  await page.mouse.move(...at(250, 350), { steps: 10 });
  await page.mouse.up();
  assert.strictEqual((await h.cur(page)).pages[0].strokes.length, 0);
  // Ctrl+N yeni not.
  await page.keyboard.press('Control+n');
  assert.strictEqual(await page.locator('#note-list .note-card').count(), 2);
  assert.deepStrictEqual(errors, []);
  await h.closeApp(app);
});
