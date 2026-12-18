// Notu PDF ya da PNG resmi olarak dışa aktarır (her zaman açık temada, gerçek renklerle).
import { drawTemplate, drawStroke } from './drawing.js';
import { renderPdfPage, assetUrl, buildPdf } from './pdf.js';
import { sanitizeHtml } from './sanitize.js';
import { TEXT_CSS } from './textcss.js';

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Resim yüklenemedi'));
    img.src = src;
  });
}

// Metin katmanını SVG içine koyup resme çevirir.
async function textToImage(html, page, note) {
  const holder = document.createElement('div');
  holder.innerHTML = sanitizeHtml(html);
  const xhtml = new XMLSerializer().serializeToString(holder).replace(/^<div[^>]*>/, '').replace(/<\/div>$/, '');
  const cls = page.bg.type === 'pdf' ? 'text-layer pdf-page' : note.template !== 'lined' ? 'text-layer blank-page' : 'text-layer';
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${page.w}" height="${page.h}">` +
    `<foreignObject x="0" y="0" width="${page.w}" height="${page.h}">` +
    `<div xmlns="http://www.w3.org/1999/xhtml"><style>${TEXT_CSS}</style>` +
    `<div class="${cls}" style="height:${page.h}px">${xhtml}</div></div></foreignObject></svg>`;
  return loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
}

export async function renderPageForExport(note, page, scale) {
  const c = document.createElement('canvas');
  c.width = Math.round(page.w * scale);
  c.height = Math.round(page.h * scale);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  if (page.bg.type === 'pdf') await renderPdfPage(page.bg.asset, page.bg.index, c, page.w, page.h, scale);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  if (page.bg.type !== 'pdf') drawTemplate(ctx, note.template, page.w, page.h, false);
  for (const im of page.images) {
    try {
      ctx.drawImage(await loadImage(assetUrl(im.asset)), im.x, im.y, im.w, im.h);
    } catch (e) {
      console.warn(e);
    }
  }
  if (page.html && page.html.trim()) ctx.drawImage(await textToImage(page.html, page, note), 0, 0, page.w, page.h);
  for (const s of page.strokes) drawStroke(ctx, s, false);
  return c;
}

const canvasBytes = (c) =>
  new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? b.arrayBuffer().then(resolve, reject) : reject(new Error('Resim oluşturulamadı'))), 'image/png'),
  );

export async function exportPng(note) {
  const GAP = 24;
  const totalH = note.pages.reduce((a, p) => a + p.h, 0) + GAP * (note.pages.length - 1);
  const maxW = Math.max(...note.pages.map((p) => p.w));
  const scale = Math.min(1.5, 30000 / totalH, 8000 / maxW);
  const out = document.createElement('canvas');
  out.width = Math.round(maxW * scale);
  out.height = Math.round(totalH * scale);
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#d9d4c7';
  ctx.fillRect(0, 0, out.width, out.height);
  let y = 0;
  for (const p of note.pages) {
    const c = await renderPageForExport(note, p, scale);
    ctx.drawImage(c, Math.round(((maxW - p.w) / 2) * scale), Math.round(y * scale));
    y += p.h + GAP;
  }
  return canvasBytes(out);
}

export async function exportPdf(note) {
  const imgs = [];
  for (const p of note.pages) {
    const c = await renderPageForExport(note, p, 2);
    imgs.push({ png: new Uint8Array(await canvasBytes(c)), w: p.w, h: p.h });
  }
  return buildPdf(imgs);
}
