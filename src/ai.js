// ===== AI: the computer gardener. Everything in this game is open to both, so it looks at the same table you do. =====
const AI = (() => {
const {W,N,BEDS,RULE,WISH} = E, opp = E.opp;
// How much things are worth while there's still summer left. Found by letting versions of it play each other.
const T = {hive:.94, day:.95, sq:1.0, hole:[0,2.2,1.7,1.1,.7,.4], split:.4, tight:.14, treat:1.2, wish:.6, honeyLow:.05};
// one roof as it lies: how good is what's still bare? Lower is better.
const seen = new Int16Array(N); let mark = 0; const stack = new Int16Array(N);
function rough(g,G,left,t){                               // left: 1 at the start of summer, 0 at its end
  mark++; if(mark>32000){ seen.fill(0); mark=1; } let cost=0; const sq=RULE.bare+(t.sq-RULE.bare)*Math.min(1,left*4);
  for(const c0 of G.cells){ if(g[c0]||seen[c0]===mark) continue; let n=0, sp=0, ti=0; stack[sp++]=c0; seen[c0]=mark;
    while(sp){ const c=stack[--sp]; n++; const nb=G.nb[c]; let f=4; for(let i=0;i<nb.length;i++){ const x=nb[i]; if(G.open[x]&&!g[x]){ f--; if(seen[x]!==mark){ seen[x]=mark; stack[sp++]=x; } } } if(f>2) ti+=f-2; else if(f===2) ti+=.35; }
    cost+=n*sq+RULE.patch*(1-left)+left*((n<6?t.hole[n]:0)+t.split)+ti*t.tight*Math.min(1,left*3); }
  return cost; }
function wishWorth(S,w,G,left,t){ let v=0; for(const q of S.wishes){ if(q.by.includes(w)) continue; const [a,b]=WISH[q.k].now(S.P[w],G), n=RULE.wish[q.by.length]||0, x=a/b; v+=n*t.wish*x*x*x*Math.min(1,.25+left*2); } return v; }
function side(S,w,G,t,cost){ const p=S.P[w], D=G.days, left=(D-p.day)/D, h=E.harvests(S,p.day,D); let v=(p.honey+p.hives*h*t.hive+(D-p.day)*t.day)/RULE.point+p.treats*(left>.08?t.treat:RULE.treat)-cost; for(const g of p.got) v+=g.n; return v-(p.honey<4&&left>.15?(4-p.honey)*t.honeyLow*4:0); }
const value=(S,w,G,t)=>{ if(S.over) return E.score(S,w).sum; const p=S.P[w]; return side(S,w,G,t,rough(p.grid,G,(G.days-p.day)/G.days,t))+(S.wishes.length?wishWorth(S,w,G,(G.days-p.day)/G.days,t):0); };
const judge=(S,w,t)=>{ const G=E.geo(S.roof); return value(S,w,G,t)-value(S,opp(w),G,t); };
// the best places for a bed on w's roof: [{o,c,v}], best first
function places(S,w,id,k,t){ const G=E.geo(S.roof), p=S.P[w], g=Uint8Array.from(p.grid), left=Math.max(0,(G.days-p.day-BEDS[id].days)/G.days), out=[];
  for(const q of E.spots(S,w,id)){ const l=E.cellsAt(id,q.o,q.c); for(const x of l) g[x]=99; out.push({o:q.o,c:q.c,v:-rough(g,G,left,t)}); for(const x of l) g[x]=0; }
  return out.sort((a,b)=>b.v-a.v||a.o-b.o||a.c-b.c).slice(0,k); }
function pots(S,w,k,t){ const G=E.geo(S.roof), g=Uint8Array.from(S.P[w].grid), left=(G.days-S.P[w].day)/G.days, out=[]; for(const c of G.cells) if(!g[c]){ g[c]=1; out.push({t:'pot',c,v:-rough(g,G,left,t)}); g[c]=0; } return out.sort((a,b)=>b.v-a.v||a.c-b.c).slice(0,k); }
function options(S,k,t){ const w=S.cur; if(S.pots) return pots(S,w,k,t); const out=[{t:'rest'}]; for(let i=0;i<E.reach(S);i++){ const id=E.stall(S,i); if(BEDS[id].cost<=S.P[w].honey) for(const q of places(S,w,id,k,t)) out.push({t:'bed',i,o:q.o,c:q.c}); } return out; }
const strip=a=>a.t==='bed'?{t:'bed',i:a.i,o:a.o,c:a.c}:a.t==='pot'?{t:'pot',c:a.c}:{t:'rest'};
// what a position is worth to w with d more moves looked at
function look(S,w,d,t,al,be){ if(!d||S.over) return judge(S,w,t); const me=S.cur===w; let best=me?-1e9:1e9;
  for(const a of options(S,1,t)){ const v=look(E.apply(S,a,true),w,d-1,t,al,be); if(me){ if(v>best) best=v; if(best>al) al=best; } else { if(v<best) best=v; if(best<be) be=best; } if(al>=be) break; } return best; }
// every sensible move with its worth, best first
function rank(S,depth=1,k=2,t=T){ const w=S.cur, l=options(S,k,t).map(a=>{ const X=E.apply(S,a,true); return {a:strip(a),v:look(X,w,depth-1,t,-1e9,1e9)}; }); return l.sort((x,y)=>y.v-x.v); }
function choose(S,level){ if(level<=0){ const l=rank(S,1,2), d=E.dice(E.seedOf(S.ring.join()+S.v)), m=l[0].v; const near=l.filter(x=>x.v>m-3.5); return near[d(near.length)].a; } return rank(S,level===1?1:3,level===1?2:3)[0].a; }
return {T,rank,choose,judge,value,places,options,rough};
})();
