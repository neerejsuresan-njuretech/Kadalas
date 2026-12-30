// Builds the site into dist/ (for Cloudflare) and preview/ (one page, for previews).
import fs from 'node:fs'; import path from 'node:path';
import * as V from './src/pages.mjs'; import { squareLogo } from './src/art.mjs';
const { C } = V, root = import.meta.dirname, out = path.join(root, 'dist'), pre = path.join(root, 'preview');
const put = (d, f, s) => { const p = path.join(d, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
const cp = (a, b) => { fs.mkdirSync(path.dirname(b), { recursive: true }); fs.cpSync(a, b, { recursive: true }); };
const nm = p => path.join(root, 'node_modules', p);
fs.rmSync(out, { recursive: true, force: true }); fs.rmSync(pre, { recursive: true, force: true });

/* files and libraries */
cp(path.join(root, 'public'), out);
const ven = path.join(out, 'assets/vendor');
const strip = (a, b) => put(ven, b, fs.readFileSync(nm(a), 'utf8').replace(/\n?\/\/# sourceMappingURL=.*$/m, ''));
strip('@cantoo/pdf-lib/dist/pdf-lib.esm.min.js', 'pdf-lib.esm.min.js'); strip('jszip/dist/jszip.min.js', 'jszip.min.js'); strip('heic2any/dist/heic2any.min.js', 'heic2any.min.js');
strip('pdfjs-dist/legacy/build/pdf.min.mjs', 'pdfjs/pdf.min.mjs'); strip('pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'pdfjs/pdf.worker.min.mjs');
cp(nm('pdfjs-dist/cmaps'), path.join(ven, 'pdfjs/cmaps')); cp(nm('pdfjs-dist/standard_fonts'), path.join(ven, 'pdfjs/fonts'));
for (const f of ['jbig2.wasm', 'openjpeg.wasm', 'qcms_bg.wasm', 'jbig2_nowasm_fallback.js', 'openjpeg_nowasm_fallback.js']) cp(nm('pdfjs-dist/wasm/' + f), path.join(ven, 'pdfjs/wasm', f));
strip('tesseract.js/dist/tesseract.esm.min.js', 'tesseract/tesseract.esm.min.js'); strip('tesseract.js/dist/worker.min.js', 'tesseract/worker.min.js');
{ // tesseract.js 7.0 joins the language data instead of the language codes when data is passed in directly
  const f = path.join(ven, 'tesseract/worker.min.js'), a = '"string"==typeof t?t:t.data})).join("+")', s = fs.readFileSync(f, 'utf8');
  if (!s.includes(a)) throw new Error('tesseract.js changed: check whether the language fix is still needed'); fs.writeFileSync(f, s.replace(a, a.replace('t.data', 't.code')));
}
for (const f of ['tesseract-core-lstm', 'tesseract-core-simd-lstm', 'tesseract-core-relaxedsimd-lstm']) cp(nm(`tesseract.js-core/${f}.wasm.js`), path.join(ven, `tesseract/core/${f}.wasm.js`));
for (const l of ['eng', 'mal', 'hin', 'tam']) cp(nm(`@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`), path.join(ven, `tesseract/lang/${l}.bin`));
cp(nm('@fontsource-variable/anek-latin/files/anek-latin-latin-standard-normal.woff2'), path.join(out, 'assets/fonts/anek-latin.woff2'));
cp(nm('@fontsource-variable/anek-malayalam/files/anek-malayalam-malayalam-standard-normal.woff2'), path.join(out, 'assets/fonts/anek-malayalam.woff2'));
put(out, 'icon.svg', squareLogo());

/* pages */
const conf = { names: V.names, limits: C.limits, adFree: { price: C.adFree.price, max: C.adFree.max, page: C.adFree.page }, house: C.house, ads: C.adsense };
const json = o => JSON.stringify(o).replace(/</g, '\\u003c');
const ld = slug => {
  const [t, d] = V.meta(slug), url = `${C.url}/${slug}`, list = [];
  if (slug === '' || V.tools[slug] || V.presets[slug]) list.push({ '@context': 'https://schema.org', '@type': 'WebApplication', name: slug ? t.split(',')[0] : C.name, url, description: d, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any', browserRequirements: 'JavaScript', offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' }, publisher: { '@type': 'Organization', name: C.company, url: C.companyUrl } });
  if (slug === '') list.push({ '@context': 'https://schema.org', '@type': 'WebSite', name: C.name, alternateName: C.malayalam, url: C.url + '/', description: d, inLanguage: 'en-IN', publisher: { '@type': 'Organization', name: C.company, url: C.companyUrl, parentOrganization: { '@type': 'Organization', name: C.group, url: C.groupUrl } } });
  if (V.tools[slug] || V.presets[slug]) list.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: C.name, item: C.url + '/' }, { '@type': 'ListItem', position: 2, name: t.split(',')[0], item: url }] });
  const f = V.faqOf(slug); if (f) list.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: f.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
  return list.map(x => `<script type="application/ld+json">${json(x)}</script>`).join('');
};
const page = (slug, body) => {
  const [t, d] = V.meta(slug), url = `${C.url}/${slug}`, e = V.esc;
  return `<!DOCTYPE html>
<html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(t)}</title><meta name="description" content="${e(d)}">${slug === '404' ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`}
<meta property="og:type" content="website"><meta property="og:site_name" content="${C.name}"><meta property="og:title" content="${e(t)}"><meta property="og:description" content="${e(d)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${C.url}/og.png"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#b3125e"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/icon-192.png"><link rel="manifest" href="/site.webmanifest">
${C.adsense.client ? `<meta name="google-adsense-account" content="${C.adsense.client}">` : ''}${C.adsense.client && slug !== '404' ? `<script>try{if(JSON.parse(localStorage.getItem('kadalas.passes')||'[]').some(p=>p.left>0))(window.adsbygoogle=window.adsbygoogle||[]).pauseAdRequests=1}catch{}</script>
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${C.adsense.client}"
     crossorigin="anonymous"></script>` : ''}<link rel="preload" href="/assets/fonts/anek-latin.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/assets/app.css">${ld(slug)}</head>
<body>${V.header}<main id="main">${body}</main>${V.footer}
<script>window.KADALAS=${json(conf)}</script><script type="module" src="/assets/js/app.js"></script></body></html>`;
};
const all = { '': V.home(), ...Object.fromEntries([...Object.keys(V.tools), ...Object.keys(V.presets)].map(s => [s, V.toolPage(s)])), 'ad-free': V.adFree(), ...Object.fromEntries(Object.keys(V.docs).map(k => [k, V.text(k)])) };
for (const [s, b] of Object.entries(all)) put(out, (s || 'index') + '.html', page(s, b));

/* search engines, ads, hosting */
put(out, 'sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${Object.keys(all).filter(s => s !== '404').map(s => `<url><loc>${C.url}/${s}</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod></url>`).join('')}</urlset>`);
put(out, 'robots.txt', `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${C.url}/sitemap.xml\n`);
{ // A short guide for AI tools: what the site is and where each tool lives.
  const line = s => { const [t, d] = V.meta(s); return `- [${t.split(',')[0]}](${C.url}/${s}): ${d.replace(/ Free, no account, and the file stays on your device\.$/, '')}`; };
  put(out, 'llms.txt', `# ${C.name} (${C.malayalam})\n\n> ${Object.keys(V.tools).length} free PDF and photo tools that run inside the visitor's own browser, so files are never uploaded. No account is needed. By ${C.company}, part of ${C.group} in ${C.place}.\n\nWebsite: ${C.url}\nContact: ${C.email}\n\n- Every tool is free with ads. Free results carry a small mark, and free PDFs get one extra last page. An ad-free file costs ₹${C.adFree.price}.\n- Works on phones and computers, for up to ${C.limits.files} files or ${C.limits.mb} MB at a time.\n\n## Tools\n\n${Object.keys(V.tools).map(line).join('\n')}\n\n## Ready-made settings\n\n${Object.keys(V.presets).map(line).join('\n')}\n`);
}
if (C.adsense.client) put(out, 'ads.txt', `google.com, ${C.adsense.client.replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0\n`);
put(out, 'site.webmanifest', JSON.stringify({ name: C.name, short_name: C.name, description: V.meta('')[1], start_url: '/', display: 'standalone', background_color: '#ffffff', theme_color: '#b3125e', icons: [192, 512].map(s => ({ src: `/icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any maskable' })) }));
put(out, '_headers', `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: SAMEORIGIN\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n\n/assets/vendor/*\n  Cache-Control: public, max-age=604800\n\n/assets/fonts/*\n  Cache-Control: public, max-age=2592000\n`);

/* one-page preview */
cp(path.join(out, 'assets'), path.join(pre, 'assets')); fs.rmSync(path.join(pre, 'assets/vendor/pdfjs/cmaps'), { recursive: true });
for (const f of ['tesseract-core-lstm', 'tesseract-core-relaxedsimd-lstm']) fs.rmSync(path.join(pre, `assets/vendor/tesseract/core/${f}.wasm.js`));
for (const l of ['eng', 'mal', 'hin', 'tam']) { const f = path.join(pre, `assets/vendor/tesseract/lang/${l}`); fs.writeFileSync(f + '.json', JSON.stringify(fs.readFileSync(f + '.bin').toString('base64'))); fs.rmSync(f + '.bin'); }
const hash = h => h.replace(/href="\/(#tools)"/g, 'href="$1"').replace(/href="\/"/g, 'href="#home"').replace(/href="\/([a-z0-9-]+)"/g, 'href="#$1"');
const ids = Object.entries(all).filter(([s]) => s !== '404');
put(pre, 'index.html', `<!DOCTYPE html>
<html lang="en-IN"><head><meta charset="utf-8"><title>Kadalas PDF tools</title>
<meta name="claude:search" content="Kadalas, a website of free PDF and photo tools that work in the browser. Choose a file, then merge, split, compress, sign, lock or convert it, resize photos for application forms, or read text from a scan. Magenta pages with paper bougainvillea flowers. Similar to online PDF toolkits.">
<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="assets/app.css"></head>
<body>${hash(V.header).replace('href="#main"', 'href="#tools"')}<main id="main">${hash(all[''])}</main>${hash(V.footer)}
${ids.map(([s, b]) => `<template id="p-${s || 'home'}">${hash(b)}</template>`).join('\n')}
<script>window.KADALAS_ONE_PAGE=true;window.KADALAS=${json(conf)}</script><script type="module" src="assets/js/app.js"></script></body></html>`);
const size = d => fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).reduce((a, f) => [a[0] + 1, a[1] + fs.statSync(path.join(f.parentPath, f.name)).size], [0, 0]);
for (const [k, d] of [['dist', out], ['preview', pre]]) { const [n, b] = size(d); console.log(`${k}: ${n} files, ${(b / 1e6).toFixed(1)} MB`); }
console.log(`${Object.keys(V.tools).length} tools, ${Object.keys(V.presets).length} preset pages`);
