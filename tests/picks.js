// how often each bed is taken, for tools/tune.py. LEVEL, GAMES, SEED, ROOF from the head. One line of JSON.
{ const up=Array(E.BEDS.length).fill(0); let first=0,bare=0,sum=0,n=0,patch=0,beds=0,rests=0,honey=0; const wish={},on={};
for(let g=0;g<GAMES;g++){ let S=E.newGame({gid:'tune'+SEED+ROOF+g,roof:ROOF}); const f=S.first; while(!S.over){ const a=AI.choose(S,LEVEL); if(a.t==='bed') beds++; if(a.t==='rest') rests++; S=E.apply(S,a,true); }
  n++; if(S.over.win===f) first++; for(const w of 'AB'){ bare+=S.over[w].bare; sum+=S.over[w].sum; patch+=S.over[w].patches; honey+=S.over[w].left; } for(const b of E.BEDS) if(!S.ring.includes(b.id)) up[b.id]++; for(const q of S.wishes){ on[q.k]=(on[q.k]||0)+2; wish[q.k]=(wish[q.k]||0)+q.by.length; } }
print(JSON.stringify({n,up,first,bare,sum,patch,beds,rests,honey,wish,on})); }
