"""Pictures of the 3D scene. Run: ../games-ios/.venv/bin/python tests/world_shots.py [sizes] [states] [--out DIR] [--gfx auto|high|low] [--bare]
sizes: 390,360,466,951,844,834,1376 or all. States: names from tests/world.html, name@B or name@both for the other looks, home (in the title page's free space), ghost, bad, marks.
The app icon: tests/world_shots.py --icon src/icon.png"""
import functools, http.server, io, os, sys, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
args = sys.argv[1:]
def opt(n, d=None):
    if n in args: i = args.index(n); v = args[i + 1]; del args[i:i + 2]; return v
    return d
ICON, OUT, GFX, BARE = opt('--icon'), opt('--out', os.path.join(ROOT, 'shots', 'world')), opt('--gfx', 'auto'), '--bare' in args
if BARE: args.remove('--bare')
SIZES = {'390': (390, 844, 3), '360': (360, 640, 3), '466': (466, 678, 2), '951': (951, 669, 2), '844': (844, 390, 3), '834': (834, 1194, 2), '1376': (1376, 1032, 1)}
pick = list(SIZES) if not args or args[0] == 'all' else args[0].split(',')
states = args[1].split(',') if len(args) > 1 else ['home', 'start', 'early', 'mid', 'mid@B', 'mid@both', 'late', 'over', 'ghost', 'bad', 'marks']
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
SHOW = """async s => { const [n, who] = s.split('@'); W.ghost(null); W.mark([]); if (n === 'home') { W.frame(TITLE()); W.home(true); await until(() => !W._t.jobs); W._t.setTime(30); return; }
  if (n === 'ghost' || n === 'bad') { await show('mid', who || 'A'); const S = stateAt('a', .5), ok = n === 'ghost'; let g = null; for (const id of [21, 25, 19, 13, 5, 3]) { const w = who || 'A', l = EN.spots(S, w, id); if (l.length) { g = {w, id, ...l[Math.floor(l.length / 2)], ok: true}; break; } } if (!ok) g = {...g, c: 20, ok: false}; W.ghost(g); return; }
  if (n === 'marks') { await show('mid', who || 'A'); const S = stateAt('a', .5), b = EN.patches(S, 'A'), G = EN.geo('a'); W.mark([{w: 'A', cells: (b[0] || []).slice(0, 5), k: 'hint'}, {w: 'A', cells: G.cells.filter(c => S.P.A.grid[c]).slice(0, 12), k: 'wish'}, {w: 'B', cells: EN.patches(S, 'B')[0].slice(0, 6), k: 'good'}]); return; }
  await show(n, who || 'A'); W._t.setTime(30); }"""
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', headless=True, args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
    if ICON:
        from PIL import Image
        p = b.new_page(viewport={'width': 1024, 'height': 1024}, device_scale_factor=2); p.goto(f'http://127.0.0.1:{port}/tests/world.html?bare&icon&gfx=high'); p.wait_for_function('self.READY'); p.evaluate('self.ICON()'); p.wait_for_timeout(400)
        Image.open(io.BytesIO(p.screenshot())).convert('RGB').resize((1024, 1024), Image.LANCZOS).save(ICON); pick = []
    else: os.makedirs(OUT, exist_ok=True)
    for s in pick:
        w, h, d = SIZES[s]; c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=d); p = c.new_page(); errs = []
        p.on('console', lambda m: errs.append(m.text) if m.type in ('error', 'warning') else None); p.on('pageerror', lambda e: errs.append(str(e)))
        p.goto(f'http://127.0.0.1:{port}/tests/world.html?gfx={GFX}' + ('&bare' if BARE else ''))
        try: p.wait_for_function('self.READY', timeout=20000)
        except Exception: print('NOT READY', errs[:8], p.evaluate('self.W && W._t.info()')); c.close(); continue
        for st in states:
            p.evaluate(SHOW, st); p.wait_for_timeout(900); p.screenshot(path=f'{OUT}/{s}-{st.replace("@", "-")}.png')
        print(s, p.evaluate('W._t.info()'), errs[:6]); c.close()
    b.close()
srv.shutdown()
