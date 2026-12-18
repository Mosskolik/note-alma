// build/icon.svg dosyasından PNG ikonları üretir (Playwright'ın Chromium'u ile).
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const svg = fs.readFileSync(__dirname + '/../build/icon.svg', 'utf8');
  const b = await chromium.launch();
  for (const [size, out] of [[512, 'build/icon.png'], [256, 'app/icon.png']]) {
    const p = await b.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await p.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body></html>`);
    await p.screenshot({ path: out, omitBackground: true });
  }
  await b.close();
  console.log('ikonlar hazır');
})();
