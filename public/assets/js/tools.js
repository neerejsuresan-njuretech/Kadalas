// What each tool accepts, which view it opens, its settings, and the work it does.
import * as P from './ops-pdf.js';
import * as I from './ops-img.js';
import { picture, draw, viewPdf, renderPage, canvas, closePdf } from './core.js';

const PDF = '.pdf,application/pdf', IMG = 'image/*,.heic,.heif';
const seg = (id, label, opts, def, more) => ({ t: 'seg', id, label, opts, def, ...more });
const sel = (id, label, opts, def, more) => ({ t: 'select', id, label, opts, def, ...more });
const num = (id, label, def, more) => ({ t: 'num', id, label, def, ...more });
const txt = (id, label, def, more) => ({ t: 'text', id, label, def, ...more });
const rng = (id, label, def, min, max, more) => ({ t: 'range', id, label, def, min, max, ...more });
const chk = (id, label, def, more) => ({ t: 'check', id, label, def, ...more });
const col = (id, label, def) => ({ t: 'color', id, label, def });

const firstPage = run => async (files, o) => {
  if (!files.length) return null;
  const [r] = await run([files[0]], o, { progress() {} }, true);
  const d = await viewPdf(new File([r.blob], 'preview.pdf')); const c = await renderPage(d, 1, { width: 620 }); closePdf(d); return c;
};
const small = async (f, side = 900) => { const im = await picture(f), k = Math.min(1, side / Math.max(im.width, im.height)); return draw(im, im.width * k, im.height * k); };
const sizeLimit = (kb, chips) => num('kb', 'Get it under', kb, { unit: 'KB', min: 1, chips, when: o => o.mode === 'target' });
const pageTool = (mode, verb, suffix) => ({ accept: PDF, view: 'pages', mode, go: verb, run: (f, o, ctx, x) => P.rebuild(f, x.pages, suffix) });

export const T = {
  'merge-pdf': { accept: PDF + ',' + IMG, many: true, order: true, min: 2, go: 'Merge', run: P.merge, opts: [] },
  'split-pdf': {
    accept: PDF, go: 'Split', run: P.split, opts: [
      seg('mode', 'Cut into', [['ranges', 'Page ranges'], ['every', 'Every few pages'], ['each', 'One file per page']], 'ranges'),
      txt('ranges', 'Pages in each file', '', { place: '1-3, 4-10, 12', hint: 'A comma starts a new file.', when: o => o.mode === 'ranges' }),
      num('every', 'Pages in each file', 2, { min: 1, when: o => o.mode === 'every' }),
    ],
  },
  'organize-pdf': pageTool('organize', 'Save PDF', 'organised'),
  'rotate-pdf': pageTool('rotate', 'Save PDF', 'rotated'),
  'delete-pdf-pages': pageTool('delete', 'Delete marked pages', 'shorter'),
  'extract-pdf-pages': pageTool('extract', 'Save picked pages', 'pages'),
  'crop-pdf': {
    accept: PDF, view: 'crop', go: 'Crop', source: async f => { const d = await viewPdf(f); const c = await renderPage(d, 1, { width: 1000 }); closePdf(d); return c; },
    opts: [seg('pages', 'Crop', [['all', 'Every page'], ['first', 'First page only']], 'all')], run: (f, o, ctx, x) => P.crop(f, x.boxes[0], o),
  },
  'compress-pdf': {
    accept: PDF, many: true, go: 'Compress', run: P.compress, opts: [
      seg('mode', 'Make it', [['level', 'Smaller'], ['target', 'Under a size']], 'level'),
      seg('level', 'How much', [['light', 'A little'], ['medium', 'Balanced'], ['strong', 'A lot']], 'medium', { when: o => o.mode === 'level', hint: 'Balanced keeps scans clear on screen and in normal prints.' }),
      sizeLimit(200, [100, 200, 500, 1000]),
    ],
  },
  'jpg-to-pdf': {
    accept: IMG, many: true, order: true, go: 'Make PDF', run: P.fromPictures, opts: [
      sel('size', 'Page size', [['a4', 'A4'], ['a5', 'A5'], ['letter', 'Letter'], ['legal', 'Legal'], ['fit', 'Same as the photo']], 'a4'),
      seg('turn', 'Direction', [['auto', 'Match photo'], ['portrait', 'Upright'], ['landscape', 'Sideways']], 'auto', { when: o => o.size !== 'fit' }),
      seg('margin', 'Margin', [['0', 'None'], ['20', 'Small'], ['48', 'Wide']], '0'),
      seg('join', 'Save as', [['one', 'One PDF'], ['each', 'One per photo']], 'one', { when: (o, n) => n > 1 }),
    ],
  },
  'pdf-to-jpg': {
    accept: PDF, go: 'Convert', run: P.toPictures, opts: [
      seg('type', 'Format', [['image/jpeg', 'JPG'], ['image/png', 'PNG']], 'image/jpeg'),
      seg('dpi', 'Sharpness', [['96', 'Screen'], ['150', 'Clear'], ['300', 'Print']], '150'),
      txt('pages', 'Pages', '', { place: 'All pages, or 1-3, 5' }),
    ],
  },
  'edit-pdf': { accept: PDF, view: 'edit', go: 'Save edited PDF', run: (...a) => import('./ops-edit.js').then(m => m.edit(...a)), opts: [] },
  'pdf-to-word': { accept: PDF, go: 'Convert', run: P.toWord, opts: [] },
  'pdf-to-text': { accept: PDF, go: 'Get text', run: P.toText, opts: [] },
  'sign-pdf': { accept: PDF, view: 'sign', go: 'Save signed PDF', run: (f, o, ctx, x) => P.sign(f, x.marks), opts: [] },
  'watermark-pdf': {
    accept: PDF, many: true, go: 'Add watermark', run: P.watermark, preview: firstPage(P.watermark), opts: [
      txt('text', 'Text', 'DRAFT', { place: 'DRAFT' }),
      sel('place', 'Position', [['middle', 'Middle'], ['tile', 'Repeated'], ['top', 'Top'], ['bottom', 'Bottom']], 'middle'),
      rng('size', 'Size', 70, 10, 100, { unit: '%' }), rng('opacity', 'Strength', 22, 5, 100, { unit: '%' }), rng('angle', 'Angle', 45, -90, 90, { unit: '°' }), col('color', 'Colour', '#c2185b'),
    ],
  },
  'page-numbers': {
    accept: PDF, many: true, go: 'Add numbers', run: P.number, preview: firstPage(P.number), opts: [
      sel('place', 'Position', [['bottom-center', 'Bottom middle'], ['bottom-right', 'Bottom right'], ['bottom-left', 'Bottom left'], ['top-center', 'Top middle'], ['top-right', 'Top right'], ['top-left', 'Top left']], 'bottom-center'),
      sel('style', 'Style', [['plain', '1'], ['dash', '- 1 -'], ['of', '1 / 10'], ['page', 'Page 1 of 10']], 'plain'),
      num('start', 'Start from', 1, { min: 0 }), num('size', 'Letter size', 11, { min: 6, max: 40 }), chk('skip', 'Skip the first page', false),
    ],
  },
  'protect-pdf': {
    accept: PDF, go: 'Lock PDF', run: P.protect, opts: [
      { t: 'pass', id: 'pass', label: 'Password', fresh: true }, { t: 'pass', id: 'again', label: 'Type it again', fresh: true },
      chk('print', 'Allow printing', true), chk('copy', 'Allow copying text', false),
    ],
  },
  'unlock-pdf': { accept: PDF, lockedOk: true, go: 'Unlock PDF', run: P.unlock, opts: [{ t: 'pass', id: 'pass', label: 'Password for this PDF' }] },
  'pdf-details': {
    accept: PDF, go: 'Save PDF', run: P.writeDetails, forget: true, prefill: P.readDetails, opts: [
      txt('title', 'Title', ''), txt('author', 'Author', ''), txt('subject', 'Subject', ''), txt('words', 'Keywords', ''),
      { t: 'show', id: 'maker', label: 'Made with', hint: 'This is removed when you save.' }, { t: 'clear', id: 'wipe', label: 'Clear all boxes' },
    ],
  },

  'compress-image': {
    accept: IMG, many: true, go: 'Compress', run: I.compress, opts: [
      seg('mode', 'Make it', [['target', 'Under a size'], ['quality', 'By quality']], 'target'),
      sizeLimit(50, [20, 50, 100, 200]),
      rng('quality', 'Quality', 75, 10, 95, { unit: '%', when: o => o.mode === 'quality' }),
      sel('max', 'Longest side', [['', 'Keep as it is'], ['3000', '3000 px'], ['1920', '1920 px'], ['1280', '1280 px'], ['800', '800 px']], '', { when: o => o.mode === 'quality' }),
      seg('type', 'Save as', [['image/jpeg', 'JPG'], ['image/webp', 'WebP']], 'image/jpeg'),
    ],
  },
  'resize-image': {
    accept: IMG, many: true, go: 'Resize', run: I.resize, opts: [
      seg('unit', 'Measure in', [['px', 'px'], ['cm', 'cm'], ['mm', 'mm'], ['in', 'inch'], ['%', '%']], 'px'),
      num('w', 'Width', 800, { min: 0, step: 'any', pair: true }), num('h', 'Height', '', { min: 0, step: 'any', pair: true }),
      num('dpi', 'Dots per inch', 300, { min: 30, max: 1200, when: o => ['cm', 'mm', 'in'].includes(o.unit) }),
      seg('shape', 'If the shape is different', [['keep', 'Fit inside'], ['crop', 'Crop'], ['stretch', 'Stretch']], 'keep', { when: o => o.w && o.h }),
    ],
  },
  'crop-image': {
    accept: IMG, many: true, view: 'crop', go: 'Crop', source: picture, run: (f, o, ctx, x) => I.crop(f, x.boxes, o, ctx),
    aspect: o => ({ free: 0, 1: 1, 43: 4 / 3, 34: 3 / 4, 169: 16 / 9, 916: 9 / 16, pass: 35 / 45 })[o.shape],
    opts: [sel('shape', 'Shape', [['free', 'Free'], ['1', 'Square'], ['43', '4:3'], ['34', '3:4'], ['169', '16:9'], ['916', '9:16 story'], ['pass', '35 × 45 mm']], 'free')],
  },
  'convert-image': {
    accept: IMG, many: true, go: 'Convert', run: I.convert, opts: [
      seg('type', 'Convert to', [['image/jpeg', 'JPG'], ['image/png', 'PNG'], ['image/webp', 'WebP']], 'image/jpeg'),
      rng('quality', 'Quality', 92, 40, 100, { unit: '%', when: o => o.type !== 'image/png' }),
    ],
  },
  'heic-to-jpg': { accept: '.heic,.heif,image/heic,image/heif,' + IMG, many: true, go: 'Convert to JPG', run: (f, o, ctx) => I.convert(f, { ...o, type: 'image/jpeg' }, ctx), opts: [rng('quality', 'Quality', 90, 40, 100, { unit: '%' })] },
  'rotate-image': {
    accept: IMG, many: true, go: 'Save', run: I.rotate, preview: async ([f], o) => { if (!f) return null; const c = await small(f, 620); return draw(c, c.width, c.height, { turn: +o.turn, flip: o.flip }); },
    opts: [seg('turn', 'Turn', [['0', 'None'], ['270', 'Left'], ['90', 'Right'], ['180', 'Upside down']], '90'), seg('flip', 'Mirror', [['', 'None'], ['h', 'Side to side'], ['v', 'Top to bottom']], '')],
  },
  'watermark-image': {
    accept: IMG, many: true, go: 'Add watermark', run: I.watermark, preview: async ([f], o) => { if (!f || !o.text?.trim()) return f ? small(f) : null; return I.watermarkOn(await small(f), o); },
    opts: [
      txt('text', 'Text', '', { place: 'Your name or shop' }),
      sel('place', 'Position', [['bottom-right', 'Bottom right'], ['bottom-left', 'Bottom left'], ['bottom-center', 'Bottom middle'], ['middle-center', 'Middle'], ['top-left', 'Top left'], ['top-right', 'Top right'], ['tile', 'Repeated']], 'bottom-right'),
      rng('size', 'Size', 30, 8, 100, { unit: '%' }), rng('opacity', 'Strength', 80, 10, 100, { unit: '%' }), col('color', 'Colour', '#ffffff'),
    ],
  },

  'form-photo': {
    accept: IMG, view: 'crop', go: 'Make photo', source: picture, dims: o => I.PHOTO[o.preset] || { w: +o.w || 200, h: +o.h || 230 },
    aspect: o => { const p = T['form-photo'].dims(o); return p.w / p.h; },
    side: (im, box, o) => { const p = T['form-photo'].dims(o); return I.formCanvas(im, box, p, o); },
    run: (f, o, ctx, x) => I.formPhoto(f, x.boxes, o), opts: [
      sel('preset', 'For', [...Object.entries(I.PHOTO).map(([k, p]) => [k, `${p.n}, ${p.w} × ${p.h}`]), ['custom', 'Custom size']], 'psc-photo'),
      num('w', 'Width', 200, { unit: 'px', pair: true, when: o => o.preset === 'custom' }), num('h', 'Height', 230, { unit: 'px', pair: true, when: o => o.preset === 'custom' }),
      num('max', 'Largest size', 50, { unit: 'KB', pair: true, when: o => o.preset === 'custom' }), num('min', 'Smallest size', 0, { unit: 'KB', pair: true, when: o => o.preset === 'custom' }),
      txt('name', 'Name to print below', '', { place: 'Leave empty if not asked', when: o => !/sign/.test(o.preset) }), txt('date', 'Date to print below', '', { place: 'DD-MM-YYYY', when: o => !/sign/.test(o.preset) }),
    ],
  },
  'passport-photo-sheet': {
    accept: IMG, view: 'crop', go: 'Make sheet', source: picture, aspect: o => { const [w, h] = I.SIZES[o.size]; return w / h; },
    side: (im, box, o) => I.sheetCanvas(im, box, o, 60).c, run: (f, o, ctx, x) => I.passportSheet(f, x.boxes, o), opts: [
      seg('size', 'Photo size', [['india', '35 × 45 mm'], ['us', '2 × 2 inch']], 'india'), seg('paper', 'Paper', [['4x6', '4 × 6 inch'], ['a4', 'A4']], '4x6'),
      num('copies', 'Copies', '', { min: 1, place: 'Fill the sheet' }), chk('lines', 'Cut lines', true),
    ],
  },
  'id-card-a4': {
    accept: IMG, many: true, max: 2, view: 'crop', go: 'Make PDF', source: picture, aspect: () => 85.6 / 54, names: ['Front', 'Back'],
    run: async (f, o, ctx, x) => P.idSheet(await Promise.all(f.map(async (a, i) => { const im = await picture(a), b = x.boxes[i], W = Math.min(1600, b.w * im.width); return draw(im, W, W * 54 / 85.6, { crop: { x: b.x * im.width, y: b.y * im.height, w: b.w * im.width, h: b.h * im.height }, bg: '#fff' }); })), { ...o, scale: +o.scale }),
    opts: [seg('scale', 'Size on paper', [['1', 'Real size'], ['1.5', 'Larger'], ['2', 'Double']], '1'), txt('purpose', 'Print across the copy', '', { place: 'For SIM card only' })],
  },
  'photo-to-scan': {
    accept: IMG, many: true, order: true, go: 'Make scan', run: I.scan, preview: async ([f], o) => f ? I.clean(await picture(f), o.look, o.strength, 1000) : null, opts: [
      seg('look', 'Look', [['bw', 'Black & white'], ['grey', 'Grey'], ['color', 'Colour']], 'bw'), rng('strength', 'Ink', 50, 0, 100, { unit: '%' }), seg('out', 'Save as', [['pdf', 'PDF'], ['jpg', 'JPG']], 'pdf'),
    ],
  },
  'image-to-text': { accept: IMG + ',' + PDF, many: true, go: 'Read text', run: I.read, opts: [{ t: 'many', id: 'langs', label: 'Languages in it', opts: [['mal', 'മലയാളം Malayalam'], ['eng', 'English'], ['hin', 'हिन्दी Hindi'], ['tam', 'தமிழ் Tamil']], def: ['eng'] }] },
};

// What to offer when a file is dropped on the home page
export const FOR = {
  pdf: ['compress-pdf', 'edit-pdf', 'merge-pdf', 'sign-pdf', 'pdf-to-jpg', 'pdf-to-word', 'split-pdf', 'organize-pdf', 'unlock-pdf', 'protect-pdf'],
  img: ['compress-image', 'jpg-to-pdf', 'form-photo', 'resize-image', 'crop-image', 'photo-to-scan', 'image-to-text', 'passport-photo-sheet', 'convert-image'],
  mix: ['merge-pdf', 'image-to-text'],
};
export { P, I, canvas };
