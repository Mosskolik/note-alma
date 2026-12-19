// PDF okuma (pdf.js, bilgisayarda çalışır, internete gitmez) ve PDF yazma (pdf-lib).
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';

// Yardımcı dosya sayfanın yanındadır (Windows'ta app://local/, Android'de https://localhost/).
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', location.href).href;

const docCache = new Map();

export async function loadPdfFromData(data) {
  return pdfjsLib.getDocument({ data: new Uint8Array(data), isEvalSupported: false, enableXfa: false }).promise;
}

export function assetUrl(name) {
  // Android sürümü kendi adres çözücüsünü verir; Windows sürümü app://local/__asset/ kullanır.
  if (window.murekkepApi && window.murekkepApi.assetUrl) return window.murekkepApi.assetUrl(name);
  return 'app://local/__asset/' + encodeURIComponent(name);
}

export async function getPdf(asset) {
  if (!docCache.has(asset)) {
    const p = fetch(assetUrl(asset))
      .then((r) => {
        if (!r.ok) throw new Error('PDF dosyası bulunamadı');
        return r.arrayBuffer();
      })
      .then(loadPdfFromData);
    docCache.set(asset, p);
    p.catch(() => docCache.delete(asset));
  }
  return docCache.get(asset);
}

// PDF sayfasını verilen tuvale, verilen genişlik/yükseklikte çizer.
export async function renderPdfPage(asset, index, canvas, cssW, cssH, pixelRatio) {
  const doc = await getPdf(asset);
  const page = await doc.getPage(index + 1);
  const vp1 = page.getViewport({ scale: 1 });
  const scale = (cssW / vp1.width) * pixelRatio;
  const vp = page.getViewport({ scale });
  const off = document.createElement('canvas');
  off.width = Math.ceil(vp.width);
  off.height = Math.ceil(vp.height);
  await page.render({ canvasContext: off.getContext('2d'), viewport: vp, canvas: off }).promise;
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
  ctx.restore();
}

export async function buildPdf(pageImages) {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Mürekkep Not');
  pdf.setProducer('Mürekkep Not');
  for (const { png, w, h } of pageImages) {
    const img = await pdf.embedPng(png);
    // Sayfa boyutu A4 genişliğinde (595 pt), yükseklik orana göre.
    const pw = 595.28;
    const ph = (pw * h) / w;
    const page = pdf.addPage([pw, ph]);
    page.drawImage(img, { x: 0, y: 0, width: pw, height: ph });
  }
  return pdf.save();
}
