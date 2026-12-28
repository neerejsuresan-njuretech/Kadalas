// Everything that works on pictures.
import { picture, draw, canvas, toBlob, EXT, stem, Say, tick, libOcr, viewPdf, renderPage, VENDOR, inPreview, fmt } from './core.js';
import { isPdf, wordPicture, onePerPage, atPrintSize } from './ops-pdf.js';

const each = async (files, ctx, f) => { const outs = []; for (const [i, x] of files.entries()) { ctx.progress(i / files.length, x.name); outs.push(await f(x, i)); await tick(); } return outs; };
const typeOf = f => EXT[f.type] ? f.type : 'image/jpeg';
const bgFor = t => t === 'image/jpeg' ? '#fff' : undefined;

// Best quality that fits under `goal` bytes. Lowers quality first, then dimensions.
export async function fit(src, w, h, goal, type = 'image/jpeg', { fixed = false, dpi } = {}) {
  let W = Math.round(w), H = Math.round(h);
  const enc = async (c, q) => { const b = await toBlob(c, type, q); return dpi && type === 'image/jpeg' ? setDpi(b, dpi) : b; };
  for (let round = 0; round < 14; round++) {
    const c = draw(src, W, H, { bg: bgFor(type) }), floor = fixed ? 0.05 : round < 12 ? 0.45 : 0.1;
    let b = await enc(c, 0.95); if (b.size <= goal) return { blob: b, w: W, h: H, q: 0.95 };
    const low = await enc(c, floor);
    if (low.size <= goal) {
      let lo = floor, hi = 0.95, best = low, q = floor;
      for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2, t = await enc(c, m); if (t.size <= goal) { best = t; q = lo = m; } else hi = m; }
      return { blob: best, w: W, h: H, q };
    }
    if (fixed) return { blob: low, w: W, h: H, q: floor, over: true };
    const k = Math.max(0.35, Math.min(0.85, Math.sqrt(goal / low.size) * 0.98)); W = Math.max(16, Math.round(W * k)); H = Math.max(16, Math.round(H * k));
    c.width = 0;
  }
  throw new Say('That limit is too small for a picture. Try a larger one.');
}
async function setDpi(blob, dpi) {
  const b = new Uint8Array(await blob.arrayBuffer());
  if (b[2] === 0xff && b[3] === 0xe0) { b[13] = 1; b[14] = b[16] = dpi >> 8; b[15] = b[17] = dpi & 255; }
  return new Blob([b], { type: blob.type });
}

export const compress = (files, o, ctx) => each(files, ctx, async f => {
  const im = await picture(f), type = o.type || 'image/jpeg', name = `${stem(f.name)} small.${EXT[type]}`;
  if (o.mode === 'target') {
    if (!(o.kb >= 1)) throw new Say('Type a limit of 1 KB or more.');
    const r = await fit(im, im.width, im.height, o.kb * 1000, type);
    return { name, blob: r.blob, before: f.size, limit: o.kb * 1000, note: r.w < im.width ? `${im.width} × ${im.height} became ${r.w} × ${r.h} pixels to fit.` : '' };
  }
  const max = +o.max || Infinity, k = Math.min(1, max / Math.max(im.width, im.height));
  const blob = await toBlob(draw(im, im.width * k, im.height * k, { bg: bgFor(type) }), type, o.quality / 100);
  if (blob.size >= f.size && f.type === type) return { name, blob: f, before: f.size, limit: f.size, note: 'It was already smaller than this setting makes it, so its quality was left alone.' };
  return { name, blob, before: f.size, q: o.quality / 100 };
});

export const toPx = (v, unit, dpi, full) => unit === 'px' ? v : unit === '%' ? full * v / 100 : v / (unit === 'cm' ? 2.54 : unit === 'mm' ? 25.4 : 1) * dpi;
export const resize = (files, o, ctx) => each(files, ctx, async f => {
  const im = await picture(f), type = typeOf(f), dpi = +o.dpi || 300;
  let w = o.w ? toPx(+o.w, o.unit, dpi, im.width) : 0, h = o.h ? toPx(+o.h, o.unit, dpi, im.height) : 0;
  if (!w && !h) throw new Say('Type a width, a height, or both.');
  let crop;
  if (!w || !h || o.shape === 'keep') { const k = Math.min(w ? w / im.width : Infinity, h ? h / im.height : Infinity); w = im.width * k; h = im.height * k; }
  else if (o.shape === 'crop') { const k = Math.min(im.width / w, im.height / h); crop = { w: w * k, h: h * k, x: (im.width - w * k) / 2, y: (im.height - h * k) / 2 }; }
  if (w * h > 60e6) throw new Say('That is larger than a browser can handle. Try fewer pixels.');
  const c = draw(im, Math.round(w), Math.round(h), { crop, bg: bgFor(type) });
  let blob = await toBlob(c, type, 0.92); if (type === 'image/jpeg' && /mm|cm|in/.test(o.unit)) blob = await setDpi(blob, dpi);
  return { name: `${stem(f.name)} ${c.width}x${c.height}.${EXT[type]}`, blob, before: f.size, note: `${c.width} × ${c.height} pixels` };
});
const cut = (im, b, w, h, bg) => draw(im, w ?? b.w * im.width, h ?? b.h * im.height, { crop: { x: b.x * im.width, y: b.y * im.height, w: b.w * im.width, h: b.h * im.height }, bg });
export const crop = (files, boxes, o, ctx) => each(files, ctx, async (f, i) => {
  const im = await picture(f), type = typeOf(f), c = cut(im, boxes[i], null, null, bgFor(type));
  return { name: `${stem(f.name)} cropped.${EXT[type]}`, blob: await toBlob(c, type, 0.93), note: `${c.width} × ${c.height} pixels` };
});
export const convert = (files, o, ctx) => each(files, ctx, async f => {
  const im = await picture(f), type = o.type;
  return { name: `${stem(f.name)}.${EXT[type]}`, blob: await toBlob(draw(im, im.width, im.height, { bg: bgFor(type) }), type, (o.quality || 92) / 100), before: f.size };
});
export const rotate = (files, o, ctx) => each(files, ctx, async f => {
  const im = await picture(f), type = typeOf(f);
  return { name: `${stem(f.name)} turned.${EXT[type]}`, blob: await toBlob(draw(im, im.width, im.height, { turn: +o.turn, flip: o.flip, bg: bgFor(type) }), type, 0.93) };
});
export async function watermarkOn(src, o, w = src.width, h = src.height) {
  await document.fonts?.load('700 40px "Anek"', o.text).catch(() => {});
  const c = draw(src, w, h), x = c.getContext('2d'), t = wordPicture(o.text.trim(), { color: o.color });
  let tw = w * o.size / 100, th = tw * t.height / t.width; if (th > h * 0.4) { tw *= h * 0.4 / th; th = h * 0.4; }
  const m = Math.min(w, h) * 0.03; x.globalAlpha = o.opacity / 100; x.imageSmoothingQuality = 'high';
  if (o.place === 'tile') {
    x.translate(w / 2, h / 2); x.rotate(-Math.PI / 6); const R = Math.hypot(w, h) / 2, gx = tw * 1.35, gy = th * 2.4;
    for (let y = -R, r = 0; y < R; y += gy, r++) for (let X = -R - (r % 2 ? gx / 2 : 0); X < R; X += gx) x.drawImage(t, X, y, tw, th);
  } else {
    const [v, s] = o.place.split('-');
    x.drawImage(t, s === 'left' ? m : s === 'right' ? w - m - tw : (w - tw) / 2, v === 'top' ? m : v === 'bottom' ? h - m - th : (h - th) / 2, tw, th);
  }
  return c;
}
export const watermark = (files, o, ctx) => {
  if (!o.text?.trim()) throw new Say('Type the text to write on the photos.');
  return each(files, ctx, async f => { const im = await picture(f), type = typeOf(f); let c = await watermarkOn(im, o); if (bgFor(type)) c = draw(c, c.width, c.height, { bg: '#fff' }); return { name: `${stem(f.name)} marked.${EXT[type]}`, blob: await toBlob(c, type, 0.93) }; });
};

/* ---------- forms and prints ---------- */
export const PHOTO = {
  'psc-photo': { n: 'Kerala PSC photo', w: 150, h: 200, max: 30, min: 0, names: true },
  'psc-sign': { n: 'Kerala PSC signature', w: 150, h: 100, max: 30, min: 0 },
  'bank-photo': { n: 'RBI-style photo', w: 200, h: 230, max: 50, min: 20 },
  'bank-sign': { n: 'RBI-style signature', w: 140, h: 60, max: 20, min: 10 },
};
export async function formPhoto([f], [box], o) {
  const p = PHOTO[o.preset] || { w: +o.w, h: +o.h, max: +o.max, min: +o.min || 0 };
  if (!(p.w > 9 && p.h > 9 && p.w < 6000 && p.h < 6000)) throw new Say('Type the width and height the form asks for, in pixels.');
  if (!(p.max >= 2)) throw new Say('Type the largest size the form allows, in KB.');
  const c = formCanvas(await picture(f), box, p, o), r = await fit(c, p.w, p.h, p.max * 1000 - 200, 'image/jpeg', { fixed: true, dpi: 200 });
  if (r.over) throw new Say(`${p.w} × ${p.h} pixels cannot fit in ${p.max} KB. Check the numbers in the notification.`);
  const small = p.min && r.blob.size < p.min * 1000;
  return [{ name: `${stem(f.name)} ${p.w}x${p.h}.jpg`, blob: r.blob, before: f.size, limit: p.max * 1000, note: `${p.w} × ${p.h} pixels, ${fmt(r.blob.size)}. Limit ${p.max} KB.${small ? ` The form asks for at least ${p.min} KB. This photo has too little detail to reach it, so try a sharper one.` : ''}` }];
}
export function formCanvas(im, box, p, o) {
  const k = Math.max(1, Math.min(4, Math.floor(600 / p.w))), W = p.w * k, H = p.h * k; // drawn larger so the letters stay clean
  const lines = o.name?.trim() ? [o.name.trim(), o.date?.trim()].filter(Boolean) : o.date?.trim() ? [o.date.trim()] : [];
  const c = cut(im, box, W, H, '#fff'); if (!lines.length) return c;
  const x = c.getContext('2d'), lh = H * 0.085, bar = lh * lines.length + H * 0.02;
  x.fillStyle = '#fff'; x.fillRect(0, H - bar, W, bar); x.fillStyle = '#000'; x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach((s, i) => { let z = lh * 0.86; do { x.font = `600 ${z}px "Anek", "Anek ML", sans-serif`; z *= 0.95; } while (x.measureText(s).width > W * 0.94 && z > 4); x.fillText(s, W / 2, H - bar + H * 0.01 + lh * (i + 0.55)); });
  return c;
}
export const SHEETS = { '4x6': [152.4, 101.6], a4: [210, 297] }, SIZES = { india: [35, 45], us: [50.8, 50.8] };
export function sheetPlan(o) {
  const [pw, ph] = SIZES[o.size], gap = 2.5, m = o.paper === 'a4' ? 8 : 3;
  const best = [SHEETS[o.paper], [...SHEETS[o.paper]].reverse()].map(([W, H]) => ({ W, H, cols: Math.floor((W - 2 * m + gap) / (pw + gap)), rows: Math.floor((H - 2 * m + gap) / (ph + gap)) })).sort((a, b) => b.cols * b.rows - a.cols * a.rows)[0];
  return { ...best, pw, ph, gap, fits: best.cols * best.rows };
}
export function sheetCanvas(im, box, o, dpi) {
  const g = sheetPlan(o), n = Math.min(+o.copies || g.fits, g.fits), u = dpi / 25.4, c = canvas(g.W * u, g.H * u), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  const one = cut(im, box, Math.round(g.pw * u), Math.round(g.ph * u), '#fff'), tw = g.cols * (g.pw + g.gap) - g.gap, th = g.rows * (g.ph + g.gap) - g.gap;
  for (let i = 0; i < n; i++) {
    const X = ((g.W - tw) / 2 + (i % g.cols) * (g.pw + g.gap)) * u, Y = ((g.H - th) / 2 + Math.floor(i / g.cols) * (g.ph + g.gap)) * u;
    x.drawImage(one, X, Y); if (o.lines) { x.strokeStyle = '#999'; x.lineWidth = Math.max(1, dpi / 200); x.strokeRect(X, Y, one.width, one.height); }
  }
  return { c, g, n };
}
export async function passportSheet([f], [box], o) {
  const { c, g, n } = sheetCanvas(await picture(f), box, o, 300), name = `passport photos ${o.paper}`;
  return [
    { ...(await atPrintSize(c, g.W, g.H, name + '.pdf')), note: `${n} photos of ${g.pw === 35 ? '35 × 45 mm' : '2 × 2 inch'}. Print at 100% size.` },
    { name: name + '.jpg', blob: await setDpi(await toBlob(c, 'image/jpeg', 0.95), 300), note: 'For photo shops. 300 dpi.' },
  ];
}

/* ---------- photo to scan ---------- */
export function clean(im, look, strength = 50, side = 2200) {
  const k = Math.min(1, side / Math.max(im.width, im.height)), c = draw(im, Math.round(im.width * k), Math.round(im.height * k), { bg: '#fff' });
  const x = c.getContext('2d', { willReadFrequently: true }), W = c.width, H = c.height, D = x.getImageData(0, 0, W, H), d = D.data;
  // Paper brightness around each spot: the brightest value in each small tile, smoothed between tiles.
  const T = Math.max(8, Math.round(Math.max(W, H) / 60)), cw = Math.ceil(W / T), ch = Math.ceil(H / T);
  let bg = new Float32Array(cw * ch);
  for (let ty = 0; ty < ch; ty++) for (let tx = 0; tx < cw; tx++) {
    const hist = new Uint32Array(256); let n = 0;
    for (let y = ty * T; y < Math.min(H, ty * T + T); y += 2) for (let X = tx * T; X < Math.min(W, tx * T + T); X += 2) { const i = (y * W + X) * 4; hist[(d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8]++; n++; }
    let a = 0, v = 255; for (; v > 0; v--) if ((a += hist[v]) >= n * 0.12) break; bg[ty * cw + tx] = v;
  }
  for (const f of [Math.max, null, null]) { // spread the paper over ink, then blur
    const out = new Float32Array(bg.length);
    for (let y = 0; y < ch; y++) for (let X = 0; X < cw; X++) { let m = 0, s = 0, n = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const yy = y + dy, xx = X + dx; if (yy < 0 || xx < 0 || yy >= ch || xx >= cw) continue; const v = bg[yy * cw + xx]; if (v > m) m = v; s += v; n++; } out[y * cw + X] = f ? m : s / n; }
    bg = out;
  }
  const cutoff = 0.62 + strength / 100 * 0.26, lo = cutoff - 0.32;
  for (let y = 0; y < H; y++) {
    const fy = Math.min(ch - 1, Math.max(0, y / T - 0.5)), y0 = Math.floor(fy), y1 = Math.min(ch - 1, y0 + 1), wy = fy - y0;
    for (let X = 0; X < W; X++) {
      const fx = Math.min(cw - 1, Math.max(0, X / T - 0.5)), x0 = Math.floor(fx), x1 = Math.min(cw - 1, x0 + 1), wx = fx - x0;
      const b = Math.max(24, (bg[y0 * cw + x0] * (1 - wx) + bg[y0 * cw + x1] * wx) * (1 - wy) + (bg[y1 * cw + x0] * (1 - wx) + bg[y1 * cw + x1] * wx) * wy), i = (y * W + X) * 4;
      if (look === 'color') { const g = 262 / b; for (let j = 0; j < 3; j++) { const v = d[i + j] * g / 255; d[i + j] = 255 * Math.min(1, Math.max(0, (v - 0.12) / (cutoff - 0.02))); } continue; }
      const r = ((d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8) / b;
      const v = look === 'bw' ? Math.min(1, Math.max(0, (r - cutoff + 0.06) / 0.12)) : Math.min(1, Math.max(0, (r - lo) / (cutoff - lo + 0.04)));
      d[i] = d[i + 1] = d[i + 2] = v * 255;
    }
  }
  x.putImageData(D, 0, 0); return c;
}
export async function scan(files, o, ctx) {
  const pages = [];
  for (const [i, f] of files.entries()) { ctx.progress(i / files.length, f.name); await tick(); pages.push(clean(await picture(f), o.look, o.strength)); }
  if (o.out === 'jpg') return Promise.all(pages.map(async (c, i) => ({ name: stem(files[i].name) + ' scan.jpg', blob: await toBlob(c, 'image/jpeg', 0.85) })));
  return [await onePerPage(pages, files.length === 1 ? stem(files[0].name) + ' scan.pdf' : 'scan.pdf', 0.72)];
}

/* ---------- reading text ---------- */
const langFile = {};
async function language(code, note) {
  return langFile[code] ??= (async () => {
    note(`Getting the ${{ eng: 'English', mal: 'Malayalam', hin: 'Hindi', tam: 'Tamil' }[code]} reading files`);
    const one = window.KADALAS_ONE_PAGE, r = await fetch(`${VENDOR}tesseract/lang/${code}.${one ? 'json' : 'bin'}`); if (!r.ok) throw new Say('The reading files did not load. Check your connection and try again.');
    const packed = one ? Uint8Array.from(atob(await r.json()), c => c.charCodeAt(0)) : await r.arrayBuffer(); // the preview host only serves these as text
    return { code, data: new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) };
  })().catch(e => { delete langFile[code]; throw e; });
}
export async function read(files, o, ctx) {
  const codes = o.langs?.length ? o.langs : ['eng'], langs = [];
  for (const c of codes) langs.push(await language(c, t => ctx.progress(null, t)));
  ctx.progress(null, 'Starting the reader');
  const { createWorker } = await libOcr();
  let base = 0, span = 1, label = '';
  const T = VENDOR + 'tesseract/', w = await createWorker(langs, 1, {
    workerPath: T + 'worker.min.js', corePath: inPreview || window.KADALAS_ONE_PAGE ? T + 'core/tesseract-core-simd-lstm.wasm.js' : T + 'core', workerBlobURL: false, cacheMethod: 'none',
    logger: m => m.status === 'recognizing text' && ctx.progress(base + m.progress * span, label),
  });
  try {
    const outs = [];
    for (const [i, f] of files.entries()) {
      const jobs = isPdf(f) ? await (async () => { const d = await viewPdf(f); return Array.from({ length: d.numPages }, (_, k) => () => renderPage(d, k + 1, { dpi: 220, maxPx: 9e6 })); })()
        : [async () => { const im = await picture(f), big = Math.max(im.width, im.height), k = big > 3200 ? 3200 / big : big < 1200 ? Math.min(3, 1600 / big) : 1; return draw(im, im.width * k, im.height * k, { bg: '#fff' }); }];
      const parts = [];
      for (const [k, job] of jobs.entries()) {
        span = 1 / files.length / jobs.length; base = i / files.length + k * span; label = jobs.length > 1 ? `Reading page ${k + 1} of ${jobs.length}` : `Reading ${f.name}`; ctx.progress(base, label);
        const c = await job(), { data } = await w.recognize(c); parts.push(data.text.replace(/\n{3,}/g, '\n\n').trim()); c.width = 0;
      }
      const text = parts.filter(Boolean).join('\n\n');
      if (!text) { if (files.length === 1) throw new Say('No printed text was found. Try a sharper, straighter photo, and check the languages you ticked.'); continue; }
      outs.push({ name: stem(f.name) + '.txt', blob: new Blob([text], { type: 'text/plain' }), text, note: 'Check names and numbers before you use it.' });
    }
    return outs;
  } finally { w.terminate(); }
}
