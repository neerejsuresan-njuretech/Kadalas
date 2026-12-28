// The screens: home, each tool, and ad-free files.
import { cfg, $, $$, el, libPdf, libZip, svg, fmt, stem, plural, Say, isLocked, viewPdf, renderPage, closePdf, picture, draw, canvas, toBlob, save, zip, asFile, carry, pickCarried, href, go, mem, left, spend, settle, keepPass, takeCalm, api, newCode, remember, waiting, collect, inPreview, tick } from './core.js';
import { T, FOR } from './tools.js';
import { isPdf } from './ops-pdf.js';
import { clean } from './ops-img.js';

const names = cfg.names || {};
const IC = {
  up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>', left: '<path d="M15 6l-6 6 6 6"/>', right: '<path d="M9 6l6 6-6 6"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  turn: '<path d="M19 12a7 7 0 1 1-2.5-5.4M17 3v4h-4"/>', turnl: '<path d="M5 12a7 7 0 1 0 2.5-5.4M7 3v4h4"/>', undo: '<path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-4"/>', check: '<path d="M5 12l5 5 9-10"/>',
};
const btn = (label, props = {}, icon) => el('button', { type: 'button', ...props }, icon && svg(IC[icon]), label);
const ibtn = (label, icon, onclick, more = {}) => el('button', { type: 'button', class: 'ib', 'aria-label': label, title: label, onclick, ...more }, svg(IC[icon]));
const say = e => { if (!(e instanceof Say)) console.error(e); return e instanceof Say ? e.message : 'Something went wrong with this file. Try again, or try a different file.'; };
const isImg = f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|hei[cf]|avif|svg|jfif)$/i.test(f.name);
let live = {}; // clean-up for the screen now showing

/* ================= choosing files ================= */
function chooser(accept, many, cb) {
  const input = el('input', { type: 'file', accept, multiple: many, class: 'hid', tabindex: '-1', 'aria-hidden': 'true', onchange: () => { const f = [...input.files]; input.value = ''; if (f.length) cb(f); } });
  return input;
}
function dropOn(node, cb) {
  let depth = 0; const on = v => node.classList.toggle('over', v), has = e => e.dataTransfer?.types?.includes('Files');
  const H = { dragenter: e => { if (has(e)) { e.preventDefault(); depth++; on(true); } }, dragover: e => has(e) && e.preventDefault(), dragleave: e => { if (has(e) && --depth <= 0) { depth = 0; on(false); } }, drop: e => { if (has(e)) { e.preventDefault(); depth = 0; on(false); cb([...e.dataTransfer.files]); } } };
  for (const k in H) window.addEventListener(k, H[k]);
  return () => { for (const k in H) window.removeEventListener(k, H[k]); };
}
function emptySheet(label, accept, many, cb) {
  const inp = chooser(accept, many, cb);
  const b = btn(label, { class: 'big', id: 'choose', onclick: () => inp.click() });
  return el('div', { class: 'empty' }, b, el('p', { class: 'dim', text: 'or drop it here' }), el('p', { class: 'safe', text: 'Stays on your device. Nothing is uploaded.' }), inp);
}

/* ================= home ================= */
function home(root) {
  const box = $('#start', root); if (!box) return;
  const start = () => box.replaceChildren(emptySheet('Choose a file', '.pdf,application/pdf,image/*,.heic,.heif', true, picked));
  function picked(files) {
    const good = files.filter(f => isPdf(f) || isImg(f));
    if (!good.length) { start(); box.append(el('p', { class: 'warn', role: 'alert', text: 'Kadalas works with PDFs and pictures. Choose one of those.' })); return; }
    const p = good.filter(isPdf).length, kind = p === good.length ? 'pdf' : p ? 'mix' : 'img', size = good.reduce((a, f) => a + f.size, 0);
    box.replaceChildren(el('div', { class: 'offer' },
      el('p', { class: 'fname' }, el('b', { text: good.length === 1 ? good[0].name : plural(good.length, 'file') }), el('span', { class: 'dim', text: fmt(size) })),
      el('h2', { text: 'What do you want to do?' }),
      el('div', { class: 'acts' }, FOR[kind].filter(s => good.length === 1 || T[s].many).map(s => btn(names[s] || s, { onclick: () => carry(good, s) }))),
      btn('Choose another file', { class: 'link', onclick: start })));
    $('.acts button', box)?.focus();
  }
  start(); live.drop = dropOn(box, picked);
  const q = $('#find', root); if (!q) return;
  const rows = $$('[data-kw]', root), groups = $$('.group', root), none = $('#none', root);
  const filter = () => {
    const w = q.value.toLowerCase().trim().split(/\s+/).filter(Boolean); let hit = 0;
    rows.forEach(r => { const ok = w.every(x => r.dataset.kw.includes(x)); r.hidden = !ok; hit += ok; });
    groups.forEach(g => { g.hidden = !$$('[data-kw]', g).some(r => !r.hidden); }); none.hidden = hit > 0;
  };
  q.addEventListener('input', filter); if (q.value) filter();
}

/* ================= settings form ================= */
function settings(slug, def, given, changed, count) {
  const store = 'o.' + slug, old = def.forget ? {} : mem.get(store, {}), o = {}, rows = [];
  for (const f of def.opts || []) if (!['clear', 'show'].includes(f.t)) o[f.id] = given[f.id] ?? (f.t === 'pass' ? '' : old[f.id] ?? f.def);
  const form = el('form', { class: 'opts', onsubmit: e => { e.preventDefault(); form.dispatchEvent(new CustomEvent('go')); } });
  const sync = quiet => {
    for (const r of rows) r.node.hidden = !!(r.f.when && !r.f.when(o, count()));
    if (!def.forget) { const keep = { ...o }; (def.opts || []).forEach(f => (f.t === 'pass' || ['name', 'date', 'purpose'].includes(f.id)) && delete keep[f.id]); mem.set(store, keep); }
    if (!quiet) changed(o);
  };
  const set = (id, v) => { o[id] = v; sync(); };
  const build = f => {
    const id = 'o-' + f.id, hint = f.hint && el('small', { id: id + '-h', text: f.hint }), aria = f.hint ? { 'aria-describedby': id + '-h' } : {};
    const wrap = (...k) => el('div', { class: 'f f-' + f.t + (f.pair ? ' pair' : '') }, ...k, hint);
    if (f.t === 'seg' || f.t === 'many') {
      const many = f.t === 'many';
      return el('fieldset', { class: 'f f-seg' + (many ? ' many' : '') }, el('legend', { text: f.label }), el('div', { class: 'seg' }, f.opts.map(([v, l], i) => el('label', {}, el('input', { type: many ? 'checkbox' : 'radio', name: id, id: `${id}-${i}`, value: v, checked: many ? o[f.id].includes(v) : String(o[f.id]) === v, onchange: e => set(f.id, many ? $$('input:checked', e.target.closest('.seg')).map(x => x.value) : v) }), el('span', { text: l })))), hint);
    }
    const lab = el('label', { for: id, text: f.label });
    if (f.t === 'select') { const s = el('select', { id, onchange: e => set(f.id, e.target.value), ...aria }, f.opts.map(([v, l]) => el('option', { value: v, text: l }))); s.value = String(o[f.id]); return wrap(lab, s); }
    if (f.t === 'check') return wrap(el('label', { class: 'tick' }, el('input', { type: 'checkbox', id, checked: !!o[f.id], onchange: e => set(f.id, e.target.checked) }), el('span', { text: f.label })));
    if (f.t === 'range') { const out = el('output', { for: id, text: o[f.id] + (f.unit || '') }); return wrap(el('span', { class: 'two' }, lab, out), el('input', { type: 'range', id, min: f.min, max: f.max, value: o[f.id], oninput: e => { out.textContent = e.target.value + (f.unit || ''); set(f.id, +e.target.value); } })); }
    if (f.t === 'color') return wrap(lab, el('input', { type: 'color', id, value: o[f.id], oninput: e => set(f.id, e.target.value) }));
    if (f.t === 'show') return el('div', { class: 'f f-show', id }, el('span', { text: f.label }), el('b', { text: 'Not stored' }), hint);
    if (f.t === 'clear') return btn(f.label, { class: 'quiet', onclick: () => { for (const x of def.opts) if (x.t === 'text') { o[x.id] = ''; $('#o-' + x.id, form).value = ''; } sync(); } });
    if (f.t === 'pass') {
      const inp = el('input', { type: 'password', id, autocomplete: f.fresh ? 'new-password' : 'off', oninput: e => { o[f.id] = e.target.value; } });
      const eye = btn('Show', { class: 'eye', 'aria-pressed': 'false', onclick: () => { const s = inp.type === 'password'; inp.type = s ? 'text' : 'password'; eye.textContent = s ? 'Hide' : 'Show'; eye.setAttribute('aria-pressed', s); } });
      return wrap(lab, el('span', { class: 'in' }, inp, eye));
    }
    const isN = f.t === 'num', inp = el('input', { type: isN ? 'number' : 'text', id, value: o[f.id] ?? '', min: f.min, max: f.max, step: f.step, placeholder: f.place, inputmode: isN ? 'decimal' : null, autocomplete: 'off', oninput: e => set(f.id, isN ? (e.target.value === '' ? '' : +e.target.value) : e.target.value), ...aria });
    return wrap(lab, el('span', { class: 'in' }, inp, f.unit && el('i', { text: f.unit })), f.chips && el('span', { class: 'chips' }, f.chips.map(c => btn(c >= 1000 ? c / 1000 + ' MB' : c + ' KB', { onclick: () => { inp.value = c; set(f.id, c); } }))));
  };
  for (const f of def.opts || []) { const node = build(f); rows.push({ f, node }); form.append(node); }
  sync(true);
  return { form, o, sync, fill: v => { for (const [k, x] of Object.entries(v)) { const n = $('#o-' + k, form); if (!n) continue; if (n.classList.contains('f-show')) $('b', n).textContent = x || 'Not stored'; else { n.value = x; o[k] = x; } } } };
}

/* ================= views ================= */
async function thumb(f) {
  if (isPdf(f)) { const d = await viewPdf(f), c = await renderPage(d, 1, { width: 120 }), n = d.numPages; closePdf(d); return { c, n }; }
  const im = await picture(f), k = 120 / Math.max(im.width, im.height); return { c: draw(im, im.width * k, im.height * k), size: `${im.width} × ${im.height}` };
}
const thumbs = new WeakMap();
function filesView(S) {
  const list = el('ol', { class: 'files' });
  const paint = () => {
    list.replaceChildren(...S.files.map((f, i) => {
      const pic = el('span', { class: 'th' }), meta = el('span', { class: 'dim', text: fmt(f.size) }), warn = el('span', { class: 'warn' });
      if (!thumbs.has(f)) thumbs.set(f, thumb(f));
      thumbs.get(f).then(t => { const c = canvas(t.c.width, t.c.height); c.getContext('2d').drawImage(t.c, 0, 0); pic.replaceChildren(c); meta.textContent = [t.n ? plural(t.n, 'page') : t.size, fmt(f.size)].filter(Boolean).join(', '); },
        e => { pic.classList.add('bad'); if (isLocked(e)) { if (!S.def.lockedOk) warn.replaceChildren('Has a password. ', el('a', { href: href('unlock-pdf'), text: 'Unlock it first', onclick: ev => { ev.preventDefault(); carry([f], 'unlock-pdf'); } })); else meta.textContent = `Locked, ${fmt(f.size)}`; } else warn.textContent = say(e); });
      const move = d => { const j = i + d; [S.files[i], S.files[j]] = [S.files[j], S.files[i]]; paint(); S.changed(); $$('li', list)[j]?.querySelector(d < 0 ? '.mv-up' : '.mv-dn')?.focus(); };
      const li = el('li', { draggable: S.def.order && S.files.length > 1 ? 'true' : null }, pic, el('span', { class: 'nm' }, el('b', { text: f.name }), meta, warn),
        S.def.order && S.files.length > 1 && el('span', { class: 'mv' }, ibtn(`Move ${f.name} up`, 'up', () => move(-1), { class: 'ib mv-up', disabled: i === 0 }), ibtn(`Move ${f.name} down`, 'down', () => move(1), { class: 'ib mv-dn', disabled: i === S.files.length - 1 })),
        ibtn(`Remove ${f.name}`, 'x', () => { S.files.splice(i, 1); S.files.length ? (paint(), S.changed()) : S.reset(); }));
      li.addEventListener('dragstart', e => { S.drag = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', f.name); li.classList.add('lift'); });
      li.addEventListener('dragend', () => li.classList.remove('lift'));
      li.addEventListener('dragover', e => { if (S.drag != null) e.preventDefault(); });
      li.addEventListener('drop', e => { if (S.drag == null) return; e.preventDefault(); e.stopPropagation(); const [m] = S.files.splice(S.drag, 1); S.files.splice(i, 0, m); S.drag = null; paint(); S.changed(); });
      return li;
    }));
  };
  paint();
  const pv = S.def.preview && el('div', { class: 'pv' }, el('p', { class: 'dim', text: 'Making a preview' }));
  let turn = 0, timer;
  const preview = () => { if (!pv) return; clearTimeout(timer); timer = setTimeout(async () => { const me = ++turn; try { const c = await S.def.preview(S.files, S.set.o); if (me !== turn || !c) return; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Preview of the first page or photo'); pv.replaceChildren(c); } catch (e) { if (me === turn) pv.replaceChildren(el('p', { class: 'dim', text: e instanceof Say ? e.message : 'No preview for this file.' })); } }, 220); };
  const more = S.def.many && (() => { const inp = chooser(S.def.accept, true, S.add); return el('div', { class: 'more' }, btn('Add more files', { class: 'quiet', onclick: () => inp.click() }, 'plus'), S.def.order && S.files.length > 1 && btn('Sort by name', { class: 'quiet', onclick: () => { S.files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); paint(); S.changed(); } }), inp); })();
  setTimeout(preview);
  return { node: el('div', {}, pv, list, more), onSet: preview, onFiles: preview };
}

async function pagesView(S) {
  const doc = await viewPdf(S.files[0]), mode = S.def.mode, org = mode === 'organize', mark = mode === 'delete' || mode === 'extract';
  live.doc = () => closePdf(doc);
  let items = Array.from({ length: doc.numPages }, (_, i) => ({ i, turn: 0, on: false })), sel = null; const past = [];
  const shots = new Map(), grid = el('ol', { class: 'pages ' + mode }), bar = el('div', { class: 'bar' }), info = el('p', { class: 'dim', role: 'status' });
  const eye = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; eye.unobserve(e.target); const i = +e.target.dataset.i; if (!shots.has(i)) shots.set(i, renderPage(doc, i + 1, { width: 220 })); shots.get(i).then(c => { const t = canvas(c.width, c.height); t.getContext('2d').drawImage(c, 0, 0); e.target.prepend(t); }).catch(() => e.target.append('?')); }), { rootMargin: '300px' });
  live.eye = () => eye.disconnect();
  const save_ = () => { past.push(JSON.stringify(items)); if (past.length > 60) past.shift(); };
  const act = f => { save_(); f(); paint(); };
  const parse = t => { const s = new Set(); t.split(',').forEach(p => { const m = p.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/); if (m) for (let n = +m[1]; n <= Math.min(+(m[2] || m[1]), items.length); n++) s.add(n - 1); }); return s; };
  function paint() {
    grid.replaceChildren(...items.map((p, k) => {
      const face = el('span', { class: 'face', style: `--t:${p.turn}deg`, 'data-i': p.i }); eye.observe(face);
      const label = mark ? `Page ${p.i + 1}${p.on ? (mode === 'delete' ? ', marked for removal' : ', picked') : ''}` : mode === 'rotate' ? `Turn page ${p.i + 1}` : `Page ${p.i + 1}`;
      const b = el('button', { type: 'button', class: 'pg' + (p.on ? ' on' : '') + (org && sel === k ? ' sel' : ''), 'aria-label': label, 'aria-pressed': mark ? String(p.on) : org ? String(sel === k) : null, onclick: () => { if (mark) act(() => { p.on = !p.on; }); else if (org) { sel = sel === k ? null : k; paint(); } else act(() => { p.turn = (p.turn + 90) % 360; }); $$('.pg', grid)[k]?.focus({ preventScroll: true }); } }, face, el('span', { class: 'no', text: p.i + 1 }));
      const li = el('li', { draggable: org ? 'true' : null }, b);
      if (org) { li.addEventListener('dragstart', e => { S.pg = k; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); }); li.addEventListener('dragover', e => S.pg != null && e.preventDefault()); li.addEventListener('drop', e => { if (S.pg == null) return; e.preventDefault(); e.stopPropagation(); const from = S.pg; S.pg = null; act(() => { const [m] = items.splice(from, 1); items.splice(k, 0, m); sel = k; }); }); }
      return li;
    }));
    const n = items.filter(p => p.on).length;
    info.textContent = mode === 'delete' ? (n ? `${plural(n, 'page')} will go, ${items.length - n} stay.` : 'Tap the pages to remove.') : mode === 'extract' ? (n ? `${plural(n, 'page')} picked.` : 'Tap the pages to keep.') : mode === 'rotate' ? 'Tap a page to turn it.' : sel == null ? `${plural(items.length, 'page')}. Tap one to move, turn or remove it.` : `Page ${items[sel].i + 1} is selected.`;
    const undo = ibtn('Undo', 'undo', () => { if (past.length) { items = JSON.parse(past.pop()); sel = null; paint(); } }, { disabled: !past.length });
    const shift = d => act(() => { const [m] = items.splice(sel, 1); sel += d; items.splice(sel, 0, m); });
    bar.replaceChildren(info, el('span', { class: 'tools' }, ...(org ? [
      ibtn('Move earlier', 'left', () => shift(-1), { disabled: !sel }), ibtn('Move later', 'right', () => shift(1), { disabled: sel == null || sel === items.length - 1 }),
      ibtn('Turn', 'turn', () => act(() => { items[sel].turn = (items[sel].turn + 90) % 360; }), { disabled: sel == null }), ibtn('Remove', 'x', () => act(() => { items.splice(sel, 1); sel = null; }), { disabled: sel == null || items.length < 2 })]
      : mode === 'rotate' ? [ibtn('Turn all left', 'turnl', () => act(() => items.forEach(p => { p.turn = (p.turn + 270) % 360; }))), ibtn('Turn all right', 'turn', () => act(() => items.forEach(p => { p.turn = (p.turn + 90) % 360; })))]
        : [range]), undo));
  }
  const range = el('input', { type: 'text', id: 'o-pages', placeholder: 'or type 1-3, 7', 'aria-label': 'Pages, for example 1-3, 7', autocomplete: 'off', onchange: e => { const s = parse(e.target.value); act(() => items.forEach(p => { p.on = s.has(p.i); })); } });
  paint();
  return { node: el('div', {}, bar, grid), out: () => {
    const r = mode === 'delete' ? items.filter(p => !p.on) : mode === 'extract' ? items.filter(p => p.on) : items;
    if (mark && !items.some(p => p.on)) throw new Say(mode === 'delete' ? 'Tap at least one page to remove.' : 'Tap at least one page to keep.');
    return { pages: r.map(({ i, turn }) => ({ i, turn })) };
  } };
}

function cropper(src, aspect, changed) {
  let b, asp = aspect || 0;
  const face = canvas(1, 1), box = el('div', { class: 'box', tabindex: '0', role: 'group', 'aria-label': 'Area to keep. Arrow keys move it, plus and minus resize it.' }), stage = el('div', { class: 'crop' }, face, box), R = () => src.width / src.height;
  { const k = Math.min(1, 1100 / Math.max(src.width, src.height)), c = draw(src, src.width * k, src.height * k); face.width = c.width; face.height = c.height; face.getContext('2d').drawImage(c, 0, 0); stage.style.setProperty('--r', R()); }
  for (const h of ['nw', 'ne', 'sw', 'se']) box.append(el('i', { class: h, 'data-h': h }));
  const put = () => { box.style.cssText = `left:${b.x * 100}%;top:${b.y * 100}%;width:${b.w * 100}%;height:${b.h * 100}%`; };
  const reset = () => { if (!asp) b = { x: 0.06, y: 0.06, w: 0.88, h: 0.88 }; else { const f = asp / R(); let w = 0.86, h = w / f; if (h > 0.86) { h = 0.86; w = h * f; } b = { x: (1 - w) / 2, y: (1 - h) / 2, w, h }; } put(); };
  const lim = (v, a, z) => Math.min(z, Math.max(a, v));
  let g = null;
  stage.addEventListener('pointerdown', e => { const h = e.target.dataset?.h; if (!h && !box.contains(e.target)) return; e.preventDefault(); box.focus({ preventScroll: true }); stage.setPointerCapture(e.pointerId); const r = stage.getBoundingClientRect(); g = { h, X: e.clientX, Y: e.clientY, W: r.width, H: r.height, b: { ...b } }; });
  stage.addEventListener('pointermove', e => {
    if (!g) return; const dx = (e.clientX - g.X) / g.W, dy = (e.clientY - g.Y) / g.H, o = g.b;
    if (!g.h) b = { ...o, x: lim(o.x + dx, 0, 1 - o.w), y: lim(o.y + dy, 0, 1 - o.h) };
    else {
      const L = g.h.includes('w'), U = g.h.includes('n'), ax = L ? o.x + o.w : o.x, ay = U ? o.y + o.h : o.y;
      let w = lim(o.w + (L ? -dx : dx), 0.03, L ? ax : 1 - ax), h = lim(o.h + (U ? -dy : dy), 0.03, U ? ay : 1 - ay);
      if (asp) { const f = asp / R(); w = Math.min(Math.max(w, h * f), L ? ax : 1 - ax, (U ? ay : 1 - ay) * f); h = w / f; }
      b = { x: L ? ax - w : ax, y: U ? ay - h : ay, w, h };
    }
    put(); changed();
  });
  for (const k of ['pointerup', 'pointercancel']) stage.addEventListener(k, () => { g = null; });
  box.addEventListener('keydown', e => {
    const s = e.shiftKey ? 0.05 : 0.01, m = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key];
    if (m) { b.x = lim(b.x + m[0], 0, 1 - b.w); b.y = lim(b.y + m[1], 0, 1 - b.h); } else if (/^[+=\-_]$/.test(e.key)) { const k = /[+=]/.test(e.key) ? 1.04 : 0.96, w = b.w * k, h = b.h * k; if (w > 1 || h > 1 || w < 0.03) return; b = { x: lim(b.x - (w - b.w) / 2, 0, 1 - w), y: lim(b.y - (h - b.h) / 2, 0, 1 - h), w, h }; } else return;
    e.preventDefault(); put(); changed();
  });
  reset();
  return { node: stage, get: () => ({ ...b }), aspect: a => { if ((a || 0) !== asp) { asp = a || 0; reset(); } } };
}
async function cropView(S) {
  const A = () => S.def.aspect ? S.def.aspect(S.set.o) : 0, crops = [], hold = el('div', { class: 'hold' }), tabs = el('div', { class: 'tabs' });
  const side = S.def.side && el('figure', { class: 'out' }, el('figcaption', { text: 'What you will get' })); let now = 0, timer;
  const show = () => { if (!side) return; clearTimeout(timer); timer = setTimeout(async () => { if (document.fonts && S.set.o.name) await document.fonts.load('600 20px "Anek"', S.set.o.name).catch(() => {}); try { const c = S.def.side(crops[now].src, crops[now].c.get(), S.set.o); c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Preview of the result'); $('canvas', side)?.remove(); side.append(c); } catch { /* sizes not typed yet */ } }, 60); };
  const load = async f => { const src = await S.def.source(f); return { f, src, c: cropper(src, A(), show) }; };
  const more = () => { const inp = chooser(S.def.accept, true, S.add); return S.def.many && S.files.length < (S.def.max || 1e9) && el('span', {}, btn(S.def.names ? `Add the ${S.def.names[S.files.length].toLowerCase()}` : 'Add more', { class: 'quiet', onclick: () => inp.click() }, 'plus'), inp); };
  const paint = () => {
    hold.replaceChildren(crops[now].c.node, side || '');
    tabs.replaceChildren(...(crops.length > 1 || S.def.names ? crops.map((c, i) => btn(S.def.names?.[i] || String(i + 1), { class: 'tab', 'aria-pressed': String(i === now), title: c.f.name, onclick: () => { now = i; paint(); } })) : []), more() || '',
      S.def.names && crops.length === 2 ? btn('Swap', { class: 'quiet', onclick: () => { crops.reverse(); S.files.reverse(); paint(); } }) : '');
    show();
  };
  for (const f of S.files) crops.push(await load(f));
  paint();
  return { node: el('div', {}, tabs, hold), onSet: () => { crops.forEach(c => c.c.aspect(A())); show(); }, onFiles: async () => { for (const f of S.files.slice(crops.length)) crops.push(await load(f)); now = crops.length - 1; paint(); }, out: () => ({ boxes: crops.map(c => c.c.get()) }) };
}

async function signView(S) {
  const doc = await viewPdf(S.files[0]); live.doc = () => closePdf(doc);
  let page = 1, png = null, ratio = 3, marks = [], ink = '#12239e';
  const face = el('div', { class: 'paper' }), nav = el('div', { class: 'bar' }), maker = el('div', { class: 'maker' });
  const url = b => URL.createObjectURL(b);
  async function paint() {
    const me = page, c = await renderPage(doc, page, { width: Math.min(1000, 760 * Math.min(2, devicePixelRatio || 1)) }); if (me !== page) return;
    face.replaceChildren(c, ...marks.filter(m => m.page === page || m.page === 'all').map(place));
    nav.replaceChildren(el('p', { class: 'dim', role: 'status', text: `Page ${page} of ${doc.numPages}` }), el('span', { class: 'tools' }, ibtn('Previous page', 'left', () => { page--; paint(); }, { disabled: page === 1 }), ibtn('Next page', 'right', () => { page++; paint(); }, { disabled: page === doc.numPages })));
  }
  function place(m) {
    const n = el('div', { class: 'mark', tabindex: '0', role: 'group', 'aria-label': 'Signature. Arrow keys move it, plus and minus resize it.' }, el('img', { src: m.url, alt: '', draggable: 'false' }), el('i', { 'data-h': 'se' }), ibtn('Remove signature', 'x', () => { marks = marks.filter(x => x !== m); paint(); }));
    const put = () => { n.style.cssText = `left:${m.x * 100}%;top:${m.y * 100}%;width:${m.w * 100}%;height:${m.h * 100}%`; }; put();
    const lim = () => { m.x = Math.min(1 - m.w, Math.max(0, m.x)); m.y = Math.min(1 - m.h, Math.max(0, m.y)); put(); }, size = w => { const k = Math.min(1 / m.w, 1 / m.h, Math.max(0.04, w) / m.w); m.w *= k; m.h *= k; lim(); };
    let g; n.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; e.preventDefault(); n.focus({ preventScroll: true }); n.setPointerCapture(e.pointerId); const r = face.getBoundingClientRect(); g = { X: e.clientX, Y: e.clientY, W: r.width, H: r.height, x: m.x, y: m.y, w: m.w, h: e.target.dataset.h }; });
    n.addEventListener('pointermove', e => { if (!g) return; const dx = (e.clientX - g.X) / g.W, dy = (e.clientY - g.Y) / g.H; if (g.h) size(g.w + dx); else { m.x = g.x + dx; m.y = g.y + dy; lim(); } });
    for (const k of ['pointerup', 'pointercancel']) n.addEventListener(k, () => { g = null; });
    n.addEventListener('keydown', e => { const s = e.shiftKey ? 0.05 : 0.01, d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; if (d) { m.x += d[0]; m.y += d[1]; lim(); } else if (/[+=]/.test(e.key)) size(m.w * 1.06); else if (/[-_]/.test(e.key)) size(m.w * 0.94); else return; e.preventDefault(); });
    return n;
  }
  function add(everywhere) {
    const c = $('canvas', face), w = 0.32, h = w * c.width / ratio / c.height;
    marks.push({ page: everywhere ? 'all' : page, png, url: png.u, x: 0.6, y: Math.min(0.8, 1 - h), w, h }); paint(); face.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function trim(c) {
    const x = c.getContext('2d'), { data: d } = x.getImageData(0, 0, c.width, c.height); let a = c.width, b = c.height, z = -1, y = -1;
    for (let i = 3, n = 0; i < d.length; i += 4, n++) if (d[i] > 20) { const X = n % c.width, Y = (n / c.width) | 0; if (X < a) a = X; if (X > z) z = X; if (Y < b) b = Y; if (Y > y) y = Y; }
    if (z < 0) return null; const m = 6; a = Math.max(0, a - m); b = Math.max(0, b - m); z = Math.min(c.width - 1, z + m); y = Math.min(c.height - 1, y + m);
    const o = canvas(z - a + 1, y - b + 1); o.getContext('2d').drawImage(c, -a, -b); return o;
  }
  async function use(c) { const t = trim(c); if (!t) { msg.textContent = 'Draw your signature first.'; return; } png = await toBlob(t, 'image/png'); png.u = url(png); ratio = t.width / t.height; ready(); add(false); }
  const msg = el('p', { class: 'warn', role: 'alert' });
  function ready() {
    maker.replaceChildren(el('div', { class: 'got' }, el('img', { src: png.u, alt: 'Your signature' })), el('div', { class: 'row' }, btn('Put on this page', { class: 'quiet', onclick: () => add(false) }), doc.numPages > 1 && btn('Put on every page', { class: 'quiet', onclick: () => add(true) })), btn('Make a new signature', { class: 'link', onclick: pad }));
  }
  function pad() {
    const c = canvas(900, 360), x = c.getContext('2d'); let last = null, strokes = [], cur; c.className = 'pad'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Draw your signature here');
    const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 900, (e.clientY - r.top) / r.height * 360]; };
    const line = (p, q, m) => { x.strokeStyle = ink; x.lineWidth = 7; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(...p); q ? x.quadraticCurveTo(...p, ...m) : x.lineTo(p[0] + 0.1, p[1]); x.stroke(); };
    const redraw = () => { x.clearRect(0, 0, 900, 360); for (const s of strokes) { x.strokeStyle = ink; x.lineWidth = 7; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(...s[0]); if (s.length === 1) x.lineTo(s[0][0] + 0.1, s[0][1]); for (let i = 1; i < s.length; i++) { const a = s[i - 1], b = s[i]; x.quadraticCurveTo(...a, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } x.stroke(); } };
    c.addEventListener('pointerdown', e => { e.preventDefault(); c.setPointerCapture(e.pointerId); cur = [at(e)]; strokes.push(cur); msg.textContent = ''; redraw(); });
    c.addEventListener('pointermove', e => { if (!cur) return; for (const q of e.getCoalescedEvents?.() || [e]) cur.push(at(q)); redraw(); });
    for (const k of ['pointerup', 'pointercancel']) c.addEventListener(k, () => { cur = null; });
    const inp = chooser('image/*,.heic,.heif', false, async ([f]) => { try { const g = clean(await picture(f), 'grey', 60, 1200), gx = g.getContext('2d'), D = gx.getImageData(0, 0, g.width, g.height), n = [1, 3, 5].map(i => parseInt(ink.slice(i, i + 2), 16)); for (let i = 0; i < D.data.length; i += 4) { const v = 255 - D.data[i]; D.data[i] = n[0]; D.data[i + 1] = n[1]; D.data[i + 2] = n[2]; D.data[i + 3] = v < 60 ? 0 : Math.min(255, v * 1.3); } gx.putImageData(D, 0, 0); await use(g); } catch (e) { msg.textContent = say(e); } });
    maker.replaceChildren(el('p', { class: 'lab', text: 'Your signature' }), c, el('div', { class: 'row' },
      el('span', { class: 'inks' }, [['#12239e', 'Blue ink'], ['#111111', 'Black ink']].map(([k, l]) => el('button', { type: 'button', class: 'ink', style: `--c:${k}`, 'aria-label': l, title: l, 'aria-pressed': String(ink === k), onclick: e => { ink = k; $$('.ink', maker).forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); redraw(); } }))),
      btn('Undo', { class: 'quiet', onclick: () => { strokes.pop(); redraw(); } }), btn('Clear', { class: 'quiet', onclick: () => { strokes = []; redraw(); } })),
      msg, btn('Place it on the page', { class: 'quiet strong', onclick: () => use(c) }), btn('Use a photo of it', { class: 'link', onclick: () => inp.click() }), inp);
  }
  pad(); await paint();
  return { node: el('div', {}, nav, face), panel: maker, out: () => ({ marks }) };
}

/* ================= a tool ================= */
function tool(root) {
  const box = $('#work', root), slug = box.dataset.tool, def = T[slug], given = JSON.parse(box.dataset.set || '{}');
  if (!def) return;
  const S = { def, files: [], paid: 0, reset, add, changed() {} };
  let view, busy = false;
  const label = `Choose ${/pdf/.test(def.accept) && !/image/.test(def.accept) ? (def.many ? 'PDFs' : 'a PDF') : /pdf/.test(def.accept) ? 'files' : def.many ? 'photos' : 'a photo'}`;
  const alert = el('p', { class: 'warn main', role: 'alert' });
  function reset() { stop(['doc', 'eye']); S.files = []; S.paid = 0; view = null; alert.textContent = ''; box.className = 'sheet'; box.replaceChildren(emptySheet(label, def.accept, !!def.many, add), alert); }
  function accept(list) {
    const pdfOk = /pdf/.test(def.accept), imgOk = /image/.test(def.accept), ok = list.filter(f => (pdfOk && isPdf(f)) || (imgOk && isImg(f) && !isPdf(f))), L = cfg.limits;
    let note = ok.length < list.length ? `Skipped ${plural(list.length - ok.length, 'file')}. This tool takes ${pdfOk && imgOk ? 'PDFs and pictures' : pdfOk ? 'PDFs' : 'pictures'}.` : '';
    let all = def.many ? [...S.files, ...ok] : ok.slice(0, 1);
    if (!def.many && ok.length > 1) note = 'This tool takes one PDF at a time, so only the first was opened.';
    if (def.max && all.length > def.max) { all = all.slice(0, def.max); note = `This tool takes ${def.max} photos.`; }
    if (all.length > L.files) { note = `One go takes up to ${L.files} files. The first ${L.files} were added.`; all = all.slice(0, L.files); }
    const mb = all.reduce((a, f) => a + f.size, 0) / 1e6;
    if (mb > L.mb) return { note: `That is ${Math.round(mb)} MB. One go takes up to ${L.mb} MB, so your device does not run out of memory. Try fewer files.`, all: null };
    return { all, note };
  }
  const tell = t => { alert.textContent = t || ''; };
  async function add(list) {
    if (busy) return; const r = accept(list);
    if (!r.all) return tell(r.note);
    if (!r.all.length) { if (!S.files.length) reset(); return tell(r.note); }
    const had = S.files.length; S.files = r.all;
    if (had && view?.onFiles && def.view === 'crop' && def.many) { try { await view.onFiles(); } catch (e) { S.files = S.files.slice(0, had); return tell(say(e)); } S.set.sync(); return tell(r.note); }
    if (await open()) tell(r.note);
  }
  async function open() {
    stop(['doc', 'eye']); alert.textContent = '';
    box.className = 'sheet on'; box.replaceChildren(el('p', { class: 'wait', role: 'status', text: 'Opening your file' })); await tick();
    const old = S.set?.o; S.set = settings(slug, def, old || given, () => view?.onSet?.(), () => S.files.length);
    S.changed = () => { S.set.sync(true); view?.onFiles?.(); min(); };
    const goB = el('button', { type: 'submit', class: 'big', text: def.go }), hint = el('p', { class: 'dim' }), min = () => { const lack = (def.min || 1) - S.files.length; goB.disabled = lack > 0; hint.textContent = lack > 0 ? `Add ${plural(lack, 'more file')} to merge.` : ''; };
    try { view = def.view === 'pages' ? await pagesView(S) : def.view === 'crop' ? await cropView(S) : def.view === 'sign' ? await signView(S) : filesView(S); if (def.prefill) S.set.fill(await def.prefill(S.files[0])); }
    catch (e) {
      const f = S.files[0]; reset(); tell(say(e)); if (isLocked(e) && slug !== 'unlock-pdf') alert.append(' ', btn('Unlock it now', { class: 'link', onclick: () => carry([f], 'unlock-pdf') })); return false;
    }
    if (def.accept.includes('pdf') || /pdf|sheet|card|scan/.test(slug)) { libPdf().catch(() => {}); libZip().catch(() => {}); } // ready before it is needed, even offline
    S.set.form.append(goB, hint); S.set.form.addEventListener('go', run); min();
    box.replaceChildren(el('div', { class: 'stage' }, view.node), el('div', { class: 'panel' }, view.panel, S.set.form, alert, btn('Start over', { class: 'link', onclick: reset })));
    return true;
  }
  async function run() {
    if (busy) return; let extra;
    try { extra = view.out?.() || {}; } catch (e) { return tell(say(e)); }
    busy = true; tell('');
    const fill = el('i'), bar = el('div', { class: 'meter', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': 'Progress' }, fill), text = el('p', { role: 'status', text: 'Working' }), kids = [...box.childNodes];
    kids.forEach(k => { if (k.nodeType === 1) k.hidden = true; }); const w = el('div', { class: 'working' }, text, bar, el('p', { class: 'dim', text: 'Working on your device. Keep this page open.' })); box.append(w); box.scrollIntoView({ block: 'nearest' });
    const back = () => { w.remove(); kids.forEach(k => { if (k.nodeType === 1) k.hidden = false; }); };
    const ctx = { progress(p, t) { if (t) text.textContent = t; bar.classList.toggle('any', p == null); if (p != null) { fill.style.width = Math.round(p * 100) + '%'; bar.setAttribute('aria-valuenow', Math.round(p * 100)); } } };
    await new Promise(r => setTimeout(r, 30));
    try { const outs = await def.run(S.files, { ...S.set.o }, ctx, extra); busy = false; done(outs, back, w); }
    catch (e) { busy = false; back(); tell(say(e)); alert.scrollIntoView({ block: 'nearest' }); }
  }
  function done(outs, back, w) {
    const err = el('p', { class: 'warn', role: 'alert' }), guard = f => async () => { try { err.textContent = ''; await f(); } catch (e) { if (e?.name !== 'AbortError' && !/declin|cancel/i.test(e?.message || e?.code || '')) err.textContent = say(e); } };
    const one = outs.length === 1, o = outs[0], b4 = outs.reduce((a, x) => a + (x.before || 0), 0), now = outs.reduce((a, x) => a + x.blob.size, 0), show = /compress/.test(slug) && b4 > now;
    const nm = one && el('input', { type: 'text', id: 'outname', value: o.name, 'aria-label': 'File name', autocomplete: 'off', spellcheck: 'false' });
    const nameOf = x => { if (!nm) return x.name; const ext = x.name.match(/\.[^.]+$/)[0], v = nm.value.trim().replace(/[\\/:*?"<>|]/g, ' '); return v ? (v.toLowerCase().endsWith(ext) ? v : v + ext) : x.name; };
    const text = one && o.text != null && el('textarea', { id: 'outtext', rows: '12', 'aria-label': 'Text that was found', spellcheck: 'false' }); if (text) text.value = o.text;
    const blobs = () => text ? [{ ...o, blob: new Blob([text.value], { type: 'text/plain' }) }] : outs;
    const files = outs.map(asFile), canShare = !inPreview && (() => { try { return navigator.canShare?.({ files }); } catch { return false; } })();
    const isP = files.every(isPdf), isI = files.every(isImg), next = (isP ? FOR.pdf : isI ? FOR.img : []).filter(s => s !== slug && (one || T[s].many)).slice(0, 5);
    // An ad-free file is counted when the result is saved. Joining or cutting counts as one, and so does trying other settings on the same files.
    const tally = el('p', { class: 'dim', role: 'status' }), due = () => Math.max(0, Math.min(S.files.length, outs.length) - S.paid);
    const count = () => { const n = Math.min(due(), left()); if (!n) return; spend(n); S.paid += n; tally.textContent = left() ? `${plural(left(), 'ad-free file')} left.` : 'That was your last ad-free file.'; };
    if (left()) tally.textContent = due() ? `Saving uses ${Math.min(due(), left())} of your ${plural(left(), 'ad-free file')}.` : `Already counted. You still have ${plural(left(), 'ad-free file')}.`;
    const pic = one && !text && (isI || isP) && el('span', { class: 'th' });
    if (pic) thumb(files[0]).then(t => pic.append(t.c), () => pic.remove());
    w.className = 'done'; w.replaceChildren(
      el('div', { class: 'head' }, pic, el('div', {}, el('h2', { tabindex: '-1', text: show ? `${fmt(b4)} is now ${fmt(now)}` : one ? 'Your file is ready' : `${outs.length} files are ready` }),
        show && el('div', { class: 'cmp', 'aria-hidden': 'true' }, el('i', { style: 'width:100%' }), el('i', { style: `width:${Math.max(1, now / b4 * 100)}%` })),
        one && el('p', { class: 'dim', text: show ? `${Math.round((1 - now / b4) * 100)}% smaller` : fmt(now) }), one && o.note && el('p', { class: 'note', text: o.note }))),
      text || '', nm || '',
      el('div', { class: 'row main' }, btn(one ? 'Download' : 'Download all as zip', { class: 'big', id: 'download', onclick: guard(async () => { await (one ? save(nameOf(o), blobs()[0].blob) : save(`${stem(S.files[0].name)} kadalas.zip`, await zip(outs))); count(); }) }),
        text && btn('Copy text', { class: 'quiet', onclick: guard(async () => { count(); try { await navigator.clipboard.writeText(text.value); } catch { text.select(); document.execCommand('copy'); } err.textContent = ''; ok.textContent = 'Copied.'; }) }),
        canShare && btn('Share', { class: 'quiet', onclick: guard(async () => { await navigator.share({ files: one ? [new File([blobs()[0].blob], nameOf(o), { type: o.blob.type })] : files }); count(); }) })), tally, err,
      !one ? el('ul', { class: 'outs' }, outs.map(x => el('li', {}, el('span', { class: 'nm' }, el('b', { text: x.name }), el('span', { class: 'dim', text: x.before && show ? `${fmt(x.before)} to ${fmt(x.blob.size)}` : fmt(x.blob.size) }), x.note && el('span', { class: 'note', text: x.note })), btn('Save', { class: 'quiet', onclick: guard(async () => { await save(x.name, x.blob); count(); }) })))) : '',
      next.length ? el('div', { class: 'next' }, el('p', { text: 'Do more with it' }), el('div', { class: 'acts' }, next.map(s => btn(names[s] || s, { onclick: () => carry(files, s, S.paid) })))) : '',
      el('div', { class: 'row' }, btn('Change settings', { class: 'link', onclick: () => { back(); adBox(false); } }), btn('Start with a new file', { class: 'link', onclick: () => { reset(); adBox(false); } })));
    const ok = el('p', { class: 'dim', role: 'status' }); err.after(ok);
    $('h2', w).focus({ preventScroll: true }); box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); adBox(true);
  }
  const adBox = on => { const a = $('#ad-result', root); if (!a) return; a.hidden = !on; if (on) fillAds(a.parentNode, '#ad-result'); };
  S.set = null; reset(); live.drop = dropOn(box, add);
  pickCarried().then(async c => { if (c) { await add(c.files); if (S.files.length) S.paid = c.paid || 0; } });
}

/* ================= ads: AdSense when it is set up, our own products until then ================= */
let house = Math.floor(Math.random() * 97), quiet = false;
const label = t => el('small', {}, t, el('a', { href: href('ad-free'), target: window.KADALAS_ONE_PAGE ? null : '_blank', text: `No ads for ₹${cfg.adFree.price} a file` }));
addEventListener('storage', e => { if (e.key === 'kadalas.passes' && left()) { quiet = true; $$('.ad').forEach(a => a.remove()); } }); // bought in another tab
function fillAds(root, only = '.ad') {
  for (const a of $$(only, root)) {
    if (quiet || left()) { a.remove(); continue; }
    if (a.hidden || a.dataset.full) continue; a.dataset.full = '1';
    const id = cfg.ads?.slots?.[a.dataset.ad];
    if (cfg.ads?.client && id && !inPreview) {
      if (!$('#adsense')) document.head.append(el('script', { id: 'adsense', async: true, crossorigin: 'anonymous', src: `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${cfg.ads.client}` }));
      a.append(label('Advertisement'), el('ins', { class: 'adsbygoogle', style: 'display:block', 'data-ad-client': cfg.ads.client, 'data-ad-slot': id, 'data-ad-format': 'auto', 'data-full-width-responsive': 'true' }));
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } else if (cfg.house?.length) {
      const h = cfg.house[house++ % cfg.house.length];
      a.append(label('From Njure Group'), el('a', { href: h.url, target: '_blank', rel: 'noopener' }, el('span', {}, el('b', { text: h.name }), h.text), el('em', { text: h.action })));
    }
  }
}

/* ================= ad-free files ================= */
const adsOff = () => { quiet = true; $$('.ad').forEach(a => a.remove()); };
function adFreePage(root) {
  const state = $('#af-state', root), pay = $('#af-pay', root), n = $('#af-count', root), msg = $('#af-msg', root), form = $('#restore', root), A = cfg.adFree, OFF = 'Ad-free files are not on sale yet. Every tool is free to use meanwhile.', one = inPreview || window.KADALAS_ONE_PAGE;
  let on = false, gone = false; live.af = () => { gone = true; };
  const want = () => Math.floor(+n.value) || 0, paint = () => {
    const w = want(), ok = w >= 1 && w <= A.max; pay.textContent = ok ? `Pay ₹${(w * A.price).toLocaleString('en-IN')}` : `Choose 1 to ${A.max} files`; pay.disabled = !ok || !on;
    $$('input[name=pack]', root).forEach(r => { r.checked = +r.value === w; }); state.hidden = !left(); state.textContent = `You have ${plural(left(), 'ad-free file')}.`;
  };
  n.addEventListener('input', paint); $$('input[name=pack]', root).forEach(r => r.addEventListener('change', () => { n.value = r.value; paint(); })); paint();
  // Back from Razorpay: its message usually arrives within seconds.
  const wait = async () => {
    if (!waiting().length) return; msg.textContent = 'Checking for your payment';
    for (let i = 0; i < 30 && !gone; i++) {
      let got = 0; try { got = await collect(); } catch { /* try again */ }
      if (got) { adsOff(); paint(); msg.textContent = `Thank you. ${plural(got, 'file')} added.`; state.scrollIntoView({ block: 'center' }); return; }
      await new Promise(r => setTimeout(r, i < 10 ? 2000 : 5000));
    }
    if (!gone) msg.textContent = 'No payment has arrived yet. If you did pay, your files will be added when you next open Kadalas here, or you can use your payment ID below.';
  };
  (one ? Promise.resolve({ on: false }) : api('ad-free')).then(j => { on = !!j.on; if (!on) msg.textContent = OFF; paint(); if (on) wait(); }, () => { msg.textContent = OFF; });
  pay.addEventListener('click', () => {
    const code = newCode(); remember(code); pay.disabled = true; msg.textContent = 'Opening Razorpay';
    location.href = `${A.page}?files=${want()}&kadalas_code=${code}`;
  });
  addEventListener('pageshow', e => { if (e.persisted && !gone) { paint(); wait(); } }); // came back with the Back button
  form.addEventListener('submit', async e => {
    e.preventDefault(); const out = $('#restore-msg', root); out.textContent = 'Checking';
    try { if (!on) throw new Say(OFF); await settle(); const p = await api('restore', { id: $('#pay-id', form).value.trim(), who: $('#pay-who', form).value.trim() }); keepPass(p); if (p.left) adsOff(); paint(); out.textContent = p.left ? `${plural(p.left, 'ad-free file')} from that payment ${p.left === 1 ? 'is' : 'are'} ready here.` : 'All the files from that payment have been used.'; }
    catch (x) { out.textContent = say(x); }
  });
}

/* ================= start ================= */
function stop(keys = Object.keys(live)) { for (const k of keys) { live[k]?.(); delete live[k]; } }
export function mount(root) {
  stop(); quiet = takeCalm() || left() > 0; if ($('#start', root)) home(root); if ($('#work', root)) tool(root); if ($('#af', root)) adFreePage(root); fillAds(root);
}
if (!inPreview && !window.KADALAS_ONE_PAGE && !$('#af') && waiting().length) collect().then(n => n && adsOff(), () => {}); // paid, but left before the files arrived
if (mem.get('spend', []).length) settle(); addEventListener('online', () => mem.get('spend', []).length && settle());
const nav = $('#menu'); nav?.addEventListener('click', () => { const o = nav.getAttribute('aria-expanded') !== 'true'; nav.setAttribute('aria-expanded', o); $('#nav').classList.toggle('open', o); });
if (window.KADALAS_ONE_PAGE) {
  const main = $('main');
  const route = first => { const id = location.hash.slice(1) || 'home', t = document.getElementById('p-' + id) || document.getElementById('p-home'); if (id === 'tools') return; main.replaceChildren(t.content.cloneNode(true)); $('#nav').classList.remove('open'); nav?.setAttribute('aria-expanded', 'false'); if (!first) scrollTo(0, 0); mount(main); };
  addEventListener('hashchange', () => { if (location.hash === '#tools') { if (!$('#tools')) { main.replaceChildren(document.getElementById('p-home').content.cloneNode(true)); mount(main); } $('#tools').scrollIntoView(); return; } route(); });
  if (location.hash && !['#home', '#tools'].includes(location.hash)) route(true); else mount(main);
} else mount(document);
