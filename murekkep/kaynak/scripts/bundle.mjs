// Sayfa kodunu tek dosyada birleştirir ve PDF okuyucunun yardımcı dosyasını kopyalar.
import { build } from 'esbuild';
import { copyFileSync } from 'node:fs';
await build({
  entryPoints: ['src/app.js'],
  bundle: true,
  format: 'esm',
  target: 'chrome130',
  outfile: 'app/renderer.bundle.js',
  minify: process.argv.includes('--minify'),
  sourcemap: false,
  legalComments: 'none',
  logLevel: 'warning',
});
copyFileSync('node_modules/pdfjs-dist/build/pdf.worker.min.mjs', 'app/pdf.worker.min.mjs');
console.log('bundle hazır');
