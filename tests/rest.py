#!/usr/bin/env python3
"""A game nobody touches must not keep drawing: it slows down after 20 seconds and rests after a minute, in both views, and comes back at once with a touch or a move.
The wait is not sat out: age() tells the view how long ago the last thing happened. 'real' also waits it out once, in a game between two devices. rest.py [garden|flat] [real]
HR_SITE=folder tests the site in another folder."""
import functools, http.server, os, sys, threading, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(ROOT, 'tests'))
from mock_relay import serve_relay
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
site = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=os.environ.get('HR_SITE') or ROOT)); threading.Thread(target=site.serve_forever, daemon=True).start(); rel = serve_relay(0); bad = []
def ok(n, v, d=''): print('ok  ' if v else 'FAIL', n, '' if v else d, flush=True); v or bad.append(n)
# n: pictures on the page's own canvas, r: calls for a next frame, twice: two pictures in one frame, the second asked for before the first was drawn (two loops side by side)
COUNT = """window.__n=0;window.__r=0;window.__twice=0;{let d=0,at=-1,rs=0;for(const [c,l] of [[window.WebGL2RenderingContext,['clear']],[window.CanvasRenderingContext2D,['fillRect','drawImage']]]) for(const f of l){const o=c.prototype[f];c.prototype[f]=function(...a){if(this.canvas.id==='view')d++;return o.apply(this,a);}}
const q=window.requestAnimationFrame;window.requestAnimationFrame=f=>{const k=++__r;return q(t=>{const a=d,r=__r;f(t);if(d>a){__n++;if(t===at&&k<=rs)__twice++;at=t;rs=r;}});};}
window.__hold=false;window.__kept=[];{const o=window.setTimeout;window.setTimeout=(f,ms,...a)=>__hold&&typeof f==='function'&&String(f).includes('commit(P.encode(job.best))')?(__kept.push(f),0):o(f,ms,...a);}      // __hold: the computer waits with its move
window.__age=ms=>{const w=__HR.WD,t=w._t||w.test;if(t.age)t.age(ms);};window.__hide=h=>{Object.defineProperty(document,'hidden',{get:()=>h,configurable:true});document.dispatchEvent(new Event('visibilitychange'));};
window.__shown=()=>{const H=__HR,T=H.WD._t,g=w=>H.S.P[w].beds.length;return T?['A','B'].every(w=>T.HS[w].P.beds.length===g(w)):!H.WD.test.busy();};"""
class Dev:
    def __init__(s, b, view):
        s.ctx = b.new_context(viewport={'width': 393, 'height': 852}, service_workers='block'); s.errs = []; s.p = s.ctx.new_page(); s.p.on('pageerror', lambda e: s.errs.append(str(e)))
        s.p.add_init_script(COUNT + f"self.__RELAY='http://127.0.0.1:{rel.server_address[1]}';localStorage.getItem('honeyroof.prefs')||localStorage.setItem('honeyroof.prefs','{{\"seen\":{{\"intro\":1}},\"view\":\"{view}\",\"fx\":false,\"music\":false}}')")
        s.p.goto(f'http://127.0.0.1:{site.server_address[1]}/index.html'); s.p.wait_for_function('()=>!!window.__HR'); s.nap(4000)
    def ev(s, x): return s.p.evaluate('()=>{const X=window.__HR;return ' + x + '}')
    def nap(s, ms): s.p.wait_for_timeout(ms)
    def until(s, x, t=10):
        try: s.p.wait_for_function('()=>{const X=window.__HR;return !!(' + x + ')}', timeout=t * 1000); return True
        except Exception: return False
    def rate(s, ms=2000): a, t = s.ev('[__n,__r]'), time.time(); s.nap(ms); z, k = s.ev('[__n,__r]'), time.time() - t; return round((z[0] - a[0]) / k, 1), round((z[1] - a[1]) / k, 1)      # pictures, calls for a frame
    def old(s, sec=65): s.ev(f'__age({sec * 1000})'); s.nap(1300)
    def wakes(s, n, do):
        """From rest: nothing is drawn, then do() brings the picture back within a fifth of a second"""
        s.old(); z = s.rate(500); a = s.ev('__n'); do(); s.nap(200); k = s.ev('__n') - a; r = s.rate(1000); ok(n, z == (0, 0) and k > 0 and r[0] > 8, (z, k, r))
    def touch(s): s.p.mouse.move(200, 300); s.p.mouse.move(205, 305)

with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
    for v in [x for x in ('garden', 'flat') if x in sys.argv] or ('garden', 'flat'):
        d = Dev(b, v); air = 'X.WD._t?X.WD._t.U.uT.value:(X.WD.test.air||0)/1000'
        for where in ('home', 'game'):
            if where == 'game':
                d.touch(); d.ev('X.DO.solo({l:1})'); d.nap(3000)
                while d.ev('X.G.moves.length<7') and d.until('X.live()&&!X.playing', 20): d.ev('X.act(X.AI.choose(X.S,1))')      # a few beds, so that there is something for the wind and the bees
                d.until('X.live()&&!X.playing', 20); d.nap(2500)
            r0 = d.rate(); ok(f'{v}, {where}: moving at first', 8 < r0[0] < 42, r0); d.old(25); r1 = d.rate(); ok(f'{v}, {where}: slower after 20 seconds, and no frames asked for in vain', 4 < r1[0] < 19 and r1[0] <= r0[0] and r1[1] < r1[0] * 1.3, (r0, r1))
            d.old(); r2 = d.rate(); ok(f'{v}, {where}: rests after a minute, nothing runs', r2 == (0, 0), r2); print('      pictures and calls for a frame, a second:', r0, r1, r2)
            d.wakes(f'{v}, {where}: a touch wakes it', d.touch); d.wakes(f'{v}, {where}: a key wakes it', lambda: d.p.keyboard.press('Shift'))
        d.old(); a = d.ev(air); d.nap(3000); d.touch(); d.nap(100); z = d.ev(air); ok(f'{v}: the wind goes on from where it stood', 0 < z - a < .25, z - a)
        d.wakes(f'{v}: coming back from the background wakes it', lambda: (d.ev('__hide(true)'), d.nap(300), d.ev('__hide(false)'))); d.wakes(f'{v}: another size wakes it', lambda: d.p.set_viewport_size({'width': 430, 'height': 800}))
        # a menu in front
        d.ev("X.DO.menu()"); d.nap(900); r = d.rate(); ok(f'{v}: about 10 a second behind a menu', 4 < r[0] < 13, r); d.old(12); r = d.rate(); ok(f'{v}: none behind a menu after 10 seconds', r == (0, 0), r); a = d.ev('__n'); d.ev("X.DO.close()"); d.nap(1300); r = d.rate(1000); ok(f'{v}: the menu goes without a touch: moving again', r[0] > 8, r)
        # a bed in the hand hovers; holding still, that rests too
        while d.ev('X.S.pots>0') and d.until('X.live()&&!X.playing', 20): d.ev('X.act(X.AI.choose(X.S,1))'); d.until('X.live()&&!X.playing', 20)      # a flower pot goes first
        d.ev('X.selectBed([0,1,2].map(i=>X.E.stall(X.S,i)).find(id=>X.E.BEDS[id].uniq.length>1))'); d.nap(900); r = d.rate(1000); d.old(); z = d.rate(1000); ok(f'{v}: a bed in the hand moves, and rests in the end', d.ev('!!X.ui.sel&&X.ui.sel.k==="bed"') and 8 < r[0] < 42 and z == (0, 0), (r, z)); a = d.ev('__n'); d.ev('X.DO.turnbed()'); d.nap(300); ok(f'{v}: turning it from rest', d.ev('__n') - a > 5, d.ev('__n') - a); d.ev('X.DO.unsel()')
        # your move from rest; then the computer's, which finds the picture at rest too
        d.old(); a = d.ev('__n'); d.ev('X.act(X.AI.choose(X.S,1))'); d.nap(500); k = d.ev('__n') - a; ok(f'{v}: your move from rest is acted out at full speed', k > 20, k)
        d.ev('(__hold=true)'); d.until('X.live()&&!X.playing||X.S.cur===X.G.ai.seat', 20); w = 0
        while d.ev('X.S.cur!==X.G.ai.seat') and w < 12: d.ev('X.act(X.AI.choose(X.S,1))'); d.until('!X.playing'); w += 1
        got = d.until('__kept.length>0&&!X.playing'); d.nap(1500); n = d.ev('X.G.moves.length'); d.old(); z = d.rate(500); a = d.ev('__n'); d.ev('(__hold=false,__kept.pop()())'); end = d.until(f'X.G.moves.length>{n}&&X.live()&&!X.playing', 20); d.nap(300)
        r = (got, z, end, d.ev('__shown()'), d.ev('__n') - a); ok(f'{v}: the computer moves from rest, it is shown and it ends', got and z == (0, 0) and end and r[3] and r[4] > 20, r); ok(f'{v}: never two pictures in one frame', d.ev('__twice') == 0, d.ev('__twice'))
        if v == 'garden':
            d.old(); z = d.rate(500); n = d.ev('X.WD._t.S.thumbs||0'); d.ev('X.WD.thumb(7,1,91)'); ok('garden: a market picture asked for at rest is drawn', z == (0, 0) and d.until(f'(X.WD._t.S.thumbs||0)>{n}', 3), z)
            q = d.ev('X.WD._t.info().q'); d.ev('__age(25000)'); d.nap(7000); ok('garden: the slow pace does not lower the sharpness', d.ev('X.WD._t.info().q') == q, (q, d.ev('X.WD._t.info().q')))
            d.old(); d.ev("(self.__x=X.WD._t.gl.getContext().getExtension('WEBGL_lose_context')).loseContext()"); d.nap(500); a = d.ev('__n'); d.ev('__x.restoreContext()'); d.nap(900); ok('garden: a restored graphics chip wakes it', d.ev('__n') > a and d.ev('X.WD.ok'), d.ev('__n') - a)
        d.ev('X.DO.home()'); d.nap(1500); d.ev("X.DO.roof({r:X.E.ROOFS[2].id})"); d.old(); d.ev('X.DO.local()'); ok(f'{v}: another roof is built from rest', d.until("X.S&&!(X.WD._t?X.WD._t.jobs||X.WD._t.U.uVeil.value>0:X.WD.test.busy())", 15)); d.nap(500); ok(f'{v}: and shown', d.ev('__shown()')); ok(f'{v}: no page errors', not d.errs, d.errs[:2]); d.ctx.close()
        # two devices: the other's move finds this one at rest
        a, c = Dev(b, v), Dev(b, v); a.p.fill('#myname', 'Ann'); a.ev('X.DO.hostnet()'); a.until('X.G'); a.ev('X.DO.close()'); code = a.ev('X.G.gid'); c.p.fill('#myname', 'Ben'); c.ev('X.DO.joinnet()'); c.p.fill('#jcode', code); c.ev('X.DO.joingo()'); ok(f'{v}: two devices in one game', c.until('X.G&&X.G.mySeat==="B"&&X.S') and a.until('X.G.joined')); a.nap(2500)
        for k in range(3):
            m, w = (a, c) if a.ev('X.live()') else (c, a); n = w.ev('X.G.moves.length'); w.old(); z = w.rate(500); p0 = w.ev('__n'); m.ev('X.act(X.AI.choose(X.S,1))'); got = w.until(f'X.G.moves.length>{n}&&!X.playing&&__shown()', 12); p1 = w.ev('__n') - p0
            ok(f'{v}: move {k + 1} of the other device from rest is shown and ends', z == (0, 0) and got and p1 > 15, (z, got, p1)); m.until('!X.playing')
        if 'real' in sys.argv:
            a.touch(); c.touch(); a.nap(75000); r, r2 = a.rate(5000), c.rate(5000); ok(f'{v}: left alone for over a minute, both devices rest by themselves', r == r2 == (0, 0), (r, r2)); a.p.bring_to_front(); q0 = a.ev('__n'); a.touch(); a.nap(300); ok(f'{v}: and a touch brings it back', a.ev('__n') > q0)
        ok(f'{v}: no page errors with two devices', not a.errs and not c.errs, (a.errs + c.errs)[:2]); a.ctx.close(); c.ctx.close()
    b.close()
print('all passed' if not bad else f'{len(bad)} failed: {bad}'); sys.exit(bool(bad))
