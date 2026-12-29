#!/usr/bin/env python3
"""Try changes to the computer's judgement: tools/match.py PAIRS "{sq:1.2}" "{sq:1.4}" ...   (env D1 K1 D2 K2 SEED)"""
import os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); g = lambda k, d: os.environ.get(k, d)
def go(x): return subprocess.run([os.path.join(R, 'tests', 'run.sh'), 'match.js', f"const X={x},D1={g('D1','1')},K1={g('K1','2')},D2={g('D2','1')},K2={g('K2','2')},PAIRS={sys.argv[1]},SEED={g('SEED','1')},ROOFS='{g('ROOFS','abcdefg')}';"], capture_output=True, text=True).stdout.strip()
with ThreadPoolExecutor(5) as ex:
    for o in ex.map(go, sys.argv[2:]): print(o, flush=True)
