// Edit PDF. Changes the words inside the page itself: the same font, size, colour and place stay in use, because the
// page keeps pointing at the font already stored in the document. Letters that were not touched are not rewritten.
import { libPdf, editPdf, Say, stem } from './core.js';
import { NAMES, STANDARD, MAC, CFF } from './glyphs.js';

const lat = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
const raw = s => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
const mul = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const back = (m, x, y) => { const d = m[0] * m[3] - m[1] * m[2] || 1e-9; return [(x * m[3] - y * m[2]) / d, (y * m[0] - x * m[1]) / d]; }; // undo the turning and scaling of m
const num = v => { const s = (Math.abs(v) < 5e-7 ? 0 : v).toFixed(Math.abs(v) < 1 ? 6 : 4); return s.replace(/\.?0+$/, '') || '0'; };
const mat = m => m.map(num).join(' ');
const u16 = (b, p) => b[p] << 8 | b[p + 1], u32 = (b, p) => (b[p] * 16777216) + (b[p + 1] << 16 | b[p + 2] << 8 | b[p + 3]);

/* ---------- reading what a page draws ---------- */
class Name { constructor(n) { this.n = n; } }
const WS = c => c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 0, DEL = c => c === 40 || c === 41 || c === 60 || c === 62 || c === 91 || c === 93 || c === 123 || c === 125 || c === 47 || c === 37;
const HEX = c => c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 70 ? c - 55 : c >= 97 && c <= 102 ? c - 87 : -1;
export function read(b) { // -> [{ op, a: arguments, s, e: where it starts and ends }]
  const out = [], n = b.length; let i = 0;
  const skip = () => { for (;;) { while (i < n && WS(b[i])) i++; if (b[i] !== 37 || i >= n) return; while (i < n && b[i] !== 10 && b[i] !== 13) i++; } };
  const text = () => {
    const r = []; let d = 1; i++;
    while (i < n) {
      let c = b[i++];
      if (c === 92) {
        c = b[i++]; const k = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 }[c];
        if (k) r.push(k); else if (c >= 48 && c <= 55) { let v = c - 48; for (let j = 0; j < 2 && b[i] >= 48 && b[i] <= 55; j++) v = v * 8 + b[i++] - 48; r.push(v & 255); }
        else if (c === 13) { if (b[i] === 10) i++; } else if (c !== 10) r.push(c);
      } else if (c === 40) { d++; r.push(c); } else if (c === 41) { if (!--d) break; r.push(c); } else r.push(c);
    }
    return Uint8Array.from(r);
  };
  const hex = () => { const r = []; let h = -1; i++; while (i < n && b[i] !== 62) { const v = HEX(b[i++]); if (v < 0) continue; if (h < 0) h = v; else { r.push(h << 4 | v); h = -1; } } i++; if (h >= 0) r.push(h << 4); return Uint8Array.from(r); };
  const list = end => { const r = []; for (;;) { skip(); if (i >= n) break; if (b[i] === end) { i += end === 62 ? 2 : 1; break; } const v = one(); if ('v' in v) r.push(v.v); } return r; };
  const one = () => {
    const c = b[i];
    if (c === 47) { const j = ++i; while (i < n && !WS(b[i]) && !DEL(b[i])) i++; return { v: new Name(lat(b.subarray(j, i)).replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))) }; }
    if (c === 40) return { v: text() };
    if (c === 60) { if (b[i + 1] === 60) { i += 2; return { v: { dict: list(62) } }; } return { v: hex() }; }
    if (c === 91) { i++; return { v: list(93) }; }
    if (DEL(c)) { i++; return {}; }
    const j = i; while (i < n && !WS(b[i]) && !DEL(b[i])) i++; const t = lat(b.subarray(j, i));
    if (/^[+-]*\.?\d/.test(t)) return { v: parseFloat(t.replace(/^[+-]*(?=[+-])/, '')) || 0 };
    return t === 'true' || t === 'false' || t === 'null' ? { v: t } : { op: t };
  };
  let a = [], s = -1;
  for (;;) {
    skip(); if (i >= n) break; if (s < 0) s = i;
    const q = one(); if ('v' in q) { a.push(q.v); continue; } if (!q.op) continue;
    if (q.op === 'BI') { // a picture written straight into the page
      for (;;) { skip(); if (i >= n) break; const z = one(); if (z.op === 'ID') break; }
      i++; for (; i < n; i++) if (b[i] === 69 && b[i + 1] === 73 && WS(b[i - 1]) && (i + 2 >= n || WS(b[i + 2])) && b.subarray(i + 2, i + 12).every(c => c < 128 && (c > 31 || WS(c)))) { i += 2; break; }
    }
    out.push({ op: q.op, a, s, e: Math.min(i, n) }); a = []; s = -1;
  }
  return out;
}

/* ---------- fonts ---------- */
const uni = b => { let s = ''; for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode(u16(b, i)); return s; };
const val = b => b.reduce((a, x) => a * 256 + x, 0);
function cmapOf(b) { // both kinds: letters for each code, and glyph numbers for each code
  const to = new Map(), cid = [], space = []; let stack = [];
  const next = (s, k) => k ? s.slice(0, -1) + String.fromCharCode(s.charCodeAt(s.length - 1) + k) : s;
  for (const { op, a } of read(b)) {
    if (/^end(cidrange|cidchar|bfchar|bfrange|codespacerange)$/.test(op)) stack = a; else continue;
    if (op === 'endbfchar') for (let i = 0; i + 1 < stack.length; i += 2) { if (stack[i + 1] instanceof Uint8Array) to.set(val(stack[i]), uni(stack[i + 1])); }
    else if (op === 'endbfrange') for (let i = 0; i + 2 < stack.length; i += 3) { const lo = val(stack[i]), hi = Math.min(val(stack[i + 1]), lo + 65535), d = stack[i + 2]; for (let c = lo; c <= hi; c++) { const u = Array.isArray(d) ? d[c - lo] && uni(d[c - lo]) : next(uni(d), c - lo); if (u) to.set(c, u); } }
    else if (op === 'endcodespacerange') for (let i = 0; i + 1 < stack.length; i += 2) space.push([stack[i].length, val(stack[i]), val(stack[i + 1])]);
    else if (op === 'endcidrange') for (let i = 0; i + 2 < stack.length; i += 3) cid.push([val(stack[i]), val(stack[i + 1]), stack[i + 2]]);
    else for (let i = 0; i + 1 < stack.length; i += 2) cid.push([val(stack[i]), val(stack[i]), stack[i + 1]]);
  }
  return { to, cid, space };
}
function trueType(b) { // which shapes the stored font really holds
  let p = 0; if (u32(b, 0) === 0x74746366) p = u32(b, 12);
  const T = {}; for (let i = 0, n = u16(b, p + 4); i < n; i++) { const r = p + 12 + i * 16; T[lat(b.subarray(r, r + 4)).trim()] = [u32(b, r + 8), u32(b, r + 12)]; }
  if (T.CFF) return { cff: b.subarray(T.CFF[0], T.CFF[0] + T.CFF[1]), ...maps() };
  if (!T.loca || !T.glyf || !T.head) return null;
  const long = u16(b, T.head[0] + 50), L = T.loca[0], n = T.loca[1] / (long ? 4 : 2) - 1, em = u16(b, T.head[0] + 18) || 1000, off = g => long ? u32(b, L + g * 4) : u16(b, L + g * 2) * 2;
  const nh = T.hhea ? u16(b, T.hhea[0] + 34) : 0;
  return { n, size: g => g >= 0 && g < n ? off(g + 1) - off(g) : 0, wide: g => T.hmtx && nh ? u16(b, T.hmtx[0] + Math.min(g, nh - 1) * 4) / em : 0, ...maps() };
  function maps() {
    const m = {}; if (!T.cmap) return { m };
    const c = T.cmap[0]; for (let i = 0, k = u16(b, c + 2); i < k; i++) { const e = c + 4 + i * 8; try { m[u16(b, e) + ',' + u16(b, e + 2)] = sub(c + u32(b, e + 4)); } catch { /* unusual table */ } }
    return { m };
  }
  function sub(q) {
    const f = u16(b, q), M = new Map();
    if (f === 0) for (let i = 0; i < 256; i++) { if (b[q + 6 + i]) M.set(i, b[q + 6 + i]); }
    else if (f === 4) { const s = u16(b, q + 6) / 2, E = q + 14, S = E + s * 2 + 2, D = S + s * 2, R = D + s * 2; for (let i = 0; i < s; i++) for (let c = u16(b, S + i * 2), e = u16(b, E + i * 2); c <= e && c < 65535; c++) { const r = u16(b, R + i * 2), g = r ? u16(b, R + i * 2 + r + (c - u16(b, S + i * 2)) * 2) : c; if (r && !g) continue; const v = (g + u16(b, D + i * 2)) & 65535; if (v) M.set(c, v); } }
    else if (f === 6) { const s = u16(b, q + 6); for (let i = 0, k = u16(b, q + 8); i < k; i++) M.set(s + i, u16(b, q + 10 + i * 2)); }
    else if (f === 12) for (let i = 0, k = Math.min(u32(b, q + 12), 5000); i < k; i++) { const r = q + 16 + i * 12; for (let c = u32(b, r), e = Math.min(u32(b, r + 4), c + 70000), g = u32(b, r + 8), c0 = c; c <= e; c++) M.set(c, g + c - c0); }
    return M;
  }
}
function cffFont(b) { // names or numbers of the shapes in a compact font, and how long each drawing is
  const index = p => { const n = u16(b, p); if (!n) return { n, end: p + 2, at: () => [0, 0] }; const z = b[p + 2], o = i => { let v = 0; for (let k = 0; k < z; k++) v = v * 256 + b[p + 3 + i * z + k]; return v; }, base = p + 2 + (n + 1) * z; return { n, end: base + o(n), at: i => [base + o(i), base + o(i + 1)] }; };
  const nameI = index(b[2]), topI = index(nameI.end), strI = index(topI.end), top = {}, [s, e] = topI.at(0); let st = [];
  for (let p = s; p < e;) {
    const c = b[p++];
    if (c <= 21) { top[c === 12 ? 1200 + b[p++] : c] = st; st = []; }
    else if (c === 28) { st.push(u16(b, p) << 16 >> 16); p += 2; } else if (c === 29) { st.push(u32(b, p) | 0); p += 4; }
    else if (c === 30) { while ((b[p] & 15) !== 15 && b[p] >> 4 !== 15) p++; p++; st.push(0); }
    else if (c <= 246) st.push(c - 139); else if (c <= 250) st.push((c - 247) * 256 + b[p++] + 108); else if (c < 255) st.push(-(c - 251) * 256 - b[p++] - 108);
  }
  const cs = index(top[17][0]), set = [0], q = top[15]?.[0] || 0, n = cs.n;
  if (q < 3) for (let i = 1; i < n; i++) set.push(i); else { const f = b[q]; let p = q + 1; if (!f) for (; set.length < n; p += 2) set.push(u16(b, p)); else while (set.length < n) { let v = u16(b, p), k = f === 1 ? b[p + 2] : u16(b, p + 2); p += f === 1 ? 3 : 4; for (; k >= 0 && set.length < n; k--) set.push(v++); } }
  const size = g => { const [x, y] = cs.at(g); return y - x; }, str = i => i < 391 ? CFF[i] : (() => { const [x, y] = strI.at(i - 391); return lat(b.subarray(x, y)); })();
  return { cid: !!top[1230], n, by: new Map(set.map((v, g) => [top[1230] ? v : str(v), g])), size: g => g > 0 && g < n ? size(g) : 0 };
}
function type1Names(b, clear) { // the drawings in an old Type 1 font are lightly scrambled; their names are inside
  let p = clear || lat(b).indexOf('eexec') + 5; while (WS(b[p])) p++;
  let src = b.subarray(p); if ([0, 1, 2, 3].every(i => HEX(src[i]) >= 0)) { const r = []; let h = -1; for (const c of src) { const v = HEX(c); if (v < 0) continue; if (h < 0) h = v; else { r.push(h << 4 | v); h = -1; } } src = Uint8Array.from(r); }
  let r = 55665; const o = new Uint8Array(src.length); for (let i = 0; i < src.length; i++) { o[i] = src[i] ^ r >> 8; r = ((src[i] + r) * 52845 + 22719) & 65535; }
  const m = new Map(), t = lat(o), at = t.indexOf('/CharStrings'); for (const x of t.slice(at < 0 ? 0 : at).matchAll(/\/([\w.]+)\s+(\d+)\s+(?:RD|-\||\S{1,4})\s/g)) m.set(x[1], +x[2]); return m;
}
const nameToChar = n => { if (!n) return; const b = n.split('.')[0]; if (NAMES[n]) return NAMES[n]; if (NAMES[b]) return NAMES[b]; let m = b.match(/^uni([0-9A-F]{4})$/) || b.match(/^u([0-9A-F]{4,6})$/); if (m) return String.fromCodePoint(parseInt(m[1], 16)); m = b.split('_').map(x => NAMES[x]); return m.length > 1 && m.every(Boolean) ? m.join('') : undefined; };
const WIN = Array.from(new TextDecoder('windows-1252').decode(Uint8Array.from({ length: 256 }, (_, i) => i))).map((c, i) => i < 32 || (i > 126 && i < 160 && c.charCodeAt(0) === i) ? undefined : i === 160 ? ' ' : i === 173 ? '-' : c);
const nearest = f => { const n = f.name.toLowerCase(), b = /bold|black|heavy|semib|demi/.test(n) || f.flags & 262144, i = /ital|obli/.test(n) || f.flags & 64, k = /cour|mono|consol|typew/.test(n) || f.flags & 1 ? 'Courier' : /times|serif|roman|georgia|garamond|cambria|minion|palat|book|cmr|cmb|cmti|sfrm/.test(n) && !/sans/.test(n) || (f.flags & 2 && !/arial|helv|calib|sans|verd|tahoma/.test(n)) ? 'Times' : 'Helvetica'; return k === 'Times' ? ['TimesRoman', 'TimesRomanBold', 'TimesRomanItalic', 'TimesRomanBoldItalic'][(b ? 1 : 0) + (i ? 2 : 0)] : k + ['', 'Bold', 'Oblique', 'BoldOblique'][(b ? 1 : 0) + (i ? 2 : 0)]; };

class Fonts {
  constructor(L, doc) { this.L = L; this.doc = doc; this.seen = new Map(); this.std = null; }
  N(s) { return this.L.PDFName.of(s); }
  get(d, k) { return d?.lookup?.(this.N(k)); }
  str(v) { return v instanceof this.L.PDFName ? v.asString().slice(1).replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))) : ''; }
  num(v, d = 0) { return v instanceof this.L.PDFNumber ? v.asNumber() : d; }
  data(s) { return s instanceof this.L.PDFRawStream ? this.L.decodePDFRawStream(s).decode() : s.getContents(); }
  measure(kind, ch) { this.std ??= {}; const D = this.stdDoc ??= this.L.PDFDocument.createSync?.() || this.blank; const f = this.std[kind] ??= D.embedStandardFont(this.L.StandardFonts[kind]); try { return f.widthOfTextAtSize(ch, 1000) / 1000; } catch { return null; } }
  of(dict) { let f = this.seen.get(dict); if (!f) { try { f = this.make(dict); } catch (e) { f = { dict, name: '', n: 1, to: new Map(), rev: new Map(), w: () => 0.5, cut: b => [...b], no: 'This font is stored in a way Kadalas cannot read.' }; } this.seen.set(dict, f); } return f; }
  make(dict) {
    const L = this.L, G = (d, k) => this.get(d, k), sub = this.str(G(dict, 'Subtype')), full = this.str(G(dict, 'BaseFont')), name = full.replace(/^[A-Z]{6}\+/, '');
    const f = { dict, name, sub, part: name !== full, to: new Map(), rev: new Map(), extra: new Map(), n: 1, cut: b => [...b] };
    const tu = G(dict, 'ToUnicode'); if (tu instanceof L.PDFStream) f.to = cmapOf(this.data(tu)).to;
    let has = () => true, fd;
    if (sub === 'Type0') {
      const d = G(dict, 'DescendantFonts').lookup(0), en = G(dict, 'Encoding'), ds = this.str(en); fd = G(d, 'FontDescriptor'); f.n = 2; f.cid = d;
      let cid = c => c;
      if (en instanceof L.PDFStream) {
        const m = cmapOf(this.data(en)); if (m.space.some(s => s[0] !== 2)) { if (m.space.every(s => s[0] === 1)) f.n = 1; else f.no = 'This font mixes letter sizes in a way Kadalas cannot edit yet.'; }
        cid = c => { for (const [a, b, v] of m.cid) if (c >= a && c <= b) return v + c - a; return 0; };
      } else if (ds !== 'Identity-H') f.no = ds === 'Identity-V' ? 'This text runs downwards, which Kadalas cannot edit yet.' : 'This font uses an older Asian encoding that Kadalas cannot edit yet.';
      if (f.n === 2) f.cut = b => { const r = []; for (let i = 0; i + 1 < b.length; i += 2) r.push(u16(b, i)); return r; };
      const W = new Map(), w = G(d, 'W'), dw = this.num(G(d, 'DW'), 1000);
      if (w instanceof L.PDFArray) for (let i = 0; i < w.size();) { const a = this.num(w.lookup(i)), x = w.lookup(i + 1); if (x instanceof L.PDFArray) { for (let k = 0; k < x.size(); k++) W.set(a + k, this.num(x.lookup(k))); i += 2; } else { const z = this.num(w.lookup(i + 2)); for (let k = a, e = Math.min(this.num(x), a + 65535); k <= e; k++) W.set(k, z); i += 3; } }
      f.w = c => (W.get(cid(c)) ?? dw) / 1000;
      const g2 = G(fd, 'FontFile2'), g3 = G(fd, 'FontFile3'); let tt = g2 && trueType(this.data(g2)), cf = null;
      if (g3) { const b = this.data(g3); if (b[0] === 1) cf = cffFont(b); else { tt = trueType(b); if (tt?.cff) { cf = cffFont(tt.cff); } } }
      if (cf) has = c => cf.cid ? cf.by.has(cid(c)) && cf.size(cf.by.get(cid(c))) > 4 : cf.size(cid(c)) > 4;
      else if (tt?.size) {
        const cg = G(d, 'CIDToGIDMap'), mp = cg instanceof L.PDFStream ? this.data(cg) : null, gid = c => mp ? u16(mp, cid(c) * 2) : cid(c);
        has = c => tt.size(gid(c)) > 0;
        const um = tt.m['3,10'] || tt.m['3,1'] || tt.m['0,3'] || tt.m['0,4']; // a font stored whole can lend letters the document has not used yet
        if (um && !mp && ds === 'Identity-H') for (const [u, g] of um) if (tt.size(g) > 0 || u === 32) f.extra.set(String.fromCodePoint(u), { c: g, w: tt.wide(g) });
      }
      if (!f.to.size) f.no ??= 'This PDF does not say which letters this font holds, so its text cannot be edited.';
      for (const [c, u] of f.to) if (!f.rev.has(u) && (u.trim() ? has(c) : f.w(c) > 0)) f.rev.set(u, c);
    } else {
      fd = G(dict, 'FontDescriptor'); const en = G(dict, 'Encoding'), flags = this.num(G(fd, 'Flags')), sym = !!(flags & 4), gn = [];
      const g1 = G(fd, 'FontFile'), g2 = G(fd, 'FontFile2'), g3 = G(fd, 'FontFile3'), inside = g1 || g2 || g3, base = this.str(en instanceof L.PDFDict ? G(en, 'BaseEncoding') : en);
      const u = []; const byName = t => t.forEach((n, i) => { if (n) { gn[i] = n; u[i] = nameToChar(n); } });
      if (base === 'WinAnsiEncoding') WIN.forEach((c, i) => { u[i] = c; }); else if (base === 'MacRomanEncoding') byName(MAC); else if (sub !== 'Type3' && !/symbol|dingbat/i.test(name) && !(sym && inside)) byName(STANDARD);
      const df = en instanceof L.PDFDict && G(en, 'Differences'); if (df) for (let i = 0, c = 0; i < df.size(); i++) { const v = df.lookup(i); if (v instanceof L.PDFNumber) c = v.asNumber(); else { gn[c] = this.str(v); u[c] = nameToChar(gn[c]) ?? (gn[c].length === 1 ? gn[c] : undefined); c++; } }
      u.forEach((c, i) => { if (c && !f.to.has(i)) f.to.set(i, c); });
      const wd = G(dict, 'Widths'), fc = this.num(G(dict, 'FirstChar')), mw = this.num(G(fd, 'MissingWidth')); let k = 0.001;
      if (sub === 'Type3') { const fm = G(dict, 'FontMatrix'); k = Math.abs(this.num(fm?.lookup(0), 0.001)); const cp = G(dict, 'CharProcs'); has = c => !!gn[c] && !!cp?.lookup(this.N(gn[c])); f.t3 = true; }
      if (wd instanceof L.PDFArray) f.w = c => (c >= fc && c - fc < wd.size() ? this.num(wd.lookup(c - fc)) : mw) * k;
      else { const kind = nearest({ name, flags }); f.w = c => this.measure(kind, f.to.get(c) || ' ') ?? 0.5; }
      if (inside) try {
        if (g2) { const t = trueType(this.data(g2)), a = t?.m['3,1'], s = t?.m['3,0'], m = t?.m['1,0']; if (t?.size) { const gid = c => (!sym || en ? a?.get(f.to.get(c)?.codePointAt(0)) : 0) || s?.get(0xf000 + c) || s?.get(c) || m?.get(c) || a?.get(c) || 0; if (a || s || m) has = c => t.size(gid(c)) > 0; } }
        else if (g3) { let b = this.data(g3); if (b[0] !== 1) b = trueType(b)?.cff; if (b) { const t = cffFont(b); if (!t.cid) { const nm = c => gn[c] || Object.keys(NAMES).find(n => NAMES[n] === f.to.get(c) && t.by.has(n)); has = c => { const n = nm(c); return t.by.has(n) && t.size(t.by.get(n)) > 4; }; } } }
        else { const t = type1Names(this.data(g1), this.num(G(this.L.PDFStream && g1.dict, 'Length1'))); if (t.size) { const all = Object.entries(NAMES), nm = c => gn[c] || all.find(([n, x]) => x === f.to.get(c) && t.has(n))?.[0]; has = c => (t.get(nm(c)) || 0) > 8; } }
      } catch { /* fall back to the width list */ }
      for (let c = 0; c < 256; c++) { const x = f.to.get(c); if (x && !f.rev.has(x) && f.w(c) > 0 && (x.trim() ? has(c) : true)) f.rev.set(x, c); }
      if (!f.to.size) f.no = 'This PDF does not say which letters this font holds, so its text cannot be edited.';
    }
    f.flags = this.num(G(fd, 'Flags'));
    return f;
  }
  kin(f) { // the same font stored a second time, with other letters in it
    if (f.kin) return f.kin; const L = this.L, out = [];
    this.all ??= this.doc.context.enumerateIndirectObjects().map(x => x[1]).filter(o => o instanceof L.PDFDict && this.str(o.lookup(this.N('Type'))) === 'Font' && !/^CIDFont/.test(this.str(o.lookup(this.N('Subtype')))));
    for (const d of this.all) if (d !== f.dict && f.name && this.str(d.lookup(this.N('BaseFont'))).replace(/^[A-Z]{6}\+/, '') === f.name) { const k = this.of(d); if (!k.no && !k.t3) out.push(k); }
    return f.kin = out;
  }
  near(f) { const kind = nearest(f), key = 'near ' + kind; let k = this.seen.get(key); if (!k) { const pf = this.doc.embedStandardFont(this.L.StandardFonts[kind]), rev = new Map(); WIN.forEach((c, i) => { if (c && !rev.has(c)) rev.set(c, i); }); k = { ref: pf.ref, pf, name: kind, n: 1, rev, w: c => this.measure(kind, WIN[c]) ?? 0.5, stand: true }; this.seen.set(key, k); } return k; }
}

/* ---------- finding the lines on a page ---------- */
const same = (a, b, t = 0.004) => Math.abs(a - b) <= t * Math.max(1, Math.abs(a), Math.abs(b));
function walk(F, bytes, res, base, key, S, depth = 0) {
  const { L } = F, ops = read(bytes), st = { key, bytes, ops, res, runs: new Map() }; S.streams.set(key, st);
  let g = { ctm: base, f: null, fk: '', fs: 1, tc: 0, tw: 0, th: 1, tl: 0, ts: 0, tr: 0, cs: '', fill: '' }, tm = [1, 0, 0, 1, 0, 0], tlm = tm; const stack = [];
  const src = o => lat(bytes.subarray(o.s, o.e));
  const show = (o, i, parts) => {
    if (!g.f) return; const r = { ...g, key, i, tm, tlm, g: [], adv: 0, st }; let k = 0;
    for (const p of parts) if (typeof p === 'number') { k += p; r.adv -= p / 1000 * g.fs * g.th; } else if (p instanceof Uint8Array) for (const c of g.f.cut(p)) {
      const w = g.f.w(c); r.g.push({ c, u: g.f.to.get(c) ?? '\ufffd', w, k }); k = 0; r.adv += (w * g.fs + g.tc + (c === 32 && g.f.n === 1 ? g.tw : 0)) * g.th; }
    r.tail = k; r.g = r.g.flatMap((q, j) => j && q.k < -170 && q.u.trim() && r.g[j - 1].u.trim() ? [{ c: null, u: ' ', w: 0, k: q.k }, { ...q, k: 0 }] : [q]); // a gap wide enough to read as a space
    tm = mul([1, 0, 0, 1, r.adv, 0], tm); st.runs.set(i, r); if (r.g.length) S.runs.push(r);
  };
  const line = (x, y) => { tm = tlm = mul([1, 0, 0, 1, x, y], tlm); };
  ops.forEach((o, i) => {
    const a = o.a, n = a.length;
    switch (o.op) {
      case 'q': stack.push({ ...g }); break; case 'Q': if (stack.length) g = stack.pop(); break;
      case 'cm': if (n >= 6) g.ctm = mul(a, g.ctm); break;
      case 'BT': tm = tlm = [1, 0, 0, 1, 0, 0]; break;
      case 'Tc': g.tc = +a[0] || 0; break; case 'Tw': g.tw = +a[0] || 0; break; case 'Tz': g.th = (+a[0] || 100) / 100; break; case 'TL': g.tl = +a[0] || 0; break; case 'Tr': g.tr = +a[0] || 0; break; case 'Ts': g.ts = +a[0] || 0; break;
      case 'Tf': { const d = F.get(F.get(res, 'Font'), a[0]?.n); g.f = d instanceof L.PDFDict ? F.of(d) : null; g.fk = a[0]?.n; g.fs = +a[1] || 0; break; }
      case 'Td': line(a[0], a[1]); break; case 'TD': g.tl = -a[1]; line(a[0], a[1]); break; case 'Tm': if (n >= 6) tm = tlm = a.slice(0, 6); break; case 'T*': line(0, -g.tl); break;
      case 'Tj': show(o, i, [a[0]]); break; case 'TJ': show(o, i, a[0] || []); break;
      case "'": line(0, -g.tl); show(o, i, [a[0]]); break; case '"': g.tw = +a[0] || 0; g.tc = +a[1] || 0; line(0, -g.tl); show(o, i, [a[2]]); break;
      case 'g': case 'rg': case 'k': g.cs = ''; g.csn = null; g.fill = src(o); break; case 'cs': g.csn = a[0]?.n; g.cs = src(o); g.fill = ''; break; case 'sc': case 'scn': g.fill = src(o); break;
      case 'Do': {
        const x = F.get(F.get(res, 'XObject'), a[0]?.n); if (!(x instanceof L.PDFStream) || F.str(F.get(x.dict, 'Subtype')) !== 'Form' || depth > 4) break;
        const m = F.get(x.dict, 'Matrix'), M = m instanceof L.PDFArray && m.size() > 5 ? [0, 1, 2, 3, 4, 5].map(j => F.num(m.lookup(j))) : [1, 0, 0, 1, 0, 0], kk = `${key}/${a[0].n}`;
        if (!S.streams.has(kk) && !S.streams.get(key).busy) try { walk(F, F.data(x), F.get(x.dict, 'Resources') || res, mul(M, g.ctm), kk, S, depth + 1); } catch { /* a drawing we cannot read is left alone */ }
      }
    }
  });
}
function lines(runs) {
  const segs = []; let cur = null;
  for (const r of runs) {
    if (r.tr === 3 || r.tr === 7 || !r.fs) { cur = null; continue; }
    const U = mul(r.tm, r.ctm), p = cur?.last; let x = null;
    if (p && p.key === r.key && p.f === r.f && same(p.fs, r.fs, 0.01) && same(p.th, r.th, 0.01) && p.ts === r.ts && p.tr === r.tr && p.fill === r.fill && p.csn === r.csn && [0, 1, 2, 3].every(i => same(p.U[i], U[i], 0.006))) {
      const e = at(p.U, p.adv, 0), d = back(p.U, U[4] - e[0], U[5] - e[1]);
      if (Math.abs(d[1]) < 0.12 * r.fs && d[0] > -0.35 * r.fs && d[0] < 0.95 * r.fs) x = d[0];
    }
    r.U = U; const em = r.fs * r.th;
    if (x == null) { cur = { id: segs.length, key: r.key, runs: [r], first: r, g: r.g.map(q => ({ ...q })), x: r.adv, late: 0 }; segs.push(cur); }
    else {
      const a = cur.first, g = r.g.map(q => ({ ...q })), apart = -(x + cur.late) / em * 1000 + p.tail, gap = -apart / 1000 * em;
      const touch = /\s$/.test(cur.g.at(-1)?.u || ' ') || /^\s/.test(g[0].u);
      if (gap > 0.17 * em && !touch) cur.g.push({ c: null, u: ' ', w: 0, k: apart }); else g[0].k += apart;
      g.forEach((q, i) => { const e = ((r.tc - a.tc) + (q.c === 32 && r.f.n === 1 ? r.tw - a.tw : 0)) * 1000 / r.fs; if (e) { if (g[i + 1]) g[i + 1].k -= e; else cur.late = e * r.fs / 1000 * r.th; } else if (i === g.length - 1) cur.late = 0; });
      cur.g.push(...g); cur.runs.push(r); cur.x += x + r.adv;
    }
    cur.last = r;
  }
  for (const s of segs) {
    s.text = s.g.map(q => q.u).join(''); const r = s.first, up = 0.84 * r.fs, dn = -0.24 * r.fs; s.quad = [[0, dn], [s.x, dn], [s.x, up], [0, up]].map(([x, y]) => at(r.U, x, y + r.ts)); s.size = r.fs * Math.hypot(r.U[2], r.U[3]); s.font = r.f; s.no = r.f.no;
  }
  return segs;
}

/* ---------- writing the changed line ---------- */
const SWAP = { '\u2019': "'", "'": '\u2019', '\u2018': "'", '\u201c': '"', '\u201d': '"', '"': '\u201d', '\u2013': '-', '\u2014': '-', '\u2212': '-', '-': '\u2010', '\u00a0': ' ', '\u2010': '-', '\u2011': '-' };
const JOINS = /[\u0590-\u08ff\u0900-\u0dff\u0e00-\u0fff\u1000-\u109f\u1780-\u17ff]/; // scripts whose letters change shape next to each other
function compose(F, s, text, near) { // -> the letters to draw, how wide they are, and any the font does not have
  const g = s.g, f = s.font, old = s.text, r = s.first; text = text.replace(/[\r\n\t]+/g, ' ').normalize('NFC');
  let p = 0; while (p < old.length && p < text.length && old[p] === text[p]) p++;
  let q = 0; while (q < old.length - p && q < text.length - p && old[old.length - 1 - q] === text[text.length - 1 - q]) q++;
  let a = 0, ca = 0; while (a < g.length && ca + g[a].u.length <= p) ca += g[a++].u.length;
  let b = g.length, cb = 0; while (b > a && cb + g[b - 1].u.length <= q) cb += g[--b].u.length;
  const mid = text.slice(ca, text.length - cb), add = [], missing = new Set(), joined = new Set(), gaps = g.filter(x => x.c == null), blank = gaps.length ? gaps[0].k : -(f.sub === 'Type0' ? 250 : 260);
  const from = (k, ch) => { let c = k.rev.get(ch); if (c == null && SWAP[ch]) c = k.rev.get(SWAP[ch]); return c == null ? null : { c, u: ch, w: k.w(c), k: 0, f: k === f ? undefined : k }; };
  for (const ch of mid) {
    if (/\s/.test(ch)) { add.push(gaps.length ? { c: null, u: ' ', w: 0, k: blank } : from(f, ' ') || { c: null, u: ' ', w: 0, k: blank }); continue; }
    let x = JOINS.test(ch) ? null : from(f, ch); if (JOINS.test(ch)) { joined.add(ch); continue; }
    if (!x && f.extra?.has(ch)) { const e = f.extra.get(ch); x = { c: e.c, u: ch, w: e.w, k: 0, grow: true }; }
    if (!x) for (const k of F.kin(f)) if ((x = from(k, ch))) break;
    if (!x && near) x = from(F.near(f), ch);
    if (x) add.push(x); else missing.add(ch);
  }
  const all = [...g.slice(0, a), ...add, ...g.slice(b).map(x => ({ ...x }))]; if (all.length && a === 0) all[0] = { ...all[0], k: g[0]?.k || 0 };
  if (!add.length && b < g.length && a && b > a) all[a].k = g[a].k; // letters taken out: keep the spacing that stood there
  let w = 0; for (const x of all) w += (-x.k / 1000 * r.fs + (x.c == null ? 0 : x.w * r.fs + r.tc + (x.c === 32 && (x.f || f).n === 1 ? r.tw : 0))) * r.th;
  const was = s.g.reduce((v, x) => v + (-x.k / 1000 * r.fs + (x.c == null ? 0 : x.w * r.fs + r.tc + (x.c === 32 && f.n === 1 ? r.tw : 0))) * r.th, 0);
  return { g: all, w, was, missing: [...missing], joined: [...joined], near: all.some(x => x.f?.stand) };
}
function draw(g, r, key) {
  let s = '', hex = '', arr = '', k = 0, f = r.f; const flush = () => { if (hex) arr += `<${hex}>`; hex = ''; }, end = () => { flush(); if (arr) s += `[${arr}] TJ\n`; arr = ''; };
  for (const x of g) {
    k += x.k || 0; if (x.c == null) continue; const y = x.f || r.f;
    if (y !== f) { end(); s += `/${key(y)} ${num(r.fs)} Tf\n`; f = y; }
    if (Math.abs(k) > 0.001) { flush(); arr += num(k); k = 0; }
    hex += x.c.toString(16).padStart(y.n * 2, '0');
  }
  end(); if (f !== r.f) s += `/${r.fk} ${num(r.fs)} Tf\n`; return s;
}
const SHOW = new Set(['Tj', 'TJ', "'", '"']), MOVE = new Set(['Td', 'TD', 'Tm', 'T*', 'BT', "'", '"']);

export class Editor {
  static async open(file) {
    const e = new Editor(); e.L = await libPdf(); e.file = file; e.doc = await editPdf(file); e.F = new Fonts(e.L, e.doc); e.F.blank = await e.L.PDFDocument.create(); e.pages = new Map(); e.count = e.doc.getPageCount(); return e;
  }
  parts(page) { // the page's drawing, without a Kadalas mark from last time
    const { PDFArray, PDFStream, PDFName } = this.L, c = page.node.lookup(PDFName.of('Contents')), list = c instanceof PDFArray ? Array.from({ length: c.size() }, (_, i) => [c.get(i), c.lookup(i)]) : c ? [[page.node.get(PDFName.of('Contents')), c]] : [];
    const own = [], mark = []; for (const [ref, s] of list) if (s instanceof PDFStream) (s.dict.has(PDFName.of('KadalasMark')) ? mark : own).push([ref, s]); return { own, mark };
  }
  page(n) { // n from 0
    let m = this.pages.get(n); if (m) return m; const p = this.doc.getPage(n), { own, mark } = this.parts(p), S = { streams: new Map(), runs: [] }, all = own.map(([, s]) => this.F.data(s));
    const b = new Uint8Array(all.reduce((a, x) => a + x.length + 1, 0)); let o = 0; for (const x of all) { b.set(x, o); o += x.length; b[o++] = 10; }
    walk(this.F, b, p.node.Resources(), [1, 0, 0, 1, 0, 0], '', S);
    m = { S, mark, segs: lines(S.runs), was: { c: p.node.get(this.L.PDFName.of('Contents')), r: p.node.get(this.L.PDFName.of('Resources')) } }; m.show = m.segs.filter(s => s.text.trim() && s.text.replace(/[\ufffd\s]/g, '').length); this.pages.set(n, m); return m;
  }
  try(n, id, text, near) { return compose(this.F, this.page(n).segs[id], text, near); }
  // edits: { id, text, near, side: 'left' | 'mid' | 'right', dx, dy, copy: true for a new line in the style of `id` }
  put(n, edits) {
    const { L, F } = this, { PDFName, PDFDict } = L, N = s => PDFName.of(s), cx = this.doc.context, m = this.page(n), p = this.doc.getPage(n), plan = new Map(), extra = [], grown = new Map(), mine = new Set();
    const note = (f, x) => { if (x.grow) { if (!grown.has(f)) grown.set(f, new Map()); grown.get(f).set(x.c, x); } };
    // resources of the page or of a drawing inside it, copied once so other pages keep theirs
    const own = holder => { let r = holder.lookup(N('Resources')) || (holder === p.node ? p.node.Resources() : null); if (!r) r = cx.obj({}); if (!mine.has(r)) { r = r.clone(cx); mine.add(r); holder.set(N('Resources'), r); } return r; };
    const sub = (res, k) => { let d = res.lookup(N(k)); if (!(d instanceof PDFDict)) d = cx.obj({}); if (!mine.has(d)) { d = d.clone(cx); mine.add(d); res.set(N(k), d); } return d; };
    const pageRes = () => own(p.node);
    const holderOf = key => { let h = p.node, r = pageRes(); for (const nm of key.split('/').slice(1)) { const xo = sub(r, 'XObject'); let x = xo.lookup(N(nm)); if (!mine.has(x)) { x = L.PDFRawStream.of(x.dict.clone(cx), x.getContents()); mine.add(x); xo.set(N(nm), cx.register(x)); } h = x.dict; r = own(h); h.stream = x; } return { h, r }; };
    const fontKey = res => f => { const d = sub(res, 'Font'), want = f.ref || f.dict; for (const k of d.keys()) { const v = d.get(k); if (v === want || d.lookup(k) === want) return F.str(k); } let i = 1; while (d.has(N('KF' + i))) i++; let ref = f.ref; if (!ref) { ref = cx.getObjectRef?.(f.dict); if (!ref) for (const [q, o] of cx.enumerateIndirectObjects()) if (o === f.dict) { ref = q; break; } } d.set(N('KF' + i), ref || f.dict); return 'KF' + i; };
    const byLine = new Map(edits.filter(e => !e.copy).map(e => [e.id, e])), push = new Map();
    // text that carries on after a changed piece on the same line moves along with it
    const chain = m.segs.map(s => s); chain.forEach((s, i) => {
      const e = byLine.get(s.id); if (!e) return; const c = compose(F, s, e.text ?? s.text, e.near), d = c.w - c.was; s.done = c; if ((e.side || 'left') !== 'left' || e.dx || e.dy || Math.abs(d) < 1e-6) return;
      let end = at(s.first.U, s.x, 0); for (let j = i + 1; j < chain.length; j++) { const t = chain[j]; if (t.key !== s.key) break; const v = back(s.first.U, t.first.U[4] - end[0], t.first.U[5] - end[1]); if (Math.abs(v[1]) > 0.35 * s.first.fs || v[0] < -0.4 * s.first.fs || v[0] > 1.25 * s.first.fs) break; const mv = push.get(t.id) || [0, 0], z = [s.first.U[0] * d, s.first.U[1] * d]; push.set(t.id, [mv[0] + z[0], mv[1] + z[1]]); end = at(t.first.U, t.x, 0); }
    });
    const shift = (r, v) => { const [x, y] = back(r.ctm, v[0], v[1]), t = r.tm.slice(); t[4] += x; t[5] += y; return t; };
    for (const s of m.segs) {
      const e = byLine.get(s.id), mv = push.get(s.id); if (!e && !mv) continue; let v = mv ? mv.slice() : [0, 0];
      if (e) {
        const d = s.done.w - s.done.was, k = e.side === 'mid' ? -d / 2 : e.side === 'right' ? -d : 0; v = [v[0] + s.first.U[0] * k + (e.dx || 0), v[1] + s.first.U[1] * k + (e.dy || 0)];
        s.done.g.forEach(x => note(s.font, x)); s.runs.forEach((r, i) => plan.set(r, i ? { gone: true } : { g: s.done.g, tm: shift(r, v) })); delete s.done;
      } else s.runs.forEach(r => plan.set(r, { g: r.g, tm: shift(r, v) }));
    }
    for (const e of edits.filter(e => e.copy)) { const s = m.segs[e.id], c = compose(F, s, e.text, e.near); c.g.forEach(x => note(s.font, x)); const d = c.w - c.was, k = e.side === 'mid' ? -d / 2 : e.side === 'right' ? -d : 0; extra.push({ r: s.first, g: c.g, v: [s.first.U[0] * k + (e.dx || 0), s.first.U[1] * k + (e.dy || 0)] }); }
    const keys = new Set([...plan.keys()].map(r => r.key)); let body = null;
    for (const key of [...keys].sort((a, b) => b.length - a.length)) {
      const st = m.S.streams.get(key), { h, r: res } = key ? holderOf(key) : { h: null, r: pageRes() }, out = [], fk = fontKey(res); let last = 0, dirty = false;
      st.ops.forEach((o, i) => {
        const r = st.runs.get(i), pl = r && plan.get(r);
        if (pl || (dirty && r && SHOW.has(o.op) && o.op !== "'" && o.op !== '"')) {
          out.push(st.bytes.subarray(last, o.s)); let s = o.op === '"' ? `${num(r.tw)} Tw ${num(r.tc)} Tc\n` : ''; if (!pl?.gone) s += `${mat(pl?.tm || r.tm)} Tm\n${draw(pl?.g || r.g, r, fk)}`; out.push(raw(`\n${s}${mat(r.tlm)} Tm\n`)); last = o.e; dirty = true;
        } else if (MOVE.has(o.op)) dirty = false;
      });
      out.push(st.bytes.subarray(last)); const all = new Uint8Array(out.reduce((a, x) => a + x.length, 0)); let q = 0; for (const x of out) { all.set(x, q); q += x.length; }
      if (!key) body = all; else { const d = h; for (const k of ['Filter', 'DecodeParms', 'Length']) d.delete(N(k)); const z = cx.flateStream(all); for (const [k, v] of z.dict.entries()) d.set(k, v); const x = h.stream; x.contents = z.getContents(); delete h.stream; }
    }
    body ??= m.S.streams.get('').bytes;
    if (extra.length) {
      const res = pageRes(), fk = fontKey(res); let s = '\nQ\n';
      for (const { r, g, v } of extra) { let cs = r.cs; if (r.csn && !/^Device|^Pattern/.test(r.csn)) { const c = F.get(r.st.res, 'ColorSpace')?.get(N(r.csn)); if (c) { const d = sub(res, 'ColorSpace'); let i = 1; while (d.has(N('KC' + i))) i++; d.set(N('KC' + i), c); cs = `/KC${i} cs`; } } const key = fk(r.f); s += `q ${mat(r.ctm)} cm BT /${key} ${num(r.fs)} Tf ${num(r.tc)} Tc ${num(r.tw)} Tw ${num(r.th * 100)} Tz ${num(r.ts)} Ts ${r.tr} Tr ${cs} ${r.fill || (cs ? '' : '0 g')}\n${mat(shift(r, v))} Tm\n${draw(g, { ...r, fk: key }, fk)}ET Q\n`; }
      const a = raw('q\n'), z = raw(s), all = new Uint8Array(a.length + body.length + z.length); all.set(a); all.set(body, a.length); all.set(z, a.length + body.length); body = all;
    }
    p.node.set(N('Contents'), cx.obj([cx.register(cx.flateStream(body)), ...m.mark.map(x => x[0])]));
    for (const [f, add] of grown) this.grow(f, add);
  }
  grow(f, add) { // letters borrowed from a whole font: tell readers their width and what they are
    const { L } = this, N = s => L.PDFName.of(s), cx = this.doc.context, d = f.cid; let w = d.lookup(N('W')); if (!(w instanceof L.PDFArray)) { w = cx.obj([]); d.set(N('W'), w); }
    f.known ??= new Set(); for (const [c, x] of add) { if (f.known.has(c)) continue; f.known.add(c); if (!f.to.has(c)) { w.push(L.PDFNumber.of(c)); w.push(cx.obj([Math.round(x.w * 1000)])); f.to.set(c, x.u); } }
    const h = (v, n = 4) => v.toString(16).padStart(n, '0'), rows = [...f.to].map(([c, u]) => `<${h(c)}> <${[...Array(u.length).keys()].map(i => h(u.charCodeAt(i))).join('')}>`); let s = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CMapName /Kadalas def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n';
    for (let i = 0; i < rows.length; i += 100) s += `${Math.min(100, rows.length - i)} beginbfchar\n${rows.slice(i, i + 100).join('\n')}\nendbfchar\n`;
    f.dict.set(N('ToUnicode'), cx.register(cx.flateStream(raw(s + 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend'))));
  }
  undo(n) { const m = this.pages.get(n), p = this.doc.getPage(n), N = s => this.L.PDFName.of(s); p.node.set(N('Contents'), m.was.c); if (m.was.r) p.node.set(N('Resources'), m.was.r); else p.node.delete(N('Resources')); }
  async preview(n, edits) { // one page, as it will look
    if (edits.length) this.put(n, edits);
    try { const o = await this.L.PDFDocument.create(), [p] = await o.copyPages(this.doc, [n]); o.addPage(p); return new File([await o.save({ useObjectStreams: false })], this.file.name, { type: 'application/pdf' }); } finally { if (edits.length) this.undo(n); }
  }
  async finish(byPage) {
    for (const [n, edits] of byPage) if (edits.length) this.put(n, edits);
    this.sweep(); return new Blob([await this.doc.save({ useObjectStreams: true, addDefaultPage: false })], { type: 'application/pdf' });
  }
  sweep() { // take out what nothing points to any more, so words that were removed are really gone from the file
    const { PDFRef, PDFDict, PDFArray, PDFStream } = this.L, cx = this.doc.context, live = new Set(), todo = Object.values(cx.trailerInfo).filter(Boolean);
    while (todo.length) { const o = todo.pop(); if (o instanceof PDFRef) { if (live.has(o)) continue; live.add(o); const v = cx.lookup(o); if (v) todo.push(v); } else if (o instanceof PDFStream) todo.push(o.dict); else if (o instanceof PDFDict) for (const [, v] of o.entries()) todo.push(v); else if (o instanceof PDFArray) for (let i = 0; i < o.size(); i++) todo.push(o.get(i)); }
    for (const [ref] of cx.enumerateIndirectObjects()) if (!live.has(ref)) cx.delete(ref);
  }
}
export async function edit([f], o, ctx, { edits }) {
  const n = [...edits.values()].reduce((a, e) => a + e.length, 0); if (!n) throw new Say('Nothing is changed yet. Tap a line on the page and type.');
  const e = await Editor.open(f); // a fresh copy, so trying something else later starts clean
  ctx.progress(0.4, 'Writing your changes'); const blob = await e.finish(edits);
  return [{ name: `${stem(f.name)} edited.pdf`, blob }];
}
