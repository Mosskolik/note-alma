// Küçük yardımcılar.
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function uid() {
  const a = new Uint8Array(9);
  crypto.getRandomValues(a);
  return [...a].map((b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
}

export function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(e.dataset, v);
    else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null) e.append(c);
  return e;
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const fmtDate = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export function formatDate(ms) {
  return ms ? fmtDate.format(new Date(ms)) : '';
}

export function htmlToText(html) {
  if (!html) return '';
  const t = document.createElement('template');
  t.innerHTML = html;
  t.content.querySelectorAll('li, p, div, br, h1, h2, h3').forEach((n) => {
    n.before(' ');
    n.after(' ');
  });
  return (t.content.textContent || '').replace(/\s+/g, ' ').trim();
}

export function debounce(fn, ms) {
  let t = null;
  const f = (...a) => {
    clearTimeout(t);
    t = setTimeout(() => {
      t = null;
      fn(...a);
    }, ms);
  };
  f.flush = () => {
    if (t) {
      clearTimeout(t);
      t = null;
      fn();
    }
  };
  f.pending = () => t !== null;
  return f;
}

// --- Bildirim ve iletişim kutuları (Electron'da prompt/confirm yok) ---
let toastTimer = null;
export function toast(msg, isError = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.toggle('error', isError);
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), isError ? 6000 : 2800);
}

function openModal({ text, input = null, okText = 'Tamam', danger = false, cancel = true }) {
  return new Promise((resolve) => {
    const m = document.getElementById('modal');
    const inp = document.getElementById('modal-input');
    const ok = document.getElementById('modal-ok');
    const cn = document.getElementById('modal-cancel');
    document.getElementById('modal-text').textContent = text;
    inp.hidden = input === null;
    inp.value = input ?? '';
    ok.textContent = okText;
    ok.classList.toggle('danger', danger);
    cn.hidden = !cancel;
    m.hidden = false;
    (input !== null ? inp : ok).focus();
    if (input !== null) inp.select();
    const finish = (val) => {
      m.hidden = true;
      ok.onclick = cn.onclick = inp.onkeydown = m.onkeydown = null;
      resolve(val);
    };
    ok.onclick = () => finish(input !== null ? inp.value : true);
    cn.onclick = () => finish(input !== null ? null : false);
    m.onkeydown = (e) => {
      if (e.key === 'Escape') finish(input !== null ? null : false);
      if (e.key === 'Enter') {
        e.preventDefault();
        ok.click();
      }
    };
  });
}

export const askText = (text, value = '', okText = 'Tamam') => openModal({ text, input: value, okText });
export const askConfirm = (text, okText = 'Evet', danger = false) => openModal({ text, okText, danger });
export const showInfo = (text) => openModal({ text, cancel: false });
