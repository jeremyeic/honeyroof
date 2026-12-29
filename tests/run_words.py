#!/usr/bin/env python3
"""Tests for the guide, the lessons and "Explain everything", in macOS's jsc (no Node needed).
  run_words.py                     every worked example, every lesson and DEEP over many positions; exits 1 on any failure
  run_words.py deep|guide|lessons  only that part
  run_words.py find 1|2|3|4 [n] [seconds]
                                   look for up to n games (3) whose story suits that lesson, for at most so many seconds (45), if a rules
                                   change ever breaks one. It prints the gid, the moves and what happens; choose one, put its gid and
                                   moves in src/lessons.js, and make the words there follow it. A full run then checks every number."""
import os, subprocess, sys, tempfile
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JSC = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc'

FIND = r'''
// Each search builds a real game move by move and prints one line for every story that works: the gid, the moves, and what each one is.
const b36=n=>n.toString(36).padStart(2,'0'), code=a=>a.t==='rest'?'r':a.t==='pot'?'p'+b36(a.c):'b'+a.i+a.o+b36(a.c), {BEDS,RULE,opp}=E, t0=Date.now();
const tell=(S,a)=>{ if(a.t!=='bed') return code(a); const b=BEDS[E.stall(S,a.i)]; return `${code(a)}=${b.s} ${E.FLOWERS[b.f]} ${b.cost}h ${b.days}d ${b.hives}v`; };
const best=(S,i,k=1,f=()=>true)=>AI.places(S,S.cur,E.stall(S,i),60,AI.T).filter(f).slice(0,k).map(q=>({t:'bed',i,o:q.o,c:q.c})), near=S=>[0,1,2].filter(i=>i<S.ring.length&&!E.why(S,{t:'bed',i}));
const singles=(S,w)=>E.patches(S,w).filter(l=>l.length===1).map(l=>l[0]); let found=0; const hit=o=>{ found++; print(JSON.stringify(o)); }, on=()=>found<MANY&&Date.now()-t0<SECS*1000;
// the neighbour's moves until it is `me` again, as the computer would play them; null if the summer ends
function reply(S,me,lvl=1){ const l=[]; while(!S.over&&S.cur!==me){ const a=AI.choose(S,lvl); l.push(tell(S,a)); S=E.apply(S,a); } return {S,l}; }
// 1: a bed that wants turning, the neighbour goes far ahead, a bed that wants flipping and still behind, and a third that lands on the very same day
if(WHICH===1) for(let n=0;on();n++){ const gid='first-bed-'+n, S=E.newGame({gid,roof:'h',x:1}), me=S.cur; if(me!=='A') continue; const plain=(S,i)=>!BEDS[E.stall(S,i)].hives;
  one: for(const i of near(S)) if(plain(S,i)&&BEDS[E.stall(S,i)].uniq.length>1) for(const a of best(S,i,1,q=>q.o%2===1&&q.o<4)){ const S1=E.apply(S,a), o=near(S1).filter(j=>BEDS[E.stall(S1,j)].days>5)[0]; if(o==null) continue; const r=best(S1,o)[0], S2=E.apply(S1,r); if(S2.cur!==me) continue;
    for(const j of near(S2)) if(plain(S2,j)) for(const b of best(S2,j,1,q=>q.o>3)){ const S3=E.apply(S2,b); if(S3.cur!==me||S3.P[me].day===S3.P[opp(me)].day) continue; for(const k of near(S3)) if(plain(S3,k)){ const c=best(S3,k)[0], S4=E.apply(S3,c); if(S4.cur===me&&S4.P.A.day===S4.P.B.day){ hit({gid,seat:me,you:tell(S,a),they:tell(S1,r),you2:tell(S2,b),you3:tell(S3,c),honey:S4.P[me].honey}); break one; } } } } }
// 2: a dear bed with hives that crosses the first harvest, then no honey for any bed near the cat, a rest that crosses the next harvest, and a good bed that the rest paid for
if(WHICH===2) for(let n=0;on();n++){ const gid='honey-'+n; for(const roof of 'a'){ let S=E.newGame({gid,roof,x:1}); const me='A', A=reply(S,me); if(A.l.length>1) continue; S=A.S;
  for(const i of near(S)){ const b=BEDS[E.stall(S,i)]; if(b.hives<2) continue; const a=best(S,i)[0], S1=E.apply(S,a); if(!S1.fx.some(f=>f.k==='harvest'&&f.n)||S1.P[me].honey>4) continue; const B=reply(S1,me); if(B.S.over||!B.l.length||B.l.length>3) continue; const S2=B.S; if(near(S2).length||S2.pots) continue; const n1=E.restTo(S2,me)-S2.P[me].day, S3=E.apply(S2,{t:'rest'}); if(n1<3||!S3.fx.some(f=>f.k==='harvest')||S3.fx.some(f=>f.k==='gift')) continue; const C=reply(S3,me); if(C.S.over||C.l.length>2||C.S.pots) continue; const c=AI.rank(C.S,3)[0].a; if(c.t!=='bed'||c.i>2||BEDS[E.stall(C.S,c.i)].cost<=S2.P[me].honey) continue; const S5=E.apply(C.S,c);
    hit({gid,roof,first:A.l,you:tell(S,a),they:B.l,honey:S2.P[me].honey,days:[S2.P.A.day,S2.P.B.day],rest:n1,then:S3.P[me].honey,they2:C.l,you2:tell(C.S,c),rank:AI.rank(S,3).findIndex(x=>x.a.i===i),end:[S5.P.A.day,S5.P.B.day,S5.P.A.honey,S5.P.A.hives]}); break; } } }
// 3: a single bare square, a visitor with a pot within reach, the pot in the hole; then a wish that only a bed for a treat can grant
if(WHICH===3) for(let n=0;on();n++) for(const roof of 'abcf'){ const gid='wish-'+n, me='A'; let S=E.newGame({gid,roof}); const start=[], G=E.geo(roof); if(!S.wishes.some(q=>['corners','rows','chimney','lawn'].includes(q.k))) continue;
  game: while(!S.over){ if(S.cur===me&&!S.pots&&S.P[me].day>=14&&S.P[me].treats&&singles(S,me).length===1){ const h=singles(S,me)[0];
      for(const i of near(S)) for(const a of best(S,i,2)){ const S1=E.apply(S,a); if(S1.pots!==1||S1.fx.some(f=>f.k==='wish')||!singles(S1,me).includes(h)) continue; const S2=E.apply(S1,{t:'pot',c:h}); if(S2.fx.some(f=>f.k==='wish')) continue; const B=reply(S2,me), T=B.S; if(T.over||T.pots||B.l.length>3) continue;
        for(const q of T.wishes){ if(q.by.length||!['corners','rows','chimney','lawn'].includes(q.k)) continue; const gr=j=>{ if(j>=E.reach(T)||BEDS[E.stall(T,j)].cost>T.P[me].honey) return null; return E.spots(T,me,E.stall(T,j)).map(s=>({t:'bed',i:j,o:s.o,c:s.c})).find(s=>E.apply(T,s,true).fx.some(f=>f.k==='wish'&&f.q===q.k)); }; if([0,1,2].some(j=>j<T.ring.length&&E.spots(T,me,E.stall(T,j)).some(s=>{ const X=E.copy(T,true); X.P[me].honey=99; return E.apply(X,{t:'bed',i:j,o:s.o,c:s.c},true).fx.some(f=>f.k==='wish'&&f.q===q.k); }))) continue;
          const j=[3,4,5].find(gr); if(j==null) continue; const c=gr(j), Z=E.apply(T,c), r=AI.rank(T,1,3); hit({gid,roof,start:start.join(' '),hole:h,days:[S.P.A.day,S.P.B.day],honey:S.P[me].honey,gift:S1.fx.filter(f=>f.k==='gift').map(f=>f.d+f.g),you:tell(S,a),pot:'p'+b36(h),they:B.l,days2:[T.P.A.day,T.P.B.day],honey2:T.P[me].honey,treats:T.P[me].treats,wish:q.k,now:E.WISH[q.k].now(T.P[me],G),you2:tell(T,c),rank:[AI.rank(S,1).findIndex(x=>x.a.i===i),r.findIndex(x=>x.a.i===j)],end:[Z.P.A.day,Z.P.B.day,Z.cur]}); break game; } } }
    const l=AI.rank(S,1,2), a=S.cur===me&&n%2&&l.length>2?l[(n*7+S.v)%3].a:l[0].a; start.push(code(a)); S=E.apply(S,a); } }
// 4: the last days on the small roof: a bed that covers more than it costs, one that takes more days than are left, then the score with a bit of everything in it
if(WHICH===4) for(let n=0;on();n++){ const gid='last-days-'+n, roof='h', me='A'; let S=E.newGame({gid,roof}); const start=[], D=E.days(S);
  game: while(!S.over){ if(S.cur===me&&!S.pots&&S.P[me].day>=D-9&&S.P[me].day<=D-4&&S.P[me].got.length){ const r=AI.rank(S,1,2), a=r.slice(0,3).map(x=>x.a).find(a=>a.t==='bed'&&a.i<3&&S.P[me].day+BEDS[E.stall(S,a.i)].days<D-1); if(a){ const S1=E.apply(S,a), B=reply(S1,me), T=B.S; if(!S1.pots&&!T.over&&!T.pots&&B.l.length<4){ const q=AI.rank(T,1,2).slice(0,3).map(x=>x.a).find(a=>a.t==='bed'&&a.i<3&&T.P[me].day+BEDS[E.stall(T,a.i)].days>D);
        if(q){ const Z=E.apply(T,q), C=reply(Z,'none'), F=C.S; if(!Z.pots&&F.over&&C.l.length&&C.l.length<4&&F.over.win===me&&!F.over.tie){ const o=F.over.A; if(o.bare&&o.bare<7&&o.treat&&o.wish&&o.sum>0){ hit({gid,roof,start:start.join(' '),days:[S.P.A.day,S.P.B.day],honey:S.P[me].honey,hives:S.P[me].hives,you:tell(S,a),they:B.l,days2:[T.P.A.day,T.P.B.day],honey2:T.P[me].honey,you2:tell(T,q),they2:C.l,A:o,B:F.over.B,end:F.end}); break game; } } } } } }
    const a=AI.choose(S,1); start.push(code(a)); S=E.apply(S,a); } }
print(`${found} found in ${((Date.now()-t0)/1000).toFixed(0)} s`);
'''

def run(files, head='', tail=''):
    js = head + '\n'.join(open(os.path.join(R, f), encoding='utf-8').read() for f in files) + tail
    with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as t: t.write(js)
    try:
        p = subprocess.run([JSC, t.name], capture_output=True, text=True, cwd=R)
    finally:
        os.unlink(t.name)
    print((p.stdout + p.stderr).rstrip()); return p

a = sys.argv[1:]
if a[:1] == ['find'] and a[1:2] and a[1] in ('1', '2', '3', '4'):
    n, secs = (int(a[i]) if len(a) > i else d for i, d in ((2, 3), (3, 45)))
    sys.exit(run(['src/engine.js', 'src/ai.js'], f'const WHICH={a[1]}, MANY={n}, SECS={secs};\n', FIND).returncode)
if a and a not in (['deep'], ['guide'], ['lessons']): sys.exit(__doc__)
p = run(['src/engine.js', 'src/ai.js', 'src/proto.js', 'src/guide.js', 'src/lessons.js', 'src/deep.js', 'tests/words_test.js'], f'const ONLY={(a or [""])[0]!r};\n')
sys.exit(1 if p.returncode or 'FAIL' in p.stdout or 'all passed' not in p.stdout else 0)
