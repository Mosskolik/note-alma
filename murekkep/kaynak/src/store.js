// Veriler: notlar, klasörler, ayarlar ve otomatik kayıt.
import { uid, htmlToText } from './util.js';
import { PAGE_W, PAGE_H } from './drawing.js';

const api = window.murekkepApi;
const TRASH_DAYS = 30;

export const state = {
  notes: new Map(),
  meta: { folders: [], settings: { theme: 'light', sort: 'updated' } },
  dirty: new Set(),
  saving: 0,
  lastError: null,
  listeners: new Set(),
};

export function onSaveStatus(fn) {
  state.listeners.add(fn);
}
function emitStatus() {
  const s = state.lastError ? 'error' : state.dirty.size || state.saving ? 'saving' : 'saved';
  for (const fn of state.listeners) fn(s, state.lastError);
}

export function newPage(template = 'lined') {
  return { id: uid(), w: PAGE_W, h: PAGE_H, bg: { type: 'template' }, strokes: [], images: [], html: '' };
}

export function createNote({ folderId = null, template = 'lined', title = '' } = {}) {
  const now = Date.now();
  const note = {
    id: uid(),
    title,
    folderId,
    tags: [],
    favorite: false,
    template,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    pages: [newPage(template)],
    audio: [],
  };
  state.notes.set(note.id, note);
  markDirty(note, false);
  return note;
}

function normalizeNote(n) {
  n.tags = Array.isArray(n.tags) ? n.tags.filter((t) => typeof t === 'string') : [];
  n.pages = Array.isArray(n.pages) && n.pages.length ? n.pages : [newPage()];
  for (const p of n.pages) {
    p.w = p.w || PAGE_W;
    p.h = p.h || PAGE_H;
    p.bg = p.bg || { type: 'template' };
    p.strokes = Array.isArray(p.strokes) ? p.strokes : [];
    p.images = Array.isArray(p.images) ? p.images : [];
    p.html = typeof p.html === 'string' ? p.html : '';
  }
  n.audio = Array.isArray(n.audio) ? n.audio : [];
  n.template = ['lined', 'grid', 'dotted', 'blank'].includes(n.template) ? n.template : 'lined';
  n.deletedAt = n.deletedAt || null;
  n.createdAt = n.createdAt || Date.now();
  n.updatedAt = n.updatedAt || n.createdAt;
  return n;
}

export async function loadAll() {
  const res = await api.loadAll();
  if (res.meta) {
    state.meta = res.meta;
    state.meta.folders = state.meta.folders || [];
    state.meta.settings = { theme: 'light', sort: 'updated', ...(state.meta.settings || {}) };
  }
  state.notes.clear();
  for (const n of res.notes) if (n && n.id) state.notes.set(n.id, normalizeNote(n));
  // 30 günden eski çöp kutusu notları kalıcı silinir.
  const limit = Date.now() - TRASH_DAYS * 86400000;
  for (const n of [...state.notes.values()]) {
    if (n.deletedAt && n.deletedAt < limit) await deleteForever(n.id);
  }
  return res;
}

const timers = new Map();

export function markDirty(note, touch = true) {
  if (touch) note.updatedAt = Date.now();
  state.dirty.add(note.id);
  clearTimeout(timers.get(note.id));
  timers.set(note.id, setTimeout(() => saveNote(note.id), 500));
  emitStatus();
}

export async function saveNote(id) {
  clearTimeout(timers.get(id));
  timers.delete(id);
  const note = state.notes.get(id);
  if (!note || !state.dirty.has(id)) return;
  state.dirty.delete(id);
  state.saving++;
  emitStatus();
  try {
    await api.saveNote(note);
    state.lastError = null;
  } catch (e) {
    state.dirty.add(id);
    state.lastError = 'Not kaydedilemedi: ' + (e.message || e);
    console.error(e);
  } finally {
    state.saving--;
    emitStatus();
  }
}

export async function flushAll() {
  await Promise.all([...state.dirty].map((id) => saveNote(id)));
  await saveMeta();
}

let metaTimer = null;
export function saveMetaSoon() {
  clearTimeout(metaTimer);
  metaTimer = setTimeout(saveMeta, 300);
}
export async function saveMeta() {
  clearTimeout(metaTimer);
  try {
    await api.saveMeta(state.meta);
  } catch (e) {
    state.lastError = 'Ayarlar kaydedilemedi: ' + (e.message || e);
    emitStatus();
  }
}

export async function deleteForever(id) {
  clearTimeout(timers.get(id));
  state.dirty.delete(id);
  state.notes.delete(id);
  await api.deleteNoteForever(id);
}

export function noteText(n) {
  return n.pages.map((p) => htmlToText(p.html)).join(' ').trim();
}

export function noteTitle(n) {
  if (n.title && n.title.trim()) return n.title.trim();
  const t = noteText(n);
  return t ? t.slice(0, 60) : 'Başlıksız not';
}

export function allTags() {
  const m = new Map();
  for (const n of state.notes.values()) {
    if (n.deletedAt) continue;
    for (const t of n.tags) m.set(t, (m.get(t) || 0) + 1);
  }
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'tr'));
}

export function addFolder(name) {
  const f = { id: uid(), name: name.slice(0, 80) };
  state.meta.folders.push(f);
  saveMetaSoon();
  return f;
}

export function folderName(id) {
  const f = state.meta.folders.find((x) => x.id === id);
  return f ? f.name : null;
}
