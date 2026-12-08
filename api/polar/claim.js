'use strict';
// POST /api/polar/claim  { id }  ->  { ok, pass, token }
// `id` is the Polar checkout id (from ?polar_checkout=...) or an order id from the receipt email.
// The server asks Polar whether it was really paid. The client's say-so is never trusted.
const { resolvePurchase, signPass, send, readJson } = require('./_lib');

module.exports = async function claim(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(res, 405, { ok: false, error: 'method_not_allowed' }); }
  let body;
  try { body = await readJson(req); } catch { return send(res, 413, { ok: false, error: 'too_large' }); }
  try {
    const r = await resolvePurchase(body && body.id);
    if (r.rejected) {
      const status = r.rejected === 'bad_id' ? 400 : r.rejected === 'not_found' ? 404 : 402;
      return send(res, status, { ok: false, error: r.rejected });
    }
    const token = signPass({ v: 1, pass: r.pass, checkout_id: r.checkout_id, iat: Math.floor(Date.now() / 1000) });
    return send(res, 200, { ok: true, pass: r.pass, token });
  } catch (e) {
    if (e.code === 'not_configured') { console.error('[polar/claim]', e.message); return send(res, 503, { ok: false, error: 'not_configured' }); }
    console.error('[polar/claim]', e.message);
    return send(res, 502, { ok: false, error: 'upstream' });
  }
};
