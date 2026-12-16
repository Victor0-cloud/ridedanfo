'use strict';
// Shared helpers for the Polar pass functions. Files starting with "_" are not routed by Vercel.
const crypto = require('crypto');

const POLAR_API = () => (process.env.POLAR_API_BASE || 'https://api.polar.sh').replace(/\/+$/, '');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Defaults are the real Polar product ids; env vars let Victor override them (e.g. for a sandbox).
function productMap() {
  return {
    [(process.env.POLAR_PRO_PRODUCT_ID || '9e6296f7-4b03-4055-99ee-360433bcc62d').toLowerCase()]: 'pro',
    [(process.env.POLAR_VIP_PRODUCT_ID || '2b5d7429-855e-4931-bfc1-1651c6b0cc2e').toLowerCase()]: 'vip'
  };
}

function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64url(s) {
  s = String(s).replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return Buffer.from(s, 'base64');
}

function signingSecret() {
  const s = process.env.PASS_SIGNING_SECRET;
  if (!s || s.length < 16) throw Object.assign(new Error('PASS_SIGNING_SECRET is not configured'), { code: 'not_configured' });
  return s;
}

// Token = base64url(JSON payload) + "." + base64url(HMAC-SHA256(payload part))
function signPass(payload) {
  const body = b64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', signingSecret()).update(body).digest();
  return body + '.' + b64url(sig);
}

// Returns the payload if the token is genuine, otherwise null. Constant-time compare.
function verifyPassToken(token) {
  if (typeof token !== 'string' || token.length > 2000) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  let expected;
  try { expected = crypto.createHmac('sha256', signingSecret()).update(parts[0]).digest(); } catch (e) { throw e; }
  let given;
  try { given = fromB64url(parts[1]); } catch { return null; }
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  let payload;
  try { payload = JSON.parse(fromB64url(parts[0]).toString('utf8')); } catch { return null; }
  if (!payload || (payload.pass !== 'pro' && payload.pass !== 'vip') || typeof payload.checkout_id !== 'string' || !Number.isFinite(payload.iat)) return null;
  return payload;
}

async function polarGet(path) {
  const token = process.env.POLAR_ACCESS_TOKEN;
  if (!token) throw Object.assign(new Error('POLAR_ACCESS_TOKEN is not configured'), { code: 'not_configured' });
  let res;
  try {
    res = await fetch(POLAR_API() + path, {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
      signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined
    });
  } catch (e) {
    throw Object.assign(new Error('Polar unreachable'), { code: 'upstream' });
  }
  if (res.status === 404 || res.status === 422) return { status: res.status, body: null };
  if (!res.ok) throw Object.assign(new Error('Polar API error ' + res.status), { code: 'upstream', upstreamStatus: res.status });
  return { status: res.status, body: await res.json() };
}

// Is this order a genuine, still-paid order? Refunded / void / unpaid orders do not count.
function orderIsGood(order) {
  return !!order && order.paid === true && order.status === 'paid';
}

// Resolve a checkout id OR an order id (receipt) to { pass, checkout_id } or { rejected: reason }.
async function resolvePurchase(id) {
  if (typeof id !== 'string' || !UUID_RE.test(id.trim())) return { rejected: 'bad_id' };
  id = id.trim().toLowerCase();
  const products = productMap();

  // 1) A checkout id (this is what the success URL carries).
  const co = await polarGet('/v1/checkouts/' + id);
  if (co.body) {
    const c = co.body;
    if (c.status !== 'succeeded') return { rejected: 'not_paid' };
    const pass = products[String(c.product_id || (c.product && c.product.id) || '').toLowerCase()];
    if (!pass) return { rejected: 'unknown_product' };
    // Guard against a refund: if an order exists for the checkout it must still be paid.
    const orders = await polarGet('/v1/orders/?checkout_id=' + id + '&limit=5');
    const items = orders.body && Array.isArray(orders.body.items) ? orders.body.items : [];
    if (items.length && !items.some(orderIsGood)) return { rejected: 'refunded_or_unpaid' };
    return { pass, checkout_id: id, kind: 'checkout' };
  }

  // 2) An order id (the id on the Polar receipt / order email).
  const or = await polarGet('/v1/orders/' + id);
  if (or.body) {
    const o = or.body;
    if (!orderIsGood(o)) return { rejected: 'not_paid' };
    const pass = products[String(o.product_id || (o.product && o.product.id) || '').toLowerCase()];
    if (!pass) return { rejected: 'unknown_product' };
    return { pass, checkout_id: String(o.checkout_id || o.id).toLowerCase(), kind: 'order', order_id: o.id };
  }
  return { rejected: 'not_found' };
}

function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

async function readRaw(req) {
  if (typeof req.on === 'function' && req.readable !== false && (req.body === undefined || req.body === null)) {
    const chunks = [];
    for await (const ch of req) chunks.push(Buffer.isBuffer(ch) ? ch : Buffer.from(ch));
    return Buffer.concat(chunks);
  }
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return Buffer.from(req.body);
  return Buffer.from(JSON.stringify(req.body || {}));
}

async function readJson(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  const raw = await readRaw(req);
  if (raw.length > 8192) throw Object.assign(new Error('too large'), { code: 'too_large' });
  try { return JSON.parse(raw.toString('utf8') || '{}'); } catch { return {}; }
}

module.exports = { UUID_RE, productMap, signPass, verifyPassToken, polarGet, resolvePurchase, orderIsGood, send, readRaw, readJson, b64url, fromB64url };
