// Metin alanına giren HTML'i temizler: yalnız biçim etiketleri kalır, betik ve olay öznitelikleri atılır.
const ALLOWED = {
  B: [], STRONG: [], I: [], EM: [], U: [], S: [], STRIKE: [], BR: [], P: [], DIV: [], SPAN: [],
  UL: ['class'], OL: [], LI: ['data-checked'], FONT: ['size', 'color'], H1: [], H2: [], H3: [], BLOCKQUOTE: [], SUB: [], SUP: [],
};
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'TEMPLATE', 'SVG', 'MATH', 'NOSCRIPT', 'FORM', 'INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'IMG', 'VIDEO', 'AUDIO', 'CANVAS', 'HEAD', 'TITLE']);
const STYLE_PROPS = new Set(['color', 'background-color', 'font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'text-align', 'font-size']);
const SAFE_VALUE = /^[#(),.%\w\s-]+$/;

function cleanStyle(style) {
  const out = [];
  for (const part of String(style).split(';')) {
    const i = part.indexOf(':');
    if (i < 0) continue;
    const k = part.slice(0, i).trim().toLowerCase();
    const v = part.slice(i + 1).trim();
    if (STYLE_PROPS.has(k) && SAFE_VALUE.test(v) && !/url|expression/i.test(v)) out.push(`${k}: ${v}`);
  }
  return out.join('; ');
}

function cleanNode(node) {
  for (const child of [...node.childNodes]) {
    if (child.nodeType === Node.TEXT_NODE) continue;
    if (child.nodeType !== Node.ELEMENT_NODE) {
      child.remove();
      continue;
    }
    const tag = child.tagName.toUpperCase();
    if (DROP.has(tag)) {
      child.remove();
      continue;
    }
    cleanNode(child);
    if (!ALLOWED[tag]) {
      child.replaceWith(...child.childNodes);
      continue;
    }
    for (const attr of [...child.attributes]) {
      const name = attr.name.toLowerCase();
      if (name === 'style') {
        const s = cleanStyle(attr.value);
        if (s) child.setAttribute('style', s);
        else child.removeAttribute('style');
      } else if (!ALLOWED[tag].includes(name)) child.removeAttribute(attr.name);
      else if (name === 'class' && attr.value !== 'checklist') child.removeAttribute('class');
      else if (name === 'data-checked' && attr.value !== 'true' && attr.value !== 'false') child.setAttribute('data-checked', 'false');
      else if (name === 'color' && !SAFE_VALUE.test(attr.value)) child.removeAttribute('color');
      else if (name === 'size' && !/^[1-7]$/.test(attr.value)) child.removeAttribute('size');
    }
  }
}

export function sanitizeHtml(html) {
  if (!html) return '';
  // <template> içeriği etkisizdir: betik ve olay öznitelikleri hiç çalışmaz.
  const t = document.createElement('template');
  t.innerHTML = html;
  cleanNode(t.content);
  const box = document.createElement('div');
  box.append(t.content);
  return box.innerHTML;
}
