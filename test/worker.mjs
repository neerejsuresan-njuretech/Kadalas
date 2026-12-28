// Checks the payment and counting code against a stand-in for Razorpay. Run: node test/worker.mjs
import assert from 'node:assert/strict'; import crypto from 'node:crypto'; import { DatabaseSync } from 'node:sqlite'; import w from '../worker/index.js';
const sql = new DatabaseSync(':memory:'), prep = (q, a = []) => ({ q, a, bind: (...x) => prep(q, x) });
const DB = { prepare: q => prep(q), batch: async list => { sql.exec('BEGIN'); const out = list.map(({ q, a }) => { const n = Object.fromEntries(a.map((v, i) => ['?' + (i + 1), v])); return { results: a.length ? sql.prepare(q).all(n) : sql.prepare(q).all() }; }); sql.exec('COMMIT'); return out; } };
const env = { RAZORPAY_KEY_ID: 'rzp_test_x', RAZORPAY_KEY_SECRET: 's3', PASS_SECRET: 'p4', DB, ASSETS: { fetch: () => new Response('page') } };
const orders = {}, pays = {}; let captured = 0;
globalThis.fetch = async (u, o = {}) => {
  assert.equal(o.headers.authorization, 'Basic ' + btoa('rzp_test_x:s3')); const p = u.replace('https://api.razorpay.com/v1/', ''), R = (j, s = 200) => new Response(JSON.stringify(j), { status: s });
  if (p === 'orders') { const b = JSON.parse(o.body), id = 'order_' + Object.keys(orders).length; orders[id] = { id, ...b }; return R(orders[id]); }
  if (p.endsWith('/capture')) { const x = pays[p.split('/')[1]]; x.status = 'captured'; captured++; return R(x); }
  const [k, id] = p.split('/'), x = (k === 'orders' ? orders : pays)[id]; return x ? R(x) : R({ error: { code: 'BAD_REQUEST' } }, 400);
};
const call = async (path, body, e = env, h = {}) => { const r = await w.fetch(new Request('https://k.in/api/' + path, body ? { method: 'POST', body: JSON.stringify(body), headers: h } : {}), e); return [r.status, await r.json()]; };
const code = async (...a) => (await call(...a))[0], sign = (o, p) => crypto.createHmac('sha256', 's3').update(`${o}|${p}`).digest('hex'), me = 'me@x.in';
const pay = (id, order, x = {}) => (pays[id] = { id, order_id: order, amount: orders[order]?.amount, currency: 'INR', status: 'captured', email: 'Me@X.in', contact: '+919876543210', amount_refunded: 0, ...x });
const use = (token, files, run = crypto.randomUUID()) => call('use', { token, files, run });

// not set up, then the price
assert.deepEqual(await call('ad-free', null, { ASSETS: env.ASSETS }), [200, { on: false }]); assert.equal(await code('order', { files: 1 }, {}), 503); assert.deepEqual(await call('ad-free'), [200, { on: true, key: 'rzp_test_x' }]);
const [, one] = await call('order', { files: 1 }); assert.equal(one.amount, 100, '1 file is 1 rupee');
const [, ten] = await call('order', { files: 10 }); assert.equal(ten.amount, 1000);
for (const files of [0, -5, 1.5, 501, '10', null]) assert.equal(await code('order', { files }), 400); assert.equal(await code('order', { files: 1 }, env, { origin: 'https://evil.in' }), 403);
// buying
pay('pay_good001', ten.id); const good = { razorpay_order_id: ten.id, razorpay_payment_id: 'pay_good001', razorpay_signature: sign(ten.id, 'pay_good001') };
let [s, p] = await call('verify', good); assert.equal(s, 200); assert.equal(p.left, 10);
assert.equal(await code('verify', { ...good, razorpay_signature: 'a'.repeat(64) }), 403); assert.equal(await code('verify', { razorpay_order_id: ten.id, razorpay_payment_id: 'pay_good001' }), 403);
// counting down, once per save, never below zero
const run = crypto.randomUUID(); assert.deepEqual(await use(p.token, 3, run), [200, { left: 7 }]); assert.deepEqual(await use(p.token, 3, run), [200, { left: 7 }], 'a repeat is counted once');
assert.equal((await call('verify', good))[1].left, 7, 'confirming again does not refill'); assert.equal((await call('restore', { id: 'pay_good001', who: ' me@x.IN ' }))[1].left, 7);
assert.deepEqual(await use(p.token, 50), [200, { left: 0 }]); assert.deepEqual(await use(p.token, 1), [200, { left: 0 }]);
assert.equal((await use('pay_good001.' + 'b'.repeat(64), 1))[0], 403); assert.equal((await use(p.token.replace('good', 'evil'), 1))[0], 403); assert.equal((await use(p.token, -4))[0], 400); assert.equal((await use(p.token, 1, "x' OR 1=1"))[0], 400);
// moving to another phone
pay('pay_phone01', ten.id, { email: 'void@razorpay.com' }); assert.equal((await call('restore', { id: 'pay_phone01', who: '98765 43210' }))[1].left, 10); assert.equal((await call('restore', { id: 'pay_phone01', who: '+91 9876543210' }))[1].left, 10);
for (const who of ['9876543211', 'void@razorpay.com', 'other@x.in']) assert.equal(await code('restore', { id: 'pay_phone01', who }), 404); assert.equal(await code('restore', { id: 'pay_phone01', who: '3210' }), 400); assert.equal(await code('restore', { id: '../orders', who: me }), 400);
// refunds, late captures and payments that do not count
const [, q] = await call('restore', { id: 'pay_phone01', who: '9876543210' }); await use(q.token, 3); pays.pay_phone01.amount_refunded = 700; assert.equal((await call('restore', { id: 'pay_phone01', who: '9876543210' }))[1].left, 0, 'unused files refunded'); assert.deepEqual(await use(q.token, 1), [200, { left: 0 }]);
pay('pay_auth001', one.id, { status: 'authorized' }); assert.equal((await call('restore', { id: 'pay_auth001', who: me }))[1].left, 1); assert.equal(captured, 1);
pay('pay_cheap01', ten.id, { amount: 100 }); pay('pay_failed1', ten.id, { status: 'failed' }); for (const id of ['pay_cheap01', 'pay_failed1']) assert.equal(await code('restore', { id, who: me }), 402);
orders.order_other = { id: 'order_other', amount: 1000, notes: { product: 'something', files: '10' } }; pay('pay_other01', 'order_other'); assert.equal(await code('restore', { id: 'pay_other01', who: me }), 404);
console.log('payments and counting: all checks passed');
