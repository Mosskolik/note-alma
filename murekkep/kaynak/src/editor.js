// Not düzenleyici: sayfalar, kalem, fosforlu kalem, silgi, seçim, metin, resim, ses, geri al/yinele, yakınlaştırma.
import { $, $$, el, uid, clamp, debounce, toast, askConfirm, askText } from './util.js';
import { sanitizeHtml } from './sanitize.js';
import { TEXT_CSS } from './textcss.js';
import {
  PEN_COLORS, HL_COLORS, displayColor, drawTemplate, drawStroke, strokeHit, strokeBounds, eraseArea, pointInPolygon, unionRect,
} from './drawing.js';
import { renderPdfPage, assetUrl } from './pdf.js';
import { state, markDirty, newPage } from './store.js';

const api = window.murekkepApi;
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 3;
const HISTORY_MAX = 80;
const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'];

export const ed = {
  note: null,
  readOnly: false,
  zoom: 1,
  tool: 'pen',
  penColor: PEN_COLORS[0],
  hlColor: HL_COLORS[0],
  penWidth: 3,
  hlWidth: 18,
  eraserWidth: 14,
  eraserMode: 'stroke',
  views: [],
  undo: [],
  redo: [],
  snap: null,
  live: null,
  sel: null,
  recorder: null,
  onChange: () => {},
  onWidths: () => {},
  // Dokunmatik ekran: kalem yazar, parmak kaydırır (fingerDraw açıksa tek parmak da yazar).
  fingerDraw: false,
  penDown: false,
  lastPen: -Infinity,
  touches: new Map(),
  nav: null,
  fling: 0,
};

const dpr = () => window.devicePixelRatio || 1;
const isDark = () => document.body.classList.contains('dark');

// ---------- Kurulum ----------
export function initEditor({ onChange, onWidths }) {
  ed.onChange = onChange;
  if (onWidths) ed.onWidths = onWidths;
  const style = document.createElement('style');
  style.textContent = TEXT_CSS;
  document.head.append(style);

  $$('.tool[data-tool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
  initWidthPicker();
  $('#eraser-mode').addEventListener('change', (e) => (ed.eraserMode = e.target.value));
  $('#btn-undo').addEventListener('click', undo);
  $('#btn-redo').addEventListener('click', redo);
  $('#btn-add-page').addEventListener('click', addPage);
  $('#btn-image').addEventListener('click', insertImage);
  $('#btn-record').addEventListener('click', toggleRecord);
  $('#template').addEventListener('change', (e) => setTemplate(e.target.value));
  $('#btn-zoom-in').addEventListener('click', () => setZoom(ed.zoom * 1.2));
  $('#btn-zoom-out').addEventListener('click', () => setZoom(ed.zoom / 1.2));
  $('#zoom-label').addEventListener('click', () => setZoom(1));
  $('#pages-scroll').addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setZoom(ed.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
    },
    { passive: false },
  );

  // Metin biçimlendirme
  document.execCommand('styleWithCSS', false, false);
  $$('#text-toolbar .fmt[data-cmd]').forEach((b) =>
    b.addEventListener('mousedown', (e) => {
      e.preventDefault();
      document.execCommand(b.dataset.cmd, false, null);
      afterTextCommand();
    }),
  );
  $('#font-size').addEventListener('change', (e) => {
    if (e.target.value) {
      restoreTextSelection();
      document.execCommand('fontSize', false, e.target.value);
      afterTextCommand();
    }
    e.target.value = '';
  });
  $('#text-color').addEventListener('input', (e) => {
    restoreTextSelection();
    document.execCommand('foreColor', false, e.target.value);
    afterTextCommand();
  });
  $('#hilite-color').addEventListener('input', (e) => {
    restoreTextSelection();
    document.execCommand('hiliteColor', false, e.target.value);
    afterTextCommand();
  });
  $('#btn-checklist').addEventListener('mousedown', (e) => {
    e.preventDefault();
    insertChecklist();
  });
  document.addEventListener('selectionchange', rememberTextSelection);
  // Araç çubuğuna basıldığı anda metindeki seçim hatırlanır (odak kaymadan önce).
  $('#text-toolbar').addEventListener('pointerdown', rememberTextSelection, true);

  buildPalette();
  setTool('pen');
}

// ---------- Not açma / kapama ----------
export function openNote(note) {
  stopRecordingIfAny();
  flushText();
  ed.note = note;
  ed.readOnly = !!note.deletedAt;
  ed.sel = null;
  ed.live = null;
  ed.undo = [];
  ed.redo = [];
  ed.snap = serialize();
  $('#template').value = note.template;
  // Sayfa pencereye sığacak şekilde başlar.
  ed.zoom = fitZoom() || 1;
  ed.autoFit = true;
  $('#zoom-label').textContent = Math.round(ed.zoom * 100) + '%';
  syncWidthUi();
  renderAll();
  renderAudioBar();
  updateUndoButtons();
  $('#pages-scroll').scrollTop = 0;
}

export function closeNote() {
  stopRecordingIfAny();
  flushText();
  ed.note = null;
  ed.views = [];
  $('#pages').replaceChildren();
}

// ---------- Geri al / yinele ----------
function serialize() {
  if (!ed.note) return null;
  return JSON.stringify({ template: ed.note.template, pages: ed.note.pages });
}

export function commit() {
  if (!ed.note) return;
  const s = serialize();
  if (s === ed.snap) return;
  ed.undo.push(ed.snap);
  if (ed.undo.length > HISTORY_MAX) ed.undo.shift();
  ed.snap = s;
  ed.redo = [];
  markDirty(ed.note);
  updateUndoButtons();
  ed.onChange(ed.note);
}

const textCommit = debounce(() => commit(), 700);

export function flushText() {
  textCommit.flush();
}

function applySnapshot(s) {
  const d = JSON.parse(s);
  ed.note.template = d.template;
  ed.note.pages = d.pages;
  ed.snap = s;
  ed.sel = null;
  $('#template').value = d.template;
  const top = $('#pages-scroll').scrollTop;
  renderAll();
  $('#pages-scroll').scrollTop = top;
  markDirty(ed.note);
  updateUndoButtons();
  ed.onChange(ed.note);
}

export function undo() {
  if (!ed.note || ed.readOnly) return;
  textCommit.flush();
  if (!ed.undo.length) return;
  ed.redo.push(ed.snap);
  applySnapshot(ed.undo.pop());
}

export function redo() {
  if (!ed.note || ed.readOnly) return;
  textCommit.flush();
  if (!ed.redo.length) return;
  ed.undo.push(ed.snap);
  applySnapshot(ed.redo.pop());
}

function updateUndoButtons() {
  $('#btn-undo').disabled = !ed.undo.length || ed.readOnly;
  $('#btn-redo').disabled = !ed.redo.length || ed.readOnly;
}

// ---------- Araçlar ----------
function buildPalette() {
  const pal = $('#palette');
  const colors = ed.tool === 'highlighter' ? HL_COLORS : PEN_COLORS;
  const cur = ed.tool === 'highlighter' ? ed.hlColor : ed.penColor;
  pal.replaceChildren(
    ...colors.map((c) =>
      el('button', {
        class: 'swatch' + (c === cur ? ' active' : ''),
        style: `background:${c}`,
        title: 'Renk ' + c,
        dataset: { color: c },
        onclick: () => pickColor(c),
      }),
    ),
    el('label', { class: 'swatch', title: 'Başka renk', style: 'background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red);position:relative;overflow:hidden' },
      el('input', { type: 'color', style: 'opacity:0;position:absolute;inset:0;width:100%;height:100%;cursor:pointer', oninput: (e) => pickColor(e.target.value) })),
  );
}

function pickColor(c) {
  if (ed.sel && ed.sel.strokeIds.size) {
    recolorSelection(c);
    return;
  }
  if (ed.tool === 'highlighter') ed.hlColor = c;
  else {
    ed.penColor = c;
    if (ed.tool !== 'pen') setTool('pen');
  }
  buildPalette();
  syncWidthUi();
}

// ---------- Kalınlık seçici ----------
// Kullanıcıya görünen değer = sayfa pikseli × 10 (ör. 30 → 3 px). Böylece 100, 200 gibi ayrıntılı sayılar seçilebilir.
const WIDTH_SPEC = {
  pen: { min: 5, max: 300, presets: [10, 20, 30, 50, 80, 100, 150, 200, 300], title: 'Kalem kalınlığı' },
  highlighter: { min: 40, max: 600, presets: [60, 100, 150, 180, 250, 350, 450, 600], title: 'Fosforlu kalınlığı' },
  eraser: { min: 20, max: 800, presets: [40, 80, 140, 200, 300, 450, 600, 800], title: 'Silgi boyutu' },
};
const widthKey = () => (ed.tool === 'highlighter' ? 'hlWidth' : ed.tool === 'eraser' ? 'eraserWidth' : 'penWidth');
const widthSpec = () => WIDTH_SPEC[ed.tool === 'highlighter' || ed.tool === 'eraser' ? ed.tool : 'pen'];
const toNum = (px) => Math.round(px * 10);

export function getWidthValue() {
  return toNum(ed[widthKey()]);
}

// Değeri (ör. 120) geçerli araca uygular; sınırlar dışındaysa en yakın sınıra çeker.
export function setWidthValue(n) {
  const sp = widthSpec();
  const v = Math.round(clamp(Number.isFinite(+n) && String(n).trim() !== '' ? +n : getWidthValue(), sp.min, sp.max));
  ed[widthKey()] = v / 10;
  syncWidthUi();
  ed.onWidths({ penWidth: ed.penWidth, hlWidth: ed.hlWidth, eraserWidth: ed.eraserWidth });
  return v;
}

// Kayıtlı ayarlardan kalınlıkları geri yükler (geçersiz değerler yok sayılır).
export function setWidths(w = {}) {
  for (const [k, tool] of [['penWidth', 'pen'], ['hlWidth', 'highlighter'], ['eraserWidth', 'eraser']]) {
    const sp = WIDTH_SPEC[tool];
    const n = +w[k] * 10;
    if (Number.isFinite(n) && n >= sp.min && n <= sp.max) ed[k] = Math.round(n) / 10;
  }
  syncWidthUi();
}

function initWidthPicker() {
  const pop = $('#width-pop');
  $('#btn-width').addEventListener('click', (e) => {
    e.stopPropagation();
    if (pop.hidden) openWidthPicker();
    else closeWidthPicker();
  });
  pop.addEventListener('click', (e) => e.stopPropagation());
  document.addEventListener('click', closeWidthPicker);
  window.addEventListener('resize', () => {
    if (!pop.hidden) placeWidthPicker();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !pop.hidden) closeWidthPicker();
  });
  $('#width').addEventListener('input', (e) => setWidthValue(e.target.value));
  const num = $('#width-num');
  num.addEventListener('input', () => {
    // Yazarken sınırlara zorlamadan bekle; değer geçerli aralıktaysa hemen uygula ve ön izle.
    const sp = widthSpec();
    const v = +num.value;
    if (num.value !== '' && v >= sp.min && v <= sp.max) setWidthValue(v);
  });
  num.addEventListener('change', () => setWidthValue(num.value));
  num.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      setWidthValue(num.value);
      num.blur();
    }
  });
  const step = (dir) => {
    const cur = getWidthValue();
    const d = cur < 20 ? 1 : cur < 100 ? 5 : 10;
    setWidthValue(dir > 0 ? Math.floor(cur / d) * d + d : Math.ceil(cur / d) * d - d);
  };
  $('#wp-minus').addEventListener('click', () => step(-1));
  $('#wp-plus').addEventListener('click', () => step(1));
  $('#wp-done').addEventListener('click', () => {
    setWidthValue(num.value);
    closeWidthPicker();
  });
}

function openWidthPicker() {
  const pop = $('#width-pop');
  pop.hidden = false;
  $('#btn-width').setAttribute('aria-expanded', 'true');
  placeWidthPicker();
  syncWidthUi();
}

// Paneli düğmenin altına koyar ama her zaman pencerenin içinde tutar (sağ kenarda, dar ekranda, yatay tablette).
function placeWidthPicker() {
  const pop = $('#width-pop');
  const b = $('#btn-width').getBoundingClientRect();
  const M = 8;
  pop.style.width = '';
  const w = Math.min(pop.offsetWidth || 300, window.innerWidth - 2 * M);
  pop.style.width = w + 'px';
  const h = pop.offsetHeight;
  const left = clamp(b.left, M, window.innerWidth - w - M);
  let top = b.bottom + 6;
  if (top + h > window.innerHeight - M) top = Math.max(M, Math.min(b.top - h - 6, window.innerHeight - h - M));
  pop.style.left = left + 'px';
  pop.style.top = top + 'px';
}

export function closeWidthPicker() {
  const pop = $('#width-pop');
  if (!pop || pop.hidden) return false;
  if (document.activeElement && pop.contains(document.activeElement)) document.activeElement.blur();
  pop.hidden = true;
  $('#btn-width').setAttribute('aria-expanded', 'false');
  return true;
}

function syncWidthUi() {
  const sp = widthSpec();
  const n = getWidthValue();
  const range = $('#width');
  range.min = sp.min;
  range.max = sp.max;
  range.value = n;
  const num = $('#width-num');
  num.min = sp.min;
  num.max = sp.max;
  // Kullanıcı kutuya yazarken yarım kalmış sayıyı ezme.
  if (document.activeElement !== num) num.value = n;
  $('#width-value').textContent = n;
  $('#wp-title').textContent = sp.title;
  $('#wp-range').textContent = `${sp.min} – ${sp.max}`;
  $('#btn-width').title = `${sp.title}: ${n}`;
  const dot = $('#width-dot');
  const d = clamp((n / 10) * ed.zoom, 2, 22);
  dot.style.width = dot.style.height = d + 'px';
  dot.style.background = ed.tool === 'eraser' ? 'transparent' : displayColor(ed.tool === 'highlighter' ? ed.hlColor : ed.penColor, isDark());
  dot.style.opacity = ed.tool === 'highlighter' ? '0.55' : '1';
  dot.classList.toggle('eraser', ed.tool === 'eraser');
  $('#wp-presets').replaceChildren(
    ...sp.presets.map((p) =>
      el('button', { class: 'wp-chip' + (p === n ? ' active' : ''), text: String(p), title: `Kalınlık ${p}`, onclick: () => setWidthValue(p) }),
    ),
  );
  if (!$('#width-pop').hidden) drawWidthPreview();
}

// Ön izleme, çizginin ekranda (şu anki yakınlaştırmada) görüneceği gerçek boyutta çizilir.
function drawWidthPreview() {
  const c = $('#width-preview');
  const cssW = c.clientWidth || 260;
  const cssH = c.clientHeight || 110;
  const r = dpr();
  if (c.width !== Math.round(cssW * r) || c.height !== Math.round(cssH * r)) {
    c.width = Math.round(cssW * r);
    c.height = Math.round(cssH * r);
  }
  const ctx = c.getContext('2d');
  const dark = isDark();
  ctx.setTransform(r, 0, 0, r, 0, 0);
  ctx.fillStyle = dark ? '#1f2326' : '#ffffff';
  ctx.fillRect(0, 0, cssW, cssH);
  const widthPx = ed[widthKey()];
  // Çok kalın değerler kutuya sığmazsa küçültülür ve kullanıcıya söylenir.
  const need = (ed.tool === 'eraser' ? widthPx : widthPx * 1.8) * ed.zoom;
  const fit = need > cssH - 12 ? (cssH - 12) / need : 1;
  const scale = ed.zoom * fit;
  $('#wp-note').textContent =
    fit < 1 ? `Ön izleme sığması için %${Math.round(fit * 100)} küçültüldü.` : `Sayfada %${Math.round(ed.zoom * 100)} yakınlaştırmadaki gerçek boyut.`;
  ctx.save();
  ctx.scale(scale, scale);
  const W = cssW / scale, H = cssH / scale;
  if (ed.tool === 'eraser') {
    // Silginin kaplayacağı alan: örnek çizginin üstünde daire.
    drawStroke(ctx, { tool: 'pen', color: '#9aa0a6', width: 2 / scale, points: wavePoints(W, H, widthPx, false) }, dark);
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, widthPx / 2, 0, Math.PI * 2);
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)';
    ctx.fill();
    ctx.lineWidth = 1.5 / scale;
    ctx.strokeStyle = dark ? '#e8eaed' : '#3c4043';
    ctx.stroke();
  } else {
    const hl = ed.tool === 'highlighter';
    drawStroke(ctx, { tool: hl ? 'highlighter' : 'pen', color: hl ? ed.hlColor : ed.penColor, width: widthPx, points: wavePoints(W, H, widthPx, !hl) }, dark);
  }
  ctx.restore();
}

// Kenarlardan pay bırakarak yatay dalgalı örnek çizgi; kalemde bastırma ortada en güçlü (gerçek yazıya benzer).
function wavePoints(W, H, widthPx, pressure) {
  const pad = Math.max(10, widthPx * 1.2);
  const x0 = pad, x1 = W - pad;
  const amp = Math.max(0, Math.min(H * 0.22, (H - widthPx * 1.8) / 2 - 4));
  const pts = [];
  const n = 48;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = pressure ? 0.3 + 0.4 * Math.sin(Math.PI * t) : 0.5;
    pts.push([x0 + (x1 - x0) * t, H / 2 + Math.sin(t * Math.PI * 2) * amp, p]);
  }
  return pts;
}

export function setTool(tool) {
  if (tool !== 'select') clearSelection();
  // Çizim aracına geçince klavyeyle yazma biter (tablette ekran klavyesi kapanır).
  if (tool !== 'text' && document.activeElement && document.activeElement.closest && document.activeElement.closest('.text-layer')) {
    document.activeElement.blur();
  }
  ed.tool = tool;
  $$('.tool[data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
  $('#text-toolbar').hidden = tool !== 'text' || ed.readOnly;
  const drawTool = tool === 'pen' || tool === 'highlighter' || tool === 'eraser';
  $('#pen-options').style.visibility = drawTool || tool === 'select' ? 'visible' : 'hidden';
  $('#palette').hidden = tool === 'eraser';
  $('#eraser-mode').hidden = tool !== 'eraser';
  $('.width-wrap').hidden = tool === 'select';
  if (tool === 'select') closeWidthPicker();
  syncWidthUi();
  buildPalette();
  for (const v of ed.views) applyMode(v);
}

function applyMode(v) {
  const t = ed.readOnly ? 'readonly' : ed.tool;
  v.wrap.className = 'page ' + (t === 'text' ? 'mode-text' : 'mode-draw mode-' + t);
  v.text.contentEditable = t === 'text' ? 'true' : 'false';
  if (ed.readOnly) v.overlay.style.pointerEvents = 'none';
  else v.overlay.style.pointerEvents = '';
}

// ---------- Sayfa görünümleri ----------
export function renderAll() {
  const pages = $('#pages');
  pages.replaceChildren();
  ed.views = [];
  if (!ed.note) return;
  ed.note.pages.forEach((p, i) => {
    const v = buildPageView(p, i);
    ed.views.push(v);
    pages.append(v.wrap);
    layoutView(v);
    renderBg(v);
    renderImages(v);
    renderText(v);
    renderInk(v);
  });
}

function buildPageView(page, index) {
  const wrap = el('div', { class: 'page' });
  const bg = el('canvas', { class: 'bg' });
  const imgLayer = el('div', { class: 'img-layer' });
  const textWrap = el('div', { class: 'text-wrap' });
  const text = el('div', { class: 'text-layer', spellcheck: 'false', 'data-placeholder': 'Yazmaya başlayın' });
  textWrap.append(text);
  const ink = el('canvas', { class: 'ink' });
  const overlay = el('canvas', { class: 'overlay' });
  const num = el('div', { class: 'page-num', text: `Sayfa ${index + 1} / ${ed.note.pages.length}` });
  const del = el('button', { class: 'page-del', title: 'Sayfayı sil', text: '×' });
  wrap.append(bg, imgLayer, textWrap, ink, overlay, num, del);
  const v = { page, wrap, bg, imgLayer, textWrap, text, ink, overlay, index };
  del.addEventListener('click', () => deletePage(v));
  overlay.addEventListener('pointerdown', (e) => onPointerDown(v, e));
  overlay.addEventListener('pointermove', (e) => onPointerMove(v, e));
  overlay.addEventListener('pointerup', (e) => onPointerUp(v, e));
  overlay.addEventListener('pointercancel', (e) => onPointerUp(v, e));
  overlay.addEventListener('pointerleave', () => {
    if (!ed.live && ed.tool === 'eraser') drawOverlay(v);
  });
  setupTextLayer(v);
  applyMode(v);
  return v;
}

const MAX_CANVAS_PX = 6e6;

function layoutView(v) {
  const z = ed.zoom;
  const W = v.page.w * z;
  const H = v.page.h * z;
  v.wrap.style.width = W + 'px';
  v.wrap.style.height = H + 'px';
  // Tablette bellek sınırlı: çok yakınlaşınca tuval çözünürlüğü sınırlanır (yaklaşık 6 milyon piksel).
  const k = Math.min(dpr(), Math.sqrt(MAX_CANVAS_PX / (W * H)));
  v.k = k;
  for (const c of [v.bg, v.ink, v.overlay]) {
    c.style.width = W + 'px';
    c.style.height = H + 'px';
    c.width = Math.round(W * k);
    c.height = Math.round(H * k);
    c._s = z * k;
  }
  for (const d of [v.imgLayer, v.textWrap]) {
    d.style.width = v.page.w + 'px';
    d.style.height = v.page.h + 'px';
    d.style.transform = `scale(${z})`;
  }
  v.text.style.height = v.page.h + 'px';
  v.text.style.width = v.page.w + 'px';
}

function ctxFor(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const s = canvas._s || ed.zoom * dpr();
  ctx.setTransform(s, 0, 0, s, 0, 0);
  return ctx;
}

function renderBg(v) {
  const ctx = ctxFor(v.bg);
  const bg = v.page.bg;
  if (bg && bg.type === 'pdf') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, v.page.w, v.page.h);
    const token = (v.bgToken = Math.random());
    renderPdfPage(bg.asset, bg.index, v.bg, v.page.w * ed.zoom, v.page.h * ed.zoom, v.k || dpr())
      .then(() => {
        if (v.bgToken !== token) return;
      })
      .catch((e) => {
        console.error(e);
        toast('PDF sayfası gösterilemedi: ' + (e.message || e), true);
      });
    v.text.classList.add('pdf-page');
  } else {
    drawTemplate(ctx, ed.note.template, v.page.w, v.page.h, isDark());
    v.text.classList.toggle('blank-page', ed.note.template !== 'lined');
  }
}

function renderInk(v) {
  const ctx = ctxFor(v.ink);
  const dark = isDark();
  for (const s of v.page.strokes) drawStroke(ctx, s, dark);
}

function renderImages(v) {
  v.imgLayer.replaceChildren(
    ...v.page.images.map((im) =>
      el('img', { src: assetUrl(im.asset), alt: '', draggable: 'false', style: `left:${im.x}px;top:${im.y}px;width:${im.w}px;height:${im.h}px` }),
    ),
  );
}

function renderText(v) {
  v.text.innerHTML = sanitizeHtml(v.page.html);
  v.text.classList.toggle('dark', isDark());
}

export function rerenderTheme() {
  for (const v of ed.views) {
    renderBg(v);
    renderInk(v);
    v.text.classList.toggle('dark', isDark());
  }
}

// ---------- Yakınlaştırma ----------
const rerenderPdfSoon = debounce(() => {
  for (const v of ed.views) if (v.page.bg.type === 'pdf') renderBg(v);
}, 150);

function fitZoom() {
  const w = $('#pages-scroll').clientWidth;
  if (!w || !ed.note) return 0; // düzenleyici görünmüyor (dar ekranda liste açık)
  const avail = w - 90; // kaydırma çubuğu için pay
  return clamp(Math.floor((avail / ed.note.pages[0].w) * 100) / 100, ZOOM_MIN, 1);
}

// Düzenleyici görünür olunca ya da ekran döndürülünce, kullanıcı elle yakınlaştırmadıysa sayfayı genişliğe sığdırır.
export function refit() {
  if (!ed.note || !ed.autoFit) return;
  const z = fitZoom();
  if (z && z !== ed.zoom) {
    setZoom(z);
    ed.autoFit = true;
  }
}

export function setZoom(z, anchor) {
  ed.autoFit = false;
  z = clamp(Math.round(z * 100) / 100, ZOOM_MIN, ZOOM_MAX);
  if (!ed.note || z === ed.zoom) return;
  const sc = $('#pages-scroll');
  // anchor: ekrandaki bu nokta (iki parmağın ortası) yakınlaştırmadan sonra da aynı yerde kalır.
  const sr = sc.getBoundingClientRect();
  const ax = anchor ? anchor.x - sr.left : sc.clientWidth / 2;
  const ay = anchor ? anchor.y - sr.top : sc.clientHeight / 2;
  const ratioY = (sc.scrollTop + ay) / Math.max(1, sc.scrollHeight);
  const ratioX = (sc.scrollLeft + ax) / Math.max(1, sc.scrollWidth);
  ed.zoom = z;
  $('#zoom-label').textContent = Math.round(z * 100) + '%';
  syncWidthUi();
  for (const v of ed.views) {
    layoutView(v);
    if (v.page.bg.type !== 'pdf') renderBg(v);
    else {
      const ctx = ctxFor(v.bg);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, v.page.w, v.page.h);
    }
    renderInk(v);
    drawOverlay(v);
  }
  rerenderPdfSoon();
  sc.scrollTop = ratioY * sc.scrollHeight - ay;
  sc.scrollLeft = ratioX * sc.scrollWidth - ax;
}

// ---------- Kalem / silgi / seçim ----------
function toPage(v, e) {
  const r = v.overlay.getBoundingClientRect();
  return [(e.clientX - r.left) / ed.zoom, (e.clientY - r.top) / ed.zoom];
}

const round1 = (n) => Math.round(n * 10) / 10;

function pressureOf(e) {
  if (e.pointerType === 'mouse' || !e.pressure) return 0.5;
  return Math.round(e.pressure * 100) / 100;
}

function onPointerDown(v, e) {
  if (!ed.note || ed.readOnly) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  e.preventDefault();
  if (e.pointerType === 'pen') {
    ed.penDown = true;
    ed.lastPen = performance.now();
    stopFling();
  }
  if (e.pointerType === 'touch') {
    // Avuç içi reddi: kalem ekrana değerken ya da hemen sonrasında parmak/avuç dokunuşu yok sayılır.
    if (isPalmTime()) return;
    stopFling();
    capture(v, e);
    ed.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const fingerWrites = ed.fingerDraw && ed.touches.size === 1 && !ed.nav;
    if (!fingerWrites) {
      // İkinci parmak geldiyse parmakla başlanan çizgi iptal edilir; iki parmak kaydırır/yakınlaştırır.
      if (ed.live && ed.live.touch) cancelLive();
      startNav();
      return;
    }
  } else {
    capture(v, e);
  }
  const [x, y] = toPage(v, e);
  // Kalemin arka ucu (silgi düğmesi) silgi gibi çalışır.
  const tool = e.buttons & 32 ? 'eraser' : ed.tool;
  if (tool === 'pen' || tool === 'highlighter') {
    clearSelection();
    const hl = tool === 'highlighter';
    ed.live = {
      v, kind: 'draw',
      stroke: { id: uid(), tool, color: hl ? ed.hlColor : ed.penColor, width: hl ? ed.hlWidth : ed.penWidth, points: [[round1(x), round1(y), pressureOf(e)]] },
    };
    drawOverlay(v);
  } else if (tool === 'eraser') {
    ed.live = { v, kind: 'erase', changed: false, last: [x, y] };
    eraseAt(v, x, y);
  } else if (tool === 'select') {
    startSelectGesture(v, x, y);
  }
  if (ed.live) {
    ed.live.pointerId = e.pointerId;
    ed.live.touch = e.pointerType === 'touch';
  }
}

function capture(v, e) {
  try {
    v.overlay.setPointerCapture(e.pointerId);
  } catch (_) {
    /* yapay olaylarda yakalama yapılamaz */
  }
}

function onPointerMove(v, e) {
  if (e.pointerType === 'pen') ed.lastPen = performance.now(); // kalem ekranın üstünde gezinirken de
  if (e.pointerType === 'touch' && ed.touches.has(e.pointerId) && ed.nav) {
    navMove(e);
    return;
  }
  const L = ed.live;
  if (!L || L.v !== v || (L.pointerId !== undefined && L.pointerId !== e.pointerId)) {
    if (ed.tool === 'eraser' && !ed.readOnly) {
      const [x, y] = toPage(v, e);
      drawOverlay(v, { eraser: [x, y] });
    }
    return;
  }
  const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  for (const ev of events.length ? events : [e]) {
    const [x, y] = toPage(v, ev);
    if (L.kind === 'draw') {
      const pts = L.stroke.points;
      const last = pts[pts.length - 1];
      if (Math.abs(last[0] - x) + Math.abs(last[1] - y) < 0.6) continue;
      pts.push([round1(x), round1(y), pressureOf(ev)]);
    } else if (L.kind === 'erase') {
      // Hızlı harekette aradaki çizgiler atlanmasın: yol boyunca sık aralıklarla sil.
      const [lx, ly] = L.last;
      const step = Math.max(1, ed.eraserWidth / 4);
      const n = Math.ceil(Math.hypot(x - lx, y - ly) / step);
      for (let k = 1; k <= n; k++) eraseAt(v, lx + ((x - lx) * k) / n, ly + ((y - ly) * k) / n);
      L.last = [x, y];
    } else if (L.kind === 'lasso') {
      L.poly.push([x, y]);
    } else if (L.kind === 'move' || L.kind === 'resize') {
      dragSelection(x, y);
    }
  }
  const [x, y] = toPage(v, e);
  drawOverlay(v, L.kind === 'erase' ? { eraser: [x, y] } : undefined);
}

function onPointerUp(v, e) {
  if (e.pointerType === 'pen') {
    ed.penDown = false;
    ed.lastPen = performance.now();
  }
  if (e.pointerType === 'touch' && ed.touches.has(e.pointerId)) {
    ed.touches.delete(e.pointerId);
    if (ed.nav) {
      navEnd();
      return;
    }
  }
  const L = ed.live;
  if (!L || L.v !== v || (L.pointerId !== undefined && L.pointerId !== e.pointerId)) return;
  ed.live = null;
  if (L.kind === 'draw') {
    // Kalemin kalktığı nokta da çizgiye eklenir: cihaz son hareket olaylarını yutarsa çizgi kısa kalmasın.
    if (e.type === 'pointerup') {
      const pts = L.stroke.points;
      const last = pts[pts.length - 1];
      const [x, y] = toPage(v, e);
      if (Math.abs(last[0] - x) + Math.abs(last[1] - y) >= 0.6) pts.push([round1(x), round1(y), last[2]]);
    }
    v.page.strokes.push(L.stroke);
    renderInk(v);
    drawOverlay(v);
    commit();
  } else if (L.kind === 'erase') {
    drawOverlay(v);
    if (L.changed) commit();
  } else if (L.kind === 'lasso') {
    finishLasso(v, L.poly);
  } else if (L.kind === 'move' || L.kind === 'resize') {
    if (L.moved) commit();
    drawOverlay(v);
    showSelBar();
  }
}

// ---------- Dokunmatik gezinme ----------
const PALM_MS = 700;

function isPalmTime() {
  return ed.penDown || performance.now() - ed.lastPen < PALM_MS;
}

function cancelLive() {
  const L = ed.live;
  ed.live = null;
  if (!L) return;
  if (L.kind === 'erase' && L.changed) commit();
  if ((L.kind === 'move' || L.kind === 'resize') && L.moved) commit();
  drawOverlay(L.v);
}

function touchPoints() {
  return [...ed.touches.values()];
}

function midOf(pts) {
  const x = pts.reduce((a, p) => a + p.x, 0) / pts.length;
  const y = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  return { x, y };
}

function startNav() {
  const pts = touchPoints();
  ed.nav = {
    zoom: ed.zoom,
    dist: pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0,
    last: midOf(pts),
    t: performance.now(),
    vx: 0,
    vy: 0,
  };
}

// Yakınlaştırma her karede bir kez uygulanır; parmak kalkınca bekleyen değer hemen uygulanır.
let zoomFrame = 0;
let pendingZoom = null;
function flushZoom() {
  if (zoomFrame) cancelAnimationFrame(zoomFrame);
  zoomFrame = 0;
  const pz = pendingZoom;
  pendingZoom = null;
  if (pz) setZoom(pz.z, pz.mid);
}

function navMove(e) {
  ed.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const N = ed.nav;
  const pts = touchPoints();
  const mid = midOf(pts);
  const sc = $('#pages-scroll');
  if (pts.length >= 2 && N.dist > 10) {
    pendingZoom = { z: N.zoom * (Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) / N.dist), mid };
    if (!zoomFrame) zoomFrame = requestAnimationFrame(flushZoom);
  }
  const dx = mid.x - N.last.x;
  const dy = mid.y - N.last.y;
  sc.scrollLeft -= dx;
  sc.scrollTop -= dy;
  const now = performance.now();
  const dt = Math.max(1, now - N.t);
  N.vx = 0.8 * (dx / dt) + 0.2 * N.vx;
  N.vy = 0.8 * (dy / dt) + 0.2 * N.vy;
  N.t = now;
  N.last = mid;
}

function navEnd() {
  flushZoom();
  const N = ed.nav;
  if (ed.touches.size > 0) {
    startNav(); // kalan parmaklarla devam
    return;
  }
  ed.nav = null;
  // Parmak kaldırılınca sayfa biraz daha kayar (savurma).
  // Hız sınırlanır (en çok 4 piksel/ms); çok hızlı yapay hareketler sayfayı uçurmasın.
  const MAXV = 4;
  let vx = clamp(N.vx, -MAXV, MAXV), vy = clamp(N.vy, -MAXV, MAXV);
  if (performance.now() - N.t > 80 || Math.hypot(vx, vy) < 0.15) return;
  const sc = $('#pages-scroll');
  let last = performance.now();
  const step = (now) => {
    // Karenin zaman damgası bırakma anından önce olabilir: geri kaymasın diye negatif süre sayılmaz.
    const dt = Math.min(50, Math.max(0, now - last));
    last = Math.max(last, now);
    sc.scrollLeft -= vx * dt;
    sc.scrollTop -= vy * dt;
    const k = Math.pow(0.995, dt);
    vx *= k;
    vy *= k;
    ed.fling = Math.hypot(vx, vy) > 0.02 ? requestAnimationFrame(step) : 0;
  };
  ed.fling = requestAnimationFrame(step);
}

function stopFling() {
  if (ed.fling) cancelAnimationFrame(ed.fling);
  ed.fling = 0;
}

export function setFingerDraw(on) {
  ed.fingerDraw = !!on;
  const b = $('#btn-finger');
  if (b) {
    b.classList.toggle('active', ed.fingerDraw);
    b.title = ed.fingerDraw ? 'Parmakla yazma açık (parmak da çizer; iki parmak kaydırır)' : 'Parmakla yazma kapalı (kalem yazar, parmak kaydırır)';
  }
}

function eraseAt(v, x, y) {
  const r = ed.eraserWidth / 2;
  const strokes = v.page.strokes;
  let next = null;
  if (ed.eraserMode === 'area') next = eraseArea(strokes, x, y, r);
  else {
    const kept = strokes.filter((s) => !strokeHit(s, x, y, r));
    if (kept.length !== strokes.length) next = kept;
  }
  if (next) {
    v.page.strokes = next;
    ed.live.changed = true;
    renderInk(v);
  }
}

function drawOverlay(v, opts = {}) {
  const ctx = ctxFor(v.overlay);
  const L = ed.live;
  if (L && L.v === v && L.kind === 'draw') drawStroke(ctx, L.stroke, isDark());
  if (L && L.v === v && L.kind === 'lasso' && L.poly.length > 1) {
    ctx.save();
    ctx.setLineDash([6 / ed.zoom, 4 / ed.zoom]);
    ctx.strokeStyle = '#0d7f74';
    ctx.lineWidth = 1.5 / ed.zoom;
    ctx.fillStyle = 'rgba(13,127,116,0.07)';
    ctx.beginPath();
    ctx.moveTo(L.poly[0][0], L.poly[0][1]);
    for (const p of L.poly) ctx.lineTo(p[0], p[1]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  if (ed.sel && ed.sel.v === v && ed.sel.rect) {
    const r = ed.sel.rect;
    ctx.save();
    ctx.strokeStyle = '#0d7f74';
    ctx.lineWidth = 1.5 / ed.zoom;
    ctx.setLineDash([5 / ed.zoom, 3 / ed.zoom]);
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.setLineDash([]);
    ctx.fillStyle = '#fff';
    const hs = 9 / ed.zoom;
    for (const [hx, hy] of handlePoints(r)) {
      ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
      ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs);
    }
    ctx.restore();
  }
  if (opts.eraser) {
    ctx.save();
    ctx.strokeStyle = 'rgba(120,120,120,0.9)';
    ctx.lineWidth = 1 / ed.zoom;
    ctx.beginPath();
    ctx.arc(opts.eraser[0], opts.eraser[1], ed.eraserWidth / 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

// ---------- Seçim ----------
const SEL_PAD = 6;

function handlePoints(r) {
  return [
    [r.x, r.y],
    [r.x + r.w, r.y],
    [r.x, r.y + r.h],
    [r.x + r.w, r.y + r.h],
  ];
}

function selectionItems(sel) {
  const p = sel.v.page;
  return {
    strokes: p.strokes.filter((s) => sel.strokeIds.has(s.id)),
    images: p.images.filter((im) => sel.imageIds.has(im.id)),
  };
}

function computeSelRect(sel) {
  const { strokes, images } = selectionItems(sel);
  const r = unionRect([...strokes.map(strokeBounds), ...images.map((im) => ({ x: im.x, y: im.y, w: im.w, h: im.h }))]);
  return r ? { x: r.x - SEL_PAD, y: r.y - SEL_PAD, w: r.w + 2 * SEL_PAD, h: r.h + 2 * SEL_PAD } : null;
}

function startSelectGesture(v, x, y) {
  const sel = ed.sel;
  if (sel && sel.v === v && sel.rect) {
    const hs = 12 / ed.zoom;
    const hp = handlePoints(sel.rect);
    const hi = hp.findIndex(([hx, hy]) => Math.abs(hx - x) <= hs && Math.abs(hy - y) <= hs);
    if (hi >= 0) {
      const anchor = hp[3 - hi];
      beginDrag(v, 'resize', x, y, { anchor, handle: hp[hi] });
      return;
    }
    const r = sel.rect;
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      beginDrag(v, 'move', x, y);
      return;
    }
  }
  clearSelection();
  // Resme tıklanırsa doğrudan seçilir.
  const imgs = v.page.images;
  for (let i = imgs.length - 1; i >= 0; i--) {
    const im = imgs[i];
    if (x >= im.x && x <= im.x + im.w && y >= im.y && y <= im.y + im.h) {
      setSelection(v, [], [im.id]);
      beginDrag(v, 'move', x, y);
      return;
    }
  }
  ed.live = { v, kind: 'lasso', poly: [[x, y]] };
}

function beginDrag(v, kind, x, y, extra = {}) {
  hideSelBar();
  const { strokes, images } = selectionItems(ed.sel);
  ed.live = {
    v, kind, x0: x, y0: y, moved: false, rect0: { ...ed.sel.rect },
    orig: { strokes: strokes.map((s) => JSON.parse(JSON.stringify(s))), images: images.map((im) => ({ ...im })) },
    ...extra,
  };
}

function dragSelection(x, y) {
  const L = ed.live;
  const page = L.v.page;
  const byIdS = new Map(page.strokes.map((s) => [s.id, s]));
  const byIdI = new Map(page.images.map((im) => [im.id, im]));
  let fx, fy;
  if (L.kind === 'move') {
    const dx = x - L.x0, dy = y - L.y0;
    fx = (px) => px + dx;
    fy = (py) => py + dy;
    L.scale = null;
  } else {
    const [ax, ay] = L.anchor;
    const [hx, hy] = L.handle;
    let sx = (x - ax) / (hx - ax || 1);
    let sy = (y - ay) / (hy - ay || 1);
    // Oran korunur (köşeden boyutlandırma); çok küçülmeye izin verilmez.
    let s = Math.max(Math.abs(sx), Math.abs(sy)) * Math.sign(sx || 1);
    s = clamp(Math.abs(s), 0.05, 20);
    fx = (px) => ax + (px - ax) * s;
    fy = (py) => ay + (py - ay) * s;
    L.scale = s;
  }
  for (const o of L.orig.strokes) {
    const s = byIdS.get(o.id);
    if (!s) continue;
    s.points = o.points.map((p) => [round1(fx(p[0])), round1(fy(p[1])), p[2]]);
    if (L.scale) s.width = Math.max(0.5, round1(o.width * L.scale));
  }
  for (const o of L.orig.images) {
    const im = byIdI.get(o.id);
    if (!im) continue;
    im.x = round1(fx(o.x));
    im.y = round1(fy(o.y));
    if (L.scale) {
      im.w = round1(o.w * L.scale);
      im.h = round1(o.h * L.scale);
    }
  }
  L.moved = true;
  ed.sel.rect = computeSelRect(ed.sel);
  renderInk(L.v);
  if (L.orig.images.length) renderImages(L.v);
}

function finishLasso(v, poly) {
  drawOverlay(v);
  if (poly.length < 3) return;
  const strokeIds = v.page.strokes
    .filter((s) => {
      const inside = s.points.filter((p) => pointInPolygon(p[0], p[1], poly)).length;
      return inside > 0 && inside >= s.points.length * 0.5;
    })
    .map((s) => s.id);
  const imageIds = v.page.images.filter((im) => pointInPolygon(im.x + im.w / 2, im.y + im.h / 2, poly)).map((im) => im.id);
  if (strokeIds.length || imageIds.length) setSelection(v, strokeIds, imageIds);
}

function setSelection(v, strokeIds, imageIds) {
  ed.sel = { v, strokeIds: new Set(strokeIds), imageIds: new Set(imageIds), rect: null };
  ed.sel.rect = computeSelRect(ed.sel);
  drawOverlay(v);
  showSelBar();
}

export function clearSelection() {
  if (!ed.sel) return;
  const v = ed.sel.v;
  ed.sel = null;
  hideSelBar();
  drawOverlay(v);
}

export function hasSelection() {
  return !!ed.sel;
}

function hideSelBar() {
  $$('.sel-bar').forEach((b) => b.remove());
}

function showSelBar() {
  hideSelBar();
  const sel = ed.sel;
  if (!sel || !sel.rect) return;
  const n = sel.strokeIds.size + sel.imageIds.size;
  const bar = el('div', { class: 'sel-bar' },
    el('span', { class: 'hint-txt', text: `${n} öge seçili${sel.strokeIds.size ? ' · renk için paletten seçin' : ''}` }),
    el('button', { text: 'Çoğalt', onclick: duplicateSelection }),
    el('button', { text: 'Sil', onclick: deleteSelection }),
  );
  const top = Math.max(0, sel.rect.y * ed.zoom - 40);
  bar.style.left = Math.max(0, sel.rect.x * ed.zoom) + 'px';
  bar.style.top = top + 'px';
  sel.v.wrap.append(bar);
}

export function deleteSelection() {
  const sel = ed.sel;
  if (!sel) return;
  const p = sel.v.page;
  p.strokes = p.strokes.filter((s) => !sel.strokeIds.has(s.id));
  p.images = p.images.filter((im) => !sel.imageIds.has(im.id));
  const v = sel.v;
  clearSelection();
  renderInk(v);
  renderImages(v);
  commit();
}

function duplicateSelection() {
  const sel = ed.sel;
  if (!sel) return;
  const { strokes, images } = selectionItems(sel);
  const ns = strokes.map((s) => ({ ...JSON.parse(JSON.stringify(s)), id: uid(), points: s.points.map((p) => [p[0] + 20, p[1] + 20, p[2]]) }));
  const ni = images.map((im) => ({ ...im, id: uid(), x: im.x + 20, y: im.y + 20 }));
  sel.v.page.strokes.push(...ns);
  sel.v.page.images.push(...ni);
  renderInk(sel.v);
  renderImages(sel.v);
  setSelection(sel.v, ns.map((s) => s.id), ni.map((i) => i.id));
  commit();
}

function recolorSelection(color) {
  const sel = ed.sel;
  for (const s of sel.v.page.strokes) if (sel.strokeIds.has(s.id)) s.color = color;
  renderInk(sel.v);
  commit();
}

// ---------- Metin ----------
let savedRange = null;

function rememberTextSelection() {
  const s = document.getSelection();
  if (!s.rangeCount) return;
  const r = s.getRangeAt(0);
  const node = r.commonAncestorContainer;
  const host = (node.nodeType === 1 ? node : node.parentElement)?.closest?.('.text-layer');
  if (host) savedRange = r.cloneRange();
}

function selectionInText() {
  const s = document.getSelection();
  if (!s.rangeCount) return false;
  const n = s.getRangeAt(0).commonAncestorContainer;
  return !!(n.nodeType === 1 ? n : n.parentElement)?.closest?.('.text-layer');
}

function restoreTextSelection() {
  if (selectionInText()) return;
  if (!savedRange) return;
  const host = (savedRange.commonAncestorContainer.nodeType === 1 ? savedRange.commonAncestorContainer : savedRange.commonAncestorContainer.parentElement)?.closest('.text-layer');
  if (!host || !host.isConnected) return;
  host.focus();
  const s = document.getSelection();
  s.removeAllRanges();
  s.addRange(savedRange);
}

function activeTextView() {
  const a = document.activeElement;
  return ed.views.find((v) => v.text === a) || null;
}

function afterTextCommand() {
  const v = activeTextView();
  if (v) {
    v.page.html = v.text.innerHTML;
    markDirty(ed.note);
    textCommit();
  }
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function insertChecklist() {
  restoreTextSelection();
  let v = activeTextView();
  if (!v) {
    v = ed.views[0];
    if (!v) return;
    v.text.focus();
    const r = document.createRange();
    r.selectNodeContents(v.text);
    r.collapse(false);
    document.getSelection().removeAllRanges();
    document.getSelection().addRange(r);
  }
  const sel = document.getSelection();
  const txt = sel.rangeCount ? sel.toString() : '';
  const lines = txt ? txt.split(/\n+/).filter(Boolean) : [''];
  const html = '<ul class="checklist">' + lines.map((l) => `<li data-checked="false">${l ? escapeHtml(l) : '<br>'}</li>`).join('') + '</ul>';
  document.execCommand('insertHTML', false, html);
  afterTextCommand();
}

function setupTextLayer(v) {
  v.text.addEventListener('input', () => {
    v.page.html = v.text.innerHTML;
    markDirty(ed.note);
    textCommit();
    ed.onChange(ed.note, true);
  });
  v.text.addEventListener('paste', (e) => {
    e.preventDefault();
    const html = e.clipboardData.getData('text/html');
    if (html) document.execCommand('insertHTML', false, sanitizeHtml(html));
    else document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
  });
  v.text.addEventListener('drop', (e) => {
    e.preventDefault();
    const t = e.dataTransfer.getData('text/plain');
    if (t) document.execCommand('insertText', false, t);
  });
  v.text.addEventListener('click', (e) => {
    const li = e.target.closest && e.target.closest('ul.checklist > li');
    if (!li || ed.readOnly) return;
    const r = li.getBoundingClientRect();
    const localX = (e.clientX - r.left) / ed.zoom;
    if (localX <= 26) {
      li.setAttribute('data-checked', li.getAttribute('data-checked') === 'true' ? 'false' : 'true');
      v.page.html = v.text.innerHTML;
      markDirty(ed.note);
      commit();
    }
  });
  v.text.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      setTimeout(() => {
        const s = document.getSelection();
        if (!s.rangeCount) return;
        const n = s.getRangeAt(0).startContainer;
        const li = (n.nodeType === 1 ? n : n.parentElement).closest('ul.checklist > li');
        if (li && li.textContent.trim() === '') li.setAttribute('data-checked', 'false');
      }, 0);
    }
  });
}

// ---------- Sayfalar ----------
function currentViewIndex() {
  const sc = $('#pages-scroll').getBoundingClientRect();
  const mid = sc.top + sc.height / 2;
  let best = 0, bestD = Infinity;
  ed.views.forEach((v, i) => {
    const r = v.wrap.getBoundingClientRect();
    const d = mid < r.top ? r.top - mid : mid > r.bottom ? mid - r.bottom : 0;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

export function addPage() {
  if (!ed.note || ed.readOnly) return;
  ed.note.pages.push(newPage(ed.note.template));
  renderAll();
  commit();
  const last = ed.views[ed.views.length - 1];
  last.wrap.scrollIntoView({ block: 'start' });
  toast(`Sayfa ${ed.views.length} eklendi`);
}

async function deletePage(v) {
  if (!ed.note || ed.readOnly) return;
  const p = v.page;
  if (ed.note.pages.length === 1) {
    toast('Notun en az bir sayfası olmalı.');
    return;
  }
  const hasContent = p.strokes.length || p.images.length || (p.html && p.html.replace(/<[^>]*>/g, '').trim()) || p.bg.type === 'pdf';
  if (hasContent && !(await askConfirm(`Sayfa ${v.index + 1} silinsin mi? Bu sayfadaki yazı ve çizimler de silinir (Geri al ile geri getirilebilir).`, 'Sayfayı sil', true))) return;
  ed.note.pages.splice(ed.note.pages.indexOf(p), 1);
  clearSelection();
  renderAll();
  commit();
}

function setTemplate(t) {
  if (!ed.note || ed.readOnly) return;
  ed.note.template = t;
  for (const v of ed.views) renderBg(v);
  commit();
}

// ---------- Resim ----------
async function insertImage() {
  if (!ed.note || ed.readOnly) return;
  let f;
  try {
    f = await api.openFile('image');
  } catch (e) {
    toast('Resim açılamadı: ' + (e.message || e), true);
    return;
  }
  if (!f) return;
  if (!IMAGE_EXT.includes(f.ext)) {
    toast('Bu dosya türü desteklenmiyor. PNG, JPG, GIF, WEBP ya da BMP seçin.', true);
    return;
  }
  const blobUrl = URL.createObjectURL(new Blob([f.data]));
  let nat;
  try {
    const img = new Image();
    img.src = blobUrl;
    await img.decode();
    nat = { w: img.naturalWidth, h: img.naturalHeight };
  } catch (e) {
    toast('Resim okunamadı; dosya bozuk olabilir.', true);
    return;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
  const name = await api.saveAsset(f.ext === 'jpeg' ? 'jpg' : f.ext, f.data);
  const vi = currentViewIndex();
  const v = ed.views[vi];
  const page = v.page;
  const maxW = page.w * 0.6;
  const scale = Math.min(1, maxW / nat.w, (page.h * 0.5) / nat.h);
  const w = Math.round(nat.w * scale), h = Math.round(nat.h * scale);
  // Görünen alanın ortasına yerleştir.
  const sc = $('#pages-scroll').getBoundingClientRect();
  const r = v.wrap.getBoundingClientRect();
  const cy = clamp(((sc.top + sc.height / 2) - r.top) / ed.zoom, h / 2, page.h - h / 2);
  const im = { id: uid(), asset: name, x: Math.round((page.w - w) / 2), y: Math.round(cy - h / 2), w, h };
  page.images.push(im);
  renderImages(v);
  commit();
  setTool('select');
  setSelection(v, [], [im.id]);
  toast('Resim eklendi. Taşımak için sürükleyin, köşesinden boyutlandırın.');
}

// ---------- Ses kaydı ----------
function fmtSecs(s) {
  s = Math.max(0, Math.round(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function renderAudioBar() {
  const bar = $('#audio-bar');
  const n = ed.note;
  const items = [];
  if (ed.recorder) {
    items.push(el('span', { class: 'rec-indicator', id: 'rec-indicator', text: '● Kaydediliyor 0:00' }));
  }
  for (const a of n ? n.audio : []) {
    items.push(
      el('div', { class: 'audio-item', dataset: { id: a.id } },
        el('span', { text: `${a.name}${a.duration ? ' (' + fmtSecs(a.duration) + ')' : ''}` }),
        el('audio', { controls: true, preload: 'metadata', src: assetUrl(a.asset) }),
        el('button', { title: 'Adını değiştir', text: '✎', onclick: () => renameAudio(a) }),
        el('button', { title: 'Kaydı sil', text: '🗑', onclick: () => deleteAudio(a) }),
      ),
    );
  }
  bar.replaceChildren(...items);
  bar.hidden = !items.length;
}

async function renameAudio(a) {
  const name = await askText('Ses kaydının adı:', a.name);
  if (name && name.trim()) {
    a.name = name.trim().slice(0, 60);
    markDirty(ed.note);
    renderAudioBar();
  }
}

async function deleteAudio(a) {
  if (!(await askConfirm(`"${a.name}" silinsin mi?`, 'Sil', true))) return;
  ed.note.audio = ed.note.audio.filter((x) => x.id !== a.id);
  markDirty(ed.note);
  renderAudioBar();
}

async function toggleRecord() {
  if (ed.recorder) {
    ed.recorder.stop();
    return;
  }
  if (!ed.note || ed.readOnly) return;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) {
    toast('Mikrofon kullanılamıyor. Mikrofonun takılı olduğunu ve Windows gizlilik ayarlarında izin verildiğini kontrol edin.', true);
    return;
  }
  const note = ed.note;
  const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
  const rec = new MediaRecorder(stream, { mimeType: mime });
  const chunks = [];
  const started = Date.now();
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onstop = async () => {
    clearInterval(rec.timer);
    stream.getTracks().forEach((t) => t.stop());
    ed.recorder = null;
    $('#btn-record').classList.remove('recording');
    $('#btn-record').title = 'Ses kaydı';
    const duration = (Date.now() - started) / 1000;
    try {
      const buf = await new Blob(chunks, { type: 'audio/webm' }).arrayBuffer();
      if (!buf.byteLength) throw new Error('kayıt boş');
      const asset = await api.saveAsset('webm', buf);
      note.audio.push({ id: uid(), asset, name: `Ses kaydı ${note.audio.length + 1}`, duration: Math.round(duration), createdAt: Date.now() });
      markDirty(note);
      toast('Ses kaydı nota eklendi.');
    } catch (e) {
      toast('Ses kaydı kaydedilemedi: ' + (e.message || e), true);
    }
    if (ed.note === note) renderAudioBar();
  };
  rec.start(250);
  ed.recorder = rec;
  $('#btn-record').classList.add('recording');
  $('#btn-record').title = 'Kaydı durdur';
  renderAudioBar();
  rec.timer = setInterval(() => {
    const ind = $('#rec-indicator');
    if (ind) ind.textContent = '● Kaydediliyor ' + fmtSecs((Date.now() - started) / 1000) + ' — durdurmak için 🎙 düğmesine basın';
  }, 500);
}

function stopRecordingIfAny() {
  if (ed.recorder) ed.recorder.stop();
}

export function isRecording() {
  return !!ed.recorder;
}

export function setReadOnly(ro) {
  ed.readOnly = ro;
  $('#toolbar').hidden = ro;
  $('#text-toolbar').hidden = ro || ed.tool !== 'text';
  for (const v of ed.views) applyMode(v);
  updateUndoButtons();
}
