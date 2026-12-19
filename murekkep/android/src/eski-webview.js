// Eski Android WebView'leri (ör. Chrome 113) için eksik JavaScript özelliklerini tamamlar.
// Hem uygulama sayfasında hem PDF okuyucu iş parçacığında (worker) en başta yüklenir.
const def = (obj, name, value) => {
  if (obj && typeof obj[name] === 'undefined') {
    Object.defineProperty(obj, name, { value, writable: true, configurable: true, enumerable: false });
  }
};

def(Promise, 'withResolvers', function withResolvers() {
  let resolve, reject;
  const promise = new this((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
});

def(Promise, 'try', function promiseTry(fn, ...args) {
  return new this((resolve) => resolve(fn(...args)));
});

def(URL, 'parse', function parse(url, base) {
  try {
    return new URL(url, base);
  } catch (_) {
    return null;
  }
});

def(URL, 'canParse', function canParse(url, base) {
  try {
    new URL(url, base);
    return true;
  } catch (_) {
    return false;
  }
});

for (const M of [Map, WeakMap]) {
  def(M.prototype, 'getOrInsert', function getOrInsert(key, value) {
    if (!this.has(key)) this.set(key, value);
    return this.get(key);
  });
  def(M.prototype, 'getOrInsertComputed', function getOrInsertComputed(key, fn) {
    if (!this.has(key)) this.set(key, fn(key));
    return this.get(key);
  });
}

def(Math, 'sumPrecise', function sumPrecise(items) {
  // Kahan-Neumaier toplaması (yeterince hassas).
  let sum = 0;
  let c = 0;
  let any = false;
  for (const x of items) {
    any = true;
    const t = sum + x;
    c += Math.abs(sum) >= Math.abs(x) ? sum - t + x : x - t + sum;
    sum = t;
  }
  return any ? sum + c : -0;
});

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
def(Uint8Array, 'fromBase64', function fromBase64(str, opts = {}) {
  let s = String(str).replace(/[\t\n\f\r ]/g, '');
  if (opts.alphabet === 'base64url') s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
});
def(Uint8Array, 'fromHex', function fromHex(str) {
  const s = String(str);
  if (s.length % 2) throw new SyntaxError('Geçersiz onaltılık metin');
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) {
    const v = parseInt(s.substr(i * 2, 2), 16);
    if (Number.isNaN(v)) throw new SyntaxError('Geçersiz onaltılık metin');
    out[i] = v;
  }
  return out;
});
def(Uint8Array.prototype, 'toBase64', function toBase64(opts = {}) {
  let out = '';
  for (let i = 0; i < this.length; i += 3) {
    const a = this[i], b = this[i + 1], c = this[i + 2];
    out += B64[a >> 2] + B64[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? '=' : B64[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? '=' : B64[c & 63];
  }
  if (opts.alphabet === 'base64url') out = out.replace(/\+/g, '-').replace(/\//g, '_');
  if (opts.omitPadding) out = out.replace(/=+$/, '');
  return out;
});
def(Uint8Array.prototype, 'toHex', function toHex() {
  let out = '';
  for (let i = 0; i < this.length; i++) out += this[i].toString(16).padStart(2, '0');
  return out;
});
