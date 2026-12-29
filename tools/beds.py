#!/usr/bin/env python3
"""Makes the BEDS table in src/engine.js: every shape of 2 to 5 squares once, twelve of 6, priced by our own formula and nudged by NUDGE
after computer games showed which beds were never or always taken. Frozen once the game is released.   python3 tools/beds.py [--write]"""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapes import free, show, edge, turns
SIX = [1, 4, 8, 11, 12, 13, 16, 22, 23, 24, 28, 34]              # which of the 35 shapes of six
SHAPES = [c for n in (2, 3, 4, 5) for c in free(n)] + [free(6)[i] for i in SIX]
HIVES = {5: 1, 7: 1, 9: 1, 11: 2, 12: 1, 13: 2, 14: 1, 16: 1, 17: 2, 19: 2, 20: 1, 21: 2, 22: 1, 23: 2, 25: 3, 26: 1, 27: 2, 29: 2, 31: 3, 3: 1}
FLOWER = [0, 1, 2, 3, 1, 0, 3, 2]                                # dealt out in this order, over and over
LEAN = [0, 2, -2, 1, -1]                                         # days more than an even split of the price
NUDGE = {0: 1.38, 1: 0.35, 2: 1.43, 3: 1.16, 4: 1.94, 5: 0.51, 6: 0.1, 7: 0.49, 8: 0.47, 9: 0.18, 10: -0.14, 11: 1.58, 12: -0.12, 13: 1.3, 14: -1.0, 15: 0.12, 16: 1.0, 17: -1.88, 18: -0.65, 19: -2.15, 20: 0.81, 21: 1.33, 22: -0.84, 23: -0.16, 24: -0.51, 25: -1.28, 26: 0.53, 27: -1.72, 28: -1.44, 29: -1.13, 30: -1.1, 31: -0.4}
def price(i, c):
    n = len(c); awkward = (edge(c) - {2: 6, 3: 8, 4: 8, 5: 10, 6: 10}[n]) / 2
    return n * 1.1 + HIVES.get(i, 0) * 2.6 - awkward * 0.7 + NUDGE.get(i, 0)
rows = []
for i, c in enumerate(SHAPES):
    p = max(2, price(i, c)); days = max(1, min(7, round(p * 0.42 + LEAN[i % 5] * (0.4 + p / 14)))); cost = max(0, min(11, round(p - days)))
    rows.append([show(c), FLOWER[i % 8], cost, days, HIVES.get(i, 0)])
text = '\n'.join("  ['%s',%d,%d,%d,%d]," % tuple(r) for r in rows)
if '--write' in sys.argv:
    f = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'src', 'engine.js'); s = open(f, encoding='utf-8').read()
    s = re.sub(r'(const BEDS = \[\n).*?(\n\]\.map)', lambda m: m.group(1) + text + m.group(2), s, count=1, flags=re.S); open(f, 'w', encoding='utf-8').write(s)
print(text); print(len(rows), 'beds,', sum(r[0].count('x') for r in rows), 'squares,', sum(r[4] for r in rows), 'hives, honey', sum(r[2] for r in rows), 'days', sum(r[3] for r in rows))
