# Polar passes for the Ride Danfo web game

Pro Pass ($4.99, one-time) and VIP Pass ($9.99, one-time) are sold through Polar (org `ridedanfo`).
After paying, Polar sends the player back to the game; the game asks **our server** whether the checkout was really paid, and the server hands back a signed pass token. The browser never decides "paid" by itself.

| Pass | Polar product id | Unlocks |
| --- | --- | --- |
| Pro | `9e6296f7-4b03-4055-99ee-360433bcc62d` | Routes 4–8: Arcade Run, Ojuelegba–Yaba, Village Shuttle (countryside), Anambra, Kano (+ Turbo boost) |
| VIP | `2b5d7429-855e-4931-bfc1-1651c6b0cc2e` | Everything in Pro + Kotoka Border → Atlanta |

## How it works

```
Buy button ──► buy.polar.sh/<checkout link> ──► pays ──► https://ridedanfo.fun/?polar_checkout=<checkout id>
                                                              │
polar-pass.js  POST /api/polar/claim {id}  ──► server: GET api.polar.sh/v1/checkouts/<id> (status = succeeded?)
                                                      + GET /v1/orders/?checkout_id=<id> (not refunded?)
                                                      product id → pro | vip   (vip includes pro)
                                           ◄── { token = base64url(payload).HMAC-SHA256 }
polar-pass.js keeps the token in localStorage (rideDanfoPassTokens), unlocks routes, cleans the URL, shows a thank-you.
Every page load: POST /api/polar/verify {tokens} → forged or refunded tokens are dropped. Offline / Polar down never removes a pass.
```

- `api/polar/claim.js` takes a **checkout id or an order id** (the id on the Polar receipt), so "Restore purchase" works from either.
- `api/polar/verify.js` checks the HMAC, then re-checks refunds with Polar (cached 5 min; Polar errors never revoke).
- `api/polar/webhook.js` verifies the Standard Webhooks signature and **logs** `order.paid`. No database: unlocking does not depend on it. It is optional.
- `polar-pass.js` is the only client code (buy buttons, return handling, restore dialog). `play.html` and `index.html` use `RideDanfoPass.getTier()` instead of the old `rideDanfoTier` localStorage value, which is no longer honoured.

## Android app (Capacitor, `fun.ridedanfo.app`)

Inside the app `polar-pass.js` switches itself **off**: no Buy buttons, no prices, no Restore, no unlock, and `?polar_checkout=` is ignored. Cards keep saying "Coming soon". Detection: `window.Capacitor.isNativePlatform()` (or `getPlatform() !== 'web'`), plus the Android WebView user-agent marker `; wv)` as a fallback.

Why: Google Play requires Play Billing for digital goods sold inside an app, and linking out to another payment page from inside the app is restricted. I was not sure Play allows *redeeming* a web purchase inside the app either, so I took the safe route and hid Restore in the app too (flag `RESTORE_IN_NATIVE = false` at the top of `polar-pass.js`). Selling passes in the app later means adding Play Billing (e.g. RevenueCat). Read the current Play Payments policy before flipping that flag.

## What Victor must do (nothing below has been done)

1. **Polar access token**: Polar → org `ridedanfo` → Settings → Developers → *New token*, scopes `checkouts:read` and `orders:read`. Put it in Vercel as `POLAR_ACCESS_TOKEN`.
2. **Signing secret**: generate 32+ random characters (`openssl rand -hex 32`) → Vercel `PASS_SIGNING_SECRET`.
3. **Vercel env vars** (project `ride-danfo`, Production + Preview): `POLAR_ACCESS_TOKEN`, `PASS_SIGNING_SECRET`, and `POLAR_WEBHOOK_SECRET` if you add the webhook. See `.env.example`. Redeploy after adding them.
4. **Success URL on both checkout links** (Polar → Products/Checkout links → edit link): `https://ridedanfo.fun/?polar_checkout={CHECKOUT_ID}`. Polar replaces `{CHECKOUT_ID}`. Without it, players still land back nowhere and must use *Restore purchase*.
5. **Webhook (optional)**: Polar → Settings → Webhooks → add endpoint `https://ridedanfo.fun/api/polar/webhook`, format Raw, event `order.paid` (more are ignored), copy the secret → `POLAR_WEBHOOK_SECRET`. Check Vercel logs for `[polar/webhook] order.paid`. Don't use a URL that redirects (www ↔ apex): Polar doesn't follow redirects.
6. **Domain**: `ridedanfo.fun` must serve the site directly (no redirect) so the success URL and webhook land on the functions.
7. Do this **before** pressing *Submit for review* on Polar, so reviewers see a purchase that actually unlocks routes.

## How to test

Offline (no Polar account needed, Polar is mocked):

```bash
node --test tests/polar/api.test.js                 # 17 handler tests: paid/unpaid/refunded/forged/webhook signatures
node tests/polar/dev-server.js 3111 &               # static site + real handlers + mock Polar on http://127.0.0.1:3111
python3 tests/polar/browser_test.py                 # Playwright run: buy buttons, return URL, restore, forged token, Capacitor mode
```
Mock checkout ids: `11111111-1111-4111-8111-111111111111` (paid Pro), `22222222-2222-4222-8222-222222222222` (paid VIP), `33333333-3333-4333-8333-333333333333` (open/unpaid).

On a Vercel **preview** deploy with the env vars set (best real test, use Polar's sandbox: set `POLAR_API_BASE=https://sandbox-api.polar.sh`, a sandbox token and sandbox product ids):
1. Open `/?polar_checkout=<a real paid checkout id>` → thank-you toast, badge shows PRO/VIP, URL cleaned.
2. `curl -X POST https://<preview>/api/polar/claim -H 'content-type: application/json' -d '{"id":"<unpaid checkout id>"}'` → `402 not_paid`.
3. Open play.html → Routes: Pro routes show DRIVE; Kotoka stays locked until VIP.
4. Refund the order in Polar, reload → the pass disappears (Verify re-checks refunds).
5. From the Polar dashboard, send a test `order.paid` webhook → 202 and a log line.

## Known limits (be honest with yourself)

- It is a static client game: a determined player can edit the JS or storage to unlock routes locally. The server check stops forged/unpaid claims and drops them on the next online load; it cannot make client-only gating tamper-proof.
- A checkout/order id works for whoever has it. Receipts are private, so this is fine, but a shared id can unlock several browsers.
- Tokens don't expire. Rotating `PASS_SIGNING_SECRET` invalidates all of them.
- `partially_refunded` orders are treated as not paid (pass dropped).
- The `rp_*` routes (Jamestown, Aburi, Lenox, Tennessee, Texas) are free in the current code, so VIP currently adds only Kotoka → Atlanta over Pro. The old copy (all 14 legs, music and voices) wasn't gated in code, so I removed it from the cards.
