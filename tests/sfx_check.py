#!/usr/bin/env python3
"""Renders every sound and 40 seconds of every mood, measures them, reads the score, then works the switches in a live page.
  ../games-ios/.venv/bin/python tests/sfx_check.py           everything (about four minutes; run it through ../games-ios/tools/slot.py)
  ../games-ios/.venv/bin/python tests/sfx_check.py levels    the table of levels, with the LV and the mood levels each would need
  ../games-ios/.venv/bin/python tests/sfx_check.py music     only the moods: levels, bands, changes from one to the next
  ../games-ios/.venv/bin/python tests/sfx_check.py score     only the written notes (clashes, ranges, repeats)
  ../games-ios/.venv/bin/python tests/sfx_check.py notes noon 32 1    a mood's notes, to read
  ../games-ios/.venv/bin/python tests/sfx_check.py live      only the live page
  ../games-ios/.venv/bin/python tests/sfx_check.py wav       write WAVs and spectrograms to shots/sfx/"""
import base64, functools, http.server, json, math, os, re, sys, threading, wave
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# loudness wanted, in dB: the loudest 125 ms, weighted for the ear, over 300 Hz, which is about what a phone's speaker plays
WANT = {'step': -32.5, 'tap': -25, 'close': -24, 'open': -23.5, 'lift': -23, 'undo': -22, 'no': -22, 'turnbed': -22, 'flip': -22, 'fit': -22, 'walk': -21.5, 'pot': -20, 'rest': -20, 'treat': -20, 'cat': -19, 'jar': -19.5, 'gift': -18.5, 'harvest': -18.5,
        'join': -18.5, 'wish': -18, 'plant': -17, 'turn': -16.5, 'lose': -18, 'draw': -17.5, 'win': -16}
LEN = {'step': (.005, .12), 'tap': (.02, .3), 'win': (2, 4), 'lose': (2, 4), 'draw': (2, 4)}      # seconds; anything else .05 to 1.9
FULL = {'plant': {'n': 5, 'w': 'A'}, 'harvest': {'n': 6, 'w': 'B'}, 'rest': {'n': 4}, 'walk': {'n': 4}, 'pot': {'w': 'A'}}
MUSIC, TOP = -38, -28.5                                           # a mood's average and its loudest 125 ms, measured the same way (a sparse mood is judged by its notes as well)
GAP = 8                                                           # the average stays this far under every effect but the tick, the loudest moment this far under the ones that matter
MAIN = ['plant', 'harvest', 'wish', 'gift', 'turn', 'join', 'win', 'lose', 'draw']
MOODS = ['home', 'morning', 'noon', 'evening', 'over']
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=R)); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_port}/tests/sfx.html'
# counts audio contexts, and records on the audio thread everything that reaches a live page's speaker
TAP = """(() => { let q = 12345; Math.random = () => { q = (q + 0x6D2B79F5) | 0; let t = Math.imul(q ^ (q >>> 15), q | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };      // the same small variations every run
  const C = AudioContext; window.MADE = 0; window.AudioContext = class extends C { constructor(...a){ super(...a); window.MADE++; } };
  const con = AudioNode.prototype.connect; window.REC = []; window.CTX = null;
  const JS = "registerProcessor('rec', class extends AudioWorkletProcessor { process([i]){ const L = i[0], R = i[1] || L, o = new Float32Array(128); if (L) for (let k = 0; k < 128; k++) o[k] = (L[k] + R[k]) / 2; this.port.postMessage({t: currentTime, a: o}); return true; } })";
  AudioNode.prototype.connect = function(d, ...a){ const c = this.context;
    if (d instanceof AudioDestinationNode && !(c instanceof OfflineAudioContext) && !c.__rec && this instanceof WaveShaperNode){ c.__rec = true; window.CTX = c;
      c.audioWorklet.addModule(URL.createObjectURL(new Blob([JS], {type: 'text/javascript'}))).then(() => { const n = new AudioWorkletNode(c, 'rec', {numberOfOutputs: 0}); n.port.onmessage = e => { REC.push(e.data); if (REC.length > 16000) REC.shift(); }; con.call(this, n); }); }
    return con.call(this, d, ...a); };
  window.span = (t0, t1) => { let e = 0, n = 0, j = 0, pk = 0, p = null; for (const r of REC) if (r.t >= t0 && r.t < t1) for (const x of r.a){ e += x * x; n++; pk = Math.max(pk, Math.abs(x)); if (p !== null) j = Math.max(j, Math.abs(x - p)); p = x; } return {rms: 20 * Math.log10(Math.max(1e-7, Math.sqrt(e / Math.max(1, n)))), jump: j, peak: pk, n}; };
})();"""
# reads a mood's notes for rubbing semitones, notes outside the chord on the strong beats, ranges and repeats
SCORE = """(mood, bars, seed) => { const S = SFX.score(mood, bars, seed), B = SFX.beat, all = [], out = {clash: [], strong: [0, 0, []], range: {}, leap: 0, notes: 0};
  for (const x of S) for (const e of x.ev){ out.notes++; if (typeof e.m !== 'number' || e.i === 'shk') continue; all.push({t: x.n * 4 + e.t, e: x.n * 4 + e.t + Math.min(e.d / B, e.i === 'acc' ? 1.2 : 9), m: e.m, i: e.i, at: x.s + (x.b + 1), d: e.d / B, k: e.lead ? 1 : 0}); const r = out.range[e.i] = out.range[e.i] || [999, 0]; r[0] = Math.min(r[0], e.m); r[1] = Math.max(r[1], e.m);
    const q = e.t % 1; if (e.lead && !e.dbl && (Math.abs(e.t) < .05 || Math.abs(e.t - 2) < .05) && e.d / B >= .9){ const v = x.v[x.v.length > 1 && e.t > 1.9 ? 1 : 0].map(m => m % 12); out.strong[0]++; if (!v.includes(e.m % 12)){ out.strong[1]++; out.strong[2].push(nn(e.m) + ' on ' + x.ch.join() + ' in ' + x.s + (x.b + 1)); } } }
  all.sort((a, b) => a.t - b.t); for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length && all[j].t < all[i].e; j++){ const a = all[i], b = all[j]; if (Math.min(a.e, b.e) - b.t < .3 || a.d < .3 || b.d < .3) continue; if ([1, 13, 25].includes(Math.abs(a.m - b.m))) out.clash.push(a.at + ' ' + a.i + ' ' + nn(a.m) + ' with ' + b.i + ' ' + nn(b.m)); }
  const sig = S.map(x => x.ev.filter(e => e.i !== 'nat').map(e => e.i + Math.round((e.t - .03) * 4) + nn(e.m)).sort().join()); let best = 0, soon = 0; for (let lag = 1; lag < bars; lag++){ let run = 0; for (let i = lag; i < bars; i++){ run = sig[i] === sig[i - lag] ? run + 1 : 0; best = Math.max(best, run); if (lag < 40) soon = Math.max(soon, run); } } out.repeat = best; out.soon = soon; return out; }"""
bad = []
def ok(c, what):
    print(('ok    ' if c else 'FAIL  ') + what)
    if not c: bad.append(what)
MODE = sys.argv[1] if len(sys.argv) > 1 else 'all'; do = lambda *m: MODE in ('all',) + m
src = open(os.path.join(R, 'src/sfx.js'), encoding='utf-8').read(); OUT = os.path.join(R, 'shots', 'sfx')
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True, args=['--autoplay-policy=user-gesture-required']); pg = b.new_page(); errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type in ('error', 'warning') else None); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('request', lambda r: errs.append('asked for ' + r.url) if not re.search(r'/tests/sfx\.html|/src/sfx\.js|favicon|^blob:', r.url) else None)
    pg.route('**/favicon.ico', lambda r: r.fulfill(status=204)); pg.add_init_script(TAP); pg.goto(URL); J = pg.evaluate
    names = J('SFX.names'); lines = open(os.path.join(R, 'DESIGN.md'), encoding='utf-8').read().splitlines()
    say = lambda n, sec, o=None: J('a => measure(...a)', [n, sec, o or {}])

    if MODE == 'notes':
        print(J('a => sheet(...a)', [sys.argv[2] if len(sys.argv) > 2 else 'home', int(sys.argv[3]) if len(sys.argv) > 3 else 32, int(sys.argv[4]) if len(sys.argv) > 4 else 1])); b.close(); sys.exit()

    if do('levels'):
        line = next(x for x in lines if x.startswith('- `play(name')); asked = [w.strip() for w in re.sub(r'\([^)]*\)', '', line.split('`:', 1)[1]).strip(' .').split(',')]
        ok(sorted(names) == sorted(asked), 'the names are the ones in DESIGN.md'); ok(J('SFX.moods') == MOODS, 'and the moods'); print()
        print(f"{'':9} {'raw peak':>8} {'peak':>6} {'ear':>6} {'phone':>6} {'want':>6} {'length':>6} {'<150':>5} {'>6k':>5}   level to use"); lv = {}; heard = {}
        for n in names:
            sec = 6 if n in ('win', 'lose', 'draw') else 3.2; o = FULL.get(n, {}); raw = [say(n, sec, dict(o, raw=True)) for _ in range(6)]; m = say(n, sec, o)
            ph = sum(x['phone'] for x in raw) / len(raw); rp = max(x['peak'] for x in raw); heard[n] = min(x['phone'] for x in raw)
            now = float(re.search(r"[{ ]" + re.escape(n) + r": \[([\d.]+),", src).group(1)); lv[n] = now * 10 ** ((WANT[n] - ph) / 20); lo = sum(m['bands'][:2]); hi = m['bands'][-1]
            print(f"{n:9} {rp:8.3f} {m['peak']:6.3f} {m['loud']:6.1f} {ph:6.1f} {WANT[n]:6.1f} {m['len']:6.2f} {lo:5.1f} {hi:5.1f}   {lv[n]:.3g}")
            a, z = LEN.get(n, (.05, 1.9)); every = raw + [m]
            if MODE == 'all':
                t = [w for w, c in {'NaN': any(x['nan'] for x in every), 'silent': m['peak'] < .02, 'peak': any(x['peak'] >= .891 for x in every), 'leans on the limiter': rp > .72, 'loudness': abs(ph - WANT[n]) > 1.5, 'uneven': max(x['phone'] for x in raw) - heard[n] > 7, 'length': not a <= m['len'] <= z, 'starts late': m['first'] > .06, 'first sample': any(x['s0'] > .003 for x in every),
                     'last sample': any(x['s1'] > .0005 for x in every), 'never ends': m['end'] > -66, 'clicks': sum(x['spikes'] for x in every) > 3, 'offset': any(abs(x['dc']) > .001 for x in every), 'shrill': hi > 12}.items() if c]
                if t: ok(False, f'{n}: ' + ', '.join(t))
        print('\nLV ' + json.dumps({k: float(f'{v:.3g}') for k, v in lv.items()})); w = [v for k, v in WANT.items() if k != 'step']; ok(max(w) - min(w) <= 9, f'apart from the tick the effects lie within {max(w) - min(w):.0f} dB of each other')
        for n, ks in {'plant': range(1, 10), 'harvest': (1, 2, 5, 8, 14), 'rest': (1, 3, 9), 'walk': (2, 4, 7, 20)}.items():
            ms = [say(n, 3, {'n': k, 'w': 'AB'[k % 2]}) for k in ks]; ok(max(x['peak'] for x in ms) < .891 and max(x['len'] for x in ms) < 2 and max(x['phone'] for x in ms) - min(x['phone'] for x in ms) < 7, f"{n} with n = {ks[0]} to {ks[-1]}: {', '.join(str(round(x['len'], 2)) for x in ms)} s, {min(x['phone'] for x in ms):.0f} to {max(x['phone'] for x in ms):.0f} dB")
        off = {i: J('cents', i) for i in J("SFX.banks().filter(x => /^(gtr|bas|kal|mal|bel)@/.test(x))")}; ok(all(abs(v) <= 6 for v in off.values()), 'the instruments are in tune, in cents: ' + ' '.join(f'{k}:{v}' for k, v in off.items() if abs(v) > 3))

    if do('score'):
        for m in MOODS:
            tot = {'clash': 0, 'n': 0, 'st': 0, 'off': 0}; ex = []; rep = soon = 0; rg = {}; offs = {}
            for seed in range(1, 7):
                s = J(f'({SCORE})("{m}", 256, {seed})'); tot['clash'] += len(s['clash']); tot['n'] += s['notes']; tot['st'] += s['strong'][0]; tot['off'] += s['strong'][1]; ex += s['clash'][:2]; rep = max(rep, s['repeat']); soon = max(soon, s['soon'])
                for w in s['strong'][2]: offs[w] = offs.get(w, 0) + 1
                for k, (a, z) in s['range'].items(): q = rg.setdefault(k, [999, 0]); q[0] = min(q[0], a); q[1] = max(q[1], z)
            ok(tot['clash'] / tot['n'] < .001, f"{m}: {tot['clash']} rubbing semitones in {tot['n']} notes {ex[:3]}"); ok(tot['off'] / tot['st'] < .06, f"   {tot['off']} of {tot['st']} long notes on strong beats are outside the chord {sorted(offs, key=lambda k: -offs[k])[:4]}")
            ok(soon < 2 and rep < 5, f'   no two bars in a row come back note for note within 40 bars; the longest stretch that ever does, in 12 minutes: {rep} bars'); print('         ranges ' + ' '.join(f'{k} {J("nn", a)}-{J("nn", z)}' for k, (a, z) in rg.items()))
        ok(J("['home', 'noon'].every(m => JSON.stringify(SFX.score(m, 40, 5)) === JSON.stringify(SFX.score(m, 40, 5)) && JSON.stringify(SFX.score(m, 40, 5)) !== JSON.stringify(SFX.score(m, 40, 6)))"), 'the same seed writes the same notes, another seed others')

    if do('levels', 'music'):
        print(f"\n{'':9} {'peak':>6} {'LUFS':>6} {'phone':>6} {'top':>6} {'<80':>5} {'<150':>5} {'-300':>5} {'-600':>5} {'-1.2k':>5} {'-2.4k':>5} {'-4k':>5} {'-6k':>5} {'>6k':>5}   level to use"); mus = {}; mean = {}
        for m in MOODS:
            x = say('music:' + m, 40, {'seed': 1}); y = say('music:' + m, 40, {'seed': 2}); avg = (x['avg'] + y['avg']) / 2; mus[m] = max(x['phone'], y['phone']); now = float(re.search(r"\b" + m + r": \{level: ([\d.]+)", src).group(1)); lo = x['bands'][0] + x['bands'][1]; off = (MUSIC - avg + TOP - mus[m]) / 2; mean[m] = avg
            print(f"{m:9} {x['peak']:6.3f} {x['lufs']:6.1f} {avg:6.1f} {mus[m]:6.1f} " + ' '.join(f'{v:5.1f}' for v in x['bands']) + f"   {now * 10 ** (off / 20):.3g}")
            if MODE != 'levels':
                t = [w for w, c in {'NaN': x['nan'], 'silent': x['peak'] < .008, 'peak': x['peak'] >= .891, 'loudness': abs(off) > 1, 'clicks': x['spikes'] > 2, 'offset': abs(x['dc']) > .0005, 'first sample': x['s0'] > .001, 'last sample': x['s1'] > .001, 'muddy': lo > 34, 'shrill': x['bands'][-1] > 3}.items() if c]; ok(not t, f'{m}: 40 seconds, ' + (', '.join(t) or 'clean'))
        if MODE == 'all':
            low = min((v, k) for k, v in heard.items() if k != 'step'); a = max(mean.values()); t = max(mus.values()); m = min((heard[k], k) for k in MAIN)
            ok(low[0] - a >= GAP and m[0] - t >= GAP, f"the music: the fullest mood averages {a:.1f} dB, {low[0] - a:.0f} under the quietest effect ({low[1]}) and {heard['step'] - a:.0f} under the tick; its loudest moment is {t:.1f}, {m[0] - t:.0f} under the quietest main effect ({m[1]})")
        same = J("Promise.all([1, 1, 2].map(seed => SFX.render('music:noon', 12, {seed}))).then(([a, b, c]) => { const d = (x, y) => { let e = 0; for (let i = 0; i < x.a.length; i++) e = Math.max(e, Math.abs(x.a[i] - y.a[i])); return e; }; return [d(a, b), d(a, c)]; })"); ok(same[0] < 1e-4 < same[1], 'the same seed sounds the same, another seed different')
        # every change of mood: no gap, no jump, on a bar line, the tune where it was
        bar = 4 * J('SFX.beat'); orders = ['morning', 'noon', 'evening', 'over', 'home', 'noon', 'morning', 'evening', 'home', 'over', 'morning', 'home']; script = 'music:home' + ''.join(f'>{m}@{12 + i * 12}' for i, m in enumerate(orders))
        x = say(script, 12 * (len(orders) + 1), {'seed': 3}); log = x['log']; ch = [e for e in log if e.get('change')]
        ok([e['mood'] for e in ch] == orders and all(abs((e['t'] - log[0]['t']) / bar - round((e['t'] - log[0]['t']) / bar)) < 1e-6 for e in ch), 'each change falls on a bar line'); ok(all(-.1 < e['t'] - (12 + i * 12) < bar + .8 for i, e in enumerate(ch)), 'within a bar of being asked: ' + ' '.join(f"{e['t'] - 12 - i * 12:.1f}" for i, e in enumerate(ch)))
        walk = [(e['s'], e['b']) for e in log]; jumps = [(walk[i], walk[i + 1], log[i + 1]['mood']) for i in range(len(walk) - 1) if walk[i + 1][1] != (walk[i][1] + 1) % 8]; ok(all(z[1] == 0 and m == 'over' and a[1] == 3 for a, z, m in jumps), f'the tune never restarts; the closing mood goes from the middle of a section to the top of the tune ({len(jumps)} times)')
        w = J("(ts, bar) => { const a = kweight(LAST.a), at = t => Math.round(t * RATE), r = (t, d) => dB(rms(a, at(t), at(t + d))); return ts.map(t => ({before: Math.min(r(t - bar, bar / 2), r(t - bar / 2, bar / 2)), change: [0, .25, .5, .75, 1, 1.25].map(k => r(t + k * bar, bar / 2))})); }".replace('(ts, bar)', '([ts, bar])'), [[e['t'] for e in ch], bar])
        ok(all(min(q['change']) > MUSIC - 14 for q in w), 'no gap in any half bar round a change, in dB: ' + ' '.join(f"{min(q['change']):.0f}" for q in w)); ok(x['spikes'] <= 2 and x['peak'] < .5, 'and no click'); print()

    if do('wav') or MODE == 'wav':
        os.makedirs(OUT, exist_ok=True)
        def save(name, title, sec, frm=None, to=None, gain=0, pic=True):
            with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as f: f.setnchannels(2); f.setsampwidth(2); f.setframerate(44100); f.writeframes(base64.b64decode(J('a => wav(...a)', [frm, to])))
            if pic: open(os.path.join(OUT, name + '.png'), 'wb').write(base64.b64decode(J('a => picture(...a)', [title, sec, 11000, 900, 300, gain])))
        for n in names: d = 5 if n in ('win', 'lose', 'draw') else 2; say(n, d, FULL.get(n)); save('fx-' + n, n, d)
        for i in range(3): say('cat', 2); save(f'fx-cat-{i + 2}', 'cat', 2)
        for m in MOODS: say('music:' + m, 40, {'seed': 1}); save('music-' + m, m, 24, gain=16)
        say('music:home>morning@20>noon@44>evening@70>over@96', 124, {'seed': 4}); save('music-the-whole-summer', 'home, morning, noon, evening, over', 124, gain=16)
        ok(len(os.listdir(OUT)) > 60, 'WAVs and spectrograms are in shots/sfx/')

    if do('live'):
        now = lambda: J('CTX.currentTime')
        def silent(js, what, more='0'):                             # from 90 ms after the switch, nothing at all reaches the speaker
            t = J(f'(() => {{ const t = CTX.currentTime; {js}; return t; }})()'); J(more); pg.wait_for_timeout(1300); s = J(f'span({t} + .09, {t} + 9)'); ok(s['rms'] < -100, f"{what}: {s['rms']:.0f} dB, {s['n']} samples"); return J('SFX.stats()')
        cold = []                                                   # the first tap of a visit, on a processor four times slower: at once, and after the title has been up for a while
        for wait in (0, 5000):
            q = b.new_page(); q.on('pageerror', lambda e: errs.append(str(e))); q.goto(URL); cd = q.context.new_cdp_session(q); cd.send('Emulation.setCPUThrottlingRate', {'rate': 4}); q.wait_for_timeout(wait)
            q.evaluate("() => { SFX.music('home'); window.T = []; const go = () => { for (const f of [() => new AudioContext().close(), () => SFX.unlock(), () => SFX.play('plant', {n: 9, w: 'A'}), () => SFX.play('win')]){ const t = performance.now(); f(); T.push(Math.round(performance.now() - t)); } }; document.addEventListener('pointerdown', go, {once: true}); }")
            q.mouse.click(700, 5); q.wait_for_timeout(2500); cold.append((q.evaluate('T'), q.evaluate('SFX.stats()'))); q.close()
        ok(cold[1][1]['late'] == 0 and cold[1][1]['playing'] == 'home', f"every instrument is ready before the first tap: in ms, slowed four times, an empty audio context {cold[1][0][0]}, starting ours {cold[1][0][1]}, plant {cold[1][0][2]}, win {cold[1][0][3]} (a tap in the very first moment finds {cold[0][1]['late']} still to make: {cold[0][0]})")
        pg.goto(URL); ok(J("(() => { for (const n of SFX.names) SFX.play(n); SFX.music('noon'); SFX.music(null); SFX.hold(true); SFX.hold(false); SFX.pause(true); SFX.pause(false); return SFX.stats().state + MADE; })()") == 'none0', 'before the first touch: no context, no errors')
        J("SFX.music('home')"); pg.mouse.click(700, 5); pg.wait_for_timeout(2500); st = J('SFX.stats()'); ok(st['state'] == 'running' and J('MADE') == 1 and st['playing'] == 'home', 'the first tap starts one context and the music that was asked for'); ok(J('span(CTX.currentTime - 1.5, CTX.currentTime).rms') > -60, 'and it is heard')
        mx = J("(async () => { let m = 0, k = 0, slow = 0; for (let i = 0; i < 200; i++){ const t = performance.now(); SFX.play(SFX.names[i % SFX.names.length], {n: i % 11, w: 'AB'[i % 2]}); slow = Math.max(slow, performance.now() - t); m = Math.max(m, SFX.stats().fx); k = Math.max(k, SFX.stats().nodes); if (i % 5 === 4) await sleep(16); } return [m, k, slow]; })()"); pk = J('span(CTX.currentTime - .8, CTX.currentTime)'); ok(mx[0] <= 12 and pk['peak'] < .891, f"200 plays in {200 // 5 * 16} ms: {mx[0]} voices and {mx[1]} nodes at most, peak {pk['peak']:.2f}, slowest call {mx[2]:.1f} ms")
        pg.wait_for_timeout(500); J("for (let i = 0; i < 200; i++) SFX.play(SFX.names[i % SFX.names.length])"); ok(J('SFX.stats().fx') <= 12, '200 more in one go')
        pg.wait_for_timeout(6500); ok(J('SFX.stats().fx') == 0, 'and all of them are taken apart again'); J("SFX.music('noon')"); pg.wait_for_timeout(9000); st = J('SFX.stats()'); ok(st['nodes'] < 220 and st['playing'] == 'noon', f"noon in full swing: {st['music']} voices, {st['nodes']} nodes")
        J("(async () => { for (let i = 0; i < 45; i++){ SFX.play('step'); await sleep(67); } })()"); s = J('span(CTX.currentTime - 2.5, CTX.currentTime)'); ok(s['peak'] < .45, f"a bed dragged about for 3 seconds, 15 ticks a second: peak {s['peak']:.2f}")
        st = silent('SFX.musicOn(false)', 'music off'); ok(st['music'] + st['nodes'] == 0 and not st['timer'], 'nothing left over, no timer running'); at = st['at']; J("SFX.play('plant', {n: 4})"); pg.wait_for_timeout(500); ok(J('span(CTX.currentTime - .5, CTX.currentTime).rms') > -50, 'the effects still play'); pg.wait_for_timeout(1800)
        J('SFX.musicOn(true)'); pg.wait_for_timeout(900); st = J('SFX.stats()'); ok(st['playing'] == 'noon' and st['at'][0] == at[0], f"music on again: it goes on in the same section ({at}, {st['at']})")
        J("SFX.play('win')"); pg.wait_for_timeout(300); t = now(); J('SFX.on(false)'); pg.wait_for_timeout(800); st = J('SFX.stats()'); ok(st['fx'] == 0 and st['playing'] == 'noon' and J(f'span({t} + .1, {t} + .7).rms') < -33, 'effects off: a win stops at once, the music stays'); J('SFX.play("plant")'); ok(J('SFX.stats().fx') == 0, 'and none start'); J('SFX.on(true)')
        for a, z, w in (('SFX.hold(true)', 'SFX.hold(false)', 'hold'), ('SFX.pause(true)', 'SFX.pause(false)', 'pause')):
            pg.wait_for_timeout(700); J("SFX.play('win')"); st = silent(a, w, 'SFX.play("turn"); SFX.unlock(); SFX.music("evening"); 0'); ok(st['fx'] + st['music'] == 0 and st['state'] == 'suspended' and not st['timer'], f'{w}: suspended, nothing left over, no timer'); ok(J('SFX.stats().state') == 'suspended' and J('MADE') == 1, 'a tap meanwhile does nothing')
            J(z); pg.wait_for_timeout(2600); st = J('SFX.stats()'); ok(st['state'] == 'running' and st['playing'] == 'evening' and J('span(CTX.currentTime - 1.2, CTX.currentTime).rms') > -62, f'after {w} the music comes back, in the mood asked for meanwhile'); J("SFX.music('noon')")
        J("(() => { let h = true; Object.defineProperty(document, 'hidden', {get: () => h, configurable: true}); document.dispatchEvent(new Event('visibilitychange')); window.show = () => { h = false; document.dispatchEvent(new Event('visibilitychange')); }; })()"); pg.wait_for_timeout(300); ok(J('SFX.stats().state') == 'suspended', 'a hidden page is silent by itself'); J('show()'); pg.wait_for_timeout(900); ok(J('SFX.stats().state') == 'running', 'and comes back')
        J('for (let i = 0; i < 7; i++) SFX.hold(i % 2 === 0)'); pg.wait_for_timeout(600); ok(J('SFX.stats().state') == 'suspended', 'hold flicked on and off ends held'); J('SFX.hold(false)'); pg.wait_for_timeout(900); J("SFX.on(false); SFX.musicOn(false)"); pg.wait_for_timeout(500); ok(J('SFX.stats().state') == 'suspended', 'both switches off: suspended'); J("SFX.on(true); SFX.musicOn(true)"); pg.wait_for_timeout(3500)
        for m in ('evening', 'morning', 'over', 'home'):
            t = now(); J(f"SFX.music('{m}')"); pg.wait_for_timeout(7600); w = [J(f'span({t} + {i * 1.44}, {t} + {i * 1.44 + 1.44})') for i in range(5)]; ok(min(x['rms'] for x in w) > -56 and max(x['jump'] for x in w) < .05 and J('SFX.stats().playing') == m, f"live, to {m}: {' '.join(str(round(x['rms'])) for x in w)} dB")
        J("SFX.music('noon'); SFX.music('evening'); SFX.music('noon'); SFX.music('over')"); pg.wait_for_timeout(4200); ok(J('SFX.stats().playing') == 'over', 'changed its mind three times: the last one counts'); J("SFX.music(null)"); pg.wait_for_timeout(2600); st = J('SFX.stats()'); ok(st['nodes'] == 0 and not st['timer'], 'music(null) fades out and frees everything')
        J("for (const x of [undefined, null, 'nope', '__proto__', 'constructor', 'toString', 7, {}, []]){ SFX.play(x); SFX.music(x); } SFX.music(null); for (const n of [NaN, -3, 0, 1e9, 'x', null, {}]) for (const k of ['plant', 'harvest', 'rest', 'walk']) SFX.play(k, {n, w: n}); SFX.play('tap', null); SFX.play('tap', 5); SFX.hold(); SFX.pause(); SFX.on(true); SFX.musicOn(true); SFX.init(); SFX.unlock()")
        r = J("Promise.all([SFX.render('nope', 1), SFX.render(null, 'x'), SFX.render('music:zz', 1)]).then(a => a.map(x => x.peak))"); ok(r == [0, 0, 0], 'odd arguments are shrugged off')
        pg.close(); pg2 = b.new_page(); pg2.on('pageerror', lambda e: errs.append(str(e))); pg2.add_init_script('delete window.AudioContext; delete window.webkitAudioContext; delete window.OfflineAudioContext; delete window.StereoPannerNode;')
        pg2.goto(URL); pg2.mouse.click(5, 5); pg2.click('#fx-plant'); pg2.click('#mu-noon'); pg2.click('#sw-hold'); ok(pg2.evaluate("SFX.render('plant', 1).then(a => a.a.length)") == 44100, 'a browser with no Web Audio: silent, no errors')
        ok('</scr' + 'ipt' not in src and 'fetch(' not in src and 'import ' not in src, 'plain script, no network')
    ok(not errs, 'no console errors ' + str(errs[:4])); b.close()
print('SFX CHECK: ' + ('all passed' if not bad else f'{len(bad)} FAILED')); sys.exit(1 if bad else 0)
