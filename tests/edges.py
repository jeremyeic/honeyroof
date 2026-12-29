#!/usr/bin/env python3
"""The awkward moments between devices, pages and turns, each one found by hand once: tests/edges.py [test names]"""
import sys, time
import e2e
from e2e import *
TOASTS = "()=>{ window.__T=[]; const n=document.querySelector('#ltoast'); new MutationObserver(()=>{ const t=n.innerText.replace(/\\n/g,' / ').trim(); if(t&&t!==window.__T[window.__T.length-1]) window.__T.push(t); }).observe(n,{childList:true,subtree:true}); }"
AIR = "window.__AIR={mic(o){this.on=o;},attach(h){this.h=h;},tx:t=>new Promise(r=>setTimeout(r,200))};"
FIN = 'document.querySelector(".fin")'
said = lambda d: ' | '.join(d.p.evaluate('window.__T'))
def finish(*d): play(list(d)); return all(x.wait(FIN) for x in d)
def solo(d, lvl=0): d.tap('[data-act=solosheet]'); d.tap(f'[data-act=solo][data-l="{lvl}"]'); d.wait('X.live()')

def t_kept(b):         # an invite survives going home, and Play again joins it
    a, c, code, _ = pair(b); finish(a, c); a.tap('[data-act=again]'); c.wait('X.ui.invite'); c.tap('.fin [data-act=home]'); c.tap(f'.sv [data-act=gopen][data-g="{code}"]')
    check('an invite is still there after going home', c.wait('X.ui.invite', 5)); c.p.close(); c.open(); check('and after closing the page', c.wait('X.ui.invite', 5))
    c.tap('[data-act=showover]'); c.tap('.fin [data-act=again]'); check('Play again joins it', c.wait('X.G.gid===' + repr(a.ev('X.G.gid')), 6) and a.wait('X.G.joined', 6), (a.ev('X.G.gid'), c.ev('X.G.gid'))); play([a, c], 'X.G.moves.length>3')
def t_declined(b):     # Not now, then a game of one's own: the two still end up together, and it says so
    a, c, _, _ = pair(b); finish(a, c); a.tap('[data-act=again]'); c.wait('X.ui.invite'); c.p.evaluate(TOASTS); c.tap('[data-act=invno]'); time.sleep(.4); c.ev('X.DO.again({})'); check('both in one game', c.wait('X.G.gid===' + repr(a.ev('X.G.gid')), 9)); time.sleep(.3); check('and it says so', 'You’re in Ann’s game' in said(c), said(c))
def t_tableagain(b):   # both tap Play again at once: the table goes where the players went
    a, c, code, _ = pair(b); settle(a, c); t = Dev(b, 'Table'); t.table(code); t.wait('X.G&&X.G.table&&X.G.known'); play([a, c], watch=[t]); a.wait(FIN); c.wait(FIN); RELAY.lag = .4; a.p.evaluate('__HR.DO.again({})'); c.p.evaluate('__HR.DO.again({})'); time.sleep(6); RELAY.lag = 0
    t.tap('[data-act=invjoin]'); time.sleep(1); check('players and table in one game', a.ev('X.G.gid') == c.ev('X.G.gid') == t.ev('X.G.gid'), [d.ev('X.G.gid') for d in (a, c, t)]); check('it plays on', play([a, c], 'X.G.moves.length>4', watch=[t]) > 3)
def t_tableseen(b):    # joined as a player by mistake, cancelled, then the table, while both players sleep
    a, c, code, _ = pair(b); play([a, c], 'X.G.moves.length>3'); a.p.close(); c.p.close(); t = Dev(b, 'T'); t.join('Tab', code); t.wait("X.ui.sheet&&X.ui.sheet.k==='seat'"); t.tap('#lsheet [data-act=joincancel]'); t.table(code); check('the table gets the game after a cancelled join', t.wait('X.G&&X.G.table&&X.G.known&&X.G.moves.length>3', 8))
def t_listen(b):       # closing the listening sheet any way there is puts the microphone away
    a = Dev(b, 'Ann'); a.p.close(); a.ctx.add_init_script(AIR); a.open()
    for how in ("a.tap('#lsheet .x')", "a.p.keyboard.press('Escape')", "a.tap('[data-act=joinsndcancel]')"):
        a.tap('[data-act=soundsheet]'); a.tap('[data-act=joinsnd]'); a.wait("X.ui.sheet&&X.ui.sheet.k==='listen'"); on = a.ev('X.SND.started'); eval(how); time.sleep(.3); check(f'microphone off after {how[2:14]}', on and not a.ev('X.SND.started||X.ui.joining'))
    solo(a); g = a.ev('X.G.gid'); a.p.evaluate("window.__AIR.h&&window.__AIR.h.hear('Nqq1qqaa0BBen')"); time.sleep(.8); check('a chirp from elsewhere changes nothing', a.ev('X.G.gid') == g)
    a.ev('X.DO.home()'); a.tap('[data-act=soundsheet]'); a.tap('[data-act=joinsnd]'); a.wait("X.ui.joining"); a.p.evaluate("window.__AIR.h.hear('Nqq1qqaa0BBen')"); check('listening and hearing an invite joins it', a.wait("X.G&&X.G.gid==='qq1qq'&&X.G.mySeat==='A'", 5)); check('and the sheet is gone', a.ev('!X.ui.sheet'))
def t_newer(b):        # a roof this copy doesn't know
    a, c, code, _ = pair(b); play([a, c], 'X.G.moves.length>3'); a.ev(f'X.NET.publish("{code}",["Nzz9zzaz0AAnn"])'); c.wait('X.ui.invite'); c.tap('[data-act=invjoin]'); time.sleep(.6); check('an unknown roof says update', 'Update needed' in c.p.inner_text('#lbase'), c.p.inner_text('#lbase')[:90]); check('takes no seat and allows no move', c.ev('!X.G.mySeat&&!X.live()'))
    d = Dev(b, 'Link'); d.p.close(); d.open('?g=zz1zz&s=A&h=A&a=Ann&b=Ben&r=z&x=0'); time.sleep(.6); check('so does a link', 'Update needed' in d.p.inner_text('#lbase') and d.ev('!X.live()'), d.p.inner_text('#lbase')[:90])
def t_catchup(b):      # five or more moves missed: straight to the last position
    a, c, _, _ = pair(b); play([a, c], 'X.G.moves.length>2'); c.wait('Date.now()>X.ui.quietUntil'); c.ctx.set_offline(True); RELAY.drop(); a.wait('X.NET.status==="online"'); a.ev('X.DO.onephone()')
    for _ in range(9): a.wait('X.live()'); a.ev(MOVE)
    a.wait('!X.playing'); a.ev('X.DO.twophones()'); m = a.ev('X.G.moves.length'); c.ev('X.prefs.fast=false'); c.ctx.set_offline(False); c.wait(f'X.G.moves.length==={m}', 40); t = time.time(); c.wait('!X.playing&&X.V===X.S', 40); check('caught up at once', time.time() - t < 6, round(time.time() - t, 1)); check('and the same', settle(a, c))
def t_cross(b):        # a take-back that meets a move: the move stands, and only the one who took back hears about it
    a, c, _, _ = pair(b); play([a, c], 'X.G.moves.length>3')
    for _ in range(12):
        t = next((d for d in (a, c) if d.ev('X.live()')), None); o = c if t is a else a
        if t: t.ev(MOVE)
        if settle(a, c) and o.ev('X.live()'): break
    time.sleep(6); [d.p.evaluate(TOASTS) for d in (a, c)]; RELAY.lag = .6; t.ev('X.DO.undo()'); time.sleep(.25); o.ev(MOVE); time.sleep(3); RELAY.lag = 0
    check('both agree', settle(a, c)); check('the one who took back is told', 'Too late' in said(t), said(t)); check('the one who moved hears nothing', not said(o), said(o))
def t_book(b):         # the logbook counts each game once, and taking one back takes out only that one
    a = Dev(b, 'Ann'); g = []
    for _ in range(3): solo(a); g.append(a.ev('X.G.gid')); play([a]); a.wait(FIN); a.tap('.fin [data-act=home]')
    n = lambda: a.p.evaluate("Object.keys(JSON.parse(localStorage.getItem('honeyroof.book'))).length"); check('three in the book', n() == 3, n()); a.tap(f'.sv [data-act=gopen][data-g="{g[0]}"]'); a.wait('X.G&&!X.playing'); a.tap('#acts [data-act=undo]'); a.wait('!X.S.over'); check('undo takes out only its own', n() == 2, n()); play([a]); a.wait(FIN); check('and it counts again', n() == 3, n()); a.tap('.fin [data-act=home]'); check('the roof says so', ' of 3' in a.p.inner_text('.roofb'), a.p.inner_text('.roofb'))
def t_tabs(b):         # two pages open on one device
    a = Dev(b, 'Ann'); a.tap('[data-act=local]'); a.wait('X.live()'); play([a], 'X.G.moves.length>2'); g1, p1 = a.ev('X.G.gid'), a.p; a.open(); a.ev('X.DO.home()'); a.tap('[data-act=local]'); a.wait('X.live()'); play([a], 'X.G.moves.length>6'); g2, p2 = a.ev('X.G.gid'), a.p
    a.p = p1; a.ev(MOVE); a.wait('!X.playing'); time.sleep(.4); a.p = p2; a.ev('X.DO.home()'); a.tap(f'.sv [data-act=gdel][data-g="{g1}"]'); a.tap('[data-act=confirmok]'); check('deleted here', a.ev(f'!X.games["{g1}"]')); p1.close(); a.p.close(); a.open(); check('the second page’s game is still there', a.ev(f'!!X.games["{g2}"]'), a.ev('Object.keys(X.games)')); check('a game open elsewhere can’t break the list', a.ev('Object.values(X.games).every(g=>g.moves)'))
def t_store(b):        # a damaged entry, and no room left
    a = Dev(b, 'S'); a.tap('[data-act=local]'); a.wait('X.live()'); a.ev(MOVE); g = a.ev('X.G.gid'); a.ev('X.DO.home()'); a.p.evaluate("()=>{ const k='honeyroof.games', o=JSON.parse(localStorage.getItem(k)); o.abcde=null; o.bbbbb={gid:'bbbbb',moves:['r']}; localStorage.setItem(k,JSON.stringify(o)); }"); a.p.close(); a.open(); check('a damaged entry leaves the others', a.ev(f'!!X.games["{g}"]&&!X.games.abcde&&!X.games.bbbbb') and 'Honeyroof' in a.p.inner_text('#home'))
    a.p.evaluate(TOASTS); a.p.evaluate("()=>{ for(const n of [1<<20,1<<14,1<<8]) try{ for(let i=0;i<3000;i++) localStorage.setItem('f'+n+i,'x'.repeat(n)); }catch(e){} }"); a.tap('[data-act=local]'); a.wait('X.live()'); a.ev(MOVE); time.sleep(.4); check('no room left is said', 'isn’t being saved' in said(a), said(a))
def t_focus(b):        # Enter on another card chooses it, Enter on the chosen one plants
    a = Dev(b, 'Ann'); a.tap('[data-act=local]'); a.wait('X.live()'); q = "#mk .bed:not(.dear):not(.full)"; ids = a.p.evaluate(f"[...document.querySelectorAll('{q}')].map(e=>+e.dataset.id)"); a.p.locator(q).nth(0).click(); a.p.locator(f'#mk .bed[data-id="{ids[1]}"]').focus(); a.p.keyboard.press('Enter'); time.sleep(.3); check('Enter on another card chooses it', a.ev('X.ui.sel&&X.ui.sel.id') == ids[1] and a.ev('X.G.moves.length') == 0, (ids, a.ev('X.ui.sel')))
    a.p.locator(f'#mk .bed[data-id="{ids[1]}"]').focus(); a.p.keyboard.press('Enter'); check('Enter on the chosen card plants it', a.wait(f'X.S.P[X.S.by].beds.some(x=>x.id==={ids[1]})', 4))
def t_skip(b):         # Skip and Escape run through the computer's turns; Undo works while it moves
    a = Dev(b, 'Ann'); a.ev('X.prefs.fast=false'); solo(a); a.wait('X.live()'); n = 0; how = ['tap', 'key', 'undo']
    for k in range(60):
        if n >= 6 or a.ev('X.S.over'): break
        a.wait('X.live()||X.S.over', 20); h = a.ev('X.P.stateHash(X.S)'); a.ev(MOVE)
        if not a.wait("document.querySelector('[data-act=skip]')", 2): continue
        w = how[n % 3]; t = time.time(); n += 1
        if w == 'tap': a.p.locator('#acts [data-act=skip]').click(); ok = a.wait('X.live()||X.S.over', 6)
        elif w == 'key': a.p.keyboard.press('Escape'); ok = a.wait('X.live()||X.S.over', 6)
        else: a.tap('#acts [data-act=undo]'); ok = a.wait(f'X.live()&&X.P.stateHash(X.S)==={h!r}', 6)
        check(f'{w}: my turn again', ok and time.time() - t < 5, (round(time.time() - t, 1), a.ev('[X.playing,X.S.cur,X.G.moves.length]')))
    check('enough turns to skip', n >= 6, n)
def t_newcomer(b):     # the very first game: three lines, and a lesson if you'd rather
    a = Dev(b, 'New'); a.p.evaluate("localStorage.setItem('honeyroof.prefs','{\"view\":\"flat\",\"fast\":true,\"fx\":false,\"music\":false}')"); a.p.close(); a.ctx.close(); a = Dev(b, 'New', ',"seen":{}'); a.tap('[data-act=solosheet]'); a.tap('[data-act=solo][data-l="0"]'); a.wait('X.ui.sheet'); check('the first game explains itself', 'How it goes' in a.p.inner_text('#lsheet')); a.tap('[data-act=showme]'); check('Show me first opens a lesson', a.wait('X.G.lesson') and a.ev('Object.keys(X.games).length') == 0)
    a.ev('X.DO.home()'); solo(a); check('it explains itself only once', a.ev('!X.ui.sheet'))
    for k in range(25):    # a first game that the computer begins
        a.ev('(X.DO.home(),X.prefs.seen={})'); a.tap('[data-act=solosheet]'); a.tap('[data-act=solo][data-l="0"]'); a.wait('X.ui.sheet')
        if a.ev('X.S.cur===X.G.ai.seat'): break
    n = a.ev('Object.keys(X.games).length'); time.sleep(2.5); check('the computer waits until that is read', a.ev('X.G.moves.length') == 0 and a.ev('X.S.cur===X.G.ai.seat')); a.tap('[data-act=showme]')
    check('and that game is gone when the lesson is chosen', a.wait('X.G.lesson') and a.ev('Object.keys(X.games).length') == n - 1); a.ev('(X.DO.home(),X.prefs.seen={})')
    for k in range(25):
        a.tap('[data-act=solosheet]'); a.tap('[data-act=solo][data-l="0"]'); a.wait('X.ui.sheet')
        if a.ev('X.S.cur===X.G.ai.seat'): break
        a.ev('(X.DO.home(),X.prefs.seen={})')
    a.tap('#lsheet [data-act=close]'); check('or it begins once the sheet is closed', a.wait('X.G.moves.length>0', 6))
def t_appdrop(b):      # Pocket Table deletes an online game that is open: this device forgets it, the other plays on and could let it back in
    a, c, code, _ = pair(b); n = c.ev('X.G.moves.length'); check('the open online game goes', a.p.evaluate(f"__deleteSaved('{code}')") is True and a.ev('X.ui.home&&!X.G') and a.ev('Object.keys(X.games).length') == 0)
    time.sleep(2.5); check('and stays gone', a.ev('Object.keys(X.games).length') == 0 and a.ev('X.ui.home')); check('the other one still has it', c.ev('X.G.gid') == code and c.ev('X.G.moves.length') == n and not c.ev('X.ui.home'))
def t_when(b):         # opening a game, or saving it again, is no change; a move is
    a = Dev(b, 'W'); solo(a); a.ev(MOVE); a.wait('X.live()||X.S.over', 20); g = a.ev('X.G.gid'); u = a.ev('X.G.changed'); time.sleep(.3); a.ev('X.DO.home()'); a.tap(f'[data-act=gopen][data-g="{g}"]'); a.wait('X.live()'); a.p.reload(); a.wait('window.__HR&&X.games')
    check('opening a game leaves its time alone', a.ev(f'X.games["{g}"].changed') == u, (u, a.ev(f'X.games["{g}"].changed'))); a.ev('X.ui.home') and a.tap(f'[data-act=gopen][data-g="{g}"]'); a.wait('X.live()'); a.ev(MOVE); check('a move does not', a.wait(f'X.games["{g}"].changed>{u}', 5))
def t_mouse(b):        # a mouse button let go where the page can't see it
    a = Dev(b, 'M'); a.tap('[data-act=local]'); a.wait('X.live()'); r = a.p.evaluate("(()=>{const e=document.querySelector('#mk .bed:not(.dear)').getBoundingClientRect();return [e.x+e.width/2,e.y+e.height/2]})()"); a.p.evaluate("([x,y])=>{const e=document.elementFromPoint(x,y),f=(t,o)=>e.dispatchEvent(new PointerEvent(t,Object.assign({bubbles:true,pointerId:9,pointerType:'mouse',clientX:x,clientY:y},o)));f('pointerdown',{button:0,buttons:1});f('pointermove',{clientX:x,clientY:y-60,buttons:1,button:-1});f('pointermove',{clientX:x,clientY:y-200,buttons:0,button:-1});f('pointermove',{clientX:x+80,clientY:y-300,buttons:0,button:-1});}", r); time.sleep(.3); check('the bed stops following', not a.p.evaluate("document.body.classList.contains('dragging')")); check('and nothing was planted', a.ev('X.G.moves.length') == 0)

if __name__ == '__main__':
    T = {k[2:]: v for k, v in list(globals().items()) if k.startswith('t_') and v.__module__ == '__main__'}
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome')
        for n in sys.argv[1:] or T:
            print('==', n, flush=True)
            try: T[n](b)
            except Exception as e: check(n + ' ran', False, repr(e)[:400])
            RELAY.lag = 0
            for c in list(b.contexts): c.close()
        b.close()
    check('no errors in any page', not ERRS, ERRS[:5]); print('FAILED: ' + ', '.join(FAILS) if FAILS else 'edges ok'); sys.exit(bool(FAILS))
