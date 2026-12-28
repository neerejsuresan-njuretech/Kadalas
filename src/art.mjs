// Drawings: tool icons, and the bougainvillea ("kadalas poovu", paper flower) made of folded paper.
const n = v => +v.toFixed(1);

/* ---------- icons, 48 × 48 ---------- */
const S = (x, y, w, h, c = 'a', f = 6) => `<path class="${c}" d="M${x} ${y}h${w - f}l${f} ${f}v${h - f}h-${w}z"/><path class="${c}f" d="M${x + w - f} ${y}v${f}h${f}z"/>`;
const P = (x, y, w, h, c = 'a') => `<path class="${c}" d="M${x} ${y}h${w}v${h}h-${w}z"/><circle class="l" cx="${n(x + w * 0.7)}" cy="${n(y + h * 0.3)}" r="${n(w * 0.1)}"/><path class="l" d="M${x} ${y + h}l${n(w * 0.36)} ${n(-h * 0.5)} ${n(w * 0.24)} ${n(h * 0.28)} ${n(w * 0.14)} ${n(-h * 0.14)} ${n(w * 0.26)} ${n(h * 0.36)}z"/>`;
const L = d => `<path class="s" d="${d}"/>`, G = d => `<path class="g" d="${d}"/>`, D = d => `<path class="b" d="${d}"/>`;
const lines = (x, y, w, k, g = 5) => L(Array.from({ length: k }, (_, i) => `M${x} ${y + i * g}h${i === k - 1 ? n(w * 0.6) : w}`).join(''));
const I = {
  'merge-pdf': S(5, 6, 22, 28) + S(21, 14, 22, 28, 'b') + `<path class="w" d="M32 23v12M26 29h12"/>`,
  'split-pdf': S(3, 9, 19, 30, 'a', 0) + S(27, 9, 19, 30, 'b') + G('M24.5 4v5M24.5 13v5M24.5 22v5M24.5 31v5M24.5 40v5'),
  'organize-pdf': S(5, 5, 16, 18, 'a', 4) + S(27, 5, 16, 18, 'b', 4) + S(5, 27, 16, 18, 'b', 4) + S(27, 27, 16, 18, 'a', 4),
  'rotate-pdf': S(13, 14, 22, 28) + G('M10 15a17 17 0 0 1 27-7M38 2v7h-7'),
  'delete-pdf-pages': S(6, 5, 24, 32) + lines(11, 15, 13, 3) + D('M34 23a11 11 0 1 1-.1 0z') + `<path class="w" d="M29 34h10"/>`,
  'extract-pdf-pages': S(5, 22, 38, 20, 'a', 0) + S(14, 4, 20, 27, 'b', 5) + `<path class="w" d="M24 25V13M19 17l5-5 5 5"/>`,
  'crop-pdf': S(12, 11, 24, 28) + G('M12 3v36h33M3 11h33v34'),
  'compress-pdf': S(11, 5, 26, 38) + G('M24 9v9M19 14l5 5 5-5M24 39v-9M19 34l5-5 5 5') + L('M16 24h16'),
  'jpg-to-pdf': P(4, 6, 24, 20) + S(22, 16, 21, 27, 'b') + `<path class="w" d="M27 29h11M27 34h11"/>`,
  'pdf-to-jpg': S(5, 5, 21, 27, 'b') + P(18, 22, 26, 21) + `<path class="w" d="M10 14h7M10 19h11"/>`,
  'pdf-to-word': S(9, 4, 30, 40) + `<path class="t" d="M15 19l4 15 5-12 5 12 4-15"/>`,
  'pdf-to-text': S(9, 4, 30, 40) + `<path class="t" d="M16 20v-3h16v3M24 17v17M20 34h8"/>`,
  'edit-pdf': S(7, 4, 30, 40) + `<path class="t" d="M13 24l5-13 5 13M14.700 20h6.600"/>` + L('M13 31h12M13 37h8') + D('M41 17l5 5-14 14-7 2 2-7z') + `<path class="w" d="M37 21l5 5"/>`,
  'sign-pdf': S(8, 4, 32, 40) + lines(14, 13, 17, 2) + G('M13 34c4-10 8-10 6-2s4 4 6-1 4 3 9 1') + L('M13 39h21'),
  'watermark-pdf': S(9, 4, 30, 40) + D('M9 35L39 17v9L9 44z') + `<path class="w" d="M15 36l18-11"/>`,
  'page-numbers': S(9, 4, 30, 40) + lines(15, 13, 17, 3) + D('M18 31h12v9H18z') + `<path class="w" d="M23 33.500h1.500v4.500"/>`,
  'protect-pdf': S(6, 4, 27, 36) + lines(12, 14, 13, 3) + `<path class="bs" d="M28 29v-5a6 6 0 0 1 12 0v5"/>` + D('M24 28h20v16H24z') + `<path class="w" d="M34 34v4"/>`,
  'unlock-pdf': S(6, 4, 27, 36) + lines(12, 14, 13, 3) + `<path class="gs" d="M28 29v-9a6 6 0 0 1 11-3"/><path class="l" d="M24 28h20v16H24z"/><path class="w" d="M34 34v4"/>`,
  'pdf-details': S(6, 4, 27, 36) + lines(12, 14, 13, 3) + D('M25 26h11l9 9-9 9H25z') + `<circle class="wd" cx="30" cy="35" r="2.200"/>`,
  'compress-image': P(9, 11, 30, 26) + G('M2 3l8 8M10 5v6H4M46 45l-8-8M38 43v-6h6'),
  'resize-image': P(5, 20, 24, 22) + `<path class="s" d="M5 14V6h8M20 6h8M36 6h7v7M43 20v8M43 35v7h-8"/>` + G('M30 19l8-8M32 11h6v6'),
  'crop-image': P(11, 11, 26, 26) + G('M11 3v34h34M3 11h34v34'),
  'convert-image': P(3, 4, 22, 19) + P(23, 25, 22, 19, 'b') + G('M31 8h10v9M37 13l4 4 4-4M17 40H7v-9M3 35l4-4 4 4'),
  'heic-to-jpg': D('M7 4h19v40H7z') + `<path class="wf" d="M10 9h13v28H10z"/>` + P(18, 15, 26, 21) + `<path class="w" d="M15 40.500h3"/>`,
  'rotate-image': P(10, 17, 28, 24) + G('M8 14a18 18 0 0 1 29-6M38 2v7h-7'),
  'watermark-image': P(4, 7, 40, 34) + D('M22 29h22v12H22z') + `<path class="w" d="M26 35h14"/>`,
  'form-photo': `<path class="a" d="M5 4h26v34H5z"/><circle class="b" cx="18" cy="16" r="6"/><path class="b" d="M7 34c0-14 22-14 22 0z"/>` + G('M36 4h7M39.500 4v34M36 38h7M5 41v5M31 41v5M5 43.500h26'),
  'passport-photo-sheet': `<path class="a" d="M3 6h42v36H3z"/>` + [[7, 10], [20, 10], [33, 10], [7, 26], [20, 26], [33, 26]].map(([x, y]) => `<path class="wf" d="M${x} ${y}h9v12h-9z"/><circle class="b" cx="${x + 4.5}" cy="${y + 4.5}" r="2.400"/><path class="b" d="M${x + 0.8} ${y + 12}c0-6 7.400-6 7.400 0z"/>`).join(''),
  'id-card-a4': S(7, 3, 34, 42) + D('M13 10h22v13H13z') + `<path class="l" d="M13 27h22v13H13z"/><circle class="wd" cx="18" cy="16" r="2.600"/><path class="w" d="M24 14.500h7M24 18.500h5M17 31.500h14M17 35.500h9"/>`,
  'photo-to-scan': `<path class="af" d="M9 4h30v40H9z"/><path class="wf" d="M9 25h30v19H9z"/><path class="s" d="M15 12h18M15 18h12"/><path class="t" d="M15 32h18M15 38h12"/>` + G('M3 25h42'),
  'image-to-text': `<path class="a" d="M4 6h40v30H4z"/>` + G('M4 13V6h7M37 6h7v7M44 29v7h-7M11 36H4v-7') + `<text class="tx" x="24" y="28" text-anchor="middle">അ</text>` + L('M11 42h26'),
};
export const icon = slug => `<svg class="ic" viewBox="0 0 48 48" aria-hidden="true">${(I[slug] || S(9, 4, 30, 40)).replace(/(\.\d)00/g, '$1')}</svg>`;
export const iconNames = Object.keys(I);

/* ---------- paper flowers ---------- */
const TONES = [['#ffffff', '#f6d3e1'], ['#ffd9e7', '#f7a9c8'], ['#ff9cc3', '#ee6ba0'], ['#ff7fb1', '#df4a88'], ['#ffe9f1', '#f9bdd4']];
const LEAF = [['#3f9561', '#23683f'], ['#5fae74', '#37804f'], ['#2e7a4c', '#1a5232']];
function rand(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const bract = ([a, b], r) => {
  const w = 27 + r() * 6, h = 64 + r() * 8;
  const print = r() < 0.55 ? `<path d="M5 ${n(-h * 0.62)}l${n(w * 0.36)} 3M5 ${n(-h * 0.5)}l${n(w * 0.5)} 3.500M5 ${n(-h * 0.38)}l${n(w * 0.42)} 3" stroke="${b}" stroke-width="2.200" fill="none"/>` : `<path d="M0 ${n(-h * 0.3)}L${n(w * 0.55)} ${n(-h * 0.52)}M0 ${n(-h * 0.5)}L${n(w * 0.42)} ${n(-h * 0.68)}" stroke="${b}" stroke-width="1.400" fill="none"/>`;
  return `<path d="M0 0L${n(w * 0.72)} ${n(-h * 0.2)} ${n(w)} ${n(-h * 0.5)} ${n(w * 0.55)} ${n(-h * 0.82)} 0 ${n(-h)}z" fill="${a}"/><path d="M0 0L${n(-w * 0.72)} ${n(-h * 0.2)} ${n(-w)} ${n(-h * 0.5)} ${n(-w * 0.55)} ${n(-h * 0.82)} 0 ${n(-h)}z" fill="${b}"/>${print}`;
};
const star = `<path d="M0-13l3 8 8-3-5 7 7 4-8 1 1 9-6-6-6 6 1-9-8-1 7-4-5-7 8 3z" fill="#fff6d2"/><circle r="3.600" fill="#e7b93c"/>`;
export const flower = (x, y, s, turn, seed) => { const r = rand(seed * 7919 + 13), t = TONES[Math.floor(r() * TONES.length)]; return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(turn)}) scale(${n(s * 100) / 100})">${[0, 120, 240].map(a => `<g transform="rotate(${n(a + r() * 16 - 8)})">${bract(t, r)}</g>`).join('')}${star}</g>`; };
export const petal = (x, y, s, turn, seed) => { const r = rand(seed * 104729 + 7); return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(turn)}) scale(${n(s * 100) / 100})">${bract(TONES[Math.floor(r() * TONES.length)], r)}</g>`; };
const leaf = (x, y, s, turn, k) => { const [a, b] = LEAF[k % 3]; return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(turn)}) scale(${n(s * 100) / 100})"><path d="M0 0L15-16 17-36 0-62z" fill="${a}"/><path d="M0 0L-15-16-17-36 0-62z" fill="${b}"/><path d="M0 0V-54" stroke="#fff" stroke-opacity=".3" stroke-width="1.500"/></g>`; };
const bez = (p, t) => { const u = 1 - t; return [0, 1].map(i => u ** 3 * p[0][i] + 3 * u * u * t * p[1][i] + 3 * u * t * t * p[2][i] + t ** 3 * p[3][i]); };
const path = p => `M${p[0]}C${p[1]} ${p[2]} ${p[3]}`;
export function branch() {
  const r = rand(4242), main = [[1040, -30], [860, 150], [520, 10], [150, 92]], twig = [[930, 45], [1010, 190], [900, 330], [985, 470]], twig2 = [[560, 62], [470, 130], [400, 120], [330, 205]];
  let back = '', front = '';
  [[main, 17, 1], [twig, 11, 0.95], [twig2, 6, 0.75]].forEach(([p, count, k], j) => {
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count, [x, y] = bez(p, t), taper = j ? 1 - t * 0.35 : 1 - t * 0.42;
      for (let q = 0; q < 2; q++) back += leaf(x + r() * 40 - 20, y + r() * 30 - 15, (0.75 + r() * 0.5) * k * taper, r() * 360, Math.floor(r() * 3));
      front += flower(x + r() * 50 - 25, y + r() * 56 - 18, (0.62 + r() * 0.42) * k * taper, r() * 360, i + j * 40 + 1);
    }
  });
  return `<svg class="branch" viewBox="0 0 1000 560" preserveAspectRatio="xMaxYMin slice" aria-hidden="true"><g fill="none" stroke="#5b2333" stroke-linecap="round"><path d="${path(main)}" stroke-width="9"/><path d="${path(twig)}" stroke-width="7"/><path d="${path(twig2)}" stroke-width="5"/></g>${back}${front}</svg>`;
}
export const corner = () => `<svg class="corner" viewBox="0 0 240 190" aria-hidden="true">${leaf(150, 110, 1, 70, 0)}${leaf(110, 90, 1, -50, 1)}${leaf(170, 80, 0.9, 20, 2)}${flower(150, 82, 0.95, 20, 3)}${flower(88, 118, 0.72, 65, 9)}${flower(196, 132, 0.62, 100, 24)}</svg>`;
export const fallen = () => `<svg class="fallen" viewBox="0 0 520 90" aria-hidden="true">${petal(60, 70, 0.55, 62, 4)}${petal(170, 82, 0.42, -70, 8)}${petal(262, 58, 0.5, 110, 2)}${petal(372, 80, 0.36, 30, 11)}${petal(470, 64, 0.5, -48, 6)}</svg>`;
export const logo = (cls = 'mark-logo') => `<svg class="${cls}" viewBox="-50 -50 100 100" aria-hidden="true">${[0, 120, 240].map((a, i) => `<g transform="translate(0 7) rotate(${a})"><path d="M0 0L19-13 26-32 14-46 0-54z" fill="${['#ff9cc3', '#fff', '#ffd0e2'][i]}"/><path d="M0 0L-19-13-26-32-14-46 0-54z" fill="${['#e34f8d', '#f4bfd4', '#f58fb8'][i]}"/></g>`).join('')}<circle cy="7" r="6" fill="#ffe08a"/></svg>`;
export function squareLogo(size = 512) { return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}"><rect width="100" height="100" fill="#b3125e"/><g transform="translate(50 50) scale(.82)">${logo().replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g></svg>`; }
