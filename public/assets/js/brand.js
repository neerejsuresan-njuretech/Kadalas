// What a free file carries: the Kadalas mark in a corner, and in PDFs one last page about Njure Group.
// Ad-free files skip all of this. Photos for forms and passports never get a visible mark, only a line in the file details.
import { libPdf, canvas, toBlob, bytes, Say } from './core.js';
import { MARK } from './mark.js';
import { fit } from './ops-img.js';

const SITE = 'https://kadalas.njuregroup.in/', DETAIL = 'Made with Kadalas, an Njure Tech service, kadalas.njuregroup.in', PROMO = new URL('../promo.pdf', import.meta.url).href;
export const PLAIN = new Set(['form-photo', 'passport-photo-sheet']); // no visible mark: it could get an application rejected
const num = v => +v.toFixed(3);
let promo; const lastPage = () => promo ??= fetch(PROMO).then(r => { if (!r.ok) throw new Error('promo'); return r.arrayBuffer(); }).catch(e => { promo = null; throw e; });
export const ready = () => lastPage().catch(() => {}); // fetched early, so saving still works without a connection

/* ---------- PDF ---------- */
const tagged = (L, o, k) => { const d = o instanceof L.PDFStream ? o.dict : o; return d instanceof L.PDFDict && d.has(L.PDFName.of(k)); };
// Take off a mark and page from an earlier visit, so they never pile up.
export function strip(L, d) {
  const N = s => L.PDFName.of(s);
  for (let i = d.getPageCount() - 1; i >= 0; i--) {
    const n = d.getPage(i).node; if (tagged(L, n, 'KadalasPage') && d.getPageCount() > 1) { d.removePage(i); continue; }
    n.Resources()?.lookup(N('XObject'))?.delete?.(N('KadalasMark'));
    for (const k of ['Contents', 'Annots']) { const a = n.lookup(N(k)); if (!(a instanceof L.PDFArray)) continue; const keep = []; for (let j = 0; j < a.size(); j++) if (!tagged(L, a.lookup(j), 'KadalasMark')) keep.push(a.get(j)); if (keep.length < a.size()) n.set(N(k), d.context.obj(keep)); }
  }
}
function stampMark(L, d) {
  const cx = d.context, N = s => L.PDFName.of(s), rgb = h => [1, 3, 5].map(i => num(parseInt(h.slice(i, i + 2), 16) / 255)).join(' ');
  // outlines, with the page's upward direction
  const shape = t => { let s = '', x = 0, y = 0, sx = 0, sy = 0; const f = (a, b) => `${num(a)} ${num(MARK.h - b)} `; for (const m of t.matchAll(/([MLHVQCZ])([^MLHVQCZ]*)/g)) { const v = (m[2].match(/-?\d*\.?\d+/g) || []).map(Number); if (m[1] === 'Z') { s += 'h '; x = sx; y = sy; } else if (m[1] === 'H') for (const a of v) s += f(x = a, y) + 'l '; else if (m[1] === 'V') for (const a of v) s += f(x, y = a) + 'l '; else if (m[1] === 'Q') for (let i = 0; i < v.length; i += 4) { const [a, b, c, e] = v.slice(i, i + 4); s += f(x + (a - x) * 2 / 3, y + (b - y) * 2 / 3) + f(c + (a - c) * 2 / 3, e + (b - e) * 2 / 3) + f(c, e) + 'c '; x = c; y = e; } else if (m[1] === 'C') for (let i = 0; i < v.length; i += 6) { s += f(v[i], v[i + 1]) + f(v[i + 2], v[i + 3]) + f(v[i + 4], v[i + 5]) + 'c '; x = v[i + 4]; y = v[i + 5]; } else for (let i = 0; i < v.length; i += 2) { s += f(x = v[i], y = v[i + 1]) + (m[1] === 'M' && !i ? 'm ' : 'l '); if (m[1] === 'M' && !i) { sx = x; sy = y; } } } return s; };
  const art = cx.register(cx.flateStream(`/P gs 1 1 1 rg 0 0 ${MARK.w} ${MARK.h} re f /S gs ${MARK.parts.map(([c, t]) => `${rgb(c)} rg ${shape(t)}f`).join('\n')}`, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, MARK.w, MARK.h], Resources: { ExtGState: { P: { ca: 0.86 }, S: { ca: 1 } } } }));
  const q = cx.register(cx.flateStream('q\n')), Q = cx.register(cx.flateStream('\nQ\n'));
  for (const p of d.getPages()) {
    const b = p.getCropBox(), r = ((p.getRotation().angle % 360) + 360) % 360, side = r % 180, W = side ? b.height : b.width, H = side ? b.width : b.height; if (Math.min(W, H) < 150) continue;
    const s = Math.min(1.5, Math.max(0.55, Math.min(W, H) * 0.165 / MARK.w)), w = MARK.w * s, h = MARK.h * s, m = 7 * s, vx = W - m - w, vy = m;
    const [x, y] = r === 90 ? [b.width - vy, vx] : r === 180 ? [b.width - vx, b.height - vy] : r === 270 ? [vy, b.height - vx] : [vx, vy], c = Math.round(Math.cos(r * Math.PI / 180)), n = Math.round(Math.sin(r * Math.PI / 180)), X = x + b.x, Y = y + b.y;
    const put = cx.flateStream(`q ${num(c * s)} ${num(n * s)} ${num(-n * s)} ${num(c * s)} ${num(X)} ${num(Y)} cm /KadalasMark Do Q\n`); put.dict.set(N('KadalasMark'), L.PDFBool.True);
    const old = p.node.lookup(N('Contents')), list = old instanceof L.PDFArray ? Array.from({ length: old.size() }, (_, i) => old.get(i)) : p.node.get(N('Contents')) ? [p.node.get(N('Contents'))] : [];
    let res = p.node.Resources(); res = res ? res.clone(cx) : cx.obj({}); let xo = res.lookup(N('XObject')); xo = xo instanceof L.PDFDict ? xo.clone(cx) : cx.obj({}); xo.set(N('KadalasMark'), art); res.set(N('XObject'), xo); p.node.set(N('Resources'), res);
    p.node.set(N('Contents'), cx.obj([q, ...list, Q, cx.register(put)]));
    const dx = c * w - n * h, dy = n * w + c * h, link = cx.obj({ Type: 'Annot', Subtype: 'Link', Rect: [Math.min(X, X + dx), Math.min(Y, Y + dy), Math.max(X, X + dx), Math.max(Y, Y + dy)], Border: [0, 0, 0], KadalasMark: true, A: { Type: 'Action', S: 'URI', URI: L.PDFString.of(SITE) } });
    const an = p.node.lookup(N('Annots')), all = an instanceof L.PDFArray ? Array.from({ length: an.size() }, (_, i) => an.get(i)) : []; p.node.set(N('Annots'), cx.obj([...all, cx.register(link)]));
  }
}
export async function brandDoc(L, d, { page = true, mark = true, details = true } = {}) {
  strip(L, d); if (mark) stampMark(L, d);
  if (page) { const src = await L.PDFDocument.load(await lastPage()), [p] = await d.copyPages(src, [0]); p.node.set(L.PDFName.of('KadalasPage'), L.PDFBool.True); p.node.delete(L.PDFName.of('StructParents')); d.addPage(p); }
  if (details) d.setProducer(DETAIL);
}
// An ad-free file made from an earlier free one loses the old mark and page.
export async function unbrand(blob) {
  if (blob.type !== 'application/pdf') return blob;
  try { const L = await libPdf(), d = await L.PDFDocument.load(await bytes(blob), { updateMetadata: false }), N = s => L.PDFName.of(s), has = d.getPages().some(p => tagged(L, p.node, 'KadalasPage') || p.node.Resources()?.lookup(N('XObject'))?.has?.(N('KadalasMark'))); if (!has) return blob; strip(L, d); if (d.getProducer() === DETAIL) d.setProducer('Kadalas'); return new Blob([await d.save({ useObjectStreams: true, addDefaultPage: false })], { type: blob.type }); } catch { return blob; } // locked or unusual: leave it
}
async function brandPdf(blob, o, limit) {
  const L = await libPdf(), data = await bytes(blob);
  for (const step of [o, { ...o, page: false }, { page: false, mark: false, details: o.details }]) {
    if (step !== o && !o.page && step.mark !== false) continue;
    const d = await L.PDFDocument.load(data, { updateMetadata: false }); try { await brandDoc(L, d, step); } catch (e) { if (step.page) continue; throw e; }
    const out = new Blob([await d.save({ useObjectStreams: true, addDefaultPage: false })], { type: blob.type }); if (!limit || out.size <= limit) return { blob: out, page: !!step.page, mark: step.mark !== false };
  }
  return { blob, page: false, mark: false }; // no room at all under the limit
}

/* ---------- pictures ---------- */
export function markOn(src) { // a copy with the mark, or null when the picture is too small to carry one
  const W = src.width, H = src.height, side = Math.min(W, H); if (side < 400) return null;
  const c = canvas(W, H), x = c.getContext('2d'); x.drawImage(src, 0, 0); const h = Math.min(120, Math.max(24, side * 0.05), W * 0.6 * MARK.h / MARK.w), s = h / MARK.h, m = h * 0.35;
  x.translate(W - m - MARK.w * s, H - m - h); x.scale(s, s); x.fillStyle = 'rgba(255,255,255,.86)'; x.fillRect(0, 0, MARK.w, MARK.h); for (const [col, d] of MARK.parts) { x.fillStyle = col; x.fill(new Path2D(d)); } x.resetTransform(); return c;
}
async function note(blob, limit) { // a comment inside the JPG
  if (blob.type !== 'image/jpeg' || (limit && blob.size + DETAIL.length + 4 > limit)) return blob;
  const b = await bytes(blob), t = new TextEncoder().encode(DETAIL), n = t.length + 2; let at = 2; if (b[2] === 0xff && b[3] === 0xe0) at = 4 + (b[4] << 8 | b[5]);
  return new Blob([b.subarray(0, at), new Uint8Array([0xff, 0xfe, n >> 8, n & 255]), t, b.subarray(at)], { type: blob.type });
}
async function brandPicture(o) {
  const im = await createImageBitmap(o.blob), c = markOn(im), type = o.blob.type; im.close?.(); if (!c) return { blob: await note(o.blob, o.limit), mark: false };
  try {
    let b; if (o.limit && type !== 'image/png') b = (await fit(c, c.width, c.height, o.limit - 100, type)).blob; else b = await toBlob(c, type, o.q || 0.93);
    return { blob: await note(b, o.limit), mark: true };
  } catch (e) { if (e instanceof Say) return { blob: await note(o.blob, o.limit), mark: false }; throw e; } finally { c.width = 0; }
}

// out: { name, blob, limit?, q?, free? } -> what the free version is, and which parts it carries
export async function freeVersion(slug, out) {
  if (out.free) return { blob: out.free, mark: true, page: /\.pdf$/i.test(out.name) };
  const plain = PLAIN.has(slug);
  if (out.blob.type === 'application/pdf') return brandPdf(out.blob, plain ? { page: false, mark: false, details: true } : { page: true, mark: true, details: slug !== 'pdf-details' }, out.limit);
  if (/^image\/(jpeg|png|webp)$/.test(out.blob.type)) return plain ? { blob: await note(out.blob, out.limit), mark: false } : brandPicture(out);
  return { blob: out.blob, mark: false };
}
