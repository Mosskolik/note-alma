// Tablet yerleşimi (yatay/dikey), geri tuşu, kayıtların kalıcılığı, resim, PDF, ses, dışa aktarma, yedek.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { PDFDocument, StandardFonts, rgb } = require(require.resolve('pdf-lib', { paths: [path.resolve(__dirname, '../../kaynak')] }));
const h = require('./yardimci');

test.after(async () => {
  for (const x of [...h.open]) await h.close(x);
});

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'murekkep-android-'));
const ICON = path.resolve(__dirname, '../../kaynak/app/icon.png');

async function makePdf(file) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 2; i++) {
    const p = pdf.addPage([595, 842]);
    p.drawRectangle({ x: 40, y: 700, width: 515, height: 100, color: rgb(0.1, 0.3, 0.7) });
    p.drawText('Deneme PDF sayfa ' + i, { x: 60, y: 600, size: 32, font });
  }
  fs.writeFileSync(file, await pdf.save());
}

const sidebarLeft = (page) => page.$eval('#sidebar', (s) => s.getBoundingClientRect().right);

test('yatay tablet: kenar menü çekmece, büyük dokunma düğmeleri', async () => {
  const x = await h.launch({ width: 1280, height: 800 });
  const { page } = x;
  assert.ok((await sidebarLeft(page)) <= 0, 'kenar menü başta gizli olmalı');
  assert.ok(await page.isVisible('#btn-drawer'), '☰ düğmesi görünmeli');
  await h.openDrawer(page);
  await page.screenshot({ path: h.OUT + '/02-cekmece.png' });
  // Arka plana dokununca kapanır.
  await page.mouse.click(1200, 400);
  await page.waitForFunction(() => document.querySelector('#sidebar').getBoundingClientRect().right <= 0);
  // Not listesi ve düzenleyici yan yana.
  await h.newNote(page);
  assert.ok(await page.isVisible('#listpane'));
  assert.ok(await page.isVisible('#editor'));
  assert.strictEqual(await page.getAttribute('.tool.active', 'data-tool'), 'pen', 'tablette yeni not kalemle başlamalı');
  // Dokunmaya uygun boyutlar.
  const tb = await page.$eval('.tool[data-tool="pen"]', (b) => b.getBoundingClientRect().height);
  assert.ok(tb >= 44, 'araç düğmeleri parmakla basılacak kadar büyük olmalı: ' + tb);
  // Araç çubuğu ekrana sığmalı (yatay taşma yok).
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 0, 'sayfa yatay taşmamalı');
  await page.click('.tool[data-tool="pen"]');
  await h.gesture(page, 0, [{ id: 1, type: 'pen', pts: h.line(120, 160, 520, 180, 24, 0.2, 0.9) }]);
  await h.gesture(page, 0, [{ id: 1, type: 'pen', pts: h.line(120, 230, 420, 300, 24, 0.9, 0.3) }]);
  await page.waitForTimeout(700);
  await page.screenshot({ path: h.OUT + '/02-yatay.png' });
  // Tablet dikeye döndürülünce sayfa yeni genişliğe sığdırılır, çizgiler korunur.
  await page.setViewportSize({ width: 800, height: 1280 });
  await page.waitForTimeout(500);
  const pw = await page.$eval('.page .overlay', (o) => o.getBoundingClientRect().width);
  assert.ok(pw <= 800 && pw > 600, 'döndürünce sayfa ekrana sığmalı: ' + pw);
  assert.strictEqual((await h.cur(page)).pages[0].strokes.length, 2);
  assert.deepStrictEqual(x.errors, []);
  await h.close(x);
});

test('dikey tablet: tek sütun; not açılınca liste gizlenir, geri tuşu listeye döner', async () => {
  const x = await h.launch({ width: 800, height: 1280 });
  const { page } = x;
  await h.newNote(page);
  assert.ok(await page.isVisible('#editor-pane'), 'yeni not düzenleyicide açılmalı');
  assert.ok(!(await page.isVisible('#listpane')), 'dikeyde liste gizlenmeli');
  const z = await page.evaluate(() => window.__murekkep.ed.zoom);
  assert.ok(z >= 0.85, 'sayfa ekran genişliğine sığdırılmalı: ' + z);
  await page.click('.tool[data-tool="pen"]');
  await h.gesture(page, 0, [{ id: 1, type: 'pen', pts: h.line(100, 150, 600, 170, 24, 0.3, 0.9) }]);
  await page.fill('#note-title', 'Dikey not');
  await page.waitForTimeout(700);
  await page.screenshot({ path: h.OUT + '/02-dikey-not.png' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 0, 'dikeyde sayfa yatay taşmamalı');

  // Android geri tuşu (uygulamanın geri işleyicisi) listeye döner.
  assert.strictEqual(await page.evaluate(() => window.__murekkepBack()), true);
  assert.ok(await page.isVisible('#listpane'));
  assert.ok(!(await page.isVisible('#editor-pane')));
  await page.screenshot({ path: h.OUT + '/02-dikey-liste.png' });
  // Kapatacak bir şey yoksa false (uygulama arka plana alınır).
  assert.strictEqual(await page.evaluate(() => window.__murekkepBack()), false);
  // Listeden nota dokununca açılır; ← düğmesi de geri götürür.
  await page.click('.note-card');
  assert.ok(await page.isVisible('#editor-pane'));
  await page.click('#btn-back');
  assert.ok(await page.isVisible('#listpane'));
  // Çekmece açıkken geri tuşu çekmeceyi kapatır.
  await page.click('#btn-drawer');
  assert.strictEqual(await page.evaluate(() => window.__murekkepBack()), true);
  assert.ok(!(await page.evaluate(() => document.body.classList.contains('drawer-open'))));
  assert.deepStrictEqual(x.errors, []);
  await h.close(x);
});

test('kayıt kalıcı: resim, PDF ve ses eklenir; uygulama yeniden açılınca hepsi yerinde', async () => {
  const x = await h.launch();
  const { page } = x;
  const pdfFile = path.join(tmp, 'ders-notu.pdf');
  await makePdf(pdfFile);

  await h.newNote(page);
  await page.fill('#note-title', 'Kalıcı not');
  await page.click('.tool[data-tool="pen"]');
  await h.gesture(page, 0, [{ id: 1, type: 'pen', pts: h.line(100, 600, 500, 640, 20, 0.3, 0.8) }]);

  // Resim (Android dosya seçicisi).
  await h.pickWith(page, '#btn-image', ICON);
  await page.waitForSelector('.page .img-layer img');
  await page.waitForFunction(() => document.querySelector('.page .img-layer img').naturalWidth === 256);

  // Ses kaydı (sahte mikrofon).
  await page.click('#btn-record');
  await page.waitForSelector('#rec-indicator');
  await page.waitForTimeout(1500);
  await page.click('#btn-record');
  await page.waitForSelector('.audio-item');
  let n = await h.cur(page);
  assert.strictEqual(n.audio.length, 1);
  const noteId = n.id;

  // PDF aç.
  await h.openDrawer(page);
  await h.pickWith(page, '#btn-open-pdf', pdfFile);
  await page.waitForFunction(() => window.__murekkep.current() && window.__murekkep.current().title === 'ders-notu');
  n = await h.cur(page);
  assert.strictEqual(n.pages.length, 2);
  await page.waitForFunction(() => {
    const c = document.querySelector('.page canvas.bg');
    const s = c.width / 794;
    const d = c.getContext('2d').getImageData(Math.round(200 * s), Math.round(90 * s), 1, 1).data;
    return d[2] > 120 && d[0] < 80;
  }, null, { timeout: 15000 });
  await h.gesture(page, 1, [{ id: 1, type: 'pen', pts: h.line(100, 500, 500, 520, 20, 0.4, 0.8) }]);
  await page.waitForTimeout(800);

  // Uygulama arka plana atılır (kayıtlar hemen yazılır) ve yeniden açılır.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(300);
  await h.reload(x);
  const titles = await page.evaluate(() => [...window.__murekkep.state.notes.values()].map((m) => m.title).sort());
  assert.deepStrictEqual(titles, ['Kalıcı not', 'ders-notu']);
  const pdfNote = await page.evaluate(() => [...window.__murekkep.state.notes.values()].find((m) => m.title === 'ders-notu'));
  assert.strictEqual(pdfNote.pages[1].strokes.length, 1, 'PDF üzerine yazılan kalmalı');

  await page.evaluate((id) => window.__murekkep.selectNote(id), noteId);
  n = await h.cur(page);
  assert.strictEqual(n.pages[0].strokes.length, 1);
  assert.strictEqual(n.pages[0].images.length, 1);
  await page.waitForFunction(() => document.querySelector('.page .img-layer img').naturalWidth === 256, null, { timeout: 5000 });
  const dur = await page.$eval('.audio-item audio', (au) =>
    new Promise((res) => {
      if (au.readyState >= 1) return res(au.duration);
      au.addEventListener('loadedmetadata', () => res(au.duration), { once: true });
      au.addEventListener('error', () => res('hata'), { once: true });
    }),
  );
  assert.notStrictEqual(dur, 'hata', 'ses kaydı yeniden açılınca da çalınabilmeli');
  await page.screenshot({ path: h.OUT + '/02-yeniden-acilis.png' });
  assert.deepStrictEqual(x.errors, []);
  await h.close(x);
});

test('dışa aktarma Belgeler/MurekkepNot klasörüne, üzerine yazmadan; yedek al ve geri yükle; koyu tema', async () => {
  const x = await h.launch();
  const { page } = x;
  await h.newNote(page);
  await page.fill('#note-title', 'Rapor');
  await page.click('.tool[data-tool="pen"]');
  await h.gesture(page, 0, [{ id: 1, type: 'pen', pts: h.line(100, 200, 500, 220, 20) }]);

  const exportAs = async (act) => {
    await page.evaluate(() => (document.querySelector('#toast').hidden = true));
    await page.click('#btn-more');
    await page.click(`#more-menu [data-act="${act}"]`);
    await page.waitForFunction(() => /Kaydedildi/.test(document.querySelector('#toast').textContent) && !document.querySelector('#toast').hidden, null, { timeout: 20000 });
    return page.textContent('#toast');
  };
  assert.match(await exportAs('export-pdf'), /Belgeler\/MurekkepNot\/Rapor\.pdf/);
  assert.match(await exportAs('export-pdf'), /Belgeler\/MurekkepNot\/Rapor \(2\)\.pdf/, 'aynı adlı dosyanın üzerine yazılmamalı');
  assert.match(await exportAs('export-png'), /Belgeler\/MurekkepNot\/Rapor\.png/);

  // Yedek al.
  await h.openDrawer(page);
  await page.evaluate(() => (document.querySelector('#toast').hidden = true));
  await page.click('#btn-backup');
  await page.waitForFunction(() => /Yedek kaydedildi: Belgeler\/MurekkepNot\/murekkep-yedek-/.test(document.querySelector('#toast').textContent));

  // Başka bir yedek dosyasını geri yükle (aynı kimlikli not varsa üzerine yazılmaz, yeni kimlikle eklenir).
  const n = await h.cur(page);
  const backup = {
    kind: 'murekkep-not-yedek', version: 1, createdAt: new Date().toISOString(),
    meta: { folders: [{ id: 'k1', name: 'Dersler' }], settings: {} },
    notes: [{ ...n, title: 'Yedekten gelen' }, { ...n, id: 'yeniNot1', title: 'İkinci yedek notu', folderId: 'k1' }],
    assets: {},
  };
  const bf = path.join(tmp, 'yedek.mnyedek');
  fs.writeFileSync(bf, JSON.stringify(backup));
  await h.pickWith(page, '#btn-restore', bf);
  await page.waitForSelector('#modal:not([hidden])');
  await page.click('#modal-ok');
  await page.waitForFunction(() => /2 not geri yüklendi/.test(document.querySelector('#toast').textContent));
  const titles = await page.evaluate(() => [...window.__murekkep.state.notes.values()].map((m) => m.title).sort());
  assert.deepStrictEqual(titles, ['Rapor', 'Yedekten gelen', 'İkinci yedek notu'].sort());
  const folders = await page.evaluate(() => window.__murekkep.state.meta.folders.map((f) => f.name));
  assert.deepStrictEqual(folders, ['Dersler']);

  // Koyu tema.
  await h.openDrawer(page);
  await page.click('#btn-theme');
  await page.mouse.click(1200, 400);
  await page.waitForFunction(() => document.querySelector('#sidebar').getBoundingClientRect().right <= 0);
  assert.ok(await page.evaluate(() => document.body.classList.contains('dark')));
  await page.waitForTimeout(400);
  await page.screenshot({ path: h.OUT + '/02-koyu.png' });
  assert.deepStrictEqual(x.errors, []);
  await h.close(x);
});
