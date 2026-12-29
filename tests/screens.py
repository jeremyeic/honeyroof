#!/usr/bin/env python3
"""Every size the app knows, in Safari's engine, with the clock corner of the iPhone Duo set as the app sets it: pictures, and what lies under the corner or off the screen.
screens.py [out dir] [sizes...]"""
import os, sys
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(R, '..', 'games-ios', 'tests', 'desktop'))
import screens as SC
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(R, 'shots', 'screens'); os.makedirs(OUT, exist_ok=True); NAMES = sys.argv[2:] or list(SC.SCREENS) + ['side', 'mini']
SC.SCREENS.update({'side': (874, 402, 0, 0, 0), 'mini': (375, 667, 0, 0, 0)})
PLAY = "async k=>{const H=__HR,w=m=>new Promise(r=>setTimeout(r,m));H.prefs.fast=true;H.prefs.seen.intro=1;H.DO.local();await w(900);let n=0;while(n<k&&!H.S.over){if(H.playing||!H.live()){await w(20);continue;}H.act(H.AI.choose(H.S,1));n++;await w(20);}await w(900);}"
STEPS = [('home', '()=>__HR.DO.close()'), ('settings', '()=>__HR.DO.settings()'), ('roofs', '()=>__HR.DO.roofs()'), ('game', '()=>__HR.DO.close()'), ('bed', '()=>{const H=__HR,w=H.mine(H.V);let id=null;for(let i=0;i<3;i++){const x=H.E.stall(H.V,i);if(H.E.anySpot(H.V,w,x)){id=x;break;}}H.selectBed(id==null?H.E.stall(H.V,0):id)}'),
    ('tips', '()=>__HR.DO.tips()'), ('calendar', '()=>{__HR.DO.calendar();__HR.DO.calday({d:12})}'), ('beds', '()=>__HR.DO.allbeds()'), ('menu', '()=>__HR.DO.menu()'), ('toast', '()=>{__HR.DO.close();__HR.DO.rest();__HR.DO.wish({q:__HR.V.wishes[0].k})}'), ('lesson', '()=>{__HR.DO.home();__HR.DO.lesson({n:0})}'), ('link', '()=>{__HR.DO.home();__HR.DO.hostnet()}'), ('over', None)]
OFF = """()=>{const o=[];for(const e of document.querySelectorAll('button,[data-act],input,h1,h2,.pl,#say>*')){const r=e.getBoundingClientRect();if(!r.width||!r.height||e.closest('#mk')||getComputedStyle(e).visibility==='hidden')continue;const s=e.closest('.sheet,#home,#info');if(r.left<-1||r.right>innerWidth+1||!s&&(r.top<-1||r.bottom>innerHeight+1))o.push((e.dataset.act||e.className||e.tagName)+' '+[r.left,r.top,r.right,r.bottom].map(Math.round));const wide=(()=>{const g=document.createRange();g.selectNodeContents(e);const t=[...g.getClientRects()];return t.length&&Math.max(...t.map(q=>q.right))>r.right+1;})();if(wide&&e.tagName==='BUTTON'&&!e.matches('.swt,.bed.tip,.bed.far')&&!e.closest('.pl')&&getComputedStyle(e).overflow!=='hidden')o.push('spills: '+(e.dataset.act||e.className)+' '+e.innerText.slice(0,20));}return o;}"""
SMALL = """()=>{const o=[];for(const e of document.querySelectorAll('button')){const r=e.getBoundingClientRect();if(!r.width)continue;const b=getComputedStyle(e,'::before'),x=b.content!=='none'&&b.position==='absolute'?[-parseFloat(b.top)||0,-parseFloat(b.left)||0]:[0,0];const h=r.height+2*Math.max(0,x[0]),w=r.width+2*Math.max(0,x[1]);if(h<40||w<36)o.push((e.dataset.act||e.className)+' '+Math.round(w)+'x'+Math.round(h));}return [...new Set(o)];}"""
bad = 0
with sync_playwright() as p:
    b = SC.webkit(p)
    for n in NAMES:
        c = SC.context(b, n); pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto('file://' + R + '/index.html'); pg.wait_for_function('()=>!!window.__HR'); pg.wait_for_timeout(1500); tiny = set()
        for k, js in STEPS:
            try:
                if k == 'game': pg.evaluate(PLAY, 13)
                if k == 'over': pg.evaluate('()=>__HR.DO.home()'); pg.evaluate(PLAY, 99); pg.wait_for_function('()=>document.querySelector(".fin")', timeout=20000)
                if js: pg.evaluate(js)
            except Exception as e: print(n, k, 'ERROR', str(e)[:300]); bad += 1
            pg.wait_for_timeout(900); pg.screenshot(path=f'{OUT}/{n}-{k}.png'); pg.evaluate('()=>{const e=document.querySelector("#lsheet .sheet");if(e)e.scrollTop=0;}'); hits, off = SC.corner_hits(pg), pg.evaluate(OFF); tiny |= set(pg.evaluate(SMALL))
            if hits or off: bad += 1; print(n, k, '| under the clock:', hits, '| off the screen:', off[:6])
        print(n, 'done', errs[:2], 'small targets:', sorted(tiny), flush=True); bad += bool(errs); c.close()
    b.close()
print('nothing under the clock or off the screen' if not bad else f'{bad} places to look at'); sys.exit(bool(bad))
