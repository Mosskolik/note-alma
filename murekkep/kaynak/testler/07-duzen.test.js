// Klasörler, etiketler, favoriler, arama, sıralama, çöp kutusu ve geri getirme.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const h = require('./yardimci');

const titles = (page) => page.$$eval('#note-list .note-card .t', (els) => els.map((e) => e.textContent));

async function makeNote(page, title, body) {
  await h.newNote(page);
  await page.fill('#note-title', title);
  await page.click('.page .text-layer', { position: { x: 200, y: 80 } });
  await page.keyboard.type(body);
  await page.waitForTimeout(350); // liste 250 ms içinde güncellenir
}

test('klasör, etiket, favori, arama, sıralama, çöp kutusu', async () => {
  const dir = h.tempDir('duzen');
  let { app, page, errors } = await h.launch(dir);
  await makeNote(page, 'Çarşamba toplantısı', 'bütçe ve plan');
  await makeNote(page, 'Alışveriş', 'süt peynir zeytin');
  await makeNote(page, 'Bahar tatili', 'otel rezervasyonu');
  await page.waitForTimeout(400);

  // Sıralama
  assert.deepStrictEqual(await titles(page), ['Bahar tatili', 'Alışveriş', 'Çarşamba toplantısı'], 'son değiştirilen üstte');
  await page.selectOption('#sort', 'title');
  assert.deepStrictEqual(await titles(page), ['Alışveriş', 'Bahar tatili', 'Çarşamba toplantısı'], 'Türkçe alfabe sırası');
  await page.selectOption('#sort', 'created');
  assert.deepStrictEqual(await titles(page), ['Bahar tatili', 'Alışveriş', 'Çarşamba toplantısı']);
  await page.selectOption('#sort', 'updated');

  // Klasör oluştur, notu klasöre taşı (açık not: Bahar tatili).
  await page.click('#btn-new-folder');
  await h.modalOk(page, 'İş');
  await page.click('#btn-new-folder');
  await h.modalOk(page, 'Kişisel');
  await page.selectOption('#note-folder', { label: '📁 Kişisel' });
  await page.click('#note-list .note-card:has-text("Çarşamba")');
  await page.selectOption('#note-folder', { label: '📁 İş' });
  await page.click('#folder-list .nav-item:has-text("İş")');
  assert.strictEqual(await page.textContent('#list-title'), 'İş');
  assert.deepStrictEqual(await titles(page), ['Çarşamba toplantısı']);
  // Klasörün adını değiştir.
  await page.hover('#folder-list .nav-item:has-text("İş")');
  await page.click('#folder-list .nav-item:has-text("İş") .row-act[title="Adını değiştir"]');
  await h.modalOk(page, 'İş projeleri');
  assert.strictEqual(await page.textContent('#list-title'), 'İş projeleri');
  // Klasör içindeyken yeni not o klasöre girer.
  await makeNote(page, 'Proje planı', 'aşamalar');
  assert.deepStrictEqual((await titles(page)).sort(), ['Proje planı', 'Çarşamba toplantısı'].sort());

  // Etiketler
  await page.fill('#tag-input', 'önemli');
  await page.keyboard.press('Enter');
  await page.fill('#tag-input', '#yapılacak');
  await page.keyboard.press('Enter');
  await page.click('.nav-item[data-filter="all"]');
  await page.click('#note-list .note-card:has-text("Alışveriş")');
  await page.fill('#tag-input', 'önemli');
  await page.keyboard.press('Enter');
  assert.deepStrictEqual(await page.$$eval('#tag-list .nav-item .name', (e) => e.map((x) => x.textContent)), ['önemli', 'yapılacak']);
  await page.click('#tag-list .nav-item[data-tag="önemli"]');
  assert.strictEqual(await page.textContent('#list-title'), '#önemli');
  assert.deepStrictEqual((await titles(page)).sort(), ['Alışveriş', 'Proje planı'].sort());
  // Etiketi kaldır.
  await page.click('#note-list .note-card:has-text("Alışveriş")');
  await page.click('.tag-chip[data-tag="önemli"] button');
  assert.deepStrictEqual(await titles(page), ['Proje planı']);

  // Favoriler
  await page.click('.nav-item[data-filter="all"]');
  await page.click('#note-list .note-card:has-text("Bahar")');
  await page.click('#btn-fav');
  assert.strictEqual(await page.textContent('#btn-fav'), '★');
  await page.click('.nav-item[data-filter="fav"]');
  assert.deepStrictEqual(await titles(page), ['Bahar tatili']);
  assert.strictEqual(await page.textContent('#count-fav'), '1');

  // Arama: başlık, metin içeriği, etiket ve klasör adında.
  await page.click('.nav-item[data-filter="all"]');
  await page.fill('#search', 'zeytin');
  assert.deepStrictEqual(await titles(page), ['Alışveriş']);
  await page.fill('#search', 'TOPLANTI');
  assert.deepStrictEqual(await titles(page), ['Çarşamba toplantısı']);
  await page.fill('#search', 'yapılacak');
  assert.deepStrictEqual(await titles(page), ['Proje planı']);
  await page.fill('#search', 'kişisel');
  assert.deepStrictEqual(await titles(page), ['Bahar tatili']);
  await page.fill('#search', 'olmayan kelime');
  assert.match(await page.textContent('#note-list'), /eşleşen not yok/);
  await page.fill('#search', '');

  // Çöp kutusu: sil → çöpte → geri getir; kalıcı sil onay ister.
  await page.click('#note-list .note-card:has-text("Alışveriş")');
  await page.click('#btn-more');
  await page.click('#more-menu button[data-act="delete"]');
  assert.ok(!(await titles(page)).includes('Alışveriş'));
  assert.ok(await page.isVisible('#empty-editor'));
  await page.click('.nav-item[data-filter="trash"]');
  assert.deepStrictEqual(await titles(page), ['Alışveriş']);
  // Çöpteki not açılır ama düzenlenemez.
  await page.click('#note-list .note-card:has-text("Alışveriş")');
  assert.ok(await page.isVisible('#trash-banner'));
  assert.ok(await page.isHidden('#toolbar'));
  assert.strictEqual(await page.getAttribute('.page .text-layer', 'contenteditable'), 'false');
  await page.click('#note-list .note-card .trash-acts button:has-text("Geri getir")');
  assert.match(await page.textContent('#note-list'), /Çöp kutusu boş/);
  await page.click('.nav-item[data-filter="all"]');
  assert.ok((await titles(page)).includes('Alışveriş'));

  // Kalıcı silme: Vazgeç → not durur; Evet → dosyası silinir.
  await page.click('#note-list .note-card:has-text("Proje")');
  const projectId = (await h.cur(page)).id;
  await page.click('#btn-more');
  await page.click('#more-menu button[data-act="delete"]');
  await page.click('.nav-item[data-filter="trash"]');
  await page.click('#note-list .trash-acts .del');
  await page.click('#modal-cancel');
  assert.deepStrictEqual(await titles(page), ['Proje planı']);
  await page.click('#note-list .trash-acts .del');
  await h.modalOk(page);
  assert.match(await page.textContent('#note-list'), /Çöp kutusu boş/);
  assert.ok(!fs.existsSync(path.join(dir, 'veri', 'notlar', projectId + '.json')));

  // Çöpü boşalt.
  await page.click('.nav-item[data-filter="all"]');
  await page.click('#note-list .note-card:has-text("Bahar")');
  await page.click('#btn-more');
  await page.click('#more-menu button[data-act="delete"]');
  await page.click('.nav-item[data-filter="trash"]');
  await page.click('#btn-empty-trash');
  assert.match(await page.textContent('#modal-text'), /1 not kalıcı olarak silinsin mi/);
  await h.modalOk(page);
  assert.match(await page.textContent('#note-list'), /Çöp kutusu boş/);

  // Klasör silme: içindeki not silinmez, klasörsüz olur.
  await page.hover('#folder-list .nav-item:has-text("İş projeleri")');
  await page.click('#folder-list .nav-item:has-text("İş projeleri") .row-act[title="Klasörü sil"]');
  assert.match(await page.textContent('#modal-text'), /İçindeki 1 not silinmez/);
  await h.modalOk(page);
  await page.click('.nav-item[data-filter="all"]');
  assert.deepStrictEqual((await titles(page)).sort(), ['Alışveriş', 'Çarşamba toplantısı'].sort());
  await page.screenshot({ path: h.OUT + '/07-duzen.png' });
  assert.deepStrictEqual(errors, []);
  await h.closeApp(app);

  // Yeniden açılış: klasörler, favori olmayanlar, sıralama ayarı korunur.
  ({ app, page, errors } = await h.launch(dir));
  assert.deepStrictEqual(await page.$$eval('#folder-list .nav-item .name', (e) => e.map((x) => x.textContent)), ['Kişisel']);
  assert.deepStrictEqual((await titles(page)).sort(), ['Alışveriş', 'Çarşamba toplantısı'].sort());
  await h.closeApp(app);
});

test('30 günden eski çöp kutusu notları kendiliğinden silinir', async () => {
  const dir = h.tempDir('eski');
  fs.mkdirSync(path.join(dir, 'veri', 'notlar'), { recursive: true });
  const old = Date.now() - 31 * 86400000;
  const mk = (id, deletedAt) => ({ id, title: id, folderId: null, tags: [], favorite: false, template: 'lined', createdAt: old, updatedAt: old, deletedAt, pages: [], audio: [] });
  fs.writeFileSync(path.join(dir, 'veri', 'notlar', 'eskicop.json'), JSON.stringify(mk('eskicop', old)));
  fs.writeFileSync(path.join(dir, 'veri', 'notlar', 'yenicop.json'), JSON.stringify(mk('yenicop', Date.now() - 86400000)));
  const { app, page } = await h.launch(dir);
  const ids = await page.evaluate(() => [...window.__murekkep.state.notes.keys()]);
  assert.deepStrictEqual(ids, ['yenicop']);
  assert.ok(!fs.existsSync(path.join(dir, 'veri', 'notlar', 'eskicop.json')));
  await h.closeApp(app);
});
