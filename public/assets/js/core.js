// Shared helpers: libraries, files, saving, passing files between tools, ad-free files.
export const cfg = window.KADALAS || { limits: { files: 100, mb: 500 }, adFree: { price: 1, max: 500 } };
export const VENDOR = new URL('../vendor/', import.meta.url).href;

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'style') n.style.cssText = v;
    else if (k in n && k !== 'list' && typeof v !== 'string') n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter(k => k != null && k !== false));
  return n;
}
export const svg = (inner, box = 24) => { const s = el('span', { class: 'i', 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 ${box} ${box}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square">${inner}</svg>`; return s; };

export const fmt = b => b < 1000 ? b + ' B' : b < 999500 ? (b / 1000).toFixed(b < 9950 ? 1 : 0) + ' KB' : (b / 1e6).toFixed(b < 9.95e6 ? 2 : 1) + ' MB';
export const stem = n => n.replace(/\.[^.]+$/, '');
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const tick = () => new Promise(r => setTimeout(r, 0));

// A problem the visitor can act on. Anything else is shown as a general failure.
export class Say extends Error {}

/* ---------- libraries, loaded only when a tool needs them ---------- */
const once = {};
const memo = (k, f) => (once[k] ??= f().catch(e => { delete once[k]; throw e; }));
const script = src => new Promise((ok, no) => document.head.append(el('script', { src, onload: ok, onerror: () => no(new Say('A part of this tool did not load. Check your connection and try again.')) })));
export const libPdf = () => memo('pdf', () => import(VENDOR + 'pdf-lib.esm.min.js'));
export const libView = () => memo('view', async () => {
  const m = await import(VENDOR + 'pdfjs/pdf.min.mjs');
  m.GlobalWorkerOptions.workerSrc = VENDOR + 'pdfjs/pdf.worker.min.mjs';
  return m;
});
export const libZip = () => memo('zip', async () => { await script(VENDOR + 'jszip.min.js'); return window.JSZip; });
export const libHeic = () => memo('heic', async () => { await script(VENDOR + 'heic2any.min.js'); return window.heic2any; });
export const libOcr = () => memo('ocr', async () => { const m = await import(VENDOR + 'tesseract/tesseract.esm.min.js'); return m.createWorker ? m : m.default; });

/* ---------- opening PDFs ---------- */
export const bytes = async f => new Uint8Array(await f.arrayBuffer());
export async function viewPdf(file, password) {
  const m = await libView();
  try {
    return await m.getDocument({
      data: await bytes(file), password, wasmUrl: VENDOR + 'pdfjs/wasm/', standardFontDataUrl: VENDOR + 'pdfjs/fonts/',
      cMapUrl: VENDOR + 'pdfjs/cmaps/', cMapPacked: true, verbosity: 0,
    }).promise;
  } catch (e) { throw pdfProblem(e, file.name); }
}
export async function editPdf(file, password) {
  const { PDFDocument } = await libPdf();
  try { const d = await PDFDocument.load(await bytes(file), { password, updateMetadata: false }); if (!d.getPageCount()) throw new Error('no pages'); return d; }
  catch (e) { throw pdfProblem(e, file.name); }
}
export const isLocked = e => e?.locked === true;
export function pdfProblem(e, name) {
  if (e instanceof Say) return e;
  const t = `${e?.name} ${e?.message}`;
  if (/password|encrypt/i.test(t)) { const s = new Say(`“${name}” has a password. Open it with Unlock PDF first, then use the unlocked copy here.`); s.locked = true; return s; }
  return new Say(`“${name}” could not be opened. It may be damaged, or not really a PDF.`);
}
export const closePdf = d => d?.loadingTask?.destroy();
export async function renderPage(doc, n, { scale = 1, width, dpi, bg = '#fff', maxPx = 16e6 } = {}) {
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  let s = width ? width / base.width : dpi ? dpi / 72 : scale;
  const px = base.width * s * base.height * s;
  if (px > maxPx) s *= Math.sqrt(maxPx / px);
  const vp = page.getViewport({ scale: s });
  const c = el('canvas', { width: Math.max(1, Math.round(vp.width)), height: Math.max(1, Math.round(vp.height)) });
  await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp, background: bg }).promise;
  page.cleanup();
  return c;
}

/* ---------- pictures ---------- */
export const isHeic = f => /hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name);
export async function picture(file) {
  const open = b => createImageBitmap(b, { imageOrientation: 'from-image' });
  try { return await open(file); } catch (e) {
    if (isHeic(file)) {
      const h = await libHeic();
      try { const out = await h({ blob: file, toType: 'image/jpeg', quality: 0.95 }); return await open(Array.isArray(out) ? out[0] : out); }
      catch { throw new Say(`“${file.name}” could not be read. It may be a Live Photo or a burst. Save it as a single photo and try again.`); }
    }
    // SVG and a few older formats only open through an <img>
    try {
      const url = URL.createObjectURL(file); const im = el('img', { src: url });
      await im.decode(); const c = canvas(im.naturalWidth || 1000, im.naturalHeight || 1000);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); return c;
    } catch { throw new Say(`“${file.name}” is not a picture this browser can open.`); }
  }
}
export const canvas = (w, h) => el('canvas', { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
export function draw(src, w, h, { crop, bg, turn = 0, flip = '' } = {}) {
  const c = canvas(turn % 180 ? h : w, turn % 180 ? w : h), x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
  x.imageSmoothingQuality = 'high';
  x.translate(c.width / 2, c.height / 2); x.scale(flip === 'h' ? -1 : 1, flip === 'v' ? -1 : 1); x.rotate(turn * Math.PI / 180);
  const r = crop || { x: 0, y: 0, w: src.width, h: src.height };
  // Halve in steps so big reductions stay crisp
  let s = src, sr = r;
  while (sr.w > w * 2.2 && sr.h > h * 2.2) {
    const t = canvas(sr.w / 2, sr.h / 2), tx = t.getContext('2d'); tx.imageSmoothingQuality = 'high';
    tx.drawImage(s, sr.x, sr.y, sr.w, sr.h, 0, 0, t.width, t.height); s = t; sr = { x: 0, y: 0, w: t.width, h: t.height };
  }
  x.drawImage(s, sr.x, sr.y, sr.w, sr.h, -w / 2, -h / 2, w, h);
  x.resetTransform();
  return c;
}
export const toBlob = (c, type = 'image/jpeg', q = 0.92) => new Promise((ok, no) => c.toBlob(b => {
  if (!b) return no(new Say('This picture is too large for the memory on this device. Try a smaller size.'));
  if (b.type !== type) return no(new Say('This browser cannot save WebP. Choose JPG or PNG, or open Kadalas in Chrome.'));
  ok(b);
}, type, q));
export const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/* ---------- saving ---------- */
let cap; // Claude preview only; null on the live site
const preview = () => (cap ??= window.claude?.use ? window.claude.use('downloads') : Promise.resolve(null));
if (window.claude?.use) preview();
export const inPreview = !!window.claude?.use;
export async function save(name, blob) {
  if (inPreview) {
    const d = await preview();
    if (!d) throw new Say('Saving is switched off in this preview. It works on the live site.');
    return d.save({ filename: name, data: blob });
  }
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export async function zip(outs) {
  const Z = new (await libZip())(), used = new Set();
  for (const o of outs) { let n = o.name, i = 2; while (used.has(n)) n = o.name.replace(/(\.[^.]+)$/, `-${i++}$1`); used.add(n); Z.file(n, o.blob); }
  return Z.generateAsync({ type: 'blob' });
}
export const asFile = o => new File([o.blob], o.name, { type: o.blob.type });

/* ---------- carrying a file from one tool to the next ---------- */
let carried = null, calm = false;
const db = () => new Promise((ok, no) => { const r = indexedDB.open('kadalas', 1); r.onupgradeneeded = () => r.result.createObjectStore('carry'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('carry', mode), q = f(t.objectStore('carry')); t.oncomplete = () => { d.close(); ok(q.result); }; t.onerror = () => no(t.error); }); };
// `paid`: how many of these files already had an ad-free file spent on them, so the next tool does not count them twice
export async function carry(files, slug, paid = 0) {
  carried = { files, paid }; calm = paid > 0;
  if (!inPreview) try { await tx('readwrite', s => s.put({ files, paid, at: Date.now() }, 'f')); sessionStorage.setItem('kadalas.carry', '1'); if (paid) sessionStorage.setItem('kadalas.calm', '1'); } catch { /* private mode: the visitor picks the file again */ }
  go(slug);
}
export async function pickCarried() {
  if (carried) { const f = carried; carried = null; return f; }
  try {
    if (!sessionStorage.getItem('kadalas.carry')) return null;
    sessionStorage.removeItem('kadalas.carry');
    const v = await tx('readwrite', s => { const g = s.get('f'); s.delete('f'); return g; });
    return v && Date.now() - v.at < 6e5 ? v : null;
  } catch { return null; }
}
export const href = slug => inPreview || window.KADALAS_ONE_PAGE ? '#' + (slug || 'home') : '/' + slug;
export const go = slug => { location.href = href(slug); };

export function takeCalm() { let c = calm; calm = false; try { c ||= !!sessionStorage.getItem('kadalas.calm'); sessionStorage.removeItem('kadalas.calm'); } catch { /* storage off */ } return c; }

/* ---------- small memory on this device ---------- */
const ram = {}; // stands in when the browser blocks storage
export const mem = {
  get(k, d) { try { const v = localStorage.getItem('kadalas.' + k); return v == null ? d : JSON.parse(v); } catch { return ram[k] ?? d; } },
  set(k, v) { ram[k] = v; try { localStorage.setItem('kadalas.' + k, JSON.stringify(v)); } catch { /* storage off */ } },
  del(k) { delete ram[k]; try { localStorage.removeItem('kadalas.' + k); } catch { /* storage off */ } },
};

/* ---------- ad-free files ---------- */
// The server holds the true count for each payment. This browser keeps the pass and the last count it was told.
export const api = async (path, body) => {
  let r; try { r = await fetch('/api/' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true } : {}); } catch { throw Object.assign(new Say('There is no connection to the payment service. Try again in a minute.'), { offline: true }); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Say(j.error || 'The payment service did not answer. Try again in a minute.'), { status: r.status }); return j;
};
const passes = () => mem.get('passes', []);
export const left = () => passes().reduce((a, p) => a + Math.max(0, p.left), 0);
export function keepPass(p) { mem.set('passes', [...passes().filter(x => x.id !== p.id && x.left > 0), { id: p.id, token: p.token, left: p.left }]); }
// Counted here at once, so saving never waits for the network. The server is told straight after, or next time there is a connection.
export function spend(n) {
  const list = passes(), queue = mem.get('spend', []);
  for (const p of list) { const k = Math.min(n, Math.max(0, p.left)); if (!k) continue; p.left -= k; n -= k; queue.push({ id: p.id, token: p.token, files: k, run: crypto.randomUUID() }); if (!n) break; }
  mem.set('passes', list); mem.set('spend', queue); settle();
}
let settling;
export const settle = () => settling ??= (async () => {
  for (let q; (q = mem.get('spend', [])[0]);) {
    let r; try { r = await api('use', q); } catch (e) { if (e.offline || e.status === 429 || e.status >= 500) return; }
    const rest = mem.get('spend', []).filter(x => x.run !== q.run), waiting = rest.filter(x => x.id === q.id).reduce((a, x) => a + x.files, 0);
    mem.set('spend', rest); if (r) mem.set('passes', passes().map(p => p.id === q.id ? { ...p, left: Math.max(0, r.left - waiting) } : p));
  }
})().finally(() => { settling = null; });
// Before paying, this browser makes a code and sends it along to the payment page. Whoever holds the code can collect the files.
export function newCode() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', b = crypto.getRandomValues(new Uint8Array(24)); let c = ''; for (const x of b) if (x < 248 && c.length < 14) c += A[x % 31]; return c.length === 14 ? c : newCode(); }
export const waiting = () => mem.get('codes', []).filter(c => Date.now() - c.at < 3 * 864e5);
export const remember = code => mem.set('codes', [...waiting(), { code, at: Date.now() }].slice(-5));
export async function collect() {
  let got = 0;
  for (const { code } of waiting()) {
    const r = await api('claim', { code }); if (!r.passes?.length) continue;
    r.passes.forEach(keepPass); got += r.passes.reduce((a, p) => a + p.left, 0); mem.set('codes', mem.get('codes', []).filter(c => c.code !== code));
  }
  return got;
}
