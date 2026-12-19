// Android başlatıcı ikonlarını ve açılış ekranını kendi logomuzdan (kaynak/build/icon.svg) üretir.
// Çalıştırma: node scripts/ikonlar.js  (Playwright'ın Chromium'u gerekir)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const res = path.join(root, 'android/app/src/main/res');
const svg = fs.readFileSync(path.join(root, '../kaynak/build/icon.svg'), 'utf8');
const BG = '#16313a';
// Uyarlanabilir ikonun ön yüzü: dış yuvarlak kare olmadan, güvenli alana sığacak kadar küçültülmüş çizim.
const fgSvg = svg.replace(/<rect x="16" y="16"[^>]*\/>/, '');

function pngSize(file) {
  const b = fs.readFileSync(file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  async function shot(out, w, h, html) {
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(`<html><body style="margin:0;width:${w}px;height:${h}px;overflow:hidden;background:transparent">${html}</body></html>`);
    await page.screenshot({ path: out, omitBackground: true });
  }
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(dens)) {
    const dir = path.join(res, 'mipmap-' + d);
    const s = Math.round(48 * k);
    const sized = (x, size) => x.replace('width="512" height="512"', `width="${size}" height="${size}"`);
    await shot(path.join(dir, 'ic_launcher.png'), s, s, sized(svg, s));
    await shot(path.join(dir, 'ic_launcher_round.png'), s, s,
      `<div style="width:${s}px;height:${s}px;border-radius:50%;overflow:hidden;background:${BG}">${sized(fgSvg, s)}</div>`);
    const f = Math.round(108 * k);
    const inner = Math.round(f * 0.62);
    await shot(path.join(dir, 'ic_launcher_foreground.png'), f, f,
      `<div style="width:${f}px;height:${f}px;display:flex;align-items:center;justify-content:center">${sized(fgSvg, inner)}</div>`);
  }
  // Açılış ekranları (mevcut dosyaların boyutlarında, koyu zemin ortada logo).
  for (const dir of fs.readdirSync(res).filter((d) => d.startsWith('drawable'))) {
    const file = path.join(res, dir, 'splash.png');
    if (!fs.existsSync(file)) continue;
    const [w, h] = pngSize(file);
    const s = Math.round(Math.min(w, h) * 0.32);
    await shot(file, w, h,
      `<div style="width:${w}px;height:${h}px;background:${BG};display:flex;align-items:center;justify-content:center">${svg.replace('width="512" height="512"', `width="${s}" height="${s}"`)}</div>`);
  }
  await browser.close();
  fs.writeFileSync(path.join(res, 'values/ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BG}</color>\n</resources>\n`);
  console.log('Android ikonları hazır');
})();
