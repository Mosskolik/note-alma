// Tablet: kalem yazar, parmak kaydırır, iki parmak yakınlaştırır, avuç içi yok sayılır.
const test = require('node:test');
const assert = require('node:assert');
const h = require('./yardimci');

test.after(async () => {
  for (const x of [...h.open]) await h.close(x);
});

const scrollTop = (page) => page.$eval('#pages-scroll', (s) => s.scrollTop);
const diag = (page) => page.evaluate(() => { const e = window.__murekkep.ed; const sc = document.querySelector('#pages-scroll'); return JSON.stringify({ pd: e.penDown, since: Math.round(performance.now() - e.lastPen), t: [...e.touches.keys()], nav: !!e.nav, live: e.live && e.live.kind, st: sc.scrollTop, max: sc.scrollHeight - sc.clientHeight, z: e.zoom, tool: e.tool }); });
const strokes = async (page) => (await h.cur(page)).pages[0].strokes.length;

test('kalem basınçla yazar; parmak yazmaz, sayfayı kaydırır', async () => {
  const x = await h.launch();
  const { page } = x;
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('mobil')), 'Android görünümü açık olmalı');
  await h.newNote(page);
  await page.click('.tool[data-tool="pen"]');

  // Kalem: basınç değerleri kaydedilir.
  await h.gesture(page, 0, [{ id: 11, type: 'pen', pts: h.line(100, 200, 500, 220, 20, 0.2, 0.9) }]);
  let n = await h.cur(page);
  assert.strictEqual(n.pages[0].strokes.length, 1, 'kalem çizgi çizmeli');
  const ps = n.pages[0].strokes[0].points.map((p) => p[2]);
  assert.ok(ps[0] < 0.3 && ps[ps.length - 1] > 0.8, 'basınç değerleri kaydedilmeli: ' + ps.join(','));

  // Parmak: çizgi çizmez, sayfayı kaydırır (yukarı sürükleyince aşağı kayar). Avuç reddi süresi geçsin.
  await page.waitForTimeout(800);
  const before = await scrollTop(page);
  const d0 = await diag(page);
  await h.gesture(page, 0, [{ id: 21, type: 'touch', pts: h.line(300, 700, 300, 450, 10) }]);
  assert.strictEqual(await strokes(page), 1, 'parmak çizgi çizmemeli');
  const after = await scrollTop(page);
  assert.ok(after > before + 100, `parmak sayfayı kaydırmalı (${before} → ${after}) ${d0} → ${await diag(page)}`);
  await page.screenshot({ path: h.OUT + '/01-kalem-parmak.png' });
  await h.close(x);
});

test('avuç içi reddi: kalem ekrandayken ve hemen sonra parmak/avuç yok sayılır', async () => {
  const x = await h.launch();
  const { page } = x;
  await h.newNote(page);
  await page.click('.tool[data-tool="pen"]');
  const s0 = await scrollTop(page);

  // Kalem ekrana değiyor (kaldırılmadı) — bu sırada avuç ekrana dokunup kayıyor.
  await page.evaluate(() => {
    const ov = document.querySelector('.page .overlay');
    const r = ov.getBoundingClientRect();
    const ev = (t, id, type, x, y) =>
      ov.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: id, pointerType: type, clientX: r.left + x, clientY: r.top + y, pressure: 0.6, buttons: t === 'pointerup' ? 0 : 1 }));
    ev('pointerdown', 11, 'pen', 100, 300);
    ev('pointermove', 11, 'pen', 150, 310);
    // avuç
    ev('pointerdown', 31, 'touch', 400, 500);
    ev('pointermove', 31, 'touch', 380, 300);
    ev('pointermove', 11, 'pen', 220, 320);
    ev('pointermove', 31, 'touch', 360, 200);
    ev('pointerup', 31, 'touch', 360, 200);
    ev('pointermove', 11, 'pen', 300, 330);
    ev('pointerup', 11, 'pen', 300, 330);
    // Kalem kalktıktan hemen sonra (700 ms içinde) gelen dokunuş da yok sayılır.
    ev('pointerdown', 32, 'touch', 400, 500);
    ev('pointermove', 32, 'touch', 400, 200);
    ev('pointerup', 32, 'touch', 400, 200);
  });
  const n = await h.cur(page);
  assert.strictEqual(n.pages[0].strokes.length, 1, 'yalnız kalem çizgisi olmalı');
  assert.ok(n.pages[0].strokes[0].points.length >= 4, 'kalem çizgisi avuç yüzünden kesilmemeli');
  assert.strictEqual(await scrollTop(page), s0, 'avuç sayfayı kaydırmamalı');

  // Süre geçince parmak yine kaydırır.
  await page.waitForTimeout(800);
  const d0 = await diag(page);
  await h.gesture(page, 0, [{ id: 33, type: 'touch', pts: h.line(300, 700, 300, 500, 8) }]);
  assert.ok((await scrollTop(page)) > s0, 'bir süre sonra parmak yine kaydırmalı ' + d0 + ' → ' + (await diag(page)));
  await h.close(x);
});

test('iki parmakla yakınlaştırma; parmakların arasındaki nokta yerinde kalır', async () => {
  const x = await h.launch();
  const { page } = x;
  await h.newNote(page);
  await page.click('.tool[data-tool="pen"]');
  const z0 = await page.evaluate(() => window.__murekkep.ed.zoom);
  // Ekran koordinatlarında: parmak ortası (cx, cy) — o noktanın sayfadaki yeri.
  const box = await page.$eval('.page .overlay', (o) => {
    const r = o.getBoundingClientRect();
    return { left: r.left, top: r.top };
  });
  const sc = await page.$eval('#pages-scroll', (s) => {
    const r = s.getBoundingClientRect();
    return { left: r.left, top: r.top, w: s.clientWidth, h: s.clientHeight };
  });
  const cx = sc.left + sc.w / 2;
  const cy = sc.top + sc.h / 2;
  const pageX0 = (cx - box.left) / z0;
  const pageY0 = (cy - box.top) / z0;

  const steps = 12;
  const a = [], b = [];
  for (let i = 0; i <= steps; i++) {
    const d = 60 + (i * 90) / steps; // 120 px → 300 px arası (2.5 kat)
    a.push([cx - d, cy]);
    b.push([cx + d, cy]);
  }
  await h.gesture(page, 0, [{ id: 41, type: 'touch', pts: a }, { id: 42, type: 'touch', pts: b }], { screen: true });
  await page.waitForTimeout(200);
  const z1 = await page.evaluate(() => window.__murekkep.ed.zoom);
  assert.ok(z1 > z0 * 2, `yakınlaşmalı (${z0} → ${z1})`);
  assert.strictEqual(await strokes(page), 0, 'iki parmak çizgi çizmemeli');
  const box2 = await page.$eval('.page .overlay', (o) => {
    const r = o.getBoundingClientRect();
    return { left: r.left, top: r.top };
  });
  const pageX1 = (cx - box2.left) / z1;
  const pageY1 = (cy - box2.top) / z1;
  assert.ok(Math.abs(pageX1 - pageX0) < 25 && Math.abs(pageY1 - pageY0) < 25, `parmakların altındaki yer kaymamalı: (${pageX0.toFixed(0)},${pageY0.toFixed(0)}) → (${pageX1.toFixed(0)},${pageY1.toFixed(0)})`);

  // Uzaklaştırma (parmakları yaklaştırma).
  const l2 = [], r2 = [];
  for (let i = 0; i <= steps; i++) {
    const d = 150 - (i * 90) / steps; // 300 px → 120 px
    l2.push([cx - d, cy]);
    r2.push([cx + d, cy]);
  }
  await h.gesture(page, 0, [{ id: 43, type: 'touch', pts: l2 }, { id: 44, type: 'touch', pts: r2 }], { screen: true });
  await page.waitForTimeout(200);
  const z2 = await page.evaluate(() => window.__murekkep.ed.zoom);
  assert.ok(z2 < z1, `uzaklaşmalı (${z1} → ${z2})`);
  // Çok yakınlaşınca tuval belleği sınırlanır (tablet çökmemesi için).
  await page.evaluate(() => {
    const { ed } = window.__murekkep;
    document.querySelector('#btn-zoom-in').click();
    for (let i = 0; i < 12; i++) document.querySelector('#btn-zoom-in').click();
    return ed.zoom;
  });
  const px = await page.$eval('.page canvas.ink', (c) => c.width * c.height);
  assert.ok(px <= 6.1e6, 'tuval 6 milyon pikseli geçmemeli: ' + px);
  await h.close(x);
});

test('parmakla yazma düğmesi: açıkken tek parmak yazar, ikinci parmak çizgiyi iptal edip kaydırır; ayar hatırlanır', async () => {
  const x = await h.launch();
  const { page } = x;
  await h.newNote(page);
  await page.click('.tool[data-tool="pen"]');
  assert.ok(await page.isVisible('#btn-finger'), 'parmak düğmesi tablette görünmeli');
  await page.click('#btn-finger');
  assert.ok(await page.$eval('#btn-finger', (b) => b.classList.contains('active')));

  await h.gesture(page, 0, [{ id: 51, type: 'touch', pts: h.line(100, 300, 400, 320, 10) }]);
  assert.strictEqual(await strokes(page), 1, 'parmakla yazma açıkken parmak çizmeli');

  // İkinci parmak gelince yarım çizgi iptal edilir.
  await page.evaluate(() => {
    const ov = document.querySelector('.page .overlay');
    const r = ov.getBoundingClientRect();
    const ev = (t, id, x, y) =>
      ov.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', clientX: r.left + x, clientY: r.top + y, pressure: 0.5, buttons: t === 'pointerup' ? 0 : 1 }));
    ev('pointerdown', 52, 200, 500);
    ev('pointermove', 52, 220, 510);
    ev('pointerdown', 53, 400, 500);
    ev('pointermove', 52, 220, 400);
    ev('pointermove', 53, 400, 400);
    ev('pointerup', 52, 220, 400);
    ev('pointerup', 53, 400, 400);
  });
  assert.strictEqual(await strokes(page), 1, 'iki parmak dokununca yarım çizgi kalmamalı');

  // Ayar yeniden açılışta hatırlanır.
  await page.waitForTimeout(800);
  await h.reload(x);
  assert.ok(await page.$eval('#btn-finger', (b) => b.classList.contains('active')), 'parmakla yazma ayarı hatırlanmalı');
  await h.close(x);
});
