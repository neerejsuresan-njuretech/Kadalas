// Checks Edit PDF on a real page: the words change, the font and everything else stay. Run after a build: node test/edit.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs'; import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
globalThis.window = {}; const { Editor } = await import('../dist/assets/js/ops-edit.js'), src = new URL('../public/assets/promo.pdf', import.meta.url);
const open = () => Editor.open(new File([fs.readFileSync(src)], 'promo.pdf'));
const read = async data => { const d = await getDocument({ data, verbosity: 0, useSystemFonts: false, disableFontFace: true }).promise, p = await d.getPage(1), t = await p.getTextContent(); await p.getOperatorList(); return t.items.filter(i => i.str.trim()).map(i => ({ s: i.str, x: i.transform[4].toFixed(2), y: i.transform[5].toFixed(2), z: i.transform[0].toFixed(2), f: p.commonObjs.get(i.fontName).name })); };
const e = await open(), line = t => e.page(0).show.find(s => s.text.includes(t)), h = line('More from'), t = line('telecalling'), old = await read(new Uint8Array(fs.readFileSync(src)));
assert.deepEqual(e.try(0, h.id, 'More Zebra', false).missing, ['Z', 'b'].filter(c => !h.font.rev.has(c)), 'letters the font does not hold are named');
const out = new Uint8Array(await (await e.finish(new Map([[0, [{ id: h.id, text: 'More of Njure Group' }, { id: t.id, text: '' }]]]))).arrayBuffer()), now = await read(out.slice());
const was = old.find(i => i.s.includes('More from')), is = now.find(i => i.s.includes('More of')); assert.ok(is, 'new words are there'); assert.deepEqual({ ...is, s: '' }, { ...was, s: '' }, 'same place, size and font');
const key = l => l.filter(i => !/More (from|of)|telecalling/.test(i.s)).map(i => JSON.stringify(i)); assert.deepEqual(key(now), key(old), 'every other line is untouched'); assert.ok(!now.some(i => /telecalling/.test(i.s)), 'removed words are gone');
console.log('edit pdf: all checks passed');
