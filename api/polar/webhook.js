'use strict';
// POST /api/polar/webhook  (Polar -> us). Standard Webhooks signature check, then log order.paid.
// No database: unlocking happens through /api/polar/claim. This endpoint is for visibility only.
const crypto = require('crypto');
const { send, readRaw } = require('./_lib');

function secretKeys(secret) {
  // Per Polar docs: secrets made on/after 2026-09-08 are Standard Webhooks (pass `whsec_...` as-is: the part
  // after `whsec_` is base64). Older secrets use the UTF-8 bytes of the full string. Try both.
  const keys = [];
  const raw = secret.startsWith('whsec_') ? secret.slice(6) : secret;
  try { const b = Buffer.from(raw, 'base64'); if (b.length) keys.push(b); } catch {}
  keys.push(Buffer.from(secret, 'utf8'));
  return keys;
}

function verifySignature(rawBody, headers, secret, nowSec) {
  const id = headers['webhook-id'], ts = headers['webhook-timestamp'], sigHeader = headers['webhook-signature'];
  if (!id || !ts || !sigHeader) return false;
  const t = Number(ts);
  if (!Number.isFinite(t) || Math.abs((nowSec ?? Math.floor(Date.now() / 1000)) - t) > 300) return false;
  const signed = id + '.' + ts + '.' + rawBody.toString('utf8');
  const given = String(sigHeader).split(' ').map(s => s.trim()).filter(s => s.startsWith('v1,')).map(s => s.slice(3));
  for (const key of secretKeys(secret)) {
    const expected = crypto.createHmac('sha256', key).update(signed).digest();
    for (const g of given) {
      let gb; try { gb = Buffer.from(g, 'base64'); } catch { continue; }
      if (gb.length === expected.length && crypto.timingSafeEqual(gb, expected)) return true;
    }
  }
  return false;
}

async function webhook(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(res, 405, { ok: false }); }
  const secret = process.env.POLAR_WEBHOOK_SECRET;
  if (!secret) { console.error('[polar/webhook] POLAR_WEBHOOK_SECRET is not configured'); return send(res, 503, { ok: false, error: 'not_configured' }); }
  let raw;
  try { raw = await readRaw(req); } catch { return send(res, 400, { ok: false }); }
  if (!verifySignature(raw, req.headers || {}, secret)) return send(res, 403, { ok: false, error: 'bad_signature' });
  let evt;
  try { evt = JSON.parse(raw.toString('utf8')); } catch { return send(res, 400, { ok: false }); }
  if (evt && evt.type === 'order.paid') {
    const d = evt.data || {};
    console.log('[polar/webhook] order.paid', JSON.stringify({ webhook_id: req.headers['webhook-id'], order_id: d.id, checkout_id: d.checkout_id, product_id: d.product_id, amount: d.total_amount, currency: d.currency }));
  } else {
    console.log('[polar/webhook] ignored', evt && evt.type);
  }
  return send(res, 202, { ok: true });
}

module.exports = webhook;
// Vercel must hand us the raw body byte for byte, or the signature will not match.
module.exports.config = { api: { bodyParser: false } };
module.exports.verifySignature = verifySignature;
