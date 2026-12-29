#!/usr/bin/env python3
"""List every free polyomino of a size, as rows of text, with how awkward it is to fit. Raw material for BEDS in src/engine.js."""
import sys
def norm(c): a=min(r for r,_ in c); b=min(k for _,k in c); return tuple(sorted((r-a,k-b) for r,k in c))
def turns(c):
    out=[]
    for f in (0,1):
        d=[(r,-k) if f else (r,k) for r,k in c]
        for _ in range(4): d=[(k,-r) for r,k in d]; out.append(norm(d))
    return out
def free(n):
    S={((0,0),)}
    for _ in range(n-1): S={min(turns(norm(c+(p,)))) for c in S for r,k in c for p in ((r+1,k),(r-1,k),(r,k+1),(r,k-1)) if p not in c}
    return sorted(S)
def show(c): h=max(r for r,_ in c)+1; w=max(k for _,k in c)+1; return '/'.join(''.join('x' if (r,k) in c else '.' for k in range(w)) for r in range(h))
def edge(c): return sum(p not in c for r,k in c for p in ((r+1,k),(r-1,k),(r,k+1),(r,k-1)))
if __name__=='__main__':
    for n in range(2,int(sys.argv[1] if len(sys.argv)>1 else 6)+1):
        L=free(n); print(n,len(L))
        for i,c in enumerate(L): print(f'  {i:2} {show(c):22} edge {edge(c)} ways {len(set(turns(c)))}')
