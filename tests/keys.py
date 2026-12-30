#!/usr/bin/env python3
"""What the guide says about the keyboard and the mouse (guide.js, "With a keyboard"), tried with real keys on a computer-sized page."""
import os, sys
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); fails = []
def check(n, ok, d=''): print(('ok   ' if ok else 'FAIL ') + n + ('' if ok else f'  {d}'), flush=True); ok or fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome'); c = b.new_context(viewport={'width': 1280, 'height': 800}); c.add_init_script("localStorage.setItem('honeyroof.prefs','{\"fast\":true,\"seen\":{\"intro\":1},\"view\":\"flat\",\"fx\":false,\"music\":false}')")
    errs = []; pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto('file://' + R + '/index.html'); pg.wait_for_function('()=>window.__HR'); pg.evaluate("__HR.DO.local()"); pg.wait_for_function('()=>__HR.live()&&!__HR.playing'); pg.wait_for_timeout(500)
    ev = pg.evaluate; sel = lambda: ev("(()=>{const s=__HR.ui.sel;return s&&{k:s.k,id:s.id,o:s.o,c:s.c,i:s.i,ok:!!s.ok}})()"); key = lambda k: (pg.keyboard.press(k), pg.wait_for_timeout(120))
    n = lambda: ev("__HR.G.moves.length")
    for i in range(1, 4):
        key(str(i)); s = sel(); check(f'{i} chooses bed {i}', s and s['k'] == 'bed' and s['id'] == ev(f"__HR.E.stall(__HR.V,{i-1})"), s)
    for i in range(4, 7):
        key(str(i)); s = sel(); check(f'{i} shows bed {i}', s and s['id'] == ev(f"__HR.E.stall(__HR.V,{i-1})"), s)
    key('Escape'); check('Esc puts it back', not sel(), sel())
    i = ev("[0,1,2].find(i=>!__HR.E.why(__HR.V,{t:'bed',i,o:null,c:null})&&__HR.E.BEDS&&new Set(__HR.E.spots(__HR.V,__HR.V.cur,__HR.E.stall(__HR.V,i)).map(s=>s.o)).size>1)"); key(str((i or 0) + 1)); s0 = sel(); print('    ', s0)
    key('r'); s1 = sel(); check('R turns it', s1['o'] != s0['o'], s1);
    moved = 0
    for k in ('ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'):
        a = sel(); key(k); moved += sel()['c'] != a['c']
    check('the arrows move it', moved >= 2, moved)
    box = ev("(()=>{const r=document.querySelector('#view').getBoundingClientRect();return [r.left+r.width*.3,r.top+r.height*.6]})()"); pg.mouse.move(*box); a = sel(); pg.mouse.wheel(0, 120); pg.wait_for_timeout(250); check('the wheel turns it', sel()['o'] != a['o'], sel())
    chir = ev("(()=>{for(let i=0;i<3;i++){const id=__HR.E.stall(__HR.V,i);if(!__HR.E.why(__HR.V,{t:'bed',i,o:null,c:null})&&new Set(__HR.E.spots(__HR.V,__HR.V.cur,id).map(s=>s.o)).size>4)return i;}return -1})()")
    if chir >= 0: key('Escape'); key(str(chir + 1))
    a = sel(); key('f'); f = sel(); key('f'); back = sel(); check('F flips it, F again flips it back', back['o'] == a['o'] and (chir < 0 or f['o'] != a['o']), (chir, a, f, back))
    pg.mouse.click(box[0], box[1], button='right'); pg.wait_for_timeout(250); s = sel(); check('the right button does the same as F and never plants', n() == 0 and s and s['o'] == f['o'], (f, s))
    for _ in range(30):
        if sel()['ok']: break
        key('ArrowLeft'); sel()['ok'] or key('ArrowUp')
    ok = sel()['ok']; k0 = n(); key('Enter'); pg.wait_for_function('()=>!__HR.playing'); check('Enter plants it', ok and n() == k0 + 1, (sel(), n())); 
    key('u'); pg.wait_for_function('()=>!__HR.playing'); pg.wait_for_timeout(300); check('U undoes', ev("__HR.S.beds?0:__HR.S.P.A.beds.length+__HR.S.P.B.beds.length") == 0, n())
    ev("__HR.DO.settings()"); a = sel(); k0 = n(); key('Enter'); key('1'); check('keys do nothing in the game while a sheet is open', n() == k0 and sel() == a, sel()); key('Escape'); check('Esc closes the sheet', ev("!__HR.ui.sheet"))
    # Report a problem over the game: what's typed goes into its text box; the game's keys (numbers, R, F, U, arrows, Enter, Esc) do nothing
    sel() and key('Escape'); key('1'); a = sel(); k0 = n(); ev("__HR.DO.menu()"); pg.click('#lsheet [data-act=report]'); pg.wait_for_selector('#report-sheet textarea')
    check('Report a problem from the menu: the menu closes, the sheet opens', ev("!__HR.ui.sheet") and pg.locator('#report-sheet').count() == 1 and a)
    pg.locator('#report-sheet textarea').click()
    for k in ['r', 'f', '1', 'u', 'Space', 'Enter', '2', 'Backspace', 'ArrowLeft', 'z']: key(k)
    t = pg.locator('#report-sheet textarea').input_value(); check('with the sheet open the keys type into it', t == 'rf1u z\n', repr(t))
    check('and the game is as it was', n() == k0 and sel() == a, (sel(), a))
    key('Escape'); check('Esc closes the sheet and leaves the chosen bed alone', pg.locator('#report-sheet').count() == 0 and sel() == a and ev("!__HR.ui.sheet"), sel())
    check('no page errors', not errs, errs[:3]); b.close()
print('all passed' if not fails else f'{len(fails)} failed: {fails}'); sys.exit(bool(fails))
