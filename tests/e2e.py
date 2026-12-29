#!/usr/bin/env python3
"""Honeyroof end to end: real pages in Chrome, tests/mock_relay.py standing in for the relay. e2e.py [test names]
LIVE=1 plays on the published site through the real relay (alerts are caught, so no device buzzes): LIVE=1 e2e.py two table undo"""
import functools, http.server, os, sys, threading, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(ROOT, 'tests'))
from mock_relay import RELAY, serve_relay
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
site = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT)); threading.Thread(target=site.serve_forever, daemon=True).start()
rel = serve_relay(0); LIVE = os.environ.get('LIVE') == '1'
URL = 'https://jeremyeic.github.io/honeyroof/index.html' if LIVE else f'http://127.0.0.1:{site.server_address[1]}/index.html'
PACE = float(os.environ.get('PACE', '.7')); FAILS, ERRS = [], []
def check(n, ok, d=''): print(('ok   ' if ok else 'FAIL ') + n + ('' if ok else f'  {d}'), flush=True); ok or FAILS.append(n)
PREFS = '"fast":true,"view":"flat","fx":false,"music":false,"coach":false'       # the flat view: many pages at once, so no 3D
class Dev:
    def __init__(s, b, name, prefs=''):
        s.ctx = b.new_context(viewport={'width': 393, 'height': 852}, has_touch=True, service_workers='block', reduced_motion='reduce'); s.name = name
        if LIVE: s.ctx.route('**/alert', lambda q: q.fulfill(status=200, body='{}', headers={'Access-Control-Allow-Origin': '*'}))
        s.ctx.add_init_script(('' if LIVE else f"self.__RELAY='http://127.0.0.1:{rel.server_address[1]}'; ") + f"if(!localStorage.getItem('honeyroof.prefs')) localStorage.setItem('honeyroof.prefs','{{{PREFS}{prefs}}}');"); s.open()
    def open(s, q=''):
        s.p = s.ctx.new_page(); s.p.on('pageerror', lambda e: ERRS.append(f'{s.name}: {e} {(e.stack or "")[:300]}'))
        s.p.on('console', lambda m: m.type == 'error' and '404' not in m.text and 'WebGL' not in m.text and 'ERR_EMPTY_RESPONSE' not in m.text and 'ERR_CONNECTION' not in m.text and 'WebSocket' not in m.text and ERRS.append(f'{s.name}: {m.text}')); s.p.goto(URL + q); s.p.wait_for_function('()=>!!window.__HR')
    def ev(s, x): return s.p.evaluate('()=>{const X=window.__HR;return ' + x + '}')
    def wait(s, x, t=15):
        try: s.p.wait_for_function('()=>{const X=window.__HR;return !!(' + x + ')}', timeout=t * 1000); return True
        except Exception: return False
    def tap(s, q): s.p.locator(q).first.click(timeout=8000)
    def named(s, n): s.p.fill('#myname', n)
    def host(s, name, seat='A'): s.named(name); s.tap(f'[data-act=hseat][data-s={seat}]'); s.tap('[data-act=hostnet]'); s.wait('X.G'); s.tap('#lsheet .x'); return s.ev('X.G.gid')
    def join(s, name, code): s.named(name); s.tap('[data-act=joinnet]'); s.p.fill('#jcode', code); s.tap('[data-act=joingo]')
    def table(s, code): s.tap('[data-act=astable]'); s.p.fill('#jcode', code); s.tap('[data-act=joingo]')
def same(*d): return len({x.ev('X.G.moves.length+X.P.stateHash(X.S)') for x in d}) == 1
def settle(*d, t=15):
    e = time.time() + t
    while time.time() < e:
        if all(x.ev('!!(X.G&&X.S)&&!X.playing') for x in d) and same(*d): return True
        time.sleep(.04)
    return False
where = lambda *d: [x.ev('X.G&&X.S&&[X.G.moves.length,X.P.stateHash(X.S),X.playing,X.S.cur,X.G.mySeat]') for x in d]
MOVE = 'X.act(X.AI.choose(X.S,1))'
def play(devs, stop='false', watch=(), limit=200):
    for k in range(limit):
        if not settle(*devs, *watch): check('devices agree on the way', False, where(*devs, *watch)); return k
        if devs[0].ev('!!X.S.over||' + stop): return k
        m = next((d for d in devs if d.ev('X.live()')), None)
        if not m:
            time.sleep(.1)
            if not any(d.wait('X.live()||X.S.over', 8) for d in devs): check('somebody can move', False, where(*devs, *watch)); return k
            continue
        m.ev(MOVE)
        if LIVE: time.sleep(PACE)                                      # the relay takes 120 messages a minute from one game
    return limit
def pair(b, seat='A'):
    a, c = Dev(b, 'Ann'), Dev(b, 'Ben'); code = a.host('Ann', seat); c.join('Ben', code); o = 'B' if seat == 'A' else 'A'; return a, c, code, c.wait(f'X.G&&X.G.mySeat==="{o}"') and a.wait('X.G.joined')

def t_two(b):
    a, c, code, ok = pair(b, 'B'); check('joins by code in the other colour', ok); check('names agree', settle(a, c) and a.ev('JSON.stringify(X.G.names)') == c.ev('JSON.stringify(X.G.names)') == '{"A":"Ben","B":"Ann"}', (a.ev('X.G.names'), c.ev('X.G.names')))
    check('only one of them can move', a.ev('X.live()') != c.ev('X.live()')); play([a, c]); check('a whole game ends the same on both', same(a, c) and a.ev('!!X.S.over') and c.ev('!!X.S.over'), where(a, c))
    check('both see the score', a.wait('document.querySelector(".fin")') and c.wait('document.querySelector(".fin")')); a.tap('[data-act=again]'); check('the other gets an invite', c.wait('X.ui.invite'))
    c.tap('[data-act=invjoin]'); check('and joins the next game with the same name and colour', c.wait('X.G.gid!=="' + code + '"&&X.G.mySeat==="A"') and a.wait('X.G.joined') and settle(a, c) and a.ev('X.G.names.A') == 'Ben', a.ev('X.G.names')); play([a, c], 'X.G.moves.length>5'); check('the next game goes on', same(a, c))
def t_bothagain(b):
    a, c, code, _ = pair(b); play([a, c]); a.wait('document.querySelector(".fin")'); c.wait('document.querySelector(".fin")'); RELAY.lag = .5; a.p.evaluate('__HR.DO.again({})'); c.p.evaluate('__HR.DO.again({})'); time.sleep(2.5); RELAY.lag = 0
    check('both tapping Play again at once end up in one game', a.wait(f'X.G.gid!=="{code}"') and c.wait(f'X.G.gid==="{a.ev("X.G.gid")}"') or a.wait(f'X.G.gid==="{c.ev("X.G.gid")}"'), (a.ev('[X.G.gid,X.G.mySeat]'), c.ev('[X.G.gid,X.G.mySeat]'))); check('in two different seats', settle(a, c) and a.ev('X.G.mySeat') != c.ev('X.G.mySeat')); play([a, c], 'X.G.moves.length>4'); check('and play goes on', same(a, c))
def t_table(b):
    a, c, code, _ = pair(b); settle(a, c); t = Dev(b, 'Table'); t.table(code); check('the table joins with no seat', t.wait('X.G&&X.G.table&&X.G.known&&!X.G.mySeat')); play([a, c], 'X.G.moves.length>6', watch=[t]); check('the table follows', settle(a, c, t), where(a, c, t))
    n = t.ev('X.G.moves.length'); check('the table may plant for whoever is next', t.ev('X.live()')); t.ev(MOVE); check('and it counts everywhere', settle(a, c, t) and a.ev('X.G.moves.length') == n + 1, where(a, c, t)); play([a, c], watch=[t]); check('a whole game with a table', same(a, c, t) and t.ev('!!X.S.over'))
def t_resume(b):
    a, c, code, _ = pair(b); play([a, c], 'X.G.moves.length>7'); n = a.ev('X.G.moves.length'); h = Dev(b, 'Ben2'); h.join('Ben', code); check('a new device is asked who it is', h.wait("X.ui.sheet&&X.ui.sheet.k==='seat'")); h.tap('[data-act=seatpick][data-s=B]'); check('and carries on in that seat with every move', h.wait(f'X.G.mySeat==="B"&&X.G.moves.length==={n}') and settle(a, h))
    c.ctx.close(); play([a, h], f'X.G.moves.length>{n + 5}'); check('the game goes on from there', same(a, h)); a.p.close(); a.open(); check('a closed page comes back to its game', a.wait('X.G&&X.G.gid==="' + code + '"&&X.G.mySeat==="A"') and settle(a, h))
def t_crossed(b):
    a, c, _, _ = pair(b); play([a, c], 'X.G.moves.length>3'); t = next(d for d in (a, c) if d.ev('X.live()')); o = c if t is a else a
    RELAY.lag = .4; h = o.ev('X.G.moves.length'); t.ev(MOVE); time.sleep(1.6); RELAY.lag = 0; check('a slow line still gets there', settle(a, c) and o.ev('X.G.moves.length') >= h + 1, where(a, c))
    RELAY.go_down(); m = next((d for d in (a, c) if d.ev('X.live()')), t); m.ev(MOVE); time.sleep(.5); RELAY.come_up(); check('moves made while offline arrive afterwards', settle(a, c, t=40), where(a, c)); play([a, c], 'X.G.moves.length>12'); check('and play goes on', same(a, c))
def t_undo(b):
    a, c, _, _ = pair(b); play([a, c], 'X.G.moves.length>3'); t = next(d for d in (a, c) if d.ev('X.live()')); h = t.ev('X.P.stateHash(X.S)'); t.ev(MOVE); settle(a, c)
    t.tap('[data-act=undo]'); check('a take-back reaches the other device', settle(a, c) and a.ev('X.G.moves.slice(-1)[0]') == 'u' and c.ev('X.P.stateHash(X.S)') == h, where(a, c)); play([a, c], 'X.G.moves.length>10'); check('and play goes on after it', same(a, c))
    # taking back at the very moment the neighbour moves
    for _ in range(12):
        t = next((d for d in (a, c) if d.ev('X.live()')), None); o = c if t is a else a
        if t: t.ev(MOVE)
        if settle(a, c) and o.ev('X.live()'): break
    RELAY.lag = .5; o.ev(MOVE); t.ev('X.DO.undo()'); time.sleep(2.4); RELAY.lag = 0; check('a take-back that crosses a move ends the same on both', settle(a, c, t=25), where(a, c)); play([a, c], f'X.G.moves.length>{a.ev("X.G.moves.length") + 3}'); check('and the game still works', same(a, c), where(a, c))
def t_upgrade(b):
    a = Dev(b, 'Solo'); a.tap('[data-act=local]'); a.wait('X.live()'); play([a], 'X.G.moves.length>6'); n = a.ev('X.G.moves.length'); a.tap('[data-act=menu]'); a.tap('[data-act=upgrade]'); a.tap('[data-act=upgo]'); check('a game begun on one device gets a code', a.wait("X.G.role==='host'") and a.p.locator('#lsheet .code.big').count() == 1)
    c = Dev(b, 'Ben'); c.join('Ben', a.ev('X.G.gid')); c.wait("X.G&&(X.G.mySeat||X.ui.sheet&&X.ui.sheet.k==='seat')"); c.ev("X.ui.sheet") and c.tap('[data-act=seatpick][data-s=B]'); check('the second device gets every move so far', c.wait(f'X.G.mySeat==="B"&&X.G.moves.length==={n}') and settle(a, c), where(a, c)); a.p.locator('#lsheet .x').count() and a.tap('#lsheet .x'); play([a, c], f'X.G.moves.length>{n + 5}'); check('and play goes on', same(a, c))
def t_onedev(b):
    a, c, _, _ = pair(b); play([a, c], 'X.G.moves.length>4'); a.ev('X.DO.onephone()'); check('one device can play both sides', c.wait('X.G.oneSeat==="A"') and a.wait('X.live()')); play([a], 'X.G.moves.length>12'); check('the other follows along and can’t play', settle(a, c) and not c.ev('X.live()'), where(a, c)); a.ev('X.DO.twophones()'); check('and gets its seat back', c.wait('!X.G.oneSeat')); play([a, c]); check('to the end', same(a, c) and a.ev('!!X.S.over'))
def t_alerts(b):
    a, c = Dev(b, 'Ann', ',"alerts":true'), Dev(b, 'Ben', ',"alerts":true'); code = a.host('Ann'); c.join('Ben', code); c.wait('X.G&&X.G.mySeat==="B"'); settle(a, c); play([a, c], 'X.G.moves.length>3&&X.S.cur==="B"'); c.wait('X.G.alertIds&&X.G.alertIds.A'); a.p.close(); time.sleep(1.2); k = len(RELAY.alerts)
    for _ in range(12):
        if not c.ev('X.live()'): break
        c.ev(MOVE); c.wait('!X.playing')
    time.sleep(1.2); new = RELAY.alerts[k:]; check('a player who has put the game away gets one alert, when it’s really their turn', len(new) == 1, new); link = new[0]['click'] if new else ''; print('     alert:', new[0]['title'] + ' | ' + new[0]['message'] if new else '-')
    e = Dev(b, 'Ann3'); e.p.close(); e.open('?' + link.split('?')[-1]); check('its link opens that seat', bool(link) and e.wait('X.G&&X.G.mySeat==="A"') and settle(e, c), link)
def t_invite(b):
    a = Dev(b, 'Ann'); code = a.host('Ann'); c = Dev(b, 'Ben'); c.p.close(); c.open('?j=' + code); check('an invite link asks for a name first', c.wait("document.querySelector('#jcode')&&document.querySelector('#jcode').value==='" + code + "'")); c.named('Ben'); c.tap('[data-act=joingo]'); check('then joins', c.wait('X.G&&X.G.mySeat==="B"') and settle(a, c))
    for r in 'bcdefgh':
        a.ev('X.DO.home()'); a.tap('[data-act=roofs]'); a.tap(f'[data-act=roof][data-r={r}]'); g = a.host('Ann'); c.ev('X.DO.home()'); c.ev('X.ui.joinBox=false'); c.join('Ben', g); check(f'roof {r} is the same on both', c.wait(f'X.G&&X.G.gid==="{g}"&&X.G.mySeat==="B"') and settle(a, c) and c.ev('X.S.roof') == r, where(a, c)); play([a, c], 'X.G.moves.length>3')
def t_solo(b):
    a = Dev(b, 'Ann')
    for l in range(3):
        a.tap('[data-act=solosheet]'); a.tap(f'[data-act=solo][data-l="{l}"]'); a.wait('X.live()'); play([a]); check(f'a whole game against level {l + 1}', a.ev('!!X.S.over') and a.wait('document.querySelector(".fin")')); a.tap('.fin [data-act=home]')
    check('finished games are in the list', a.p.locator('.sv .gl').count() == 3); n = a.ev('Object.keys(X.games).length'); a.tap('[data-act=gdel]'); a.tap('[data-act=confirmok]'); check('and can be deleted', a.ev('Object.keys(X.games).length') == n - 1)
def t_take(b):
    a = Dev(b, 'Ann'); a.tap('[data-act=solosheet]'); a.tap('[data-act=solo][data-l="1"]'); a.wait('X.live()'); play([a], 'X.G.moves.length>5'); h, n = a.ev('X.P.stateHash(X.S)'), a.ev('X.S.P[X.mine(X.S)].log&&0')
    a.ev(MOVE); a.wait('X.live()||X.S.over', 30); a.tap('[data-act=undo]'); check('undo against the computer comes back to your own last turn', a.wait(f'X.live()&&X.P.stateHash(X.S)==="{h}"'), where(a))
    a.p.close(); a.open(); check('and survives closing the page', a.wait('X.live()') and a.ev('X.P.stateHash(X.S)') == h)
def t_lessons(b):
    a = Dev(b, 'Ann'); L = a.ev('typeof LESSONS==="undefined"?0:1') if False else a.p.evaluate('__HR.DO.lessons()||document.querySelectorAll("#lsheet [data-act=lesson]").length'); a.p.evaluate('__HR.DO.close()'); check('there are lessons', L > 0, L)
    for n in range(L):
        a.p.evaluate('n=>__HR.DO.lesson({n})', n); k = 0
        while k < 200 and not a.ev('!!X.G.lesson.end'):
            k += 1; a.wait('!X.playing&&!X.G.lesson.go', 20)
            if a.p.locator('[data-act=lesnext]').count(): a.tap('[data-act=lesnext]')
            elif a.p.locator('[data-act=lesend]').count(): break
            else:
                a.ev('''(()=>{ const s=X.lstep(), w=s.want, S=X.S; let x=null; if(w.t==='rest') x={t:'rest'}; else if(w.t==='pot') x={t:'pot',c:w.c!=null?w.c:X.E.moves(S).find(m=>m.t==='pot').c}; else { const ok=X.E.moves(S).filter(m=>m.t==='bed'&&(w.i==null||m.i===w.i)&&(w.o==null||w.c==null||m.o===w.o&&m.c===w.c)); x=ok[0]||{t:'bed',i:w.i,o:w.o,c:w.c}; } X.act(x); })()''')
            time.sleep(.05)
        check(f'lesson {n + 1} can be finished', a.p.locator('[data-act=lesend]').count() == 1, (a.ev('[X.G.lesson.i,X.G.lesson.go,X.playing]'), a.p.inner_text('#say')))

if __name__ == '__main__':
    want = sys.argv[1:]
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome')
        for n, f in [(k[2:], v) for k, v in list(globals().items()) if k.startswith('t_')]:
            if want and n not in want: continue
            print('--', n, flush=True); t0 = time.time()
            try: f(b)
            except Exception as e: check(n + ' ran to the end', False, repr(e)[:600])
            RELAY.lag = 0; RELAY.come_up() if RELAY.down else None
            for c in list(b.contexts): c.close()
            print(f'     {time.time() - t0:.0f} s', flush=True)
        b.close()
    if ERRS: print('page errors:', *list(dict.fromkeys(ERRS))[:12], sep='\n  ')
    print('all passed' if not FAILS and not ERRS else f'{len(FAILS)} failed: {FAILS}'); sys.exit(bool(FAILS or ERRS))
