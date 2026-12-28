// Ad-free files. Buyers pay on a Razorpay payment page; Razorpay then tells this Worker, which counts the files down.
// Visitors' files never reach this Worker, and it holds no Razorpay keys.
import site from '../site.config.mjs';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const fail = (error, status = 400) => json({ error }, status);
const enc = new TextEncoder();
const key = secret => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const unhex = s => /^[0-9a-f]{64}$/i.test(s) ? Uint8Array.from(s.match(/../g), x => parseInt(x, 16)) : null;
const sign = async (secret, text) => hex(await crypto.subtle.sign('HMAC', await key(secret), enc.encode(text)));
const checks = async (secret, sig, text) => { const b = unhex(sig || ''); return !!b && crypto.subtle.verify('HMAC', await key(secret), b, enc.encode(text)); };
const on = env => !!(site.adFree.page && env.RAZORPAY_WEBHOOK_SECRET && env.PASS_SECRET && env.DB);
const count = (v, max) => Number.isInteger(v) && v >= 1 && v <= max ? v : 0;
const digits = v => String(v || '').replace(/\D/g, '').slice(-10), CODE = /^[A-Z2-9]{14}$/;

/* pass: files bought and used for each payment. spend: one row per saved result, so a repeated message is counted once. */
const tables = env => env.DB.batch([
  env.DB.prepare('CREATE TABLE IF NOT EXISTS pass (payment TEXT PRIMARY KEY, bought INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, code TEXT, phone TEXT, mail TEXT)'),
  env.DB.prepare('CREATE INDEX IF NOT EXISTS pass_code ON pass (code)'),
  env.DB.prepare('CREATE TABLE IF NOT EXISTS spend (run TEXT PRIMARY KEY, payment TEXT NOT NULL, files INTEGER NOT NULL, at INTEGER NOT NULL)'),
]);
const ask = async (env, q, ...a) => { try { return (await env.DB.prepare(q).bind(...a).all()).results; } catch (e) { if (/no such table/i.test(e?.message)) return []; throw e; } }; // no sale yet
const give = async (env, r) => ({ id: r.payment, token: `${r.payment}.${await sign(env.PASS_SECRET, r.payment)}`, left: r.remain });
const scramble = (env, v) => v ? sign(env.PASS_SECRET, 'who:' + v) : null; // enough to compare, not to read back

// Razorpay calls this after each payment or refund on the account. Payments for other pages are ignored.
async function told(env, req) {
  const body = await req.text(); if (!await checks(env.RAZORPAY_WEBHOOK_SECRET, req.headers.get('x-razorpay-signature'), body)) return fail('Not from Razorpay.', 401);
  let e; try { e = JSON.parse(body); } catch { return fail('Not readable.'); }
  const p = e?.payload?.payment?.entity; if (!p?.id || !/^(payment\.captured|order\.paid|refund\.(created|processed))$/.test(e.event)) return json({ ok: 'ignored' });
  const notes = Object.fromEntries(Object.entries(p.notes || {}).map(([k, v]) => [k.toLowerCase().replace(/[^a-z]/g, ''), String(v)]));
  if (!('kadalascode' in notes)) return json({ ok: 'not kadalas' });
  if (p.currency !== 'INR' || !(p.status === 'captured' || p.status === 'refunded')) return json({ ok: 'not paid' });
  const price = site.adFree.price * 100, bought = Math.max(0, Math.floor(p.amount / price) - Math.ceil((p.amount_refunded || 0) / price));
  const code = notes.kadalascode.trim().toUpperCase(), mail = (p.email || notes.email || '').toLowerCase().trim();
  await tables(env);
  await env.DB.prepare('INSERT INTO pass (payment, bought, used, at, code, phone, mail) VALUES (?1, ?2, 0, ?3, ?4, ?5, ?6) ON CONFLICT (payment) DO UPDATE SET bought = MIN(bought, ?2)')
    .bind(p.id, bought, Date.now(), CODE.test(code) ? code : null, await scramble(env, digits(p.contact || notes.phone)), await scramble(env, mail === 'void@razorpay.com' ? '' : mail)).run();
  return json({ ok: 'counted' });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname;
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(req);
    if (path === '/api/ad-free' && req.method === 'GET') return json({ on: on(env) });
    if (req.method !== 'POST') return fail('Not found.', 404);
    if (path === '/api/razorpay') return on(env) ? told(env, req) : fail('Not set up.', 503);
    const from = req.headers.get('origin'); if (from && from !== url.origin) return fail('Not allowed from this site.', 403);
    if (!on(env)) return fail('Ad-free files are not on sale yet.', 503);
    let b; try { b = JSON.parse((await req.text()).slice(0, 4000)); } catch { b = null; } if (!b || typeof b !== 'object') return fail('That request could not be read.');
    const str = (v, max = 80) => typeof v === 'string' && v.length <= max ? v.trim() : '';

    if (path === '/api/claim') { // the browser that started the payment collects it with its code
      const code = str(b.code); if (!CODE.test(code)) return fail('That code is not valid.');
      const rows = await ask(env, 'SELECT payment, MAX(0, bought - used) AS remain FROM pass WHERE code = ?1', code).then(r => r.filter(x => x.payment));
      return json({ passes: await Promise.all(rows.map(r => give(env, r))) });
    }
    if (path === '/api/restore') {
      const id = str(b.id), who = str(b.who, 200).toLowerCase(), mail = who.includes('@'), phone = digits(who);
      if (!/^pay_\w{6,30}$/.test(id) || !(mail || phone.length === 10)) return fail('Type the payment ID, which starts with pay_, and the phone number or email you paid with.');
      const [r] = await ask(env, `SELECT payment, MAX(0, bought - used) AS remain FROM pass WHERE payment = ?1 AND ${mail ? 'mail' : 'phone'} = ?2`, id, await scramble(env, mail ? who : phone));
      return r?.payment ? json(await give(env, r)) : fail('No payment matches those details. The payment ID is on your Razorpay receipt.', 404);
    }
    if (path === '/api/use') {
      const [id, sig] = str(b.token, 120).split('.'), files = count(b.files, site.limits.files), run = str(b.run);
      if (!files || !/^[0-9a-f-]{36}$/i.test(run)) return fail('That request could not be read.');
      if (!id || !await checks(env.PASS_SECRET, sig, id)) return fail('That pass is not valid.', 403);
      const [, , got] = await env.DB.batch([
        env.DB.prepare('UPDATE pass SET used = MIN(MAX(bought, used), used + ?1) WHERE payment = ?2 AND NOT EXISTS (SELECT 1 FROM spend WHERE run = ?3)').bind(files, id, run),
        env.DB.prepare('INSERT OR IGNORE INTO spend (run, payment, files, at) VALUES (?1, ?2, ?3, ?4)').bind(run, id, files, Date.now()),
        env.DB.prepare('SELECT MAX(0, bought - used) AS remain FROM pass WHERE payment = ?1').bind(id),
      ]);
      return got.results[0] ? json({ left: got.results[0].remain }) : fail('That pass is not valid.', 404);
    }
    return fail('Not found.', 404);
  },
};
