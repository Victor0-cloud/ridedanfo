'use strict';
// POST /api/polar/verify  { tokens: [..] }  ->  { ok, pass: 'free'|'pro'|'vip', results: [{valid, pass, revoked?}] }
// Re-checks tokens the client kept. HMAC first (cheap, offline-safe), then (optionally) asks Polar
// whether the order was refunded. Polar being unreachable never revokes a pass: only a definite
// "refunded / not paid" answer does.
const { verifyPassToken, resolvePurchase, send, readJson } = require('./_lib');

const recheckCache = new Map(); // checkout_id -> { at, good }
const RECHECK_TTL_MS = 5 * 60 * 1000;

async function stillPaid(payload) {
  if (process.env.POLAR_RECHECK_ON_VERIFY === '0' || !process.env.POLAR_ACCESS_TOKEN) return true;
  const hit = recheckCache.get(payload.checkout_id);
  if (hit && Date.now() - hit.at < RECHECK_TTL_MS) return hit.good;
  try {
    const r = await resolvePurchase(payload.checkout_id);
    const good = !(r.rejected === 'not_paid' || r.rejected === 'refunded_or_unpaid');
    recheckCache.set(payload.checkout_id, { at: Date.now(), good });
    return good;
  } catch { return true; } // Polar down / misconfigured: keep the pass
}

module.exports = async function verify(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(res, 405, { ok: false, error: 'method_not_allowed' }); }
  let body;
  try { body = await readJson(req); } catch { return send(res, 413, { ok: false, error: 'too_large' }); }
  const tokens = Array.isArray(body && body.tokens) ? body.tokens.slice(0, 10) : [];
  try {
    const results = [];
    let best = 'free';
    for (const t of tokens) {
      const p = verifyPassToken(t);
      if (!p) { results.push({ valid: false, reason: 'bad_signature' }); continue; }
      if (!(await stillPaid(p))) { results.push({ valid: false, pass: p.pass, revoked: true, reason: 'refunded_or_unpaid' }); continue; }
      results.push({ valid: true, pass: p.pass });
      if (p.pass === 'vip') best = 'vip'; else if (best === 'free') best = 'pro';
    }
    return send(res, 200, { ok: true, pass: best, results });
  } catch (e) {
    console.error('[polar/verify]', e.message);
    return send(res, e.code === 'not_configured' ? 503 : 500, { ok: false, error: e.code === 'not_configured' ? 'not_configured' : 'server_error' });
  }
};
