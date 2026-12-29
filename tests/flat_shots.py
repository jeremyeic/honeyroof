#!/usr/bin/env python3
"""Pictures of the Simple view (src/flat.js) into shots/flat/. Time stands still in them, so they come out the same each time.

    ../games-ios/.venv/bin/python tests/flat_shots.py [part of a name ...]"""
import os, sys, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, 'shots', 'flat'); os.makedirs(OUT, exist_ok=True)
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
site = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=ROOT)); site.daemon_threads = True
threading.Thread(target=site.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/tests/flat.html#bar=0' % site.server_address[1]
PHONE = (390, 844, 3); FRAME = {'x': 0, 'y': 150, 'width': 390, 'height': 430}
STILL = "FLAT.test.clock(1e6);"

# name, window, javascript, clip
def shots():
    for st in ['start', 'early', 'mid', 'late', 'over']: yield 'phone-' + st, PHONE, "show('a','%s','A');FLAT.test.step(1e6)" % st, None
    for r in 'bcdefgh': yield 'roof-' + r, PHONE, "show('%s','mid','A');FLAT.test.step(1e6)" % r, FRAME
    yield 'bare-all', (1376, 1032, 1), "show('d','start','both');FLAT.test.step(1e6)", None
    for n, w in [('small', (360, 640, 3)), ('duo', (466, 678, 2)), ('duo-open', (951, 669, 2)), ('land', (844, 390, 3)), ('ipad', (834, 1194, 2)), ('ipad-wide', (1376, 1032, 1))]:
        yield 'size-' + n, w, "show('e','late','A');FLAT.test.step(1e6)", None
    yield 'both', PHONE, "show('c','late','both');FLAT.test.step(1e6)", FRAME
    yield 'home', PHONE, "FLAT.home(true);FLAT.test.step(1e6)", None
    yield 'home-wide', (1376, 1032, 1), "FLAT.home(true);FLAT.test.step(1e6)", None
    yield 'glide', PHONE, "show('c','late','A');FLAT.test.step(1e6);FLAT.look('B');FLAT.test.step(1e6+300)", FRAME
    yield 'ghost-ok', PHONE, "show('a','early','A');FLAT.ghost(hand('A',true));FLAT.test.step(1e6+1000)", FRAME
    yield 'ghost-bad', PHONE, "show('a','mid','A');FLAT.ghost(hand('A',false));FLAT.test.step(1e6+1000)", FRAME
    yield 'ghost-turn', PHONE, "show('a','early','A');{const g=hand('A',true);FLAT.ghost(g);FLAT.test.step(1e6+1000);FLAT.ghost({...g,o:(g.o+1)%4});FLAT.test.step(1e6+1035)}", FRAME
    yield 'marks', PHONE, "show('b','late','A');{const p=E.patches(S,'A'),b=S.P.A.beds;const q=i=>E.cellsAt(b[i].id,b[i].o,b[i].c);FLAT.mark([{w:'A',cells:q(0),k:'hint'},{w:'A',cells:q(2),k:'wish'},{w:'A',cells:q(4),k:'good'},{w:'A',cells:q(5),k:'bad'},...p.slice(0,2).map(c=>({w:'A',cells:c,k:'weeds'}))])};FLAT.test.step(1e6)", FRAME
    for t in [120, 260, 480, 640]: yield 'plant-%03d' % t, PHONE, "show('a','mid','A');{const j=nextWith('bed'),T=game('a')[j],f=T.fx.find(f=>f.k==='bed');FLAT.look(f.w,true);FLAT.test.step(1e6);FLAT.play(f,model(T));FLAT.test.step(1e6+%d)}" % t, FRAME
    yield 'fx-harvest', PHONE, "show('a','late','A');FLAT.test.step(1e6);FLAT.play({k:'harvest',w:'A',n:5},model(S));FLAT.test.step(1e6+400)", FRAME
    yield 'fx-rest', PHONE, "show('a','late','A');FLAT.test.step(1e6);FLAT.play({k:'rest',w:'A',n:5},model(S));FLAT.test.step(1e6+480)", FRAME
    yield 'fx-wish', PHONE, "show('a','late','A');FLAT.test.step(1e6);FLAT.play({k:'wish',w:'A',n:5},model(S));FLAT.test.step(1e6+650)", FRAME
    yield 'fx-gift', PHONE, "show('a','late','A');FLAT.test.step(1e6);FLAT.play({k:'gift',w:'A',g:'jar'},model(S));FLAT.play({k:'treat',w:'A'},model(S));FLAT.play({k:'gift',w:'B',g:'treat'},model(S));FLAT.test.step(1e6+350)", FRAME
    yield 'fx-over', PHONE, "show('a','late','A');FLAT.test.step(1e6);{const T=stateAt('a','over');FLAT.play({k:'over',win:'A'},model(T))};FLAT.test.step(1e6+1500)", FRAME
    yield 'thumbs', (430, 900, 3), "show('a','mid','A');FLAT.test.step(1e6);sheetOfThumbs(72)", None

if __name__ == '__main__':
    want = sys.argv[1:]; bad = []
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome', headless=True); size = None; pg = None
        for name, win, js, clip in shots():
            if want and not any(w in name for w in want): continue
            if size != win:
                if pg: pg.context.close()
                ctx = b.new_context(viewport={'width': win[0], 'height': win[1]}, device_scale_factor=win[2]); pg = ctx.new_page(); size = win
                pg.on('pageerror', lambda e: bad.append(str(e))); pg.on('console', lambda m: m.type == 'error' and bad.append(m.text)); 
            pg.goto('about:blank'); pg.goto(URL); pg.evaluate("()=>{%s%s}" % (STILL, js)); pg.wait_for_timeout(60)
            pg.screenshot(path=os.path.join(OUT, name + '.png'), clip=clip); print(name, flush=True)
        b.close()
    if bad: print('ERRORS', *sorted(set(bad)), sep='\n'); sys.exit(1)
