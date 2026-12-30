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
PREFS = '"fast":true,"view":"flat","fx":false,"music":false,"coach":false,"seen":{"intro":1}'       # the flat view: many pages at once, so no 3D
# Pocket Table's bridge, as a stand-in: what the page asks of the app is kept in window.__sent
APP = "window.__sent=[];window.webkit={messageHandlers:{app:{postMessage:m=>{try{window.__sent.push(JSON.parse(JSON.stringify(m)))}catch(_){}}}}};"
class Dev:
    def __init__(s, b, name, prefs='', app=False, dpr=1):
        s.ctx = b.new_context(viewport={'width': 393, 'height': 852}, device_scale_factor=dpr, has_touch=True, service_workers='block', reduced_motion='reduce'); s.name = name
        if LIVE: s.ctx.route('**/alert', lambda q: q.fulfill(status=200, body='{}', headers={'Access-Control-Allow-Origin': '*'}))
        s.ctx.add_init_script(('' if LIVE else f"self.__RELAY='http://127.0.0.1:{rel.server_address[1]}'; ") + f"if(!localStorage.getItem('honeyroof.prefs')) localStorage.setItem('honeyroof.prefs','{{{PREFS}{prefs}}}');")
        if app: s.ctx.add_init_script(APP)
        s.open()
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
    a = Dev(b, 'Ann'); a.tap('[data-act=solosheet]'); a.tap('[data-act=solo][data-l="1"]'); a.wait('X.live()'); play([a], 'X.G.moves.length>5'); a.wait('X.live()', 30); h = a.ev('X.P.stateHash(X.S)')
    a.ev(MOVE); a.wait('X.live()||X.S.over', 30); a.tap('[data-act=undo]'); check('undo against the computer comes back to your own last turn', a.wait(f'X.live()&&X.P.stateHash(X.S)==="{h}"'), where(a))
    a.p.close(); a.open(); check('and survives closing the page', a.wait('X.live()') and a.ev('X.P.stateHash(X.S)') == h)
def t_lessons(b):
    a = Dev(b, 'Ann'); L = a.p.evaluate('__HR.DO.lessons()||document.querySelectorAll("#lsheet [data-act=lesson]").length'); a.p.evaluate('__HR.DO.close()'); check('there are lessons', L > 0, L)
    for n in range(L):
        a.p.evaluate('n=>__HR.DO.lesson({n})', n); k = 0
        while k < 200 and not a.ev('!!X.G.lesson.end'):
            k += 1; a.wait('!X.playing&&!X.G.lesson.go', 20)
            if a.p.locator('[data-act=lesnext]').count(): a.tap('[data-act=lesnext]')
            elif a.p.locator('[data-act=lesend]').count(): break
            else:
                a.ev('''(()=>{ const s=X.lstep(), w=s.want, S=X.S; let x={t:'rest'}; if(w.t==='pot') x={t:'pot',c:w.c!=null?w.c:X.E.geo(S.roof).cells.find(c=>!S.P[S.cur].grid[c])}; if(w.t==='bed'){ const i=w.i==null?0:w.i, l=X.E.spots(S,S.cur,X.E.stall(S,i)), q=w.o!=null&&w.c!=null?w:s.place||l[0]; x={t:'bed',i,o:q.o,c:q.c}; } X.act(x); })()''')
            time.sleep(.05)
        check(f'lesson {n + 1} can be finished', a.p.locator('[data-act=lesend]').count() == 1, (a.ev('[X.G.lesson.i,X.G.lesson.go,X.playing]'), a.p.inner_text('#say')))

SHOTS = os.environ.get('REPORT_SHOTS')      # a folder for t_report's two pictures (the sheet from the menu and from home), if given
def t_report(b):
    """Report a problem (games-ios docs/LAYOUT.md section 7): from home (Settings) and from the menu, kept while offline, refused, and in the app"""
    if LIVE: print('     skipped: it would send reports to the real relay'); return
    import json
    RELAY.reports.clear(); e0 = len(ERRS)
    def got(n, t=8):
        t0 = time.time()
        while time.time() - t0 < t and len(RELAY.reports) < n: time.sleep(.1)
        return len(RELAY.reports) >= n
    says = lambda d, w: d.wait(f"(()=>{{const h=document.querySelector('#report-sheet');return h&&/{w}/.test(h.shadowRoot.querySelector('.say').textContent)}})()", 8)
    queue = lambda d: json.loads(d.p.evaluate("localStorage.getItem('report.queue.v1')") or '[]')
    def send(d, text): d.p.locator('#report-sheet textarea').fill(text); d.p.locator('#report-sheet .go').click()
    def from_home(d): d.tap('.hbar [data-act=settings]'); d.tap('#lsheet [data-act=report]')
    def from_menu(d): d.tap('[data-act=menu]'); d.tap('#lsheet [data-act=report]')
    is_open = lambda d: d.p.locator('#report-sheet').count() == 1
    gone = lambda d: d.wait("!document.querySelector('#report-sheet')", 5)
    shot = lambda d, n: SHOTS and (os.makedirs(SHOTS, exist_ok=True), d.p.screenshot(path=os.path.join(SHOTS, n)))
    d = Dev(b, 'Ann', dpr=2); build = d.p.evaluate("document.querySelector('meta[name=build]').content"); d.named('Ann')
    from_home(d); check('report: from home (Settings) the sheet opens, Settings closes', is_open(d) and d.p.locator('#report-sheet h2').inner_text() == 'Report a problem' and d.ev('!X.ui.sheet&&X.ui.home'))
    check('report: Send waits for words', d.p.locator('#report-sheet .go').is_disabled()); time.sleep(.3); shot(d, 'honeyroof-home.png')
    d.p.keyboard.press('Escape'); check('report: Escape closes it', not is_open(d) and d.ev('!X.ui.sheet'))
    from_home(d); d.p.locator('#report-sheet .no').click(); check('report: Cancel closes it', not is_open(d))
    from_home(d); d.p.locator('#report-sheet input[type=file]').set_input_files(os.path.join(ROOT, 'icon-512.png'))
    d.p.wait_for_function("() => { const i = document.querySelector('#report-sheet').shadowRoot.querySelector('.pic img'); return i && !i.hidden; }")
    send(d, 'The home screen looks odd'); ok = got(1); r = RELAY.reports[0] if ok else {}
    check('report: from home it reaches the relay', ok and r.get('game') == 'honeyroof' and r.get('where') == 'web' and r.get('text') == 'The home screen looks odd' and r.get('name') == 'Ann', {k: r.get(k) for k in ('game', 'where', 'text', 'name')})
    check('report: with the build, the screen and the picture', bool(build) and r.get('build') == build and r.get('device', {}).get('w') == 393 and (r.get('shot') or '').startswith('data:image/jpeg') and len(r['shot']) < 600000, (r.get('build'), build, len(r.get('shot') or '')))
    st = r.get('state') or {}; check('report: at home the state says so, with the prefs', st.get('home') is True and st.get('game') is None and 'coach' in (st.get('prefs') or {}), st)
    check('report: the sheet closes after "Sent"', gone(d))
    # a game on one device: the menu has it; the menu closes, the game goes with it
    d.tap('[data-act=local]'); d.wait('X.live()'); play([d], 'X.G.moves.length>5')
    from_menu(d); check('report: from the menu the sheet opens, the menu closes', is_open(d) and d.ev('!X.ui.sheet&&!X.ui.home')); time.sleep(.3); shot(d, 'honeyroof-menu.png')
    d.p.keyboard.press('Escape'); check('report: Escape closes it, and only it', not is_open(d) and d.ev('!X.ui.sheet&&!X.ui.home'))
    from_menu(d); d.p.locator('#report-sheet .no').click(); check('report: Cancel closes it', not is_open(d))
    # seat and alert secrets in the record stay out of it (the shared block drops them at any depth)
    d.ev("(X.G.alertIds={A:'a1',B:'a2'},X.G.nonce='n-1',X.G.sentA='mine3333',X.G.deep={seats:[{nonces:['n-2'],alertId:'a3',alertTopic:'t',pushToken:'p',deviceToken:'q'}]},0)")
    from_menu(d); send(d, 'A move went wrong'); ok = got(2); r = RELAY.reports[1] if ok else {}; st = r.get('state') or {}; g = st.get('game') or {}
    check('report: from a game, its record goes with it', ok and st.get('home') is False and g.get('gid') == d.ev('X.G.gid') and len(g.get('moves', [])) == d.ev('X.G.moves.length') > 5 and g.get('names') == d.ev('X.G.names'), (g.get('gid'), len(g.get('moves', []))))
    held = json.dumps(st); check('report: without its seat and alert secrets', g.get('deep') == {'seats': [{}]} and not [k for k in ('nonce', 'nonces', 'alertIds', 'alertId', 'alertTopic', 'pushToken', 'deviceToken') if f'"{k}"' in held] and 'mine3333' not in held and g.get('sentA') == 'set', g.get('deep'))
    d.ev("(delete X.G.alertIds,delete X.G.nonce,delete X.G.sentA,delete X.G.deep,0)"); gone(d)
    from_menu(d); d.p.locator('#report-sheet input.st').uncheck(); send(d, 'No game please'); ok = got(3)
    check('report: unticked, no game goes', ok and RELAY.reports[2].get('state') is None and RELAY.reports[2].get('text') == 'No game please'); gone(d)
    d.p.evaluate('setTimeout(() => { throw new Error("boom in a test"); })'); time.sleep(.3)
    from_menu(d); send(d, 'After an error'); ok = got(4)
    check('report: recent errors go with it', ok and any('boom in a test' in e for e in RELAY.reports[3].get('errors', [])), RELAY.reports[3].get('errors') if ok else None); gone(d)
    # keys typed into the sheet never reach the game (a chosen bed stays as it was, nothing is planted)
    d.wait('X.live()'); d.p.keyboard.press('1'); time.sleep(.15); look = "[X.G.moves.length,X.P.stateHash(X.S),JSON.stringify(X.ui.sel),X.ui.sheet,X.ui.home]"; before = d.ev(look)
    from_menu(d); d.p.locator('#report-sheet textarea').click()
    for k in ['r', 'f', '1', 'u', 'Space', 'Enter', '2', 'Backspace', 'ArrowLeft', 'z']: d.p.keyboard.press(k)
    typed = d.p.locator('#report-sheet textarea').input_value(); check('report: typing in the sheet stays in the sheet', typed == 'rf1u z\n', repr(typed))
    d.p.keyboard.press('Escape'); check('report: and the game is as it was', json.loads(before[2]) and d.ev(look) == before, (before, d.ev(look)))
    # an older relay (no /report yet): kept, never "Sent"; one that says it isn't a report: refused and dropped
    RELAY.report_status = 404; from_menu(d); send(d, 'An old relay')
    check('report: a relay without /report: kept, not "Sent"', says(d, 'Kept on this device') and len(queue(d)) == 1 and len(RELAY.reports) == 4, queue(d)); gone(d)
    RELAY.report_status = 400; from_menu(d); send(d, 'Not a report')
    check('report: refused as not a report: dropped, and it says so', says(d, 'refused') and d.p.evaluate("localStorage.getItem('report.queue.v1')") is None); RELAY.report_status = 0; gone(d)
    # no internet: kept on the device, sent by itself on the next load once it's back
    RELAY.go_down(); from_menu(d); send(d, 'Sent while offline')
    check('report: offline, it is kept', says(d, 'Kept on this device') and len(RELAY.reports) == 4 and len(queue(d)) == 1, queue(d))
    RELAY.come_up(); d.p.reload(); d.p.wait_for_function('()=>!!window.__HR'); ok = got(5, 12)
    check('report: back online, it goes by itself', ok and RELAY.reports[4].get('text') == 'Sent while offline' and d.p.evaluate("localStorage.getItem('report.queue.v1')") is None, [x.get('text') for x in RELAY.reports])
    d.ctx.close()
    # in the app: it takes the picture (op snap), then hands the report to the app (op report); nothing goes to the relay from the page
    A = Dev(b, 'App', app=True); A.tap('[data-act=local]'); A.wait('X.live()'); play([A], 'X.G.moves.length>2'); from_menu(A)
    check('app: it asks for the picture, the menu already shut', A.wait("window.__sent.some(m=>m.op==='snap')", 3) and A.ev('!X.ui.sheet'))
    A.p.evaluate('window.__reportSnapped("data:image/jpeg;base64,/9j/4AAQ")'); A.p.wait_for_selector('#report-sheet input.sh', timeout=3000)
    check('app: no file box, a picture box instead', A.p.locator('#report-sheet input[type=file]').count() == 0)
    n = len(RELAY.reports); A.p.locator('#report-sheet textarea').fill('From the app'); A.p.locator('#report-sheet .go').click()
    check('app: the app is handed it', A.wait("window.__sent.some(m=>m.op==='report')", 3))
    m = [x for x in A.p.evaluate('window.__sent') if x.get('op') == 'report'][0]
    check('app: the game, the words and the picture asked for', m['report']['game'] == 'honeyroof' and m['report']['text'] == 'From the app' and m['shot'] is True and m['report']['where'] == 'app' and (m['report'].get('state') or {}).get('game', {}).get('gid') == A.ev('X.G.gid'), {k: m['report'].get(k) for k in ('game', 'text', 'where')})
    time.sleep(.5); check('app: nothing went to the relay from the page', len(RELAY.reports) == n)
    A.p.evaluate('window.__reportDone({sent: true})'); check('app: the app says sent: the sheet says so', says(A, 'Sent'))
    A.ctx.close()
    ERRS[e0:] = [e for e in ERRS[e0:] if 'boom in a test' not in e and 'status of 400' not in e]      # the error made on purpose, and the relay's 400 on purpose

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
