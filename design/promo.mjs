// Prints design/promo.html (after python3 design/faces.py) to public/assets/promo.pdf, the last page of free PDFs. Needs Chrome. Run: node design/promo.mjs
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { flower, petal } from '../src/art.mjs';
const d = import.meta.dirname, tmp = path.join(d, '_promo.html'), out = path.join(d, '../public/assets/promo.pdf');
const art = `<svg viewBox="0 0 210 98" style="left:0;top:0;width:210mm;height:98mm">${flower(176, 24, 0.44, 12, 3)}${flower(196, 58, 0.36, 70, 9)}${flower(150, 8, 0.28, 40, 24)}${flower(207, 12, 0.3, 100, 2)}${flower(166, 66, 0.24, 30, 7)}${petal(140, 84, 0.16, 62, 4)}${petal(190, 90, 0.14, -60, 8)}</svg>`;
fs.writeFileSync(tmp, fs.readFileSync(path.join(d, 'promo.html'), 'utf8').replace('__ART__', art));
execFileSync(process.env.CHROME || 'google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-pdf-header-footer', '--virtual-time-budget=4000', `--print-to-pdf=${out}`, 'file://' + tmp], { stdio: 'ignore' }); fs.rmSync(tmp);
console.log(fs.statSync(out).size, 'bytes');
