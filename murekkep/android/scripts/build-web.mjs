// Ortak uygulamayı (kaynak/) Android için www/ klasörüne paketler.
import { build } from 'esbuild';
import { mkdir, copyFile, readFile, writeFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const kaynak = path.resolve(root, '../kaynak');
const www = path.join(root, 'www');

await rm(www, { recursive: true, force: true });
await mkdir(www, { recursive: true });
// Tabletlerdeki WebView (Android'in tarayıcı motoru) masaüstü Chromium'dan eski olabilir: PDF kütüphanesinin
// eski tarayıcılar için hazırlanmış (eksik özellikleri kendisi tamamlayan) "legacy" sürümü kullanılır.
const reqK = createRequire(path.join(kaynak, 'package.json'));
await build({
  alias: { 'pdfjs-dist': reqK.resolve('pdfjs-dist/legacy/build/pdf.mjs') },
  entryPoints: [path.join(root, 'src/giris.js')],
  bundle: true,
  format: 'esm',
  target: ['chrome110'],
  outfile: path.join(www, 'renderer.bundle.js'),
  minify: true,
  sourcemap: false,
  legalComments: 'none',
  logLevel: 'warning',
});

// index.html: Android WebView, Capacitor köprüsünü sayfaya satır içi betik olarak ekleyebildiği için
// script-src'ye 'unsafe-inline' eklenir. İnternet erişimi zaten uygulama izinlerinden kaldırılmıştır.
let html = await readFile(path.join(kaynak, 'app/index.html'), 'utf8');
html = html.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'");
await writeFile(path.join(www, 'index.html'), html);
for (const f of ['styles.css', 'icon.png']) await copyFile(path.join(kaynak, 'app', f), path.join(www, f));
// PDF okuyucu iş parçacığı (worker): eski WebView tamamlamaları + legacy pdf.js worker tek dosyada.
await build({
  entryPoints: [path.join(root, 'src/pdf-worker.js')],
  nodePaths: [path.join(kaynak, 'node_modules')],
  bundle: true,
  format: 'esm',
  target: ['chrome110'],
  outfile: path.join(www, 'pdf.worker.min.mjs'),
  minify: true,
  legalComments: 'none',
  logLevel: 'warning',
});
console.log('www hazır');
