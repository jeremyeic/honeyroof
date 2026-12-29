"""Checks the 3D scene (src/world.js) in a real browser. Takes about two minutes, so go through the slot:
    python3 ../games-ios/tools/slot.py ../games-ios/.venv/bin/python tests/world_check.py [quick|webkit]
quick: only the phone size. webkit: only the picture and the short check in Safari's engine."""
import functools, glob, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QUICK, WEBKIT = 'quick' in sys.argv, 'webkit' in sys.argv
SIZES = {'390': (390, 844, 3), '360': (360, 640, 3), '466': (466, 678, 2), '951': (951, 669, 2), '844': (844, 390, 3), '834': (834, 1194, 2), '1376': (1376, 1032, 1)}
bad, notes = [], {}


def ok(name, good, more=''):
    print(('  ok   ' if good else '  BAD  ') + name + (f'  {more}' if more != '' else ''), flush=True)
    if not good: bad.append(name)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()

# ---- helpers inside the page ----
TOOLS = """() => {
  self.nap = ms => new Promise(r => setTimeout(r, ms)); self.idle = () => until(() => !W._t.jobs);
  self.CV = document.getElementById('world');
  self.grab = (w = 390) => { W._t.step(.0001); const c = document.createElement('canvas'), h = Math.round(w * CV.height / CV.width); c.width = w; c.height = h; const x = c.getContext('2d', {willReadFrequently: true}); x.drawImage(CV, 0, 0, w, h); return x.getImageData(0, 0, w, h); };
  self.apart = (a, b, lim = 40) => { let n = 0, sx = 0, sy = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; const A = a.data, B = b.data; for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > lim) { const p = i / 4, x = p % a.width, y = p / a.width | 0; n++; sx += x; sy += y; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return {n, x: sx / n, y: sy / n, x0, x1, y0, y1, k: innerWidth / a.width}; };
  // at() and cellAt() against each other, both roofs inside the frame, roofAt() on every square
  self.fits = () => { const F = FRAME(), m = W._t.model, G = EN.geo(m.roof); let err = 0, out = 0, lost = 0, small = 1e9, big = 0; for (const w of ['A', 'B']) { let s = 0; for (const c of G.cells) for (const [a, b] of [[.5, .5], [.05, .1], [.97, .9]]) { const r = Math.floor(c / 9) + a, k = c % 9 + b, p = W.at(w, r, k), q = W.cellAt(p.x, p.y, w); s = p.s; err = Math.max(err, q ? Math.hypot(q.r - r, q.k - k) * p.s : 99); if (p.x < F.x - .5 || p.y < F.y - .5 || p.x > F.x + F.w + .5 || p.y > F.y + F.h + .5) out++; if (W.roofAt(p.x, p.y) !== w) lost++; } small = Math.min(small, s); big = Math.max(big, s); } return {err, out, lost, small: +small.toFixed(1), big: +big.toFixed(1)}; };
}"""
FIT = """async list => { const res = {err: 0, out: 0, lost: 0, px: {}}; const add = (n, f) => { res.err = Math.max(res.err, f.err); res.out += f.out; res.lost += f.lost; if (n) res.px[n] = f.big + '/' + f.small; if (f.out || f.lost || f.err > 1) res.bad = (res.bad || '') + ' ' + n + JSON.stringify(f); };
  for (const st of list) { for (const l of ['A', 'B', 'both']) { W.look(l, true); W.sync(modelOf(st), {quiet: true}); add('', fits()); await idle(); add(st + '@' + l, fits()); } }
  W.look('A', true); W.look('B'); W.rush(); add('after rush', fits()); const F = FRAME(); W.frame({...F, y: F.y + 9, h: F.h - 18}); add('', {...fits(), out: 0}); W.frame(F); add('after frame', fits()); return res; }"""


def page(b, size, q=''):
    w, h, d = SIZES[size]; c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=d); p = c.new_page(); p.errs = []
    p.on('console', lambda m: p.errs.append(m.text) if m.type in ('error', 'warning') else None); p.on('pageerror', lambda e: p.errs.append(str(e)))
    p.add_init_script("self.LONG = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) LONG.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({entryTypes: ['longtask']}); } catch (e) {}")
    p.goto(f'http://127.0.0.1:{port}/tests/world.html?bare{q}'); p.wait_for_function('self.READY', timeout=60000); p.evaluate(TOOLS); return p


with sync_playwright() as pw:
    if not WEBKIT:
        b = pw.chromium.launch(channel='chrome', headless=True, args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
        # ---- the longest wait: best of three, because other work on this Mac can hold a page up ----
        print('speed'); best = None; p = page(b, '390'); r = p.evaluate("async () => { await nap(300); LONG.length = 0; await nap(0); const t = performance.now(); while (performance.now() - t < 80); await nap(300); return LONG.map(l => l[1]); }"); p.context.close(); ok('the meter for long waits works (80 ms on purpose)', any(v >= 75 for v in r), r)
        for _ in range(3):
            p = page(b, '390'); r = p.evaluate("""async () => { await nap(900); const born = LONG.map(l => l[1]); LONG.length = 0; const L = G('a'); await nap(300); LONG.length = 0; W.look('A', true); W.sync(modelFrom(L[0]), {quiet: true}); await idle(); await nap(100); const roof = LONG.map(l => l[1]); LONG.length = 0; let top = 0;
                for (const S of L) { const m = modelFrom(S), t = performance.now(); W.sync(m, {quiet: true}); top = Math.max(top, performance.now() - t); await nap(25); } await nap(200); const sync = LONG.map(l => l[1]); LONG.length = 0; W.sync(modelOf('roof-c'), {quiet: true}); await idle(); await nap(700); W.home(true); await nap(1200); return {init: Math.max(0, ...born), roof: Math.max(0, ...roof), sync: Math.max(0, ...sync), other: Math.max(0, ...LONG.map(l => l[1])), top: Math.round(top)}; }""")
            r['worst'] = max(r['init'], r['roof'], r['sync'], r['other']); print('      ', r); e = p.errs; p.context.close(); best = r if best is None or r['worst'] < best['worst'] else best
            if best['worst'] < 50: break
        notes['longest'] = best; ok('nothing blocks for 50 ms (0: nothing over the 50 ms the browser reports)', best['worst'] < 50, best); ok('no complaints while starting', not e, e[:3])
        # ---- every size ----
        for s in ['390'] if QUICK else SIZES:
            p = page(b, s); print(s); r = p.evaluate(FIT, ['mid', 'roof-b', 'roof-h'] if s != '390' else ['mid', 'roof-b', 'roof-c', 'roof-d', 'roof-e', 'roof-f', 'roof-g', 'roof-h'])
            ok(f'{s}: at and cellAt agree', r['err'] < 1, f"{r['err']:.6f} px"); ok(f'{s}: both roofs inside the frame', r['out'] == 0, r.get('bad', '')); ok(f'{s}: roofAt knows every square', r['lost'] == 0); notes['px ' + s] = {k: v for k, v in r['px'].items() if k.startswith('mid')}
            r = p.evaluate("""async () => { await show('over', 'A'); await nap(700); W._t.hold(true); const g = W._t.renderer, o = {}; for (const l of ['A', 'both']) { W.look(l, true); W._t.step(.001); W._t.step(.001); g.info.autoReset = false; g.info.reset(); W._t.step(.001); const c = [g.info.render.calls, g.info.render.triangles]; g.info.reset(); W._t.shadow(); W._t.step(.001); o[l] = [...c, g.info.render.calls, g.info.render.triangles]; g.info.autoReset = true; } W._t.hold(false); return o; }""")
            notes['draw ' + s] = r; c = max(v[0] for v in r.values()); t = max(v[1] for v in r.values()); ok(f'{s}: at most 120 draw calls, 250k triangles (roofs full)', c <= 120 and t <= 250000, f"{r}  [calls, triangles, the same with shadows redrawn]")
            # what is drawn is where at() says: light one square up and look for it
            r = p.evaluate("""async () => { const o = []; for (const [st, l, w, c] of [['start', 'A', 'A', 40], ['start', 'A', 'B', 60], ['start', 'B', 'B', 77], ['start', 'both', 'A', 8], ['start', 'both', 'B', 72]]) { W._t.hold(false); await show(st, l); await nap(250); W._t.hold(true); W.mark([]); const a = grab(innerWidth); W.mark([{w, cells: [c], k: 'bad'}]); const d = apart(a, grab(innerWidth), 60), p = W.at(w, Math.floor(c / 9) + .5, c % 9 + .5); o.push([d.n, +(((d.x0 + d.x1 + 1) / 2 - p.x) / p.s).toFixed(2), +(((d.y0 + d.y1 + 1) / 2 - p.y) / p.s).toFixed(2)]); W.mark([]); } W._t.hold(false); return o; }""")
            ok(f'{s}: a lit square is drawn where at() says', all(n > 20 and abs(x) < .15 and abs(y) < .2 for n, x, y in r), r)
            ok(f'{s}: no complaints', not p.errs and not p.evaluate('W._t.info().err'), p.errs[:3])
            if s != '390': p.context.close()
            else: main = p
        # ---- behaviour, on the phone size ----
        p = main; print('behaviour'); api = 'init gfx resize pause frame look sync play rush ghost mark cellAt at roofAt thumb home'.split()
        r = p.evaluate("""async () => { const o = []; for (const [w, h, f] of [[390, 844, TITLE()]]) { W.frame(f); W.home(true); const G = EN.geo('a'); for (const t of [0, 12, 24, 36, 60, 90]) { W._t.setTime(t); await nap(60); let out = 0; for (const w2 of ['A', 'B']) for (const [r, k] of [[0, 0], [0, G.w], [G.h, 0], [G.h, G.w]]) { const q = W.at(w2, r, k); out = Math.max(out, f.x - q.x, q.x - f.x - f.w, f.y - q.y, q.y - f.y - f.h); } const P = W._t.pose(); o.push([+out.toFixed(1), Math.round(P.cy - P.f * Math.tan(P.pitch))]); } } W.frame(FRAME()); W.look('A', true); return o; }"""); ok('title: both gardens stay in the free space, sky and sea above', all(a <= 1 and 30 < y < 175 for a, y in r), f'{r}  [px outside, height of the horizon]')
        ok('every function is there', p.evaluate("l => l.every(f => typeof W[f] === 'function') && 'onThumb' in W && ['clock', 'step', 'info'].every(f => f in W._t || f === 'clock' && 'hold' in W._t) && !!W._t.renderer", api))
        r = p.evaluate("""async () => { await show('late', 'A'); await nap(200); const a = W._t.info().rebuilds; W.sync(modelOf('late')); W.sync(modelOf('late'), {quiet: true}); await nap(200); return [a, W._t.info().rebuilds]; }"""); ok('the same table twice rebuilds nothing', r[0] == r[1], r)
        r = p.evaluate("""async () => { const o = {}, L = G('a'), seen = {}; for (let i = 1; i < L.length; i++) for (const f of L[i].fx) if (!seen[f.k]) seen[f.k] = [f, i]; const more = {treat: {k: 'treat', w: 'A'}, pot: null, gift: {k: 'gift', w: 'B', d: 9, g: 'jar'}, wish: {k: 'wish', w: 'A', q: 'meadow', n: 5}, undo: {k: 'undo'}, rest: {k: 'rest', w: 'A', n: 3}, walk: {k: 'walk', w: 'A', from: 3, to: 6}, turn: {k: 'turn', w: 'B'}, over: null}; for (const k in more) if (!seen[k] && more[k]) seen[k] = [more[k], 20]; W.look('A', true);
            for (const k in seen) { const [f, i] = seen[k]; W.sync(modelFrom(L[i - 1]), {quiet: true}); await idle(); const t = performance.now(), r = await Promise.race([W.play(f, modelFrom(L[i])).then(() => 'done', () => 'rejected'), nap(4500).then(() => 'stuck')]); o[k] = [r, Math.round(performance.now() - t)]; W.sync(modelFrom(L[i]), {quiet: true}); } return o; }""")
        want = 'treat bed pot rest walk harvest gift wish turn undo over'.split(); ok('every happening settles in time', all(k in r and r[k][0] == 'done' and r[k][1] < (3300 if k == 'over' else 1700) for k in want), r); notes['plays'] = {k: v[1] for k, v in r.items()}
        r = p.evaluate("""async () => { const L = G('b'), look = l => { W._t.hold(true); W._t.setTime(50); W._t.shadow(); const g = grab(); W._t.hold(false); return g; }; await show('roof-b', 'A'); W.sync(modelFrom(L[0]), {quiet: true}); await idle(); for (let i = 1; i < 30; i++) { for (const f of L[i].fx) W.play(f, modelFrom(L[i])); if (i % 3 === 0) await nap(60); } W.rush(); W._t.tw.clear(); const same = ['A', 'B'].every(w => JSON.stringify(W._t.HS[w].P.grid) === JSON.stringify(L[29].P[w].grid)); await nap(80); const a = look(); W.sync(modelFrom(L[0]), {quiet: true}); W.sync(modelFrom(L[29]), {quiet: true}); await nap(80); return [same, apart(a, look()).n]; }"""); ok('a rushed game ends as the plain table', r[0] and r[1] < 900, f'{r[1]} of 330,000 dots differ (bees, cat)')
        r = p.evaluate("""async () => { const o = []; for (const [n, l] of [['mid', 'A'], ['mid', 'B'], ['late', 'both'], ['roof-c', 'B'], ['start', 'A']]) { W._t.hold(false); await show(n, l); await nap(700); W._t.hold(true); const a = grab(); W._t.shadow(); o.push(apart(a, grab()).n); } W._t.hold(false); return o; }"""); ok('no shadows left behind after a jump', max(r) < 1500, r)
        r = p.evaluate("""async () => { await show('mid', 'A'); await nap(300); moves = 0; W.look('B'); await nap(250); const mid = moves; await nap(700); const end = moves; await nap(300); return [mid, end, moves]; }"""); ok('onMove during the glide and not after it', r[0] > 2 and r[1] > r[0] and r[1] == r[2], r)
        r = p.evaluate("""async () => { await show('mid', 'A'); await nap(1500); const a = W._t.info().drawn; await nap(2000); const n = W._t.info().drawn - a; W.pause(true); await nap(100); const c = W._t.info().drawn; await nap(500); const still2 = W._t.info().drawn - c; W.pause(false); await nap(300); return [n / 2, still2, W._t.info().drawn - c]; }"""); ok('about 30 pictures a second when only the wind moves', 12 < r[0] < 40, r[0]); ok('none while paused, and on again', r[1] == 0 and r[2] > 0, r[1:])
        r = p.evaluate("""async () => { await show('start', 'A'); const S = stateAt('a', 0), o = []; await nap(300); for (const [id, or] of [[13, 0], [9, 5], [27, 6], [31, 3], [12, 1]]) { const way = EN.BEDS[id].way[or], c = 3 * 9 + 3; if (!way) continue; W.ghost(null); await nap(60); W._t.hold(true); const a = grab(innerWidth); W._t.hold(false); W.ghost({w: 'A', id, o: or, c, ok: true}); await nap(350); const cells = (W._t.HS.A.marks.hand || [[[]]])[0][0].map(q => q[0] * 9 + q[1]).sort((x, y) => x - y), want = EN.cellsAt(id, or, c).slice().sort((x, y) => x - y); W.ghost({w: 'A', id, o: or, x: 200, y: 400, ok: false}); await nap(350); W._t.hold(true); const d = apart(a, grab(innerWidth)); W._t.hold(false); o.push([JSON.stringify(cells) === JSON.stringify(want), Math.round((d.x0 + d.x1) / 2 - 200), Math.round((d.y0 + d.y1) / 2 - 400)]); } W.ghost({w: 'A', id: 'pot', c: 40, ok: true}); await nap(200); W.ghost(null); await nap(100); return o; }"""); ok('the lifted bed lights its own squares and hangs at the finger', len(r) > 3 and all(g and abs(x) < 30 and abs(y) < 75 for g, x, y in r), r)
        r = p.evaluate("""async () => { const o = {n: 0, bad: []}; const list = []; for (const b of EN.BEDS) b.way.forEach((w, i) => { if (w && (b.uniq ? true : true)) list.push([b.id, i]); }); const pick = list.filter((_, i) => i % 5 === 0 || i % 8 > 5); const cv = pick.map(([id, i]) => W.thumb(id, i, 74)); const t0 = performance.now(); await until(() => performance.now() - t0 > 45000 || cv.every(c => c.__ || c.getContext('2d').getImageData(c.width >> 1, 0, 1, c.height).data.some(v => v))); await nap(2500);
            const shapes = pick.map(([id, i], n) => { const w = EN.BEDS[id].way[i], c = cv[n], d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 128) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const set = new Set(w.c.map(q => q.join())); let wrong = 0; for (let r = 0; r < w.h; r++) for (let k = 0; k < w.w; k++) { const x = Math.round(x0 + (x1 - x0) * (k + .5) / w.w), y = Math.round(y0 + (y1 - y0) * (r + .55) / w.h), on = d[(y * c.width + x) * 4 + 3] > 128; if (on !== set.has(r + ',' + k)) wrong++; } if (x1 < 0 || wrong) o.bad.push([id, i, wrong]); if (x0 < 1 || y0 < 1 || x1 > c.width - 2 || y1 > c.height - 2) o.cut = (o.cut || 0) + 1; o.n++; }); o.same = W.thumb(pick[0][0], pick[0][1], 74) === cv[0]; o.px = cv[0].width; return o; }"""); ok('market pictures show the right shape, turned and flipped, uncut and kept', r['n'] > 20 and not r['bad'] and not r.get('cut') and r['same'], r)
        r = p.evaluate("""async () => { await show('late', 'A'); const o = {}; for (const l of ['low', 'high', 'auto']) { W.gfx(l); await idle(); await nap(600); const i = W._t.info(); o[l] = [i.calls, i.tris, i.dpr, W._t.renderer.shadowMap.enabled]; } return o; }"""); ok('low: fewer flowers, no shadows, 1.5 dots', r['low'][1] < r['auto'][1] and not r['low'][3] and r['low'][2] <= 1.5 and r['auto'][3], r); notes['gfx'] = r
        r = p.evaluate("""async () => { await show('mid', 'A'); await nap(500); W._t.hold(true); W._t.setTime(20); W._t.shadow(); const a = grab(); W._t.hold(false); const x = W._t.renderer.getContext().getExtension('WEBGL_lose_context'); x.loseContext(); await nap(400); W.sync(modelOf('mid')); W.mark([]); x.restoreContext(); await nap(200); await idle(); await nap(1200); W._t.hold(true); W._t.setTime(20); W._t.shadow(); W.rush(); const d = apart(a, grab()); W._t.hold(false); return [d.n, W._t.info().err]; }"""); ok('comes back after the graphics card drops the page', r[0] < 3000 and not r[1], r)
        p.errs[:] = [e for e in p.errs if 'willReadFrequently' not in e and 'CONTEXT_LOST' not in e and 'Context Lost' not in e and 'Context Restored' not in e]; ok('no complaints after all that', not p.errs and not p.evaluate('W._t.info().err'), p.errs[:3])
        p.set_viewport_size({'width': 844, 'height': 390}); r = p.evaluate("() => fits()"); p.wait_for_timeout(200); r2 = p.evaluate("() => fits()"); ok('turning the phone: right at once', r2['err'] < 1 and not r2['out'] and not r2['lost'], r2); p.context.close()
        p = page(b, '390', '&still'); r = p.evaluate("""async () => { await show('mid', 'A'); await nap(900); const a = W._t.info().drawn; await nap(1000); const n = W._t.info().drawn - a, L = G('a'), i = L.findIndex((S, j) => j > 20 && S.fx.some(f => f.k === 'bed')); W.sync(modelFrom(L[i - 1]), {quiet: true}); const t = performance.now(); await W.play(L[i].fx.find(f => f.k === 'bed'), modelFrom(L[i])); const ms = performance.now() - t; W.look('B'); const f = fits(); return [n, Math.round(ms), f.err < 1 && !f.out && !f.lost]; }"""); ok('reduced motion: no pictures at rest, no glides', r[0] <= 2 and r[1] < 400 and r[2], r); ok('reduced motion: no complaints', not p.errs, p.errs[:3])
        p.evaluate("W.home(true)"); p.wait_for_timeout(300); p.context.close(); b.close()
    # ---- Safari's engine ----
    print('webkit'); b = None
    try: b = pw.webkit.launch(headless=True)
    except Exception:
        old = sorted(glob.glob(os.path.expanduser('~/Library/Caches/ms-playwright/webkit-*/pw_run.sh')))
        try: b = pw.webkit.launch(headless=True, executable_path=old[-1]) if old else None
        except Exception as e: print('       does not start here:', str(e)[:160])
    if b:
        p = page(b, '390'); r = p.evaluate("async () => { await show('late', 'A'); await nap(1500); return {...fits(), ...W._t.info()}; }"); os.makedirs(ROOT + '/shots/world', exist_ok=True); p.screenshot(path=ROOT + '/shots/world/webkit-390-late.png')
        ok('webkit: runs and agrees with itself', r['err'] is None or isinstance(r['err'], (int, float)) and r['err'] < 1, {k: r[k] for k in ('out', 'lost', 'calls', 'tris', 'drawn', 'dpr')}); ok('webkit: no complaints', not p.errs, p.errs[:3]); b.close()
srv.shutdown(); print(json.dumps(notes, indent=1)); print('\nALL GOOD' if not bad else f'\n{len(bad)} BAD: ' + '; '.join(bad)); sys.exit(1 if bad else 0)
