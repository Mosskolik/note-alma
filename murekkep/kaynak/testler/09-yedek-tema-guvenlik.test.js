// Yedek alma ve geri yükleme, koyu tema, güvenlik ayarları, internetsiz çalışma.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const h = require('./yardimci');

test('yedek al, başka bir bilgisayarda (boş veri) geri yükle; mevcut notlar silinmez', async () => {
  const dirA = h.tempDir('yedekA');
  const out = h.tempDir('yedekdosya');
  let { app, page, errors } = await h.launch(dirA);
  await h.newNote(page);
  await page.fill('#note-title', 'Yedeklenecek not');
  await page.click('.page .text-layer', { position: { x: 200, y: 80 } });
  await page.keyboard.type('Bu yazı yedekte olmalı');
  await page.fill('#tag-input', 'arşiv');
  await page.keyboard.press('Enter');
  await page.click('#btn-new-folder');
  await h.modalOk(page, 'Okul');
  await page.selectOption('#note-folder', { label: '📁 Okul' });
  await h.setDialog(app, { open: path.join(h.ROOT, 'app', 'icon.png'), saveDir: out });
  await page.click('#btn-image');
  await page.waitForSelector('.page .img-layer img');
  await page.waitForTimeout(700);
  await page.click('#btn-backup');
  await page.waitForFunction(() => /Yedek kaydedildi/.test(document.getElementById('toast').textContent));
  const files = fs.readdirSync(out).filter((f) => f.endsWith('.mnyedek'));
  assert.strictEqual(files.length, 1);
  const backupFile = path.join(out, files[0]);
  const b = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
  assert.strictEqual(b.kind, 'murekkep-not-yedek');
  assert.strictEqual(b.notes.length, 1);
  assert.strictEqual(Object.keys(b.assets).length, 1, 'resim yedeğe girmeli');
  console.log('yedek dosyası:', files[0], fs.statSync(backupFile).size, 'bayt');
  assert.deepStrictEqual(errors, []);
  await h.closeApp(app);

  // Boş bir veri klasörüyle aç: içinde kendi notu olsun, sonra yedeği geri yükle.
  const dirB = h.tempDir('yedekB');
  ({ app, page, errors } = await h.launch(dirB));
  await h.newNote(page);
  await page.fill('#note-title', 'B bilgisayarındaki not');
  await page.waitForTimeout(600);
  // Yanlış dosya: anlaşılır hata.
  const bad = path.join(out, 'bozuk.mnyedek');
  fs.writeFileSync(bad, 'bu bir yedek değil');
  await h.setDialog(app, { open: bad });
  await page.click('#btn-restore');
  await page.waitForFunction(() => /yedeği değil/.test(document.getElementById('toast').textContent));
  // Doğru dosya: önce onay sorar.
  await h.setDialog(app, { open: backupFile });
  await page.click('#btn-restore');
  await page.waitForSelector('#modal:not([hidden])');
  assert.match(await page.textContent('#modal-text'), /1 not var[\s\S]*hiçbir not silinmez/);
  await h.modalOk(page);
  await page.waitForFunction(() => /1 not geri yüklendi/.test(document.getElementById('toast').textContent));
  const titles = await page.$$eval('#note-list .note-card .t', (e) => e.map((x) => x.textContent).sort());
  assert.deepStrictEqual(titles, ['B bilgisayarındaki not', 'Yedeklenecek not']);
  assert.deepStrictEqual(await page.$$eval('#folder-list .nav-item .name', (e) => e.map((x) => x.textContent)), ['Okul']);
  await page.click('#note-list .note-card:has-text("Yedeklenecek")');
  assert.strictEqual(await page.textContent('.page .text-layer'), 'Bu yazı yedekte olmalı');
  // Resmin yüklenmesi beklenir (yavaş makinelerde tıklamadan hemen sonra henüz yüklenmemiş olabilir).
  await page.waitForFunction(() => { const e = document.querySelector('.page .img-layer img'); return e && e.complete && e.naturalWidth > 0; }, null, { timeout: 10000 }).catch(() => {});
  assert.strictEqual(await page.$eval('.page .img-layer img', (e) => e.complete && e.naturalWidth), 256, 'resim de geri gelmeli');
  assert.strictEqual(await page.inputValue('#note-folder').then(async (v) => (await page.$eval(`#note-folder option[value="${v}"]`, (o) => o.textContent))), '📁 Okul');
  // Aynı yedeği ikinci kez yüklemek notun üzerine yazmaz, kopya ekler.
  await page.evaluate(() => (document.getElementById('toast').textContent = ''));
  await page.click('#btn-restore');
  await h.modalOk(page);
  await page.waitForFunction(() => /1 not geri yüklendi/.test(document.getElementById('toast').textContent));
  assert.strictEqual(await page.locator('#note-list .note-card').count(), 3);
  assert.deepStrictEqual(errors, []);
  await h.closeApp(app);
});

test('koyu tema açılır ve kapatıp açınca hatırlanır', async () => {
  const dir = h.tempDir('tema');
  let { app, page, errors } = await h.launch(dir);
  await h.newNote(page);
  await page.click('.page .text-layer', { position: { x: 200, y: 80 } });
  await page.keyboard.type('Koyu temada yazı');
  await page.click('.tool[data-tool="pen"]');
  await h.drawLine(page, 0, h.line(150, 300, 600, 300));
  const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.click('#btn-theme');
  assert.ok(await page.evaluate(() => document.body.classList.contains('dark')));
  assert.strictEqual(await page.textContent('#btn-theme'), '☀ Açık tema');
  const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  assert.notStrictEqual(lightBg, darkBg);
  // Siyah mürekkep koyu sayfada açık renkte gösterilir; kayıtlı rengi değişmez.
  const px = await page.evaluate(() => {
    const c = document.querySelector('.page canvas.ink');
    const s = c.width / parseFloat(c.style.width) * window.__murekkep.ed.zoom;
    return [...c.getContext('2d').getImageData(Math.round(300 * s), Math.round(300 * s), 1, 1).data];
  });
  assert.ok(px[0] > 180 && px[3] > 150, 'çizgi koyu temada açık renk görünmeli: ' + px);
  assert.strictEqual((await h.cur(page)).pages[0].strokes[0].color, '#1b1b1b');
  await page.waitForTimeout(500);
  // Pencere kaymamalı; uzun not yalnız sayfa alanında kaydırılmalı.
  const layout = await page.evaluate(() => {
    const sc = document.getElementById('pages-scroll');
    return { winScroll: document.scrollingElement.scrollTop + document.getElementById('app').scrollTop, canScroll: sc.scrollHeight > sc.clientHeight, h: sc.clientHeight };
  });
  assert.deepStrictEqual([layout.winScroll, layout.canScroll], [0, true], JSON.stringify(layout));
  assert.ok(layout.h < 900);
  await page.screenshot({ path: h.OUT + '/09-koyu-tema.png' });
  assert.deepStrictEqual(errors, []);
  await h.closeApp(app);
  ({ app, page } = await h.launch(dir));
  assert.ok(await page.evaluate(() => document.body.classList.contains('dark')), 'tema hatırlanmalı');
  await page.click('#btn-theme');
  await page.waitForTimeout(500);
  await h.closeApp(app);
  ({ app, page } = await h.launch(dir));
  assert.ok(!(await page.evaluate(() => document.body.classList.contains('dark'))));
  await h.closeApp(app);
});

test('güvenlik: sayfa bilgisayara doğrudan erişemez, internete bağlanmaz, arayüz Türkçe', async () => {
  const { app, page, errors } = await h.launch(h.tempDir('guvenlik'));
  const r = await page.evaluate(async () => {
    let net = 'açık';
    try {
      await fetch('https://example.com/', { cache: 'no-store' });
    } catch (e) {
      net = 'engelli';
    }
    return {
      require: typeof window.require,
      process: typeof window.process,
      api: Object.keys(window.murekkepApi).sort(),
      net,
      lang: document.documentElement.lang,
    };
  });
  assert.strictEqual(r.require, 'undefined');
  assert.strictEqual(r.process, 'undefined');
  assert.strictEqual(r.net, 'engelli');
  assert.strictEqual(r.lang, 'tr');
  assert.deepStrictEqual(r.api, ['applyBackup', 'createBackup', 'deleteNoteForever', 'loadAll', 'onFlush', 'openFile', 'readBackup', 'saveAsset', 'saveFile', 'saveMeta', 'saveNote']);
  const prefs = await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    const p = w.webContents.getLastWebPreferences();
    return { ci: p.contextIsolation, ni: p.nodeIntegration, sb: p.sandbox };
  });
  assert.deepStrictEqual(prefs, { ci: true, ni: false, sb: true });
  // Geçersiz not kimliğiyle dosya yolunun dışına yazma denemesi reddedilir.
  const bad = await page.evaluate(() => window.murekkepApi.saveNote({ id: '../../kotu' }).then(() => 'yazdı', (e) => 'reddedildi'));
  assert.strictEqual(bad, 'reddedildi');
  // Arayüzde İngilizce düğme yazısı kalmamış olmalı.
  const texts = await page.$$eval('button, option, label, h2, [placeholder]', (els) => els.map((e) => (e.textContent + ' ' + (e.getAttribute('placeholder') || '')).trim()));
  const english = texts.filter((t) => /\b(New|Save|Delete|Search|Folder|Settings|Cancel|Undo|Redo|Export)\b/.test(t));
  assert.deepStrictEqual(english, []);
  assert.deepStrictEqual(errors.filter((e) => !/example\.com|ERR_BLOCKED/.test(e)), []);
  await h.closeApp(app);
});
