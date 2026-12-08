/* Ride Danfo — Polar pass client (web only).
 *
 * - The browser never decides "paid". It sends a Polar checkout/order id to /api/polar/claim, the server asks
 *   Polar, and a signed pass token comes back. Tokens are kept in localStorage and re-checked by
 *   /api/polar/verify on every load (a forged or refunded token is dropped as soon as the player is online).
 * - Inside the Android (Capacitor) app everything here is switched off: no buy buttons, no restore, no unlock.
 *   Google Play requires Play Billing for digital goods, so the app keeps showing "Coming soon".
 */
(function () {
  'use strict';
  var CHECKOUT = {
    pro: 'https://buy.polar.sh/polar_cl_l27BRLwvi1bw1MAYkCfDc69f5hq5ElestZvMn2UeMyR',
    vip: 'https://buy.polar.sh/polar_cl_QZHIpVrxmNxiFFbgT09hkL2XRe9R3RigitRck3cNdGj'
  };
  var KEY = 'rideDanfoPassTokens';
  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  // Policy-safe default: restore is also hidden inside the Play app. Flip only after checking Play policy.
  var RESTORE_IN_NATIVE = false;

  function detectNative() {
    try {
      var C = window.Capacitor;
      if (C) {
        if (typeof C.isNativePlatform === 'function') { if (C.isNativePlatform()) return true; }
        else if (typeof C.getPlatform === 'function' && C.getPlatform() !== 'web') return true;
        else if (C.isNative === true) return true;
      }
      // Android WebView user agents contain "; wv)". Belt and braces in case the bridge isn't injected.
      if (/; wv\)/.test(navigator.userAgent || '')) return true;
    } catch (e) {}
    return false;
  }
  var isNative = detectNative();

  function readTokens() {
    try { var a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter(function (t) { return typeof t === 'string'; }) : []; }
    catch (e) { return []; }
  }
  function writeTokens(a) { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) {} }
  function decode(token) {
    try {
      var b = token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
      while (b.length % 4) b += '=';
      var p = JSON.parse(decodeURIComponent(escape(atob(b))));
      return p && (p.pass === 'pro' || p.pass === 'vip') ? p : null;
    } catch (e) { return null; }
  }

  function getTier() {
    if (isNative) return 'free';
    var best = 'free';
    readTokens().forEach(function (t) {
      var p = decode(t);
      if (!p) return;
      if (p.pass === 'vip') best = 'vip'; else if (best === 'free') best = 'pro';
    });
    return best;
  }

  var listeners = [];
  function changed() {
    syncUI();
    listeners.forEach(function (f) { try { f(getTier()); } catch (e) {} });
    try { window.dispatchEvent(new CustomEvent('ridedanfo:pass-changed', { detail: { tier: getTier() } })); } catch (e) {}
  }

  function post(path, body) {
    return fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'bad_response' }; }).then(function (j) { j.httpStatus = r.status; return j; }); });
  }

  var MESSAGES = {
    bad_id: 'That doesn\u2019t look like a Polar checkout or order id. Copy it from your Polar receipt email.',
    not_found: 'Polar couldn\u2019t find that purchase. Check the id from your receipt email.',
    not_paid: 'Polar doesn\u2019t show that purchase as paid. If you just paid, wait a minute and try again.',
    refunded_or_unpaid: 'That purchase was refunded or isn\u2019t paid, so it can\u2019t unlock anything.',
    unknown_product: 'That purchase isn\u2019t a Ride Danfo pass.',
    not_configured: 'Passes are not switched on yet. Please try again later.',
    upstream: 'Couldn\u2019t reach the payment service. Check your connection and try again.',
    network: 'Couldn\u2019t reach Ride Danfo. Check your connection and try again.'
  };

  function claim(id) {
    if (isNative) return Promise.resolve({ ok: false, error: 'native' });
    return post('/api/polar/claim', { id: String(id || '').trim() }).then(function (r) {
      if (r && r.ok && r.token) {
        var toks = readTokens();
        if (toks.indexOf(r.token) < 0) toks.push(r.token);
        writeTokens(toks);
        changed();
        return { ok: true, pass: r.pass };
      }
      return { ok: false, error: (r && r.error) || 'upstream', message: MESSAGES[r && r.error] || MESSAGES.upstream };
    }, function () { return { ok: false, error: 'network', message: MESSAGES.network }; });
  }

  // Drop tokens the server says are forged or refunded. Network errors never remove anything.
  function reverify() {
    var toks = readTokens();
    if (isNative || !toks.length) return Promise.resolve();
    return post('/api/polar/verify', { tokens: toks }).then(function (r) {
      if (!r || !r.ok || !Array.isArray(r.results) || r.results.length !== toks.length) return;
      var keep = toks.filter(function (_, i) { return r.results[i] && r.results[i].valid === true; });
      if (keep.length !== toks.length) { writeTokens(keep); changed(); }
    }, function () {});
  }

  // ---------- UI ----------
  var styleDone = false;
  function ensureStyle() {
    if (styleDone) return; styleDone = true;
    var s = document.createElement('style');
    s.textContent = '.rdp-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99999;max-width:92vw;background:#14233b;color:#fff;border:2px solid #fde047;border-radius:14px;padding:12px 16px;font:700 14px/1.35 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.4)}' +
      '.rdp-toast a{color:#fde047;margin-left:8px}' +
      '.rdp-back{position:fixed;inset:0;z-index:99998;background:rgba(10,21,38,.85);display:flex;align-items:center;justify-content:center;padding:12px}' +
      '.rdp-box{background:#fff8ec;color:#14233b;border:2px solid #14233b;border-radius:16px;padding:16px;width:100%;max-width:420px;font:600 13px/1.4 system-ui,sans-serif}' +
      '.rdp-box h3{margin:0 0 6px;font-size:16px;font-weight:900}.rdp-box input{width:100%;box-sizing:border-box;margin:10px 0 6px;padding:10px;border:2px solid #14233b;border-radius:10px;font:600 13px monospace}' +
      '.rdp-row{display:flex;gap:8px;justify-content:flex-end;margin-top:8px}.rdp-btn{border:2px solid #14233b;border-radius:10px;padding:8px 14px;font:900 13px system-ui;background:#46d27a;color:#08351a;cursor:pointer}.rdp-btn.alt{background:#fff;color:#14233b}' +
      '.rdp-err{color:#9b1c1c;min-height:1.2em;font-weight:700}';
    document.head.appendChild(s);
  }
  function toast(msg, linkText, linkHref) {
    ensureStyle();
    Array.prototype.forEach.call(document.querySelectorAll('.rdp-toast'), function (o) { o.parentNode.removeChild(o); });
    var t = document.createElement('div'); t.className = 'rdp-toast'; t.setAttribute('role', 'status');
    t.textContent = msg;
    if (linkText) { var a = document.createElement('a'); a.href = linkHref; a.textContent = linkText; t.appendChild(a); }
    document.body.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 9000);
  }
  function passName(p) { return p === 'vip' ? 'VIP Pass' : 'Pro Pass'; }

  function openRestore() {
    if (isNative && !RESTORE_IN_NATIVE) return;
    ensureStyle();
    var back = document.createElement('div'); back.className = 'rdp-back';
    var box = document.createElement('div'); box.className = 'rdp-box'; box.setAttribute('role', 'dialog');
    box.innerHTML = '<h3>Restore purchase</h3><div>Paste the checkout or order id from your Polar receipt email (or the <b>polar_checkout</b> value from the page address after you paid).</div>' +
      '<input type="text" autocomplete="off" spellcheck="false" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" aria-label="Checkout or order id"><div class="rdp-err" aria-live="polite"></div>' +
      '<div class="rdp-row"><button type="button" class="rdp-btn alt">Cancel</button><button type="button" class="rdp-btn">Restore</button></div>';
    back.appendChild(box); document.body.appendChild(back);
    var input = box.querySelector('input'), err = box.querySelector('.rdp-err'), btns = box.querySelectorAll('button');
    function close() { if (back.parentNode) back.parentNode.removeChild(back); }
    btns[0].addEventListener('click', close);
    back.addEventListener('click', function (e) { if (e.target === back) close(); });
    btns[1].addEventListener('click', function () {
      var id = input.value.trim();
      if (!UUID_RE.test(id)) { err.textContent = MESSAGES.bad_id; return; }
      err.textContent = 'Checking with Polar\u2026'; btns[1].disabled = true;
      claim(id).then(function (r) {
        btns[1].disabled = false;
        if (r.ok) { close(); toast('\u2705 ' + passName(r.pass) + ' restored. Your routes are unlocked.'); }
        else err.textContent = r.message || MESSAGES.upstream;
      });
    });
    input.focus();
  }

  // Show Buy / Restore only on the web. Anything not switched on keeps its "Coming soon" markup.
  function syncUI() {
    var web = !isNative;
    var tier = getTier();
    Array.prototype.forEach.call(document.querySelectorAll('[data-polar-buy]'), function (a) {
      var which = a.getAttribute('data-polar-buy');
      var owned = (which === 'pro' && (tier === 'pro' || tier === 'vip')) || (which === 'vip' && tier === 'vip');
      if (web) a.setAttribute('href', CHECKOUT[which]);
      a.classList.toggle('hidden', !web || owned);
      a.style.display = (!web || owned) ? 'none' : '';
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-polar-soon]'), function (b) {
      var which = b.getAttribute('data-polar-soon');
      var owned = (which === 'pro' && (tier === 'pro' || tier === 'vip')) || (which === 'vip' && tier === 'vip');
      b.style.display = (web || owned) ? 'none' : '';
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-polar-owned]'), function (b) {
      var which = b.getAttribute('data-polar-owned');
      var owned = web && ((which === 'pro' && (tier === 'pro' || tier === 'vip')) || (which === 'vip' && tier === 'vip'));
      b.style.display = owned ? '' : 'none';
    });
    Array.prototype.forEach.call(document.querySelectorAll('a[data-polar-restore], button[data-polar-restore]'), function (b) {
      b.style.display = (web || RESTORE_IN_NATIVE) ? '' : 'none';
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-polar-web]'), function (b) { b.style.display = web ? '' : 'none'; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-polar-native]'), function (b) { b.style.display = web ? 'none' : ''; });
    var badge = document.getElementById('nav-tier-badge');
    if (badge) badge.textContent = tier === 'vip' ? '\uD83D\uDC51 VIP PASS' : tier === 'pro' ? '\u2705 PRO PASS' : 'FREE PASS';
    document.documentElement.setAttribute('data-pass-tier', tier);
    document.documentElement.setAttribute('data-pass-platform', isNative ? 'native' : 'web');
  }

  function handleReturn() {
    var u;
    try { u = new URL(window.location.href); } catch (e) { return Promise.resolve(); }
    if (!u.searchParams.has('polar_checkout')) return Promise.resolve();
    var id = u.searchParams.get('polar_checkout');
    u.searchParams.delete('polar_checkout');
    try { history.replaceState(null, '', u.pathname + (u.search || '') + u.hash); } catch (e) {}
    if (isNative) return Promise.resolve();
    if (!UUID_RE.test(String(id || ''))) { toast('We couldn\u2019t read your checkout id. Use \u201CRestore purchase\u201D and paste the id from your receipt email.'); return Promise.resolve(); }
    toast('Confirming your payment with Polar\u2026');
    return claim(id).then(function (r) {
      if (r.ok) toast('\uD83C\uDF89 Thank you! Your ' + passName(r.pass) + ' is unlocked.', /play\.html/.test(location.pathname) ? '' : 'Play now \u2192', './play.html');
      else toast(r.message + ' You can also use \u201CRestore purchase\u201D.');
    });
  }

  window.RideDanfoPass = {
    isNative: isNative,
    getTier: getTier,
    claim: claim,
    openRestore: openRestore,
    refreshUI: syncUI,
    onChange: function (f) { listeners.push(f); },
    checkoutLinks: CHECKOUT
  };

  window.addEventListener('storage', function (e) { if (e.key === KEY) changed(); });
  document.addEventListener('click', function (e) {
    var r = e.target && e.target.closest && e.target.closest('[data-polar-restore]');
    if (r) { e.preventDefault(); openRestore(); }
  });
  function start() {
    syncUI();
    handleReturn().then(reverify);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
