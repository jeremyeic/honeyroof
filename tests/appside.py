#!/usr/bin/env python3
"""What the app Pocket Table asks of a game (games-ios/docs/LAYOUT.md: games in progress, opening one of them) and the website without internet."""
import functools, http.server, os, shutil, sys, tempfile, threading
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(R, '..', 'games-ios', 'tests', 'desktop')); import screens as SC
T = tempfile.mkdtemp(prefix='hr-'); fails = []; hits = []
for f in os.listdir(R):
    if f.endswith(('.png', '.html', '.js', '.webmanifest')): shutil.copy(os.path.join(R, f), T)
def check(n, ok, d=''): print(('ok   ' if ok else 'FAIL ') + n + ('' if ok else f'  {d}'), flush=True); ok or fails.append(n)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self): hits.append(self.path); super().do_GET()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=T)); threading.Thread(target=srv.serve_forever, daemon=True).start(); U = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
P0 = "localStorage.getItem('honeyroof.prefs')||localStorage.setItem('honeyroof.prefs','{\"fast\":true,\"view\":\"flat\",\"fx\":false,\"music\":false,\"seen\":{\"intro\":1}}');"
PLAY = "async k=>{const H=__HR,w=m=>new Promise(r=>setTimeout(r,m));let n=0;while(n<k&&!H.S.over){if(H.playing||!H.live()){await w(20);continue;}H.act(H.AI.choose(H.S,1));n++;await w(20);}while(H.playing||!H.S.over&&!H.live())await w(30);await w(500);return H.G.gid;}"     # to my own turn: a computer left thinking moves when its game is opened again, a real change
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome'); c = SC.context(b, 'iphone', service_workers='block'); c.add_init_script("if(!/applist/.test(location.search)){" + P0 + "}"); c.route('**/*', lambda r: r.continue_() if '127.0.0.1' in r.request.url else r.abort()); errs = []
    pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(U); pg.wait_for_function('()=>window.__HR'); pg.wait_for_timeout(400); L = SC.sent(pg, 'ongoing'); check('with no games the app is told so', L and L[-1][1]['list'] == [], L)
    pg.evaluate("__HR.DO.solo({l:1})"); g1 = pg.evaluate(PLAY, 4); pg.evaluate("__HR.DO.home()"); pg.evaluate("__HR.DO.local()"); g2 = pg.evaluate(PLAY, 3); pg.wait_for_timeout(500); L = SC.sent(pg, 'ongoing')[-1][1]['list']; print('    ', L)
    check('both games are listed, the newest first', [x['id'] for x in L] == [g2, g1]); check('each says who, how far and how', all(x['title'] and x['detail'] and x['mode'] and x['at'] for x in L) and [x['mode'] for x in L] == ['One device', 'Vs computer'], L); check('and whose turn, but not on one device', 'turn' not in L[0] and L[1].get('turn') is True, L)
    pg.evaluate("__HR.DO.settings()"); check('the app can open one of them', pg.evaluate(f"__openSaved('{g1}')") is True and pg.evaluate("__HR.G.gid") == g1 and pg.evaluate("!__HR.ui.home&&!__HR.ui.sheet")); check('an unknown one says no', pg.evaluate("__openSaved('zzzzz')") is False)
    q = c.new_page(); q.on('pageerror', lambda e: errs.append('open: ' + str(e))); q.goto(U + '?open=' + g2); q.wait_for_function('()=>window.__HR'); check('and so can the address', q.evaluate("__HR.G&&__HR.G.gid") == g2); q.close()
    q = c.new_page(); store = pg.evaluate("JSON.stringify(localStorage)"); q.add_init_script("window.__raf=0;const r=requestAnimationFrame;window.requestAnimationFrame=f=>{__raf++;return r(f)};window.__ws=0;const W=WebSocket;window.WebSocket=function(...a){__ws++;return new W(...a)};window.__ac=0;const A=window.AudioContext;window.AudioContext=function(){__ac++;return new A()}")
    q.on('pageerror', lambda e: errs.append('applist: ' + str(e))); q.goto(U + '?applist=1'); q.wait_for_timeout(900); L2 = SC.sent(q, 'ongoing'); check('the hidden list page posts the same list once', len(L2) == 1 and [x['id'] for x in L2[0][1]['list']] == [g2, g1], L2); check('and does nothing else', q.evaluate("[__raf,__ws,__ac,typeof __HR,document.querySelectorAll('#home *').length]") == [0, 0, 0, 'undefined', 0] and q.evaluate("JSON.stringify(localStorage)") == store, q.evaluate("[__raf,__ws,__ac,typeof __HR,document.querySelectorAll('#home *').length]")); q.close()
    pg.evaluate(f"__openSaved('{g2}')"); pg.evaluate(PLAY, 99); pg.wait_for_timeout(700); check('a finished game leaves the list', [x['id'] for x in SC.sent(pg, 'ongoing')[-1][1]['list']] == [g1]); check('no page errors in the app', not errs, errs[:3]); c.close()
    # offline
    c = b.new_context(viewport={'width': 393, 'height': 852}, has_touch=True); c.add_init_script(P0); c.route('**/*', lambda r: r.continue_() if '127.0.0.1' in r.request.url else r.abort()); errs = []; pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(U); pg.wait_for_function("navigator.serviceWorker&&navigator.serviceWorker.controller||new Promise(r=>navigator.serviceWorker.ready.then(()=>setTimeout(()=>r(1),800)))", timeout=20000); pg.reload(); pg.wait_for_timeout(800)
    srv.shutdown(); srv.server_close(); pg.reload(); pg.wait_for_function('()=>window.__HR', timeout=15000); check('the page opens with the server gone', pg.locator('[data-act=local]').count() == 1); pg.evaluate("__HR.DO.setView&&0;__HR.setView('garden');__HR.DO.solo({l:0})"); pg.evaluate(PLAY, 99); check('and a whole game can be played, 3D town included', pg.evaluate("!!__HR.S.over") and not errs, errs[:3]); b.close()
shutil.rmtree(T); print('all passed' if not fails else f'{len(fails)} failed: {fails}'); sys.exit(bool(fails))
