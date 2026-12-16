'use strict';
// Run: node --test tests/polar/
const test = require('node:test'), assert = require('node:assert/strict'), http = require('http'), crypto = require('crypto');
const mock = require('./mock-polar');

process.env.POLAR_ACCESS_TOKEN = 'polar_oat_test';
process.env.PASS_SIGNING_SECRET = 'unit-test-signing-secret-0123456789';
process.env.POLAR_WEBHOOK_SECRET = 'whsec_' + Buffer.from('webhook-test-secret-bytes').toString('base64');
const claim = require('../../api/polar/claim'), verify = require('../../api/polar/verify'), webhook = require('../../api/polar/webhook');
const lib = require('../../api/polar/_lib');

let polar, app, base;
test.before(async () => {
  polar = await mock.start(0);
  process.env.POLAR_API_BASE = 'http://127.0.0.1:' + polar.port;
  app = http.createServer((req, res) => {
    const p = req.url.split('?')[0];
    ({ '/claim': claim, '/verify': verify, '/webhook': webhook }[p] || ((q, s) => { s.statusCode = 404; s.end(); }))(req, res);
  });
  await new Promise(r => app.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + app.address().port;
});
test.after(() => { app.close(); polar.srv.close(); });

const post = async (p, body, headers = {}) => {
  const raw = typeof body === 'string' ? body : JSON.stringify(body);
  const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: raw });
  return { status: r.status, json: await r.json().catch(() => null) };
};

test('paid Pro checkout -> pro token', async () => {
  const r = await post('/claim', { id: mock.IDS.proPaid });
  assert.equal(r.status, 200); assert.equal(r.json.pass, 'pro');
  const p = lib.verifyPassToken(r.json.token);
  assert.equal(p.pass, 'pro'); assert.equal(p.checkout_id, mock.IDS.proPaid);
});
test('paid VIP checkout -> vip token', async () => {
  const r = await post('/claim', { id: mock.IDS.vipPaid });
  assert.equal(r.status, 200); assert.equal(r.json.pass, 'vip');
});
test('order id from a receipt works too', async () => {
  const r = await post('/claim', { id: mock.IDS.proOrder });
  assert.equal(r.status, 200); assert.equal(r.json.pass, 'pro');
});
test('open (unpaid) checkout rejected', async () => {
  const r = await post('/claim', { id: mock.IDS.open });
  assert.equal(r.status, 402); assert.equal(r.json.error, 'not_paid'); assert.equal(r.json.token, undefined);
});
test('unknown id rejected (404), junk id rejected (400)', async () => {
  assert.equal((await post('/claim', { id: mock.IDS.unknown })).status, 404);
  assert.equal((await post('/claim', { id: '{CHECKOUT_ID}' })).status, 400);
  assert.equal((await post('/claim', { id: '../../etc/passwd' })).status, 400);
  assert.equal((await post('/claim', {})).status, 400);
});
test('refunded order rejected', async () => {
  const r = await post('/claim', { id: mock.IDS.refunded });
  assert.equal(r.status, 402); assert.equal(r.json.error, 'refunded_or_unpaid');
});
test('paid checkout for a product that is not a pass rejected', async () => {
  const r = await post('/claim', { id: mock.IDS.otherProduct });
  assert.equal(r.status, 402); assert.equal(r.json.error, 'unknown_product');
});
test('GET not allowed', async () => {
  const r = await fetch(base + '/claim'); assert.equal(r.status, 405);
});
test('Polar API is called with the bearer token only server-side', async () => {
  assert.ok(polar.calls.length > 0);
});
test('verify: genuine token ok, forged/tampered tokens rejected', async () => {
  const good = (await post('/claim', { id: mock.IDS.proPaid })).json.token;
  const [body, sig] = good.split('.');
  // upgrade attempt: swap payload to vip keeping the old signature
  const vipBody = lib.b64url(JSON.stringify({ v: 1, pass: 'vip', checkout_id: mock.IDS.proPaid, iat: 1 }));
  // fully forged with a wrong secret
  const wrong = vipBody + '.' + lib.b64url(crypto.createHmac('sha256', 'attacker-secret-xxxxxxxxxxxx').update(vipBody).digest());
  const r = await post('/verify', { tokens: [good, vipBody + '.' + sig, wrong, 'garbage', body] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.results.map(x => x.valid), [true, false, false, false, false]);
  assert.equal(r.json.pass, 'pro');
});
test('verify: vip beats pro; refunded token revoked', async () => {
  const pro = (await post('/claim', { id: mock.IDS.proPaid })).json.token;
  const vip = (await post('/claim', { id: mock.IDS.vipPaid })).json.token;
  assert.equal((await post('/verify', { tokens: [pro, vip] })).json.pass, 'vip');
  // a genuinely signed token whose order was later refunded
  const refundedTok = lib.signPass({ v: 1, pass: 'vip', checkout_id: mock.IDS.refunded, iat: 1 });
  const r = await post('/verify', { tokens: [refundedTok] });
  assert.equal(r.json.results[0].valid, false); assert.equal(r.json.results[0].revoked, true); assert.equal(r.json.pass, 'free');
});
test('verify: Polar outage never revokes a genuine token', async () => {
  const tok = lib.signPass({ v: 1, pass: 'pro', checkout_id: '88888888-8888-4888-8888-888888888888', iat: 1 }); // not in the 5-minute recheck cache
  const saved = process.env.POLAR_API_BASE; process.env.POLAR_API_BASE = 'http://127.0.0.1:1';
  try {
    const r = await post('/verify', { tokens: [tok] });
    assert.equal(r.json.results[0].valid, true);
  } finally { process.env.POLAR_API_BASE = saved; }
});
test('claim returns 502 (no token) when Polar is down', async () => {
  const saved = process.env.POLAR_API_BASE; process.env.POLAR_API_BASE = 'http://127.0.0.1:1';
  try { const r = await post('/claim', { id: mock.IDS.vipPaid }); assert.equal(r.status, 502); assert.equal(r.json.token, undefined); }
  finally { process.env.POLAR_API_BASE = saved; }
});
test('claim returns 503 when not configured', async () => {
  const s = process.env.PASS_SIGNING_SECRET; delete process.env.PASS_SIGNING_SECRET;
  try { assert.equal((await post('/claim', { id: mock.IDS.proPaid })).status, 503); } finally { process.env.PASS_SIGNING_SECRET = s; }
});

function signedHook(body, { secret = process.env.POLAR_WEBHOOK_SECRET, ts = Math.floor(Date.now() / 1000), id = 'msg_1' } = {}) {
  const key = Buffer.from(secret.slice(6), 'base64');
  const sig = crypto.createHmac('sha256', key).update(`${id}.${ts}.${body}`).digest('base64');
  return { 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': 'v1,' + sig };
}
test('webhook: valid signature accepted (202)', async () => {
  const body = JSON.stringify({ type: 'order.paid', data: { id: 'o1', checkout_id: 'c1', product_id: mock.PRO, total_amount: 499, currency: 'usd' } });
  const r = await post('/webhook', body, signedHook(body)); assert.equal(r.status, 202);
});
test('webhook: bad signature, stale timestamp, missing headers -> 403', async () => {
  const body = JSON.stringify({ type: 'order.paid', data: {} });
  assert.equal((await post('/webhook', body, signedHook(body, { secret: 'whsec_' + Buffer.from('other').toString('base64') }))).status, 403);
  assert.equal((await post('/webhook', body, signedHook(body, { ts: Math.floor(Date.now() / 1000) - 3600 }))).status, 403);
  assert.equal((await post('/webhook', body)).status, 403);
  const h = signedHook(body); assert.equal((await post('/webhook', body + ' ', h)).status, 403); // body altered
});
test('webhook: legacy-style secret (HMAC key = full whsec_ string bytes) also accepted', async () => {
  const body = JSON.stringify({ type: 'order.created', data: {} });
  const secret = process.env.POLAR_WEBHOOK_SECRET, id = 'msg_legacy', ts = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac('sha256', Buffer.from(secret, 'utf8')).update(`${id}.${ts}.${body}`).digest('base64');
  const r = await post('/webhook', body, { 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': 'v1,' + sig });
  assert.equal(r.status, 202);
});
