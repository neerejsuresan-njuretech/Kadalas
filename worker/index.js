// Ad-free files: takes the payment through Razorpay and counts the files down.
// Visitors' files never reach this Worker. It learns a payment ID and a number, nothing else.
import site from '../site.config.mjs';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const fail = (error, status = 400) => json({ error }, status);
const enc = new TextEncoder();
const key = secret => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const unhex = s => /^[0-9a-f]{64}$/i.test(s) ? Uint8Array.from(s.match(/../g), x => parseInt(x, 16)) : null;
const checks = async (secret, sig, text) => { const b = unhex(sig); return !!b && crypto.subtle.verify('HMAC', await key(secret), b, enc.encode(text)); };
const on = env => !!(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.PASS_SECRET && env.DB);
const count = (v, max) => Number.isInteger(v) && v >= 1 && v <= max ? v : 0;

async function razorpay(env, path, body) {
  let r; try { r = await fetch('https://api.razorpay.com/v1/' + path, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: { authorization: 'Basic ' + btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`), 'content-type': 'application/json' },
  }); } catch (e) { console.error('razorpay unreachable', e?.message); return null; }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('razorpay', path.split('/')[0], r.status, j?.error?.code); return null; }
  return j;
}

/* pass: files bought and used for each payment. spend: one row per saved result, so a repeated message is counted once. */
const tables = env => env.DB.batch([
  env.DB.prepare('CREATE TABLE IF NOT EXISTS pass (payment TEXT PRIMARY KEY, bought INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)'),
  env.DB.prepare('CREATE TABLE IF NOT EXISTS spend (run TEXT PRIMARY KEY, payment TEXT NOT NULL, files INTEGER NOT NULL, at INTEGER NOT NULL)'),
]);
// Give files only for a payment that is ours and paid in full. Refunded files are taken off.
async function open(env, payment) {
  if (!payment?.order_id) return fail('That payment was not found. Check the payment ID.', 404);
  const order = await razorpay(env, 'orders/' + payment.order_id), files = count(+order?.notes?.files, site.adFree.max);
  if (order?.notes?.product !== 'kadalas-files' || !files) return fail('That payment was not for ad-free files on Kadalas.', 404);
  if (payment.status === 'authorized') payment = await razorpay(env, `payments/${payment.id}/capture`, { amount: payment.amount, currency: payment.currency }) || payment;
  const paid = payment.status === 'captured' || payment.status === 'refunded';
  if (!paid || payment.amount < order.amount || payment.currency !== 'INR') return fail('The payment is not complete yet. Wait a minute, then use your payment ID to get your files.', 402);
  const bought = Math.max(0, files - Math.ceil((payment.amount_refunded || 0) / (order.amount / files)));
  await tables(env);
  const [, got] = await env.DB.batch([
    env.DB.prepare('INSERT INTO pass (payment, bought, used, at) VALUES (?1, ?2, 0, ?3) ON CONFLICT (payment) DO UPDATE SET bought = ?2').bind(payment.id, bought, Date.now()),
    env.DB.prepare('SELECT MAX(0, bought - used) AS remain FROM pass WHERE payment = ?1').bind(payment.id),
  ]);
  return json({ id: payment.id, token: `${payment.id}.${hex(await crypto.subtle.sign('HMAC', await key(env.PASS_SECRET), enc.encode(payment.id)))}`, left: got.results[0].remain });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname;
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(req);
    if (path === '/api/ad-free' && req.method === 'GET') return json(on(env) ? { on: true, key: env.RAZORPAY_KEY_ID } : { on: false });
    if (req.method !== 'POST') return fail('Not found.', 404);
    const from = req.headers.get('origin'); if (from && from !== url.origin) return fail('Not allowed from this site.', 403);
    if (!on(env)) return fail('Ad-free files are not on sale yet.', 503);
    let b; try { b = JSON.parse((await req.text()).slice(0, 4000)); } catch { b = null; } if (!b || typeof b !== 'object') return fail('That request could not be read.');
    const str = (v, max = 80) => typeof v === 'string' && v.length <= max ? v.trim() : '';

    if (path === '/api/order') {
      const files = count(b.files, site.adFree.max); if (!files) return fail(`Choose 1 to ${site.adFree.max} files.`);
      const o = await razorpay(env, 'orders', { amount: files * site.adFree.price * 100, currency: 'INR', capture: 'automatic', receipt: 'kadalas-' + Date.now().toString(36), notes: { product: 'kadalas-files', files: String(files) } });
      return o ? json({ id: o.id, amount: o.amount, files }) : fail('Razorpay did not answer. Nothing was charged. Try again in a minute.', 502);
    }
    if (path === '/api/verify') {
      const order = str(b.razorpay_order_id), id = str(b.razorpay_payment_id);
      if (!/^order_\w+$/.test(order) || !/^pay_\w+$/.test(id) || !await checks(env.RAZORPAY_KEY_SECRET, str(b.razorpay_signature), `${order}|${id}`)) return fail('The payment could not be confirmed.', 403);
      const p = await razorpay(env, 'payments/' + id);
      return p?.order_id === order ? open(env, p) : fail('The payment could not be confirmed yet.', 502);
    }
    if (path === '/api/restore') { // Razorpay always asks for a phone number, but email can be skipped
      const id = str(b.id), who = str(b.who, 200).toLowerCase(), phone = who.replace(/\D/g, '');
      if (!/^pay_\w{6,30}$/.test(id) || !(who.includes('@') || phone.length >= 10)) return fail('Type the payment ID, which starts with pay_, and the phone number or email you paid with.');
      const p = await razorpay(env, 'payments/' + id), mail = (p?.email || '').toLowerCase(), tel = String(p?.contact || '').replace(/\D/g, '');
      const same = who.includes('@') ? mail === who && mail !== 'void@razorpay.com' : tel.length >= 10 && tel.slice(-10) === phone.slice(-10);
      return p && same ? open(env, p) : fail('No payment matches those details. The payment ID is on your Razorpay receipt.', 404);
    }
    if (path === '/api/use') {
      const [id, sig] = str(b.token, 120).split('.'), files = count(b.files, site.limits.files), run = str(b.run);
      if (!files || !/^[0-9a-f-]{36}$/i.test(run)) return fail('That request could not be read.');
      if (!id || !sig || !await checks(env.PASS_SECRET, sig, id)) return fail('That pass is not valid.', 403);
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
