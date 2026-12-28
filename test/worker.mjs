// Checks the payment and counting code. Run: node test/worker.mjs
import assert from 'node:assert/strict'; import crypto from 'node:crypto'; import { DatabaseSync } from 'node:sqlite'; import w from '../worker/index.js';
const sql = new DatabaseSync(':memory:'), exec = ({ q, a }) => ({ results: a.length ? sql.prepare(q).all(Object.fromEntries(a.map((v, i) => ['?' + (i + 1), v]))) : sql.prepare(q).all() });
const prep = (q, a = []) => ({ q, a, bind: (...x) => prep(q, x), all: async () => exec({ q, a }), run: async () => exec({ q, a }) });
const DB = { prepare: q => prep(q), batch: async l => { sql.exec('BEGIN'); const o = l.map(exec); sql.exec('COMMIT'); return o; } };
const env = { RAZORPAY_WEBHOOK_SECRET: 'hook', PASS_SECRET: 'p4', DB, ASSETS: { fetch: () => new Response('page') } };
const call = async (path, body, e = env, h = {}) => { const r = await w.fetch(new Request('https://k.in/api/' + path, body ? { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: h } : {}), e); return [r.status, await r.json()]; };
const code = async (...a) => (await call(...a))[0], C = 'ABCDEFGHJKMN23';
const hook = (p, event = 'payment.captured', secret = 'hook') => { const body = JSON.stringify({ event, payload: { payment: { entity: { currency: 'INR', status: 'captured', amount_refunded: 0, email: 'Me@X.in', contact: '+919876543210', notes: { email: 'me@x.in', phone: '9876543210', kadalas_code: C }, ...p } } } }); return call('razorpay', body, env, { 'x-razorpay-signature': crypto.createHmac('sha256', secret).update(body).digest('hex') }); };
const use = (token, files, run = crypto.randomUUID()) => call('use', { token, files, run });

assert.deepEqual(await call('ad-free', null, { ASSETS: env.ASSETS }), [200, { on: false }]); assert.deepEqual(await call('ad-free'), [200, { on: true }]); assert.equal(await code('claim', { code: C }, {}), 503);
assert.deepEqual(await call('claim', { code: C }), [200, { passes: [] }], 'before any sale'); assert.equal(await code('restore', { id: 'pay_good001', who: 'me@x.in' }), 404); assert.equal(await code('claim', { code: "x' OR 1" }), 400);
// forged and unrelated messages change nothing
assert.equal((await hook({ id: 'pay_fake001', amount: 50000 }, 'payment.captured', 'wrong'))[0], 401); assert.equal(await code('razorpay', '{}'), 401);
assert.equal((await hook({ id: 'pay_wedding', amount: 500000, notes: { email: 'a@b' } }))[1].ok, 'not kadalas'); assert.equal((await hook({ id: 'pay_nonotes', amount: 100, notes: [] }))[1].ok, 'not kadalas');
assert.equal((await hook({ id: 'pay_failed1', amount: 100, status: 'failed' }))[1].ok, 'not paid'); assert.equal((await hook({ id: 'pay_failed1', amount: 100 }, 'payment.failed'))[1].ok, 'ignored'); assert.deepEqual((await call('claim', { code: C }))[1].passes, []);
// a sale: 1 rupee is 1 file, told twice, counted once
assert.equal((await hook({ id: 'pay_good001', amount: 1000 }))[1].ok, 'counted'); await hook({ id: 'pay_good001', amount: 1000 }, 'order.paid');
let [, r] = await call('claim', { code: C }); assert.equal(r.passes.length, 1); assert.equal(r.passes[0].left, 10); const p = r.passes[0];
const run = crypto.randomUUID(); assert.deepEqual(await use(p.token, 3, run), [200, { left: 7 }]); assert.deepEqual(await use(p.token, 3, run), [200, { left: 7 }], 'a repeat is counted once');
await hook({ id: 'pay_good001', amount: 1000 }); assert.equal((await call('claim', { code: C }))[1].passes[0].left, 7, 'a late repeat does not refill');
assert.equal((await use('pay_good001.' + 'b'.repeat(64), 1))[0], 403); assert.equal((await use('pay_good001', 1))[0], 403); assert.equal((await use(p.token.replace('good', 'evil'), 1))[0], 403); for (const n of [-4, 0, 1.5, '1', 101]) assert.equal((await use(p.token, n))[0], 400);
// another phone
for (const who of ['98765 43210', '+91 9876543210', ' ME@x.in ']) assert.equal((await call('restore', { id: 'pay_good001', who }))[1].left, 7); for (const who of ['9876543211', 'other@x.in', 'void@razorpay.com']) assert.equal(await code('restore', { id: 'pay_good001', who }), 404); assert.equal(await code('restore', { id: 'pay_good001', who: '3210' }), 400);
assert.ok(!JSON.stringify(sql.prepare('SELECT * FROM pass').all()).match(/9876543210|me@x/i), 'phone and email are not stored readably');
// paying twice with one code gives both; field names as typed on the page work too; hidden emails are never a match
await hook({ id: 'pay_again01', amount: 500, notes: { 'Kadalas code': C.toLowerCase() }, email: 'void@razorpay.com' }); assert.deepEqual((await call('claim', { code: C }))[1].passes.map(x => x.left).sort(), [5, 7]); assert.equal(await code('restore', { id: 'pay_again01', who: 'void@razorpay.com' }), 404);
// refunds take unused files off, and never below zero
await hook({ id: 'pay_good001', amount: 1000, amount_refunded: 700 }, 'refund.processed'); assert.equal((await call('restore', { id: 'pay_good001', who: 'me@x.in' }))[1].left, 0); await hook({ id: 'pay_good001', amount: 1000 }); assert.deepEqual(await use(p.token, 1), [200, { left: 0 }], 'an old message does not undo a refund');
await hook({ id: 'pay_again01', amount: 500, amount_refunded: 500, status: 'refunded', notes: { kadalas_code: C } }, 'refund.processed'); assert.equal((await call('restore', { id: 'pay_again01', who: '9876543210' }))[1].left, 0);
assert.equal(await code('claim', { code: C }, env, { origin: 'https://evil.in' }), 403);
console.log('payments and counting: all checks passed');
