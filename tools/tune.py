#!/usr/bin/env python3
"""Nudges the price of beds that the computer always or never takes, and writes the result into tools/beds.py (NUDGE).
   python3 tools/tune.py ROUNDS GAMES LEVEL    Only before the release: the table is frozen afterwards."""
import json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); B = os.path.join(R, 'tools', 'beds.py')
rounds, games, level = (list(map(int, sys.argv[1:4])) + [6, 60, 1])[:3] if len(sys.argv) > 3 else (6, 60, 1)
def play(roof, seed): return json.loads(subprocess.run([os.path.join(R, 'tests', 'run.sh'), 'picks.js', f"const LEVEL={level},GAMES={games},SEED={seed},ROOF='{roof}';"], capture_output=True, text=True).stdout)
def nudge():
    m = re.search(r'^NUDGE = (\{.*?\})', open(B).read(), re.M); return {int(k): v for k, v in eval(m.group(1)).items()}
for r in range(rounds):
    subprocess.run([sys.executable, B, '--write'], capture_output=True, check=True)
    with ThreadPoolExecutor(5) as ex: out = list(ex.map(lambda x: play(x, r + 1), 'abcdefg'))
    n = sum(o['n'] for o in out); take = [100 * sum(o['up'][i] for o in out) / n for i in range(32)]; mean = sum(take) / 32
    print(f"round {r}: taken {min(take):.0f} to {max(take):.0f}%, mean {mean:.0f}; first {100*sum(o['first'] for o in out)/n:.1f}%, bare {sum(o['bare'] for o in out)/n/2:.1f} in {sum(o['patch'] for o in out)/n/2:.1f}, score {sum(o['sum'] for o in out)/n/2:.1f}, beds {sum(o['beds'] for o in out)/n/2:.1f}, rests {sum(o['rests'] for o in out)/n/2:.1f}, honey left {sum(o['honey'] for o in out)/n/2:.1f}", flush=True)
    print('   ', ' '.join(f'{i}:{t:.0f}' for i, t in enumerate(take)), flush=True)
    if r == rounds - 1: break
    N = nudge()
    for i, t in enumerate(take):
        d = (t - mean) / 100
        if abs(d) > .08: N[i] = round(N.get(i, 0) + d * 1.6, 2)
    s = open(B).read(); open(B, 'w').write(re.sub(r'^NUDGE = \{.*?\}', 'NUDGE = ' + repr(dict(sorted(N.items()))), s, flags=re.M))
