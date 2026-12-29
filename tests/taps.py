#!/usr/bin/env python3
"""Whole games with real touches only (no calls into the game): cards tapped and dragged, beds turned, flipped, slid and planted.
taps.py [size ...]   sizes: phone small land duo ipad desk; add -flat for the simple view, -wk for Safari's engine (mouse there). GAMES=1"""
import functools, http.server, os, random, sys, threading, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
site = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT)); threading.Thread(target=site.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{site.server_address[1]}/index.html'
sys.path.insert(0, os.path.join(ROOT, '..', 'games-ios', 'tests', 'desktop'))
from screens import webkit
SIZES = {'phone': (390, 844), 'small': (375, 667), 'land': (844, 390), 'duo': (951, 669), 'ipad': (834, 1194), 'desk': (1440, 900)}
FAILS = []
def check(n, ok, d=''): print(('ok   ' if ok else 'FAIL ') + n + ('' if ok else f'  {d}'), flush=True); ok or FAILS.append(n)
class Hand:
    def __init__(s, pg, touch): s.p, s.touch = pg, touch; s.c = pg.context.new_cdp_session(pg) if touch else None
    def t(s, k, *q): s.c.send('Input.dispatchTouchEvent', {'type': 'touch' + k, 'touchPoints': [{'x': x, 'y': y, 'id': 1} for x, y in q]})
    def tap(s, x, y):
        if s.touch: s.t('Start', (x, y)); time.sleep(.03); s.t('End')
        else: s.p.mouse.click(x, y)
    def drag(s, x, y, u, v, n=9):
        if not s.touch: s.p.mouse.move(x, y); s.p.mouse.down(); s.p.mouse.move(u, v, steps=n); time.sleep(.05); s.p.mouse.up(); return
        s.t('Start', (x, y)); time.sleep(.03)
        for i in range(1, n + 1): s.t('Move', (x + (u - x) * i / n, y + (v - y) * i / n)); time.sleep(.016)
        time.sleep(.06); s.t('End')
def game(b, size, flat, touch, seed):
    w, h = SIZES[size]; rnd = random.Random(seed); ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, service_workers='block'); errs = []
    ctx.add_init_script("localStorage.setItem('honeyroof.prefs','{\"fast\":true,\"seen\":{\"intro\":1},\"fx\":false,\"music\":false,\"view\":\"%s\",\"roof\":\"%s\"}')" % ('flat' if flat else 'garden', rnd.choice('abcdefgh')))
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e) + (e.stack or '')[:300])); pg.goto(URL); pg.wait_for_function('()=>!!window.__HR'); H = Hand(pg, touch); used = {}
    ev = lambda x: pg.evaluate('()=>{const X=window.__HR;return ' + x + '}')
    def wait(x, t=20):
        try: pg.wait_for_function('()=>{const X=window.__HR;return !!(' + x + ')}', timeout=t * 1000); return True
        except Exception: return False
    def at(q):      # the middle of something on the page, if a finger would really meet it there
        return pg.evaluate("""q=>{ const e=[...document.querySelectorAll(q)].find(e=>e.offsetParent); if(!e) return null; e.scrollIntoView({block:'nearest',inline:'nearest'}); const r=e.getBoundingClientRect(), x=r.left+r.width/2, y=r.top+r.height/2, h=document.elementFromPoint(x,y); return h&&(e===h||e.contains(h)||h.contains(e))?[x,y]:['hidden by '+(h?h.id||h.className||h.tagName:'nothing'),r.left,r.top,r.width,r.height]; }""", q)
    def press(q, why=''):
        p = at(q)
        if not p or isinstance(p[0], str): check(f'{size}: {q} can be pressed {why}', False, p); return False
        H.tap(*p); time.sleep(.05); return True
    spot = lambda r, k: pg.evaluate('([r,k])=>{const X=window.__HR,p=X.WD.at(X.ui.sel.w,r,k);return p&&[p.x,p.y,p.s]}', [r, k])
    press('[data-act=local]'); wait('X.live()'); time.sleep(.6); n = miss = slow = 0; t0 = time.time()
    while not ev('!!X.S.over') and n < 90 and len(FAILS) < 6:
        if not wait('X.S.over||X.live()&&!X.playing'): check(f'{size}: the next turn comes', False); break
        if ev('!!X.S.over'): break
        a = ev('X.AI.choose(X.S,0)'); k0 = ev('X.G.moves.length'); time.sleep(.12)
        if a['t'] == 'rest': press('[data-act=rest]'); used['rest'] = 1
        elif a['t'] == 'pot': c = a['c']; p = spot(c // 9 + .5, c % 9 + .5); H.tap(*p[:2]); used['pot'] = 1; time.sleep(.05); ok = ev(f'X.ui.sel&&X.ui.sel.c==={c}'); check(f'{size}: a tap puts the pot on its square', ok, (c, ev('X.ui.sel'))) if not ok else None
        else:
            i = a['i']; b_ = ev(f'(()=>{{const id=X.E.stall(X.S,{i}),w=X.E.BEDS[id].way[{a["o"]}];return [id,w.h,w.w]}})()'); fr, fk = a['c'] // 9 + b_[1] / 2, a['c'] % 9 + b_[2] / 2; card = f'#mk .bed[data-id="{b_[0]}"]'
            fresh = ev(f'!(X.ui.sel&&X.ui.sel.id==={b_[0]})'); way = rnd.choice(['tap', 'slide', 'card'])
            if fresh: press(card)
            if not wait(f'X.ui.sel&&X.ui.sel.id==={b_[0]}', 3): check(f'{size}: a tap on a card picks it up', False, (b_, ev('X.ui.sel'), pg.inner_text('#say'))); break
            if (ev('X.ui.sel.o') > 3) != (a['o'] > 3): press('[data-act=flipbed]'); used['flip'] = 1
            for _ in range(4):
                if ev('X.ui.sel.o') == a['o']: break
                press('[data-act=turnbed]'); used['turn'] = 1
            if ev('X.ui.sel.o') != a['o']: check(f'{size}: turning reaches every way', False, (ev('X.ui.sel.o'), a)); break
            for tries in range(4):
                if ev(f'X.ui.sel.c==={a["c"]}&&X.ui.sel.ok'): break
                time.sleep(.05); to = spot(fr, fk); s = ev('X.ui.sel'); on = pg.evaluate('([r,k])=>{const X=window.__HR,s=X.ui.sel,l=X.E.cellsAt(s.id,s.o,s.c)||[];return l.some(c=>Math.abs(Math.floor(c/9)+.5-r)<.8&&Math.abs(c%9+.5-k)<.8)}', [fr, fk])
                m = way if not tries else 'slide' if on else 'tap'
                if m == 'card' and not (touch and size in ('ipad', 'land')) and at(card) and not isinstance(at(card)[0], str): p = at(card); up = 1.6 * to[2] if touch else 0; H.drag(p[0], p[1], to[0], to[1] + up); used['drag from the market'] = 1
                elif m == 'tap' and not on: H.tap(*to[:2]); used['tap a place'] = 1
                else:
                    c0 = pg.evaluate('()=>{const X=window.__HR,s=X.ui.sel;return (X.E.cellsAt(s.id,s.o,s.c)||[])[0]}'); r0, k0_ = c0 // 9 + .5, c0 % 9 + .5; p, q = spot(r0, k0_), spot(r0 + fr - s['fr'], k0_ + fk - s['fk']); H.drag(p[0], p[1], q[0], q[1]); used['slide it'] = 1
                time.sleep(.08); miss += tries > 0
            s = ev('X.ui.sel')
            if not s or s['c'] != a['c'] or not s['ok']: check(f'{size}: the bed lands where the finger puts it', False, (way, s, a, fr, fk, ev('X.WD.at(X.ui.sel.w,0,0)'))); break
        time.sleep(.05); press('#acts [data-act=go]'); n += 1
        if not wait(f'X.G.moves.length>{k0}', 4): check(f'{size}: the button does it', False, (a, ev('X.ui.sel'), pg.inner_text('#acts'))); break
        if rnd.random() < .08:
            wait('!X.playing'); time.sleep(.1); h = ev('X.G.moves.length')
            if at('#acts [data-act=undo]') and press('#acts [data-act=undo]'): used['undo'] = 1; check(f'{size}: Undo', wait(f'X.G.moves.length>{h}', 4)) if not wait(f'X.G.moves.length>{h}', 4) else None
    over = ev('!!X.S.over'); end = over and wait('document.querySelector(".fin")', 12); check(f'{size}{" flat" if flat else ""}{"" if touch else " mouse"}: a whole game by hand', over and end and not errs, (n, errs[:2])); print(f'     {n} turns, {miss} placed again, {time.time() - t0:.0f} s; used: {", ".join(sorted(used))}', flush=True)
    if errs: print('     ', errs[:3])
    ctx.close()
if __name__ == '__main__':
    want = sys.argv[1:] or ['phone', 'small', 'land', 'duo', 'ipad', 'desk', 'phone-flat', 'phone-wk']
    with sync_playwright() as p:
        ch = wk = None
        for x in want:
            z, *o = x.split('-')
            if 'wk' in o: wk = wk or webkit(p); br = wk
            else: ch = ch or p.chromium.launch(channel='chrome', args=['--use-angle=metal', '--enable-gpu']); br = ch
            for g in range(int(os.environ.get('GAMES', '1'))):
                try: game(br, z, 'flat' in o, 'wk' not in o and z != 'desk', hash_ := sum(map(ord, x)) * 31 + g)
                except Exception as e: check(f'{x} ran to the end', False, repr(e)[:600])
    print('all passed' if not FAILS else f'{len(FAILS)} failed: {FAILS}'); sys.exit(bool(FAILS))
