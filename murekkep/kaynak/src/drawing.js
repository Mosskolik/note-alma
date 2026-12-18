// Çizim: sayfa şablonları, kalem/fosforlu kalem çizgileri, silgi ve seçim geometrisi.
export const PAGE_W = 794;
export const PAGE_H = 1123;

export const PEN_COLORS = ['#1b1b1b', '#1f4fbf', '#c0392b', '#1e8a4c', '#8e44ad', '#e67e22', '#ffffff'];
export const HL_COLORS = ['#ffe066', '#8ce99a', '#74c0fc', '#ffa8a8', '#e599f7', '#ffc078'];

// Koyu temada siyah mürekkep açık renkte gösterilir (dışa aktarmada gerçek rengi kullanılır).
export function displayColor(color, dark) {
  if (!dark) return color;
  const c = (color || '').toLowerCase();
  if (c === '#1b1b1b' || c === '#000000' || c === '#000') return '#ecebe6';
  if (c === '#ffffff' || c === '#fff') return '#23292c';
  return color;
}

export function drawTemplate(ctx, template, w, h, dark) {
  const line = dark ? 'rgba(160,185,190,0.22)' : 'rgba(60,110,140,0.22)';
  const margin = dark ? 'rgba(230,120,110,0.30)' : 'rgba(210,90,80,0.35)';
  ctx.save();
  if (template === 'lined') {
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = 96; y < h - 20; y += 32) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();
    ctx.strokeStyle = margin;
    ctx.beginPath();
    ctx.moveTo(72.5, 0);
    ctx.lineTo(72.5, h);
    ctx.stroke();
  } else if (template === 'grid') {
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 28; x < w; x += 28) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
    }
    for (let y = 28; y < h; y += 28) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();
  } else if (template === 'dotted') {
    ctx.fillStyle = dark ? 'rgba(170,195,200,0.45)' : 'rgba(60,90,110,0.42)';
    for (let y = 28; y < h; y += 28) {
      for (let x = 28; x < w; x += 28) {
        ctx.beginPath();
        ctx.arc(x, y, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

// Bastırma gücü (0..1) çizgi kalınlığını belirler. Fare 0.5 verir: kalınlık seçilen değer olur.
export function pressureWidth(base, p) {
  const pr = p == null || Number.isNaN(p) ? 0.5 : p;
  return Math.max(0.4, base * (0.2 + 1.6 * pr));
}

export function drawStroke(ctx, s, dark) {
  const pts = s.points;
  if (!pts || !pts.length) return;
  const color = displayColor(s.color, dark);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (s.tool === 'highlighter') {
    ctx.globalAlpha = 0.38;
    ctx.strokeStyle = color;
    ctx.lineWidth = s.width;
    ctx.lineCap = 'square';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    if (pts.length === 1) ctx.lineTo(pts[0][0] + 0.1, pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0][0], pts[0][1], pressureWidth(s.width, pts[0][2]) / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  // Her parça, iki uç noktanın ortalama basıncına göre kalınlık alır; orta noktalardan geçen eğrilerle yumuşatılır.
  let prevMid = pts[0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    ctx.lineWidth = pressureWidth(s.width, ((a[2] ?? 0.5) + (b[2] ?? 0.5)) / 2);
    ctx.beginPath();
    ctx.moveTo(prevMid[0], prevMid[1]);
    ctx.quadraticCurveTo(a[0], a[1], mid[0], mid[1]);
    if (i === pts.length - 1) ctx.lineTo(b[0], b[1]);
    ctx.stroke();
    prevMid = mid;
  }
  ctx.restore();
}

export function strokeBounds(s) {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const p of s.points) {
    if (p[0] < x1) x1 = p[0];
    if (p[1] < y1) y1 = p[1];
    if (p[0] > x2) x2 = p[0];
    if (p[1] > y2) y2 = p[1];
  }
  const pad = s.width / 2;
  return { x: x1 - pad, y: y1 - pad, w: x2 - x1 + 2 * pad, h: y2 - y1 + 2 * pad };
}

function distToSegSq(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len = dx * dx + dy * dy;
  let t = len ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx, cy = ay + t * dy;
  return (px - cx) ** 2 + (py - cy) ** 2;
}

export function strokeHit(s, x, y, r) {
  const rr = (r + s.width / 2) ** 2;
  const pts = s.points;
  if (pts.length === 1) return (pts[0][0] - x) ** 2 + (pts[0][1] - y) ** 2 <= rr;
  for (let i = 1; i < pts.length; i++) {
    if (distToSegSq(x, y, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) <= rr) return true;
  }
  return false;
}

// Alan silgisi: silgi dairesinin içindeki noktaları çıkarır, çizgiyi parçalara böler.
export function eraseArea(strokes, x, y, r) {
  let changed = false;
  const out = [];
  const rr = r * r;
  for (const s of strokes) {
    if (!strokeHit(s, x, y, r)) {
      out.push(s);
      continue;
    }
    changed = true;
    // Uzun parçalarda silgi noktalar arasına düşebilir: önce noktaları sıklaştır.
    const dense = [];
    const pts = s.points;
    for (let i = 0; i < pts.length; i++) {
      if (i > 0) {
        const a = pts[i - 1], b = pts[i];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const n = Math.floor(d / Math.max(1, r / 2));
        for (let k = 1; k < n; k++) {
          const t = k / n;
          dense.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (a[2] ?? 0.5) + ((b[2] ?? 0.5) - (a[2] ?? 0.5)) * t]);
        }
      }
      dense.push(pts[i]);
    }
    let cur = [];
    const flush = () => {
      if (cur.length) out.push({ ...s, id: s.id + '_' + Math.random().toString(36).slice(2, 7), points: cur });
      cur = [];
    };
    for (const p of dense) {
      if ((p[0] - x) ** 2 + (p[1] - y) ** 2 <= rr) flush();
      else cur.push(p);
    }
    flush();
  }
  return changed ? out : null;
}

export function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function unionRect(rects) {
  if (!rects.length) return null;
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const r of rects) {
    x1 = Math.min(x1, r.x);
    y1 = Math.min(y1, r.y);
    x2 = Math.max(x2, r.x + r.w);
    y2 = Math.max(y2, r.y + r.h);
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}
