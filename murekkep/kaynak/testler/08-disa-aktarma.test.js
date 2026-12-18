// PDF ve resim (PNG) olarak dışa aktarma.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { PDFDocument } = require('pdf-lib');
const h = require('./yardimci');

// PNG dosyasını Chromium'da açıp verilen bölgedeki koyu piksel sayısını sayar.
async function darkPixelsInPng(page, file, rect) {
  const b64 = fs.readFileSync(file).toString('base64');
  return page.evaluate(
    async ({ b64, rect }) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const s = img.width / 794;
      const d = ctx.getImageData(rect[0] * s, rect[1] * s, rect[2] * s, rect[3] * s).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 200) n++;
      return { n, w: img.width, h: img.height };
    },
    { b64, rect },
  );
}

test('notu PDF ve PNG olarak dışa aktar', async () => {
  const dir = h.tempDir('disa');
  const out = h.tempDir('cikti');
  const { app, page, errors } = await h.launch(dir);
  await h.newNote(page);
  await page.fill('#note-title', 'Dışa aktarma denemesi');
  await page.click('.page .text-layer', { position: { x: 200, y: 80 } });
  await page.click('.fmt[data-cmd="bold"]');
  await page.keyboard.type('BÜYÜK KALIN YAZI DENEMESİ');
  await page.click('.fmt[data-cmd="bold"]');
  await page.click('.tool[data-tool="pen"]');
  await h.drawLine(page, 0, h.line(100, 500, 700, 520, 30, 0.6, 0.9));
  await h.setDialog(app, { open: path.join(h.ROOT, 'app', 'icon.png') });
  await page.click('#btn-image');
  await page.waitForSelector('.page .img-layer img');
  await page.click('#btn-add-page');
  await page.click('.tool[data-tool="highlighter"]');
  await h.drawLine(page, 1, h.line(100, 300, 600, 300));
  await page.waitForTimeout(800);

  await h.setDialog(app, { saveDir: out });
  // PDF
  await page.click('#btn-more');
  await page.click('#more-menu button[data-act="export-pdf"]');
  const pdfFile = path.join(out, 'Dışa aktarma denemesi.pdf');
  await page.waitForFunction(() => /Kaydedildi: /.test(document.getElementById('toast').textContent), null, { timeout: 20000 });
  const bytes = fs.readFileSync(pdfFile);
  assert.strictEqual(bytes.subarray(0, 5).toString(), '%PDF-');
  const pdf = await PDFDocument.load(bytes);
  assert.strictEqual(pdf.getPageCount(), 2, 'PDF iki sayfa olmalı');
  console.log('PDF:', pdfFile, bytes.length, 'bayt,', pdf.getPageCount(), 'sayfa');

  // PNG
  await page.evaluate(() => (document.getElementById('toast').textContent = ''));
  await page.click('#btn-more');
  await page.click('#more-menu button[data-act="export-png"]');
  await page.waitForFunction(() => /Kaydedildi: /.test(document.getElementById('toast').textContent), null, { timeout: 20000 });
  const pngFile = path.join(out, 'Dışa aktarma denemesi.png');
  const png = fs.readFileSync(pngFile);
  assert.deepStrictEqual([...png.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  // Yazı satırı (metin katmanı) resimde görünmeli: başlık bölgesinde koyu piksel olmalı.
  const text = await darkPixelsInPng(page, pngFile, [86, 66, 500, 32]);
  const ink = await darkPixelsInPng(page, pngFile, [100, 490, 600, 40]);
  const empty = await darkPixelsInPng(page, pngFile, [100, 900, 600, 100]);
  console.log('PNG:', text.w + 'x' + text.h, 'yazı pikseli:', text.n, 'kalem pikseli:', ink.n, 'boş bölge:', empty.n);
  assert.ok(text.n > 200, 'metin dışa aktarılmalı');
  assert.ok(ink.n > 200, 'kalem çizgisi dışa aktarılmalı');
  assert.strictEqual(empty.n, 0);
  assert.ok(text.h > text.w * 2.5, 'iki sayfa alt alta olmalı');
  fs.copyFileSync(pngFile, path.join(h.OUT, '08-disa-aktarilan.png'));
  assert.deepStrictEqual(errors, []);
  await h.closeApp(app);
});
