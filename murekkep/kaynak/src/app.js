// Mürekkep Not - ekranın genel düzeni: kenar çubuğu, not listesi, düzenleyici başlığı.
import { $, $$, el, debounce, formatDate, toast, askText, askConfirm } from './util.js';
import {
  state, loadAll, createNote, markDirty, flushAll, saveMetaSoon, deleteForever, noteText, noteTitle, allTags, addFolder,
  folderName, onSaveStatus, newPage,
} from './store.js';
import {
  ed, initEditor, openNote, closeNote, setTool, undo, redo, setZoom, rerenderTheme, clearSelection, hasSelection,
  deleteSelection, flushText, setReadOnly, setFingerDraw, refit, setWidths, closeWidthPicker,
} from './editor.js';
import { exportPdf, exportPng } from './exporter.js';
import { loadPdfFromData } from './pdf.js';
import { PAGE_W } from './drawing.js';

const api = window.murekkepApi;
const view = { type: 'all', id: null, search: '' };
let currentId = null;

// ---------- Listeleme ----------
function visibleNotes() {
  const q = view.search.trim().toLocaleLowerCase('tr');
  let list = [...state.notes.values()].filter((n) => {
    if (view.type === 'trash') return !!n.deletedAt;
    if (n.deletedAt) return false;
    if (view.type === 'fav') return n.favorite;
    if (view.type === 'folder') return n.folderId === view.id;
    if (view.type === 'tag') return n.tags.includes(view.id);
    return true;
  });
  if (q) {
    list = list.filter((n) =>
      [n.title, noteText(n), n.tags.join(' '), folderName(n.folderId) || '', ...n.audio.map((a) => a.name)]
        .join(' ')
        .toLocaleLowerCase('tr')
        .includes(q),
    );
  }
  const sort = state.meta.settings.sort;
  if (sort === 'title') list.sort((a, b) => noteTitle(a).localeCompare(noteTitle(b), 'tr'));
  else if (sort === 'created') list.sort((a, b) => b.createdAt - a.createdAt);
  else list.sort((a, b) => (view.type === 'trash' ? b.deletedAt - a.deletedAt : b.updatedAt - a.updatedAt));
  return list;
}

function listTitle() {
  if (view.type === 'fav') return 'Favoriler';
  if (view.type === 'trash') return 'Çöp kutusu';
  if (view.type === 'folder') return folderName(view.id) || 'Klasör';
  if (view.type === 'tag') return '#' + view.id;
  return 'Tüm notlar';
}

function renderSidebar() {
  const live = [...state.notes.values()].filter((n) => !n.deletedAt);
  $('#count-all').textContent = live.length || '';
  $('#count-fav').textContent = live.filter((n) => n.favorite).length || '';
  $('#count-trash').textContent = state.notes.size - live.length || '';
  $$('.nav-item[data-filter]').forEach((b) => b.classList.toggle('active', view.type === b.dataset.filter));

  const fl = $('#folder-list');
  fl.replaceChildren(
    ...state.meta.folders.map((f) =>
      el('div', { class: 'nav-item' + (view.type === 'folder' && view.id === f.id ? ' active' : ''), role: 'button', tabindex: '0', dataset: { folder: f.id }, onclick: () => setView('folder', f.id) },
        el('span', { class: 'ico', text: '📁' }),
        el('span', { class: 'name', text: f.name }),
        el('span', { class: 'count', text: String(live.filter((n) => n.folderId === f.id).length || '') }),
        el('button', { class: 'row-act', title: 'Adını değiştir', text: '✎', onclick: (e) => { e.stopPropagation(); renameFolder(f); } }),
        el('button', { class: 'row-act', title: 'Klasörü sil', text: '✕', onclick: (e) => { e.stopPropagation(); removeFolder(f); } }),
      ),
    ),
  );
  if (!state.meta.folders.length) fl.append(el('div', { class: 'empty-small', text: 'Henüz klasör yok' }));

  const tl = $('#tag-list');
  const tags = allTags();
  tl.replaceChildren(
    ...tags.map(([t, c]) =>
      el('button', { class: 'nav-item' + (view.type === 'tag' && view.id === t ? ' active' : ''), dataset: { tag: t }, onclick: () => setView('tag', t) },
        el('span', { class: 'ico', text: '#' }),
        el('span', { class: 'name', text: t }),
        el('span', { class: 'count', text: String(c) }),
      ),
    ),
  );
  if (!tags.length) tl.append(el('div', { class: 'empty-small', text: 'Henüz etiket yok' }));
}

function renderList() {
  $('#list-title').textContent = listTitle();
  $('#btn-empty-trash').hidden = view.type !== 'trash';
  $('#trash-hint').hidden = view.type !== 'trash';
  $('#sort').value = state.meta.settings.sort;
  const list = visibleNotes();
  const box = $('#note-list');
  if (!list.length) {
    box.replaceChildren(
      el('div', {
        class: 'list-empty',
        text: view.search ? 'Aramanızla eşleşen not yok.' : view.type === 'trash' ? 'Çöp kutusu boş.' : 'Burada henüz not yok. “Yeni not” ile başlayın.',
      }),
    );
    return;
  }
  box.replaceChildren(
    ...list.map((n) => {
      const snippet = noteText(n).slice(0, 140);
      const pages = n.pages.length;
      const card = el('div', { class: 'note-card' + (n.id === currentId ? ' active' : ''), role: 'button', tabindex: '0', dataset: { id: n.id }, onclick: () => openFromList(n.id) },
        el('div', { class: 't', text: noteTitle(n) }),
        n.favorite ? el('span', { class: 'star', title: 'Favori', text: '★' }) : null,
        snippet ? el('div', { class: 's', text: snippet }) : null,
        el('div', { class: 'm' },
          el('span', { text: formatDate(n.updatedAt) }),
          pages > 1 ? el('span', { text: `· ${pages} sayfa` }) : null,
          n.audio.length ? el('span', { text: `· 🎙 ${n.audio.length}` }) : null,
          n.folderId && folderName(n.folderId) ? el('span', { class: 'chip', text: '📁 ' + folderName(n.folderId) }) : null,
          ...n.tags.map((t) => el('span', { class: 'chip', text: '#' + t })),
        ),
      );
      if (view.type === 'trash') {
        card.append(
          el('div', { class: 'trash-acts' },
            el('button', { text: 'Geri getir', onclick: (e) => { e.stopPropagation(); restoreNote(n); } }),
            el('button', { class: 'del', text: 'Kalıcı sil', onclick: (e) => { e.stopPropagation(); deleteNoteForever(n); } }),
          ),
        );
      }
      return card;
    }),
  );
}

function refresh() {
  renderSidebar();
  renderList();
}
const refreshSoon = debounce(refresh, 250);

function setView(type, id = null) {
  view.type = type;
  view.id = id;
  closeDrawer();
  showEditor(false);
  refresh();
}

// ---------- Tablet yerleşimi: çekmece ve tek sütun ----------
function closeDrawer() {
  document.body.classList.remove('drawer-open');
  $('#drawer-backdrop').hidden = true;
}

function toggleDrawer() {
  const open = !document.body.classList.contains('drawer-open');
  document.body.classList.add('drawer-anim');
  document.body.classList.toggle('drawer-open', open);
  $('#drawer-backdrop').hidden = !open;
}

// Dar ekranda (dikey tablet) not açıkken liste gizlenir; geri tuşu listeye döner.
function showEditor(on) {
  document.body.classList.toggle('single-editor', !!on && !!currentId);
  if (on) refit();
}

// Android geri tuşu: açık pencereyi, menüyü ya da notu kapatır. Kapatacak bir şey yoksa false döner.
function handleBack() {
  if (!$('#modal').hidden) {
    $('#modal-cancel').click();
    return true;
  }
  if (document.body.classList.contains('drawer-open')) {
    closeDrawer();
    return true;
  }
  if (!$('#more-menu').hidden) {
    $('#more-menu').hidden = true;
    return true;
  }
  if (closeWidthPicker()) return true;
  if (document.body.classList.contains('single-editor')) {
    flushText();
    showEditor(false);
    return true;
  }
  return false;
}
window.__murekkepBack = handleBack;

// ---------- Düzenleyici başlığı ----------
function renderHeader() {
  const n = state.notes.get(currentId);
  if (!n) return;
  const title = $('#note-title');
  if (document.activeElement !== title) title.value = n.title;
  const fav = $('#btn-fav');
  fav.textContent = n.favorite ? '★' : '☆';
  fav.classList.toggle('on', n.favorite);
  fav.title = n.favorite ? 'Favorilerden çıkar' : 'Favorilere ekle';
  const sel = $('#note-folder');
  sel.replaceChildren(
    el('option', { value: '', text: 'Klasörsüz' }),
    ...state.meta.folders.map((f) => el('option', { value: f.id, text: '📁 ' + f.name })),
    el('option', { value: '__new', text: '＋ Yeni klasör…' }),
  );
  sel.value = n.folderId || '';
  const box = $('#note-tags');
  $$('.tag-chip', box).forEach((c) => c.remove());
  const input = $('#tag-input');
  for (const t of n.tags) {
    box.insertBefore(
      el('span', { class: 'tag-chip', dataset: { tag: t } }, '#' + t, el('button', { title: 'Etiketi kaldır', text: '×', onclick: () => removeTag(n, t) })),
      input,
    );
  }
  const trashed = !!n.deletedAt;
  $('#trash-banner').hidden = !trashed;
  title.disabled = trashed;
  sel.disabled = trashed;
  input.hidden = trashed;
  $('#btn-fav').disabled = trashed;
  $$('.tag-chip button', box).forEach((b) => (b.hidden = trashed));
}

function openFromList(id) {
  selectNote(id);
  showEditor(true);
}

function selectNote(id) {
  if (id === currentId) return;
  flushText();
  currentId = id;
  const n = state.notes.get(id);
  $('#empty-editor').hidden = !!n;
  $('#editor').hidden = !n;
  $('#more-menu').hidden = true;
  if (!n) {
    closeNote();
    showEditor(false);
    renderList();
    return;
  }
  openNote(n);
  setReadOnly(!!n.deletedAt);
  renderHeader();
  if (!state.lastError) $('#save-status').textContent = state.dirty.size || state.saving ? 'Kaydediliyor…' : '✓ Kaydedildi';
  renderList();
}

function newNote() {
  const opts = {};
  if (view.type === 'folder') opts.folderId = view.id;
  const n = createNote(opts);
  if (view.type === 'tag') n.tags.push(view.id);
  if (view.type === 'fav') n.favorite = true;
  if (view.type === 'trash') setView('all');
  markDirty(n);
  currentId = null;
  closeDrawer();
  selectNote(n.id);
  showEditor(true);
  refresh();
  if (document.documentElement.classList.contains('mobil')) {
    // Tablette yeni not kalemle başlar (ekran klavyesi açılmaz).
    setTool('pen');
    return;
  }
  setTool('text');
  setTimeout(() => ed.views[0] && ed.views[0].text.focus(), 0);
}

function addTag(n, raw) {
  const t = raw.replace(/^#+/, '').trim().slice(0, 40);
  if (!t) return;
  if (n.tags.some((x) => x.toLocaleLowerCase('tr') === t.toLocaleLowerCase('tr'))) return;
  n.tags.push(t);
  markDirty(n);
  renderHeader();
  refresh();
}

function removeTag(n, t) {
  n.tags = n.tags.filter((x) => x !== t);
  markDirty(n);
  renderHeader();
  refresh();
}

// ---------- Klasörler ----------
async function newFolder() {
  const name = await askText('Yeni klasörün adı:', '', 'Oluştur');
  if (!name || !name.trim()) return null;
  const f = addFolder(name.trim());
  refresh();
  renderHeader();
  return f;
}

async function renameFolder(f) {
  const name = await askText('Klasörün yeni adı:', f.name, 'Kaydet');
  if (!name || !name.trim()) return;
  f.name = name.trim().slice(0, 80);
  saveMetaSoon();
  refresh();
  renderHeader();
}

async function removeFolder(f) {
  const count = [...state.notes.values()].filter((n) => n.folderId === f.id).length;
  const ok = await askConfirm(
    `"${f.name}" klasörü silinsin mi?` + (count ? `\nİçindeki ${count} not silinmez, “Klasörsüz” olur.` : ''),
    'Klasörü sil',
    true,
  );
  if (!ok) return;
  for (const n of state.notes.values()) {
    if (n.folderId === f.id) {
      n.folderId = null;
      markDirty(n, false);
    }
  }
  state.meta.folders = state.meta.folders.filter((x) => x.id !== f.id);
  saveMetaSoon();
  if (view.type === 'folder' && view.id === f.id) view.type = 'all';
  refresh();
  renderHeader();
}

// ---------- Çöp kutusu ----------
function trashNote(n) {
  flushText();
  n.deletedAt = Date.now();
  markDirty(n, false);
  if (currentId === n.id) selectNote(null);
  refresh();
  toast('Not çöp kutusuna taşındı. Çöp kutusundan geri getirebilirsiniz.');
}

function restoreNote(n) {
  n.deletedAt = null;
  markDirty(n, false);
  if (currentId === n.id) {
    setReadOnly(false);
    renderHeader();
  }
  refresh();
  toast('Not geri getirildi.');
}

async function deleteNoteForever(n) {
  if (!(await askConfirm(`"${noteTitle(n)}" kalıcı olarak silinsin mi?\nBu işlem geri alınamaz.`, 'Kalıcı sil', true))) return;
  if (currentId === n.id) selectNote(null);
  await deleteForever(n.id);
  refresh();
}

async function emptyTrash() {
  const list = [...state.notes.values()].filter((n) => n.deletedAt);
  if (!list.length) return;
  if (!(await askConfirm(`Çöp kutusundaki ${list.length} not kalıcı olarak silinsin mi?\nBu işlem geri alınamaz.`, 'Çöpü boşalt', true))) return;
  for (const n of list) {
    if (currentId === n.id) selectNote(null);
    await deleteForever(n.id);
  }
  refresh();
}

// ---------- PDF açma ----------
async function openPdf() {
  let f;
  try {
    f = await api.openFile('pdf');
  } catch (e) {
    toast('PDF açılamadı: ' + (e.message || e), true);
    return;
  }
  if (!f) return;
  let doc;
  try {
    doc = await loadPdfFromData(f.data.slice(0));
  } catch (e) {
    toast('Bu PDF dosyası okunamadı. Dosya bozuk ya da şifreli olabilir.', true);
    return;
  }
  const asset = await api.saveAsset('pdf', f.data);
  const pages = [];
  for (let i = 0; i < doc.numPages; i++) {
    const pg = await doc.getPage(i + 1);
    const vp = pg.getViewport({ scale: 1 });
    pages.push({ ...newPage(), h: Math.round((PAGE_W * vp.height) / vp.width), bg: { type: 'pdf', asset, index: i } });
  }
  const n = createNote({ folderId: view.type === 'folder' ? view.id : null, title: f.name.replace(/\.pdf$/i, '') });
  n.pages = pages;
  n.template = 'blank';
  markDirty(n);
  if (view.type === 'trash' || view.type === 'fav' || view.type === 'tag') setView('all');
  currentId = null;
  closeDrawer();
  selectNote(n.id);
  showEditor(true);
  refresh();
  setTool('pen');
  toast(`PDF açıldı (${pages.length} sayfa). Kalemle üzerine yazabilirsiniz.`);
}

// ---------- Dışa aktarma ----------
async function doExport(kind) {
  const n = state.notes.get(currentId);
  if (!n) return;
  flushText();
  toast(kind === 'pdf' ? 'PDF hazırlanıyor…' : 'Resim hazırlanıyor…');
  try {
    const data = kind === 'pdf' ? await exportPdf(n) : await exportPng(n);
    const file = await api.saveFile(noteTitle(n) + (kind === 'pdf' ? '.pdf' : '.png'), kind, data);
    if (file) toast('Kaydedildi: ' + file);
  } catch (e) {
    console.error(e);
    toast('Dışa aktarılamadı: ' + (e.message || e), true);
  }
}

// ---------- Yedek ----------
async function backup() {
  flushText();
  await flushAll();
  try {
    const file = await api.createBackup();
    if (file) toast('Yedek kaydedildi: ' + file);
  } catch (e) {
    toast('Yedek alınamadı: ' + (e.message || e), true);
  }
}

async function restore() {
  flushText();
  await flushAll();
  let info;
  try {
    info = await api.readBackup();
  } catch (e) {
    toast(e.message || String(e), true);
    return;
  }
  if (!info) return;
  const when = info.createdAt ? ` (${formatDate(Date.parse(info.createdAt))})` : '';
  const ok = await askConfirm(
    `"${info.file}"${when} yedeğinde ${info.notes} not var.\nBu notlar mevcut notlarınıza eklenecek; hiçbir not silinmez ya da değiştirilmez.\nDevam edilsin mi?`,
    'Geri yükle',
  );
  if (!ok) return;
  try {
    const added = await api.applyBackup();
    const keep = currentId;
    await loadAll();
    applyTheme();
    currentId = null;
    selectNote(state.notes.has(keep) ? keep : null);
    refresh();
    toast(`${added} not geri yüklendi.`);
  } catch (e) {
    toast('Geri yüklenemedi: ' + (e.message || e), true);
  }
}

// ---------- Tema ----------
function applyTheme() {
  const dark = state.meta.settings.theme === 'dark';
  document.body.classList.toggle('dark', dark);
  $('#btn-theme').textContent = dark ? '☀ Açık tema' : '☾ Koyu tema';
}

function toggleTheme() {
  state.meta.settings.theme = state.meta.settings.theme === 'dark' ? 'light' : 'dark';
  saveMetaSoon();
  applyTheme();
  rerenderTheme();
}

// ---------- Kayıt durumu ----------
onSaveStatus((s, err) => {
  const st = $('#save-status');
  st.textContent = s === 'saving' ? 'Kaydediliyor…' : s === 'error' ? '⚠ Kaydedilemedi' : '✓ Kaydedildi';
  st.title = err || '';
  st.style.color = s === 'error' ? 'var(--danger)' : '';
});

// ---------- Kısayollar ----------
function isTyping() {
  const a = document.activeElement;
  return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
}

function onKey(e) {
  if (!$('#modal').hidden) return;
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  const inField = document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
  if (mod && k === 'n') {
    e.preventDefault();
    newNote();
  } else if (mod && k === 'f') {
    e.preventDefault();
    $('#search').focus();
  } else if (mod && !inField && k === 'z' && !e.shiftKey) {
    e.preventDefault();
    undo();
  } else if (mod && !inField && (k === 'y' || (k === 'z' && e.shiftKey))) {
    e.preventDefault();
    redo();
  } else if (mod && (k === '=' || k === '+')) {
    e.preventDefault();
    setZoom(ed.zoom * 1.2);
  } else if (mod && k === '-') {
    e.preventDefault();
    setZoom(ed.zoom / 1.2);
  } else if (mod && k === '0') {
    e.preventDefault();
    setZoom(1);
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && hasSelection() && !isTyping()) {
    e.preventDefault();
    deleteSelection();
  } else if (e.key === 'Escape') {
    clearSelection();
    $('#more-menu').hidden = true;
  } else if (!mod && !e.altKey && !isTyping() && currentId && !ed.readOnly) {
    const map = { t: 'text', p: 'pen', h: 'highlighter', e: 'eraser', s: 'select' };
    if (map[k]) setTool(map[k]);
  }
}

// ---------- Başlangıç ----------
async function start() {
  initEditor({
    onChange: (n, typing) => {
      if (typing) refreshSoon();
      else refreshSoon();
    },
    onWidths: (w) => {
      state.meta.settings.widths = w;
      saveMetaSoon();
    },
  });

  $('#btn-new-note').addEventListener('click', newNote);
  $('#btn-new-note-2').addEventListener('click', newNote);
  $('#btn-open-pdf').addEventListener('click', openPdf);
  $$('.nav-item[data-filter]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.filter)));
  $('#btn-new-folder').addEventListener('click', newFolder);
  $('#search').addEventListener('input', (e) => {
    view.search = e.target.value;
    renderList();
  });
  $('#sort').addEventListener('change', (e) => {
    state.meta.settings.sort = e.target.value;
    saveMetaSoon();
    renderList();
  });
  $('#btn-empty-trash').addEventListener('click', emptyTrash);
  $('#btn-backup').addEventListener('click', backup);
  $('#btn-restore').addEventListener('click', restore);
  $('#btn-theme').addEventListener('click', toggleTheme);
  $('#btn-drawer').addEventListener('click', toggleDrawer);
  $('#drawer-backdrop').addEventListener('click', closeDrawer);
  $('#btn-back').addEventListener('click', handleBack);
  $('#btn-finger').addEventListener('click', () => {
    setFingerDraw(!ed.fingerDraw);
    state.meta.settings.fingerDraw = ed.fingerDraw;
    saveMetaSoon();
    toast(ed.fingerDraw ? 'Parmakla yazma açık: tek parmak da yazar, iki parmak kaydırır.' : 'Parmakla yazma kapalı: kalem yazar, parmak kaydırır.');
  });

  $('#note-title').addEventListener('input', (e) => {
    const n = state.notes.get(currentId);
    if (!n) return;
    n.title = e.target.value;
    markDirty(n);
    refreshSoon();
  });
  $('#note-title').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      setTool('text');
      ed.views[0] && ed.views[0].text.focus();
    }
  });
  $('#btn-fav').addEventListener('click', () => {
    const n = state.notes.get(currentId);
    if (!n) return;
    n.favorite = !n.favorite;
    markDirty(n, false);
    renderHeader();
    refresh();
  });
  $('#note-folder').addEventListener('change', async (e) => {
    const n = state.notes.get(currentId);
    if (!n) return;
    let v = e.target.value;
    if (v === '__new') {
      const f = await newFolder();
      v = f ? f.id : n.folderId || '';
    }
    n.folderId = v || null;
    markDirty(n, false);
    renderHeader();
    refresh();
  });
  $('#tag-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const n = state.notes.get(currentId);
      if (n) addTag(n, e.target.value);
      e.target.value = '';
    }
  });
  $('#tag-input').addEventListener('blur', (e) => {
    const n = state.notes.get(currentId);
    if (n && e.target.value.trim()) addTag(n, e.target.value);
    e.target.value = '';
  });
  $('#btn-more').addEventListener('click', (e) => {
    e.stopPropagation();
    $('#more-menu').hidden = !$('#more-menu').hidden;
  });
  document.addEventListener('click', () => ($('#more-menu').hidden = true));
  $('#more-menu').addEventListener('click', (e) => {
    const act = e.target.dataset.act;
    const n = state.notes.get(currentId);
    if (!act || !n) return;
    $('#more-menu').hidden = true;
    if (act === 'export-pdf') doExport('pdf');
    else if (act === 'export-png') doExport('png');
    else if (act === 'delete') trashNote(n);
  });
  $('#btn-restore-note').addEventListener('click', () => {
    const n = state.notes.get(currentId);
    if (n) restoreNote(n);
  });
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', debounce(refit, 200));
  window.addEventListener('beforeunload', () => flushText());

  api.onFlush(async () => {
    flushText();
    await flushAll();
  });

  try {
    const res = await loadAll();
    if (res.broken && res.broken.length) toast(`${res.broken.length} not dosyası okunamadı ve atlandı.`, true);
  } catch (e) {
    toast('Notlar yüklenemedi: ' + (e.message || e), true);
  }
  applyTheme();
  setFingerDraw(!!state.meta.settings.fingerDraw);
  setWidths(state.meta.settings.widths || {});
  refresh();
  const first = visibleNotes()[0];
  if (first) selectNote(first.id);
  document.body.dataset.ready = '1';
}

// Testlerin durumu okuyabilmesi için (yalnız okuma amaçlı).
window.__murekkep = { state, ed, view, current: () => state.notes.get(currentId) || null, selectNote, setView };

start();
