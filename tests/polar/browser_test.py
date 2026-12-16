"""Browser checks against the local dev server (static site + real handlers + mock Polar).
Run: node tests/polar/dev-server.js 3111 &  python3 tests/polar/browser_test.py
Needs: pip playwright + a Chromium. Screenshots go to /workspace/ridedanfo/screens-polar/."""
import json, sys, re
from playwright.sync_api import sync_playwright
B = 'http://127.0.0.1:3111'
OUT = '/workspace/ridedanfo/screens-polar/'
PRO = '11111111-1111-4111-8111-111111111111'; VIP = '22222222-2222-4222-8222-222222222222'
OPEN = '33333333-3333-4333-8333-333333333333'; PRO_ORDER = '66666666-6666-4666-8666-666666666666'
fails = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (' -> ' + str(extra) if extra != '' else ''))
    if not cond: fails.append(name)

def visible(page, sel):
    el = page.query_selector(sel)
    return bool(el and el.is_visible())

def open_routes(page):
    try: page.click('#cs-start', timeout=3000); page.wait_for_timeout(500)
    except Exception: pass
    page.evaluate("document.getElementById('btn-routes').click()")
    page.wait_for_selector('#routes-list button[data-ch]', state='attached')
    rows = page.evaluate("""() => [...document.querySelectorAll('#routes-list > div')].map(r => ({
        title: r.querySelector('.font-black').textContent.trim(), btn: r.querySelector('button[data-ch]').textContent.trim()}))""")
    return rows

def shots(page, prefix):
    page.evaluate("[...document.querySelectorAll('#routes-list > div')].find(r => r.textContent.includes('Arcade Run')).scrollIntoView({block:'start'})")
    page.wait_for_timeout(300); page.screenshot(path=OUT + prefix + 'a-routes-arcade-onward.png')
    page.evaluate("[...document.querySelectorAll('#routes-list > div')].find(r => r.textContent.includes('Kotoka Border')).scrollIntoView({block:'center'})")
    page.wait_for_timeout(300); page.screenshot(path=OUT + prefix + 'b-routes-kotoka.png')

def state(rows, key):
    for r in rows:
        if key in r['title']: return r['btn']
    return None

ROUTES = {'arcade': 'Arcade Run', 'yaba': 'Ojuelegba-Yaba', 'countryside': 'Village Shuttle', 'anambra': 'Anambra Run', 'kano': 'Kano Run', 'kotoka': 'Kotoka Border'}

with sync_playwright() as p:
    br = p.chromium.launch(args=['--no-sandbox'])
    def newpage(native=False, w=1280, h=900, mobile=False):
        ctx = br.new_context(viewport={'width': w, 'height': h}, service_workers='block')
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: print('PAGEERROR', e))
        if native: pg.add_init_script("window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android' };")
        return ctx, pg

    # 1. web home: buy buttons visible and pointing at the checkout links
    ctx, pg = newpage()
    pg.goto(B + '/index.html#pricing'); pg.wait_for_timeout(500)
    check('web: Pro buy button visible', visible(pg, '[data-polar-buy=pro]'))
    check('web: VIP buy button visible', visible(pg, '[data-polar-buy=vip]'))
    check('web: Pro href', pg.get_attribute('[data-polar-buy=pro]', 'href').endswith('polar_cl_l27BRLwvi1bw1MAYkCfDc69f5hq5ElestZvMn2UeMyR'))
    check('web: VIP href', pg.get_attribute('[data-polar-buy=vip]', 'href').endswith('polar_cl_QZHIpVrxmNxiFFbgT09hkL2XRe9R3RigitRck3cNdGj'))
    check('web: Coming soon hidden', not any(pg.locator('[data-polar-soon]').nth(i).is_visible() for i in range(pg.locator('[data-polar-soon]').count())))
    check('web: Restore link visible', visible(pg, 'a[data-polar-restore]'))
    pg.locator('#pricing').scroll_into_view_if_needed(); pg.wait_for_timeout(300)
    pg.locator('#pricing').screenshot(path=OUT + '01-web-pass-cards.png')
    ctx.close()

    # 2. Pro purchase returns to /?polar_checkout=<id>
    ctx, pg = newpage()
    pg.goto(B + '/?polar_checkout=' + PRO); pg.wait_for_selector('.rdp-toast'); pg.wait_for_timeout(1500)
    check('pro: URL cleaned', 'polar_checkout' not in pg.url, pg.url)
    toks = json.loads(pg.evaluate("localStorage.getItem('rideDanfoPassTokens')") or '[]')
    check('pro: one token stored', len(toks) == 1)
    check('pro: badge says PRO', 'PRO PASS' in pg.inner_text('#nav-tier-badge'))
    check('pro: toast shown', 'Pro Pass is unlocked' in pg.inner_text('.rdp-toast'), pg.inner_text('.rdp-toast'))
    check('pro: owned label visible, buy hidden', visible(pg, '[data-polar-owned=pro]') and not visible(pg, '[data-polar-buy=pro]') and visible(pg, '[data-polar-buy=vip]'))
    pg.screenshot(path=OUT + '02-pro-after-purchase-home.png')
    pg.locator('#pricing').scroll_into_view_if_needed(); pg.locator('#pricing').screenshot(path=OUT + '03-pro-owned-cards.png')
    pg.goto(B + '/play.html'); pg.wait_for_timeout(2500)
    rows = open_routes(pg)
    res = {k: state(rows, v) for k, v in ROUTES.items()}
    print('   pro routes:', res)
    check('pro: Pro routes DRIVE', all(res[k] in ('DRIVE', 'DRIVING') for k in ['arcade','yaba','countryside','anambra','kano']))
    check('pro: Kotoka (VIP) locked', res['kotoka'] and 'VIP' in res['kotoka'])
    shots(pg, '04')
    ctx.close()

    # 3. VIP
    ctx, pg = newpage()
    pg.goto(B + '/?polar_checkout=' + VIP); pg.wait_for_selector('.rdp-toast'); pg.wait_for_timeout(1500)
    check('vip: badge says VIP', 'VIP PASS' in pg.inner_text('#nav-tier-badge'))
    check('vip: both owned', visible(pg, '[data-polar-owned=vip]') and visible(pg, '[data-polar-owned=pro]'))
    pg.locator('#pricing').scroll_into_view_if_needed(); pg.locator('#pricing').screenshot(path=OUT + '05-vip-owned-cards.png')
    pg.goto(B + '/play.html'); pg.wait_for_timeout(2500)
    rows = open_routes(pg); res = {k: state(rows, v) for k, v in ROUTES.items()}
    print('   vip routes:', res)
    check('vip: all routes DRIVE', all(v in ('DRIVE', 'DRIVING') for v in res.values()))
    shots(pg, '06')
    ctx.close()

    # 4. unpaid checkout rejected
    ctx, pg = newpage()
    pg.goto(B + '/?polar_checkout=' + OPEN); pg.wait_for_function("document.querySelector('.rdp-toast') && /paid/i.test(document.querySelector('.rdp-toast').textContent) && !/Confirming/.test(document.querySelector('.rdp-toast').textContent)", timeout=8000)
    check('unpaid: no token stored', (pg.evaluate("localStorage.getItem('rideDanfoPassTokens')") or '[]') == '[]')
    check('unpaid: still FREE', 'FREE PASS' in pg.inner_text('#nav-tier-badge'))
    pg.screenshot(path=OUT + '07-unpaid-rejected.png')
    ctx.close()
    # literal {CHECKOUT_ID} (success URL not substituted)
    ctx, pg = newpage()
    pg.goto(B + '/?polar_checkout=%7BCHECKOUT_ID%7D'); pg.wait_for_selector('.rdp-toast'); pg.wait_for_timeout(500)
    check('placeholder id: friendly error, still free', 'Restore purchase' in pg.inner_text('.rdp-toast') and 'FREE PASS' in pg.inner_text('#nav-tier-badge'))
    ctx.close()

    # 5. forged token planted in localStorage is dropped after verify
    ctx, pg = newpage()
    pg.goto(B + '/index.html')
    import base64
    def b64(s): return base64.urlsafe_b64encode(s.encode()).decode().rstrip('=')
    forged = b64(json.dumps({'v': 1, 'pass': 'vip', 'checkout_id': PRO, 'iat': 1})) + '.' + b64('not-a-real-signature')
    pg.evaluate("t => localStorage.setItem('rideDanfoPassTokens', JSON.stringify([t]))", forged)
    pg.goto(B + '/index.html'); pg.wait_for_timeout(1500)
    check('forged: removed from storage after server verify', json.loads(pg.evaluate("localStorage.getItem('rideDanfoPassTokens')")) == [])
    check('forged: back to FREE', 'FREE PASS' in pg.inner_text('#nav-tier-badge'))
    # legacy tier key is ignored
    pg.evaluate("localStorage.setItem('rideDanfoTier','vip')"); pg.goto(B + '/play.html'); pg.wait_for_timeout(2000)
    rows = open_routes(pg)
    check('legacy rideDanfoTier=vip no longer unlocks', 'PRO' in (state(rows, 'Arcade Run') or '') or '🔒' in (state(rows, 'Arcade Run') or ''), state(rows, 'Arcade Run'))
    ctx.close()

    # 6. restore purchase by order id (receipt)
    ctx, pg = newpage()
    pg.goto(B + '/index.html#pricing'); pg.wait_for_timeout(400)
    pg.click('a[data-polar-restore]'); pg.wait_for_selector('.rdp-box')
    pg.screenshot(path=OUT + '08-restore-dialog.png')
    pg.fill('.rdp-box input', 'not an id'); pg.click('.rdp-box .rdp-btn:not(.alt)'); pg.wait_for_timeout(200)
    check('restore: junk id error', 'checkout or order id' in pg.inner_text('.rdp-err'))
    pg.fill('.rdp-box input', OPEN); pg.click('.rdp-box .rdp-btn:not(.alt)'); pg.wait_for_timeout(800)
    check('restore: unpaid id error', 'paid' in pg.inner_text('.rdp-err').lower(), pg.inner_text('.rdp-err'))
    pg.fill('.rdp-box input', PRO_ORDER); pg.click('.rdp-box .rdp-btn:not(.alt)'); pg.wait_for_timeout(1000)
    check('restore: order id unlocks Pro', 'PRO PASS' in pg.inner_text('#nav-tier-badge') and not visible(pg, '.rdp-box'))
    ctx.close()

    # 7. Capacitor native: buttons hidden, Coming soon stays, no unlock even with a valid token / return URL
    ctx, pg = newpage(native=True)
    pg.goto(B + '/index.html#pricing'); pg.wait_for_timeout(500)
    check('native: buy buttons hidden', not visible(pg, '[data-polar-buy=pro]') and not visible(pg, '[data-polar-buy=vip]'))
    check('native: Coming soon visible', visible(pg, 'button[data-polar-soon=pro]') and visible(pg, 'button[data-polar-soon=vip]'))
    check('native: restore + prices hidden', not visible(pg, 'a[data-polar-restore]') and not visible(pg, 'div[data-polar-web]'))
    check('native: html marked native', pg.get_attribute('html', 'data-pass-platform') == 'native')
    pg.locator('#pricing').scroll_into_view_if_needed(); pg.locator('#pricing').screenshot(path=OUT + '09-native-capacitor-cards.png')
    pg.goto(B + '/?polar_checkout=' + VIP); pg.wait_for_timeout(1500)
    check('native: ?polar_checkout ignored (no token, FREE, URL cleaned)', (pg.evaluate("localStorage.getItem('rideDanfoPassTokens')") or '[]') == '[]' and 'FREE PASS' in pg.inner_text('#nav-tier-badge') and 'polar_checkout' not in pg.url)
    pg.goto(B + '/play.html'); pg.wait_for_timeout(2500)
    try: pg.click('#cs-start', timeout=3000); pg.wait_for_timeout(500)
    except Exception: pass
    pg.evaluate("document.getElementById('btn-routes').click()"); pg.wait_for_timeout(300)
    # open the paywall modal through a locked route
    pg.evaluate("document.querySelector('#routes-list button[data-ch].bg-amber-300').click()"); pg.wait_for_timeout(400)
    check('native: play.html paywall shows Coming soon, no Buy', visible(pg, '#paywall-modal button[data-polar-soon=pro]') and not visible(pg, '#paywall-modal [data-polar-buy=pro]'))
    pg.screenshot(path=OUT + '10-native-play-paywall.png')
    ctx.close()
    # native via Android WebView user agent only (no Capacitor object)
    ctx = br.new_context(user_agent='Mozilla/5.0 (Linux; Android 14; Redmi 14C Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36', service_workers='block')
    pg = ctx.new_page(); pg.goto(B + '/index.html#pricing'); pg.wait_for_timeout(500)
    check('webview UA (no Capacitor object): buy buttons hidden', not visible(pg, '[data-polar-buy=pro]') and visible(pg, 'button[data-polar-soon=pro]'))
    ctx.close()

    # 8. play.html paywall on web (buy buttons in the modal)
    ctx, pg = newpage()
    pg.goto(B + '/play.html'); pg.wait_for_timeout(2500)
    try: pg.click('#cs-start', timeout=3000); pg.wait_for_timeout(500)
    except Exception: pass
    pg.evaluate("document.getElementById('btn-routes').click()"); pg.wait_for_timeout(300)
    pg.evaluate("document.querySelector('#routes-list button[data-ch].bg-amber-300').click()"); pg.wait_for_timeout(400)
    check('web: play.html paywall shows Buy buttons', visible(pg, '#paywall-modal [data-polar-buy=pro]') and visible(pg, '#paywall-modal [data-polar-buy=vip]') and not visible(pg, '#paywall-modal button[data-polar-soon=pro]'))
    pg.screenshot(path=OUT + '11-web-play-paywall.png')
    ctx.close()
    br.close()
print('\nFAILED:' if fails else '\nALL PASSED', fails)
sys.exit(1 if fails else 0)
