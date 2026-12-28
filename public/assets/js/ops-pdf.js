// Everything that reads or writes a PDF.
import { libPdf, libZip, editPdf, viewPdf, renderPage, picture, draw, canvas, toBlob, bytes, stem, Say, tick, plural, closePdf } from './core.js';

const PDF = 'application/pdf';
export const isPdf = f => f.type === PDF || /\.pdf$/i.test(f.name);
const pdfBlob = async (doc, o = {}) => new Blob([await doc.save({ useObjectStreams: true, addDefaultPage: false, ...o })], { type: PDF });

export function parseRanges(text, max) {
  const out = [];
  for (const part of text.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:\s*(?:-|–|to)\s*(\d+)?)?$/i);
    if (!m) throw new Say(`“${part}” is not a page range. Write it like 1-3, 5, 8-10.`);
    const open = /-|–|to/i.test(part), a = +m[1], b = m[2] ? +m[2] : open ? max : a;
    if (a < 1 || b < 1 || a > max || b > max) throw new Say(`This PDF has ${plural(max, 'page')}, so “${part}” is out of range.`);
    out.push(a <= b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : Array.from({ length: a - b + 1 }, (_, i) => a - i));
  }
  if (!out.length) throw new Say('Type at least one page or range, like 1-3, 5.');
  return out;
}

// Work in the space the reader sees, whatever rotation is stored on the page.
function seen(page) {
  const b = page.getCropBox(), r = ((page.getRotation().angle % 360) + 360) % 360, side = r % 180;
  const W = b.width, H = b.height;
  return {
    w: side ? H : W, h: side ? W : H, r,
    at(vx, vy) {
      const [x, y] = r === 90 ? [W - vy, vx] : r === 180 ? [W - vx, H - vy] : r === 270 ? [vy, H - vx] : [vx, vy];
      return { x: x + b.x, y: y + b.y };
    },
  };
}
// Draw a picture whose bottom-left corner is at (vx, vy) as seen, turned by `angle`.
async function stamp(lib, page, img, vx, vy, w, h, opacity = 1, angle = 0) {
  const v = seen(page), p = v.at(vx, vy);
  page.drawImage(img, { x: p.x, y: p.y, width: w, height: h, opacity, rotate: lib.degrees(v.r + angle) });
}

/* ---------- arrange ---------- */
export async function merge(files, o, ctx) {
  const { PDFDocument } = await libPdf(), out = await PDFDocument.create();
  for (const [i, f] of files.entries()) {
    ctx.progress(i / files.length, `Adding ${f.name}`);
    if (isPdf(f)) { const d = await editPdf(f); (await out.copyPages(d, d.getPageIndices())).forEach(p => out.addPage(p)); }
    else await addPicture(out, f, { size: 'a4', margin: 0, turn: 'auto' });
  }
  return [{ name: 'merged.pdf', blob: await pdfBlob(out) }];
}
async function pick(src, idx) {
  const { PDFDocument } = await libPdf(), out = await PDFDocument.create();
  (await out.copyPages(src, idx)).forEach(p => out.addPage(p));
  return out;
}
export async function split([f], o, ctx) {
  const d = await editPdf(f), n = d.getPageCount(), all = Array.from({ length: n }, (_, i) => i + 1);
  let parts;
  if (o.mode === 'each') parts = all.map(p => [p]);
  else if (o.mode === 'every') { const k = Math.max(1, Math.floor(o.every) || 1); parts = []; for (let i = 0; i < n; i += k) parts.push(all.slice(i, i + k)); }
  else parts = parseRanges(o.ranges || '', n);
  if (parts.length === 1 && parts[0].length === n) throw new Say('That keeps every page in one file, so there is nothing to split.');
  const outs = [], pad = String(n).length, name = p => String(p).padStart(pad, '0');
  for (const [i, p] of parts.entries()) {
    ctx.progress(i / parts.length, `Part ${i + 1} of ${parts.length}`);
    const label = p.length > 1 ? `${name(p[0])}-${name(p.at(-1))}` : name(p[0]);
    outs.push({ name: `${stem(f.name)} p${label}.pdf`, blob: await pdfBlob(await pick(d, p.map(x => x - 1))) });
  }
  return outs;
}
// pages: [{ i: original index, turn: extra degrees }]
export async function rebuild([f], pages, suffix) {
  if (!pages.length) throw new Say('Every page is marked for removal. Keep at least one.');
  const { degrees } = await libPdf(), d = await editPdf(f);
  const same = pages.length === d.getPageCount() && pages.every((p, i) => p.i === i);
  const out = same ? d : await pick(d, pages.map(p => p.i));
  out.getPages().forEach((p, i) => pages[i].turn && p.setRotation(degrees((p.getRotation().angle + pages[i].turn + 360) % 360)));
  return [{ name: `${stem(f.name)} ${suffix}.pdf`, blob: await pdfBlob(out) }];
}
// box: fractions of the page as seen, from the top left
export async function crop([f], box, o) {
  const d = await editPdf(f);
  d.getPages().forEach((p, i) => {
    if (o.pages === 'first' && i) return;
    const v = seen(p), a = v.at(box.x * v.w, (1 - box.y - box.h) * v.h), b = v.at((box.x + box.w) * v.w, (1 - box.y) * v.h);
    p.setCropBox(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  });
  return [{ name: `${stem(f.name)} cropped.pdf`, blob: await pdfBlob(d) }];
}

/* ---------- pictures into PDF ---------- */
const PAPER = { a4: [595.28, 841.89], letter: [612, 792], legal: [612, 1008], a5: [419.53, 595.28] };
function jpegTurn(b) { // EXIF orientation, 1 when upright
  if (b[0] !== 0xff || b[1] !== 0xd8) return 0;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let p = 2; p + 10 < b.length;) {
    if (b[p] !== 0xff) return 1;
    const m = b[p + 1], len = v.getUint16(p + 2);
    if (m === 0xda) return 1;
    if (m === 0xe1 && v.getUint32(p + 4) === 0x45786966) {
      const t = p + 10, le = v.getUint16(t) === 0x4949, d = t + v.getUint32(t + 4, le), n = v.getUint16(d, le);
      for (let i = 0; i < n; i++) if (v.getUint16(d + 2 + i * 12, le) === 0x112) return v.getUint16(d + 10 + i * 12, le);
      return 1;
    }
    p += 2 + len;
  }
  return 1;
}
async function embed(doc, f) {
  const b = await bytes(f);
  try {
    if (jpegTurn(b) === 1) return await doc.embedJpg(b);
    if (b[0] === 0x89 && b[1] === 0x50 && b.length < 8e6) return await doc.embedPng(b);
  } catch { /* unusual file: redraw it below */ }
  const im = await picture(f), k = Math.min(1, Math.sqrt(16e6 / (im.width * im.height)));
  return doc.embedJpg(await bytes(await toBlob(draw(im, im.width * k, im.height * k, { bg: '#fff' }), 'image/jpeg', 0.92)));
}
async function addPicture(doc, f, o) {
  const im = await embed(doc, f), m = o.margin || 0;
  let W, H;
  if (o.size === 'fit') { const k = 72 / 150; W = im.width * k + 2 * m; H = im.height * k + 2 * m; }
  else { [W, H] = PAPER[o.size]; if (o.turn === 'landscape' || (o.turn === 'auto' && im.width > im.height)) [W, H] = [H, W]; }
  const k = Math.min((W - 2 * m) / im.width, (H - 2 * m) / im.height), p = doc.addPage([W, H]);
  p.drawImage(im, { x: (W - im.width * k) / 2, y: (H - im.height * k) / 2, width: im.width * k, height: im.height * k });
}
export async function fromPictures(files, o, ctx) {
  const { PDFDocument } = await libPdf(), each = o.join === 'each', outs = [];
  let doc = await PDFDocument.create();
  for (const [i, f] of files.entries()) {
    ctx.progress(i / files.length, `Adding ${f.name}`);
    await addPicture(doc, f, { size: o.size, margin: +o.margin, turn: o.turn });
    if (each) { outs.push({ name: stem(f.name) + '.pdf', blob: await pdfBlob(doc) }); doc = await PDFDocument.create(); }
    await tick();
  }
  if (!each) outs.push({ name: files.length === 1 ? stem(files[0].name) + '.pdf' : 'photos.pdf', blob: await pdfBlob(doc) });
  return outs;
}

/* ---------- PDF into pictures and words ---------- */
export async function toPictures([f], o, ctx) {
  const d = await viewPdf(f), type = o.type, outs = [], pad = String(d.numPages).length;
  const list = o.pages?.trim() ? [...new Set(parseRanges(o.pages, d.numPages).flat())] : Array.from({ length: d.numPages }, (_, i) => i + 1);
  for (const [i, n] of list.entries()) {
    ctx.progress(i / list.length, `Page ${i + 1} of ${list.length}`);
    const c = await renderPage(d, n, { dpi: +o.dpi });
    outs.push({ name: `${stem(f.name)} ${String(n).padStart(pad, '0')}.${type === 'image/png' ? 'png' : 'jpg'}`, blob: await toBlob(c, type, 0.9) });
    c.width = 0;
  }
  closePdf(d);
  return outs;
}
async function readLines(doc, n) {
  const page = await doc.getPage(n), tc = await page.getTextContent();
  await page.getOperatorList().catch(() => {}); // loads the real font names, so bold can be seen
  const font = {}, bold = id => (font[id] ??= (() => { try { return /bold|black|heavy|semibold/i.test(page.commonObjs.get(id)?.name || '') ? 'b' : 'n'; } catch { return 'n'; } })()) === 'b';
  const items = tc.items.filter(t => t.str && t.transform).map(t => ({ s: t.str, x: t.transform[4], y: t.transform[5], w: t.width, z: Math.hypot(t.transform[2], t.transform[3]) || t.height || 10, b: bold(t.fontName) }));
  const lines = [];
  for (const t of items) {
    const L = lines.at(-1);
    if (L && Math.abs(L.y - t.y) < Math.max(2, Math.min(L.z, t.z) * 0.5) && t.x >= L.end - L.z * 2) { L.items.push(t); L.end = t.x + t.w; if (t.s.trim()) L.z = Math.max(L.z, t.z); }
    else if (t.s.trim()) lines.push({ y: t.y, x: t.x, z: t.z, end: t.x + t.w, items: [t] });
  }
  for (const L of lines) {
    L.runs = []; let end = null;
    for (const t of L.items) {
      if (!t.s.trim() && t.w > L.z * 1.6 && L.runs.length) { L.runs.at(-1).s = L.runs.at(-1).s.trimEnd() + '\t'; end = t.x + t.w; continue; } // a wide blank is a column
      const gap = end == null ? 0 : t.x - end;
      const sep = gap > L.z * 1.6 ? '\t' : gap > L.z * 0.15 && !/\s$/.test(L.runs.at(-1)?.s || '') && !/^\s/.test(t.s) ? ' ' : '';
      const last = L.runs.at(-1);
      if (last && last.b === t.b) last.s += sep + t.s; else { if (last) last.s += sep; L.runs.push({ s: t.s, b: t.b }); }
      end = t.x + t.w;
    }
    L.text = L.runs.map(r => r.s).join('').trim();
  }
  page.cleanup();
  return lines.filter(L => L.text);
}
const noText = f => new Say(`“${f.name}” has no text in it, only pictures of text. Use Image to text to read a scan.`);
export async function toText([f], o, ctx) {
  const d = await viewPdf(f), parts = [];
  for (let n = 1; n <= d.numPages; n++) { ctx.progress(n / d.numPages, `Page ${n} of ${d.numPages}`); parts.push((await readLines(d, n)).map(L => L.text).join('\n')); }
  closePdf(d);
  const text = parts.join('\n\n').trim();
  if (!text) throw noText(f);
  return [{ name: stem(f.name) + '.txt', blob: new Blob([text], { type: 'text/plain' }), text }];
}
const xml = s => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const MADE = ['Made with Kadalas, an Njure Tech service: kadalas.njuregroup.in', 'More from Njure Group: njuregroup.in'];
export async function toWord([f], o, ctx) {
  const d = await viewPdf(f), pages = [];
  for (let n = 1; n <= d.numPages; n++) { ctx.progress(n / d.numPages * 0.9, `Reading page ${n} of ${d.numPages}`); pages.push(await readLines(d, n)); }
  closePdf(d);
  const all = pages.flat();
  if (!all.length) throw noText(f);
  // Body size is the size most characters use. Anything clearly larger is a heading.
  const count = {}; all.forEach(L => { const k = Math.round(L.z * 2) / 2; count[k] = (count[k] || 0) + L.text.length; });
  const body = +Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
  const level = L => L.text.length > 140 ? 0 : L.z >= body * 1.6 ? 1 : L.z >= body * 1.25 ? 2 : L.z >= body * 1.1 && L.runs.every(r => r.b || !r.s.trim()) ? 3 : 0;
  const run = r => `<w:r>${r.b ? '<w:rPr><w:b/></w:rPr>' : ''}${r.s.split('\t').map(s => `<w:t xml:space="preserve">${xml(s)}</w:t>`).join('<w:tab/>')}</w:r>`;
  const paras = [];
  pages.forEach((lines, pi) => {
    const right = Math.max(...lines.map(L => L.end), 0);
    let cur = null;
    lines.forEach((L, i) => {
      const lv = level(L), prev = lines[i - 1], bullet = /^([•●▪◦‣–-]|\(?\d{1,2}[.)]|\(?[a-z][.)])\s/i.test(L.text);
      const joins = cur && prev && !lv && !cur.lv && !bullet && !L.text.includes('\t') && !prev.text.includes('\t')
        && prev.y - L.y > 0 && prev.y - L.y < L.z * 1.75 && prev.end > right - L.z * 6 && Math.abs(prev.z - L.z) < 1;
      if (joins) { const last = cur.runs.at(-1); last.s = last.s.replace(/\s*$/, /[a-z]-$/i.test(last.s) ? '' : ' '); if (/[a-z]-$/i.test(last.s)) last.s = last.s.slice(0, -1); cur.runs.push(...L.runs); }
      else paras.push(cur = { lv, runs: L.runs.map(r => ({ ...r })), brk: !i && pi > 0 });
    });
  });
  const doc = paras.map(p => `<w:p>${p.lv || p.brk ? `<w:pPr>${p.lv ? `<w:pStyle w:val="Heading${p.lv}"/>` : ''}${p.brk ? '<w:pageBreakBefore/>' : ''}</w:pPr>` : ''}${p.runs.map(r => run(p.lv ? { ...r, b: false } : r)).join('')}</w:p>`).join('');
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const H = (n, z) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${z}"/></w:rPr></w:style>`;
  const Z = new (await libZip())();
  Z.file('[Content_Types].xml', head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
  Z.file('_rels/.rels', head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  Z.file('word/_rels/document.xml.rels', head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
  Z.file('word/styles.xml', head + `<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Nirmala UI"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${H(1, 36)}${H(2, 28)}${H(3, 24)}</w:styles>`);
  Z.file('word/document.xml', head + `<w:document ${W}><w:body>${doc}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  const type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const pack = () => Z.generateAsync({ type: 'blob', mimeType: type, compression: 'DEFLATE' }), blob = await pack();
  if (!ctx.free) return [{ name: stem(f.name) + '.docx', blob }];
  // the free version has a small footer
  const add = async (n, a, b) => Z.file(n, (await Z.file(n).async('string')).replace(a, b));
  Z.file('word/footer1.xml', head + `<w:ftr ${W}>${MADE.map(t => `<w:p><w:pPr><w:spacing w:after="0"/><w:jc w:val="right"/></w:pPr><w:r><w:rPr><w:color w:val="8F0F4C"/><w:sz w:val="15"/></w:rPr><w:t>${t}</w:t></w:r></w:p>`).join('')}</w:ftr>`);
  await add('[Content_Types].xml', '</Types>', '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>');
  await add('word/_rels/document.xml.rels', '</Relationships>', '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>');
  await add('word/document.xml', '<w:sectPr>', '<w:sectPr><w:footerReference xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" w:type="default" r:id="rId2"/>');
  return [{ name: stem(f.name) + '.docx', blob, free: await pack() }];
}

/* ---------- compress ---------- */
const LEVELS = { light: [2200, 0.8], medium: [1500, 0.66], strong: [1000, 0.5] };
function jpegParts(b) {
  for (let p = 2; p + 9 < b.length;) { if (b[p] !== 0xff) return 0; const m = b[p + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return b[p + 9]; p += 2 + (b[p + 2] << 8 | b[p + 3]); }
  return 0;
}
async function shrinkPictures(file, [side, q], ctx) {
  const L = await libPdf(), { PDFName, PDFRawStream, PDFNumber, PDFArray } = L, d = await editPdf(file), N = s => PDFName.of(s);
  const pics = d.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream && o.dict.lookup(N('Subtype')) === N('Image'));
  let i = 0;
  for (const [ref, o] of pics) {
    ctx?.progress(i++ / pics.length, `Picture ${i} of ${pics.length}`);
    const D = k => o.dict.lookup(N(k)), w = D('Width')?.asNumber?.(), h = D('Height')?.asNumber?.();
    if (!w || !h || w * h < 4000 || D('ImageMask') || D('Mask') || D('Decode')) continue;
    let filter = D('Filter'); if (filter instanceof PDFArray) filter = filter.size() === 1 ? filter.lookup(0) : null;
    let cs = D('ColorSpace'), parts = 0;
    if (cs === N('DeviceRGB')) parts = 3; else if (cs === N('DeviceGray')) parts = 1;
    else if (cs instanceof PDFArray && cs.lookup(0) === N('ICCBased')) parts = cs.lookup(1)?.dict?.lookup(N('N'))?.asNumber?.() || 0;
    const raw = o.getContents(); let src;
    try {
      if (filter === N('DCTDecode')) { if (![1, 3].includes(jpegParts(raw)) || ![1, 3].includes(parts)) continue; src = await createImageBitmap(new Blob([raw], { type: 'image/jpeg' }), { imageOrientation: 'none' }); }
      else if (filter === N('FlateDecode') && [1, 3].includes(parts) && D('BitsPerComponent')?.asNumber?.() === 8 && raw.length > 20000) {
        const dp = D('DecodeParms'), pr = dp?.lookup?.(N('Predictor'))?.asNumber?.() || 1;
        let px = await inflate(raw); if (pr >= 10) px = unpredict(px, w, h, parts); else if (pr !== 1) continue;
        if (px.length < w * h * parts) continue;
        const im = new ImageData(w, h); for (let k = 0, s = 0, t = im.data; k < w * h; k++) { t[k * 4] = px[s++]; t[k * 4 + 1] = parts === 3 ? px[s++] : px[s - 1]; t[k * 4 + 2] = parts === 3 ? px[s++] : px[s - 1]; t[k * 4 + 3] = 255; }
        src = await createImageBitmap(im);
      } else continue;
      const k = Math.min(1, side / Math.max(w, h)), c = draw(src, w * k, h * k, { bg: '#fff' }), out = await bytes(await toBlob(c, 'image/jpeg', q));
      src.close?.(); if (out.length >= raw.length * 0.95) continue;
      const dict = o.dict.clone(d.context);
      for (const [a, b] of [['Width', PDFNumber.of(c.width)], ['Height', PDFNumber.of(c.height)], ['Filter', N('DCTDecode')], ['ColorSpace', N('DeviceRGB')], ['BitsPerComponent', PDFNumber.of(8)], ['Length', PDFNumber.of(out.length)]]) dict.set(N(a), b);
      dict.delete(N('DecodeParms')); d.context.assign(ref, PDFRawStream.of(dict, out)); c.width = 0;
    } catch { /* leave this picture as it was */ }
    await tick();
  }
  return pdfBlob(d);
}
const inflate = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
function unpredict(b, w, h, n) {
  const row = w * n, out = new Uint8Array(row * h);
  for (let y = 0; y < h; y++) {
    const t = b[y * (row + 1)], s = y * (row + 1) + 1, o = y * row;
    for (let x = 0; x < row; x++) {
      const a = x >= n ? out[o + x - n] : 0, u = y ? out[o + x - row] : 0, c = x >= n && y ? out[o + x - row - n] : 0;
      let p = 0; if (t === 1) p = a; else if (t === 2) p = u; else if (t === 3) p = (a + u) >> 1; else if (t === 4) { const e = a + u - c, pa = Math.abs(e - a), pu = Math.abs(e - u), pc = Math.abs(e - c); p = pa <= pu && pa <= pc ? a : pu <= pc ? u : c; }
      out[o + x] = b[s + x] + p;
    }
  }
  return out;
}
async function pagesToPictures(view, dpi, q, ctx, label) {
  const { PDFDocument } = await libPdf(), out = await PDFDocument.create();
  for (let n = 1; n <= view.numPages; n++) {
    ctx?.progress(n / view.numPages, `${label}, page ${n} of ${view.numPages}`);
    const c = await renderPage(view, n, { dpi }), vp = (await view.getPage(n)).getViewport({ scale: 1 }), im = await out.embedJpg(await bytes(await toBlob(c, 'image/jpeg', q)));
    out.addPage([vp.width, vp.height]).drawImage(im, { x: 0, y: 0, width: vp.width, height: vp.height }); c.width = 0;
  }
  return pdfBlob(out);
}
export async function compress(files, o, ctx) {
  const outs = [];
  for (const [i, f] of files.entries()) {
    const sub = { progress: (p, t) => ctx.progress((i + p) / files.length, files.length > 1 ? `${f.name}: ${t}` : t) };
    let best = f, note = '', limit;
    const keep = b => { if (b.size < best.size) best = b; };
    if (o.mode === 'target') {
      const top = o.kb * 1000; if (!(top >= 5000)) throw new Say('Type a limit of 5 KB or more.');
      const goal = top - (ctx.free && top > 40000 ? 8000 : 0); // room for the mark on a free file
      if (f.size > goal) {
        for (const lv of [[2200, 0.8], LEVELS.medium, LEVELS.strong, [700, 0.4]]) { keep(await shrinkPictures(f, lv, sub)); if (best.size <= goal) break; }
        if (best.size > goal) {
          const v = await viewPdf(f);
          for (const [dpi, q] of [[130, 0.6], [110, 0.5], [90, 0.42], [72, 0.35], [56, 0.3], [44, 0.25]]) {
            const b = await pagesToPictures(v, dpi, q, sub, 'Making it smaller'); const was = best; keep(b);
            if (best !== was) note = `To get this small, the pages were turned into pictures. The text can no longer be selected.`;
            if (best.size <= goal) break;
          }
          closePdf(v);
        }
        if (best.size > top) note = `This is as small as it goes. ${note ? note + ' ' : ''}Split the PDF or remove some pages to get under ${o.kb} KB.`;
      } else note = `It was already under ${o.kb} KB, so its pages were left as they are.`;
      limit = top;
    } else {
      keep(await shrinkPictures(f, LEVELS[o.level] || LEVELS.medium, sub));
      if (best.size > f.size * 0.97) { best = f; note = 'There was almost nothing to remove, so your pages were left as they are. To force it smaller, set a size limit.'; }
    }
    outs.push({ name: `${stem(f.name)} small.pdf`, blob: new Blob([best], { type: PDF }), before: f.size, note, limit });
  }
  return outs;
}

/* ---------- mark, sign, lock ---------- */
export function wordPicture(text, { color = '#c2185b', px = 160, weight = 700 } = {}) {
  const font = `${weight} ${px}px "Anek", "Anek ML", system-ui, sans-serif`, t = canvas(1, 1).getContext('2d'); t.font = font;
  const lines = text.split('\n'), w = Math.max(...lines.map(s => t.measureText(s).width)), lh = px * 1.25;
  const c = canvas(w + px * 0.3, lh * lines.length + px * 0.2), x = c.getContext('2d');
  x.font = font; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach((s, i) => x.fillText(s, c.width / 2, lh * (i + 0.5) + px * 0.1));
  return c;
}
export async function watermark(files, o, ctx, onlyFirst) {
  if (!o.text?.trim()) throw new Say('Type the text to stamp.');
  const lib = await libPdf(), outs = [];
  await document.fonts?.load('700 40px "Anek"', o.text).catch(() => {});
  const pic = wordPicture(o.text.trim(), { color: o.color }), png = await bytes(await toBlob(pic, 'image/png'));
  for (const [i, f] of files.entries()) {
    ctx.progress(i / files.length, f.name);
    let d = await editPdf(f); if (onlyFirst === true) d = await pick(d, [0]);
    const im = await d.embedPng(png), a = +o.angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), alpha = o.opacity / 100;
    for (const p of d.getPages()) {
      const v = seen(p), diag = Math.abs(v.w * ca) + Math.abs(v.h * sa) * 0.6;
      let w = diag * o.size / 100, h = w * im.height / im.width; const cap = v.h * 0.5; if (h > cap) { w *= cap / h; h = cap; }
      const put = (cx, cy) => stamp(lib, p, im, cx - (w * ca - h * sa) / 2, cy - (w * sa + h * ca) / 2, w, h, alpha, +o.angle);
      if (o.place === 'tile') {
        const gx = Math.max(w * 1.25, 60), gy = Math.max(Math.abs(w * sa) + h * 1.8, 40);
        for (let y = gy / 2, r = 0; y < v.h + gy / 2; y += gy, r++) for (let x = r % 2 ? gx : gx / 2; x < v.w + gx / 2; x += gx) await put(x, y);
      } else await put(v.w / 2, o.place === 'top' ? v.h - h * 1.1 : o.place === 'bottom' ? h * 1.1 : v.h / 2);
    }
    outs.push({ name: `${stem(f.name)} marked.pdf`, blob: await pdfBlob(d) });
  }
  return outs;
}
export async function number(files, o, ctx, onlyFirst) {
  const lib = await libPdf(), outs = [];
  for (const [i, f] of files.entries()) {
    ctx.progress(i / files.length, f.name);
    let d = await editPdf(f); const total = d.getPageCount(), skip = o.skip ? 1 : 0; if (onlyFirst === true) d = await pick(d, [Math.min(skip, total - 1)]);
    const font = await d.embedFont(lib.StandardFonts.Helvetica), size = +o.size, start = Math.round(+o.start) || 0, last = start + total - skip - 1;
    d.getPages().forEach((p, k) => {
      if (onlyFirst !== true && k < skip) return;
      const n = start + (onlyFirst === true ? 0 : k - skip), t = o.style === 'of' ? `${n} / ${last}` : o.style === 'page' ? `Page ${n} of ${last}` : o.style === 'dash' ? `- ${n} -` : String(n);
      const v = seen(p), w = font.widthOfTextAtSize(t, size), m = 28, [vert, hor] = o.place.split('-');
      const at = v.at(hor === 'left' ? m : hor === 'right' ? v.w - m - w : (v.w - w) / 2, vert === 'top' ? v.h - m - size * 0.7 : m);
      p.drawText(t, { ...at, size, font, color: lib.rgb(0.1, 0.1, 0.1), rotate: lib.degrees(v.r) });
    });
    outs.push({ name: `${stem(f.name)} numbered.pdf`, blob: await pdfBlob(d) });
  }
  return outs;
}
// marks: [{ page, x, y, w, h, png }] with fractions of the page as seen, from the top left
export async function sign([f], marks) {
  if (!marks.length) throw new Say('Place your signature on a page first.');
  const lib = await libPdf(), d = await editPdf(f), cache = new Map();
  for (const m of marks) {
    if (!cache.has(m.png)) cache.set(m.png, await d.embedPng(await bytes(m.png)));
    for (const n of m.page === 'all' ? d.getPageIndices() : [m.page - 1]) { const p = d.getPage(n), v = seen(p); await stamp(lib, p, cache.get(m.png), m.x * v.w, (1 - m.y - m.h) * v.h, m.w * v.w, m.h * v.h); }
  }
  return [{ name: `${stem(f.name)} signed.pdf`, blob: await pdfBlob(d) }];
}
export async function protect([f], o, ctx) {
  if (!o.pass) throw new Say('Type a password.');
  if (o.pass !== o.again) throw new Say('The two passwords are different. Type them again.');
  const d = await editPdf(f), owner = [...crypto.getRandomValues(new Uint8Array(18))].map(x => x.toString(36)).join('');
  const lock = async x => { x.encrypt({ userPassword: o.pass, ownerPassword: owner, permissions: { printing: o.print ? 'highResolution' : false, copying: !!o.copy, modifying: false, annotating: false, fillingForms: true, contentAccessibility: true, documentAssembly: false } }); return pdfBlob(x); }; // packed, so titles and form text are locked too
  let free; if (ctx.free) { const x = await editPdf(f), { brandDoc } = await import('./brand.js'); await brandDoc(await libPdf(), x); free = await lock(x); } // once locked, nothing can be added
  return [{ name: `${stem(f.name)} locked.pdf`, blob: await lock(d), free }];
}
export async function unlock([f], o) {
  let d;
  try { d = await editPdf(f, o.pass || ''); } catch (e) { if (!e.locked) throw e; throw new Say(o.pass ? 'That password does not open this PDF. Check for capital letters and try again.' : 'Type the password that opens this PDF.'); }
  const out = await pick(d, d.getPageIndices());
  return [{ name: `${stem(f.name)} unlocked.pdf`, blob: await pdfBlob(out) }];
}
export async function readDetails(f) {
  const d = await editPdf(f), g = k => { try { return d[k]() || ''; } catch { return ''; } };
  return { title: g('getTitle'), author: g('getAuthor'), subject: g('getSubject'), words: g('getKeywords'), maker: [g('getCreator'), g('getProducer')].filter(Boolean).join(', ') };
}
export async function writeDetails([f], o) {
  const { PDFName, PDFDict } = await libPdf(), d = await editPdf(f), info = d.context.lookup(d.context.trailerInfo.Info);
  if (info instanceof PDFDict) for (const k of info.keys()) info.delete(k);
  d.catalog.delete(PDFName.of('Metadata'));
  if (o.title) d.setTitle(o.title); if (o.author) d.setAuthor(o.author); if (o.subject) d.setSubject(o.subject); if (o.words) d.setKeywords([o.words]);
  return [{ name: `${stem(f.name)} clean.pdf`, blob: await pdfBlob(d) }];
}

/* ---------- pictures laid out on paper ---------- */
const MM = 72 / 25.4;
export async function idSheet(crops, o) {
  const lib = await libPdf(), d = await lib.PDFDocument.create(), p = d.addPage(PAPER.a4), [W, H] = PAPER.a4;
  const w = 85.6 * MM * o.scale, h = 54 * MM * o.scale, gap = 14 * MM, n = crops.length, top = n > 1 ? (H + 2 * h + gap) / 2 : (H + h) / 2;
  for (const [i, c] of crops.entries()) {
    const x = (W - w) / 2, y = top - h - i * (h + gap);
    p.drawImage(await d.embedJpg(await bytes(await toBlob(c, 'image/jpeg', 0.92))), { x, y, width: w, height: h });
    p.drawRectangle({ x, y, width: w, height: h, borderColor: lib.rgb(0.6, 0.6, 0.6), borderWidth: 0.5 });
    if (o.purpose?.trim()) {
      const t = await d.embedPng(await bytes(await toBlob(wordPicture(o.purpose.trim(), { color: '#c2185b', px: 110, weight: 600 }), 'image/png')));
      const tw = Math.min(w * 0.86, h * 0.2 * t.width / t.height), th = tw * t.height / t.width;
      p.drawImage(t, { x: x + (w - tw) / 2, y: y + (h - th) / 2, width: tw, height: th, opacity: 0.5 });
    }
  }
  return [{ name: 'id card copy.pdf', blob: await pdfBlob(d) }];
}
export async function onePerPage(canvases, name, q = 0.8) {
  const { PDFDocument } = await libPdf(), d = await PDFDocument.create();
  for (const c of canvases) {
    const im = await d.embedJpg(await bytes(await toBlob(c, 'image/jpeg', q))), land = c.width > c.height, [W, H] = land ? [...PAPER.a4].reverse() : PAPER.a4, k = Math.min(W / c.width, H / c.height);
    d.addPage([W, H]).drawImage(im, { x: (W - c.width * k) / 2, y: (H - c.height * k) / 2, width: c.width * k, height: c.height * k });
  }
  return { name, blob: await pdfBlob(d) };
}
export async function atPrintSize(c, wmm, hmm, name) {
  const { PDFDocument } = await libPdf(), d = await PDFDocument.create(), im = await d.embedJpg(await bytes(await toBlob(c, 'image/jpeg', 0.95)));
  d.addPage([wmm * MM, hmm * MM]).drawImage(im, { x: 0, y: 0, width: wmm * MM, height: hmm * MM });
  return { name, blob: await pdfBlob(d) };
}
