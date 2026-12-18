// Klavyeyle biçimli metin ve yapılacaklar listesi.
const test = require('node:test');
const assert = require('node:assert');
const h = require('./yardimci');

test('biçimli metin, listeler, yapılacaklar listesi, güvenli yapıştırma', async () => {
  const dir = h.tempDir('metin');
  let { app, page, errors } = await h.launch(dir);
  await h.newNote(page);
  assert.ok(await page.isVisible('#text-toolbar'), 'yeni notta metin araç çubuğu açık olmalı');
  await page.click('.page .text-layer', { position: { x: 200, y: 80 } });
  await page.keyboard.type('Kalın ');
  // Kalın: düğmeyle aç, yaz, kapat.
  await page.click('.fmt[data-cmd="bold"]');
  await page.keyboard.type('önemli');
  await page.click('.fmt[data-cmd="bold"]');
  await page.keyboard.type(' ve ');
  await page.click('.fmt[data-cmd="italic"]');
  await page.keyboard.type('eğik');
  await page.click('.fmt[data-cmd="italic"]');
  await page.keyboard.press('Enter');
  // Seçili yazıyı altı çizili, mavi ve büyük yap.
  await page.keyboard.type('altı çizili mavi');
  await page.keyboard.press('Shift+Home');
  await page.click('.fmt[data-cmd="underline"]');
  await page.evaluate(() => {
    const i = document.getElementById('text-color');
    i.value = '#1f4fbf';
    i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.selectOption('#font-size', '5');
  await page.click('.page .text-layer', { position: { x: 600, y: 120 } });
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Enter');
  // Madde listesi.
  await page.click('.fmt[data-cmd="insertUnorderedList"]');
  await page.keyboard.type('madde bir');
  await page.keyboard.press('Enter');
  await page.keyboard.type('madde iki');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  // Yapılacaklar listesi.
  await page.click('#btn-checklist');
  await page.keyboard.type('Faturayı öde');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Annemi ara');
  const items = await page.$$('.text-layer ul.checklist li');
  assert.strictEqual(items.length, 2);
  // İlk maddenin kutusuna tıkla: işaretlenir ve üstü çizilir.
  const box = await items[0].boundingBox();
  await page.mouse.click(box.x + 8, box.y + box.height / 2);
  assert.strictEqual(await items[0].getAttribute('data-checked'), 'true');
  assert.strictEqual(await items[1].getAttribute('data-checked'), 'false');
  const deco = await items[0].evaluate((e) => getComputedStyle(e).textDecorationLine);
  assert.strictEqual(deco, 'line-through');

  // Zararlı içerik yapıştırma: betik ve resim atılır, yazı kalır.
  await page.click('.text-layer ul.checklist li:last-child', { position: { x: 200, y: 10 } });
  await page.keyboard.press('End');
  await page.evaluate(() => {
    const dt = new DataTransfer();
    const bad = '<b>yapıştırılan</b><img src=x onerror="window.__hack=1"><scr' + 'ipt>window.__hack=2</scr' + 'ipt>';
    dt.setData('text/html', bad);
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(900);
  let html = (await h.cur(page)).pages[0].html;
  console.log('kaydedilen HTML:', html);
  assert.match(html, /<b>önemli<\/b>/);
  assert.match(html, /<i>eğik<\/i>/);
  assert.match(html, /<u>/);
  assert.match(html, /color="#1f4fbf"|color: rgb\(31, 79, 191\)/i);
  assert.match(html, /<font[^>]*size="5"|font-size/);
  assert.match(html, /<ul><li>(<[^>]+>)*madde bir(<\/[a-z]+>)*<\/li><li>(<[^>]+>)*madde iki(<\/[a-z]+>)*<\/li><\/ul>/);
  assert.match(html, /<ul class="checklist"><li data-checked="true">Faturayı öde<\/li><li data-checked="false">Annemi ara/);
  assert.match(html, /yapıştırılan/);
  assert.doesNotMatch(html, /<img|<script|onerror/);
  assert.strictEqual(await page.evaluate(() => window.__hack), undefined);
  await page.screenshot({ path: h.OUT + '/04-metin.png' });
  // Chromium, zararlı onerror özniteliği ayrıştırılırken güvenlik kuralının (CSP) onu engellediğini kayda yazar; başka hata olmamalı.
  assert.deepStrictEqual(errors.filter((e) => !/Content Security Policy/.test(e)), []);
  await h.closeApp(app);

  ({ app, page, errors } = await h.launch(dir));
  html = await page.innerHTML('.page .text-layer');
  assert.match(html, /data-checked="true">Faturayı öde/);
  await h.closeApp(app);
});
