// ===== ENGINE: the rules of Honeyroof. Pure: apply(state, action) returns a new state and never changes the old one. =====
// Two neighbours (A and B) plant beds of flowers on their own roofs through one summer. Beds cost honey and days.
// Whoever is behind on the calendar goes next. Bare roof grows weeds, and scattered weeds cost the most.
const E = (() => {
const W = 9, H = 9, N = W*H, LOGMAX = 200;
const opp = s => s==='A'?'B':'A';
const clone = o => JSON.parse(JSON.stringify(o));
// The numbers of the game, in one place. They are frozen once released: every device replays a game from its moves.
const RULE = {honey:6, second:1, treats:2, reach:3, more:3, week:6, bare:1, patch:2, wish:[5,2], treat:1, jar:4, point:2};
const FLOWERS = ['poppy','lavender','marigold','daisy'];

// ---------- the roofs. '.' can be planted, '#' is something standing on the roof, a space is no roof at all ----------
const ROOFS = [
  {id:'a', name:'The Bakery',       days:48, map:['.........','.........','..#......','..#......','.........','.........','.........','.........']},
  {id:'b', name:'The Corner House', days:48, map:['......','......','......','.........','.........','...#.....','.........','.........','.........']},
  {id:'c', name:'The Observatory',  days:48, map:['  .....  ',' ....... ','.........','.........','....#....','.........','.........',' ....... ','  .....  ']},
  {id:'d', name:'The Courtyard',    days:48, map:['.........','.........','.........','...###...','...###...','...###...','.........','.........','.........']},
  {id:'e', name:'The Stairs',       days:48, map:['......','.......','........','.........','.........','.........',' ........','  .......','   ......']},
  {id:'f', name:'The Four Chimneys',days:48, map:['.........','.#.....#.','.........','.........','.........','.........','.#.....#.','.........']},
  {id:'g', name:'The Twins',        days:48, map:['.... ....','.... ....','.... ....','.........','.........','.........','.... ....','.... ....']},
  {id:'h', name:'The Potting Shed', days:30, map:['......','......','......','...#..','......','......','......'], small:true},
];
const roofOf = id => ROOFS.find(r => r.id===id) || ROOFS[0];
const RC = {};                                            // what never changes about a roof, worked out once
function geo(id){
  if(RC[id]) return RC[id];
  const R=roofOf(id), open=new Uint8Array(N), solid=[], cells=[];
  R.map.forEach((row,r)=>[...row].forEach((ch,k)=>{ const c=r*W+k; if(ch==='.'){ open[c]=1; cells.push(c); } else if(ch==='#') solid.push(c); }));
  const nb=[...Array(N)].map((_,c)=>{ const r=Math.floor(c/W), k=c%W; return [r?c-W:-1,k<W-1?c+1:-1,r<H-1?c+W:-1,k?c-1:-1].filter(x=>x>=0); });
  const rows=[], cols=[]; for(let r=0;r<H;r++){ const x=cells.filter(c=>Math.floor(c/W)===r); if(x.length) rows.push(x); } for(let k=0;k<W;k++){ const x=cells.filter(c=>c%W===k); if(x.length) cols.push(x); }
  // a corner has no roof (or something standing there) on two sides that meet
  const off=(r,k)=>r<0||k<0||r>=H||k>=W||!open[r*W+k]&&!solid.includes(r*W+k), corners=cells.filter(c=>{ const r=Math.floor(c/W), k=c%W; return (off(r-1,k)||off(r+1,k))&&(off(r,k-1)||off(r,k+1)); });
  const around=[...new Set(solid.flatMap(c=>{ const r=Math.floor(c/W), k=c%W, o=[]; for(let a=-1;a<2;a++) for(let b=-1;b<2;b++){ const x=(r+a)*W+k+b; if(r+a>=0&&r+a<H&&k+b>=0&&k+b<W&&open[x]) o.push(x); } return o; }))];
  const lawns=n=>{ const o=[]; for(let r=0;r+n<=H;r++) for(let k=0;k+n<=W;k++){ const s=[]; for(let a=0;a<n;a++) for(let b=0;b<n;b++) s.push((r+a)*W+k+b); if(s.every(c=>open[c])) o.push(s); } return o; };
  return RC[id]={id,R,open,solid,cells,nb,rows,cols,corners,around,lawn:lawns(R.small?4:5),days:R.days,h:R.map.length,w:Math.max(...R.map.map(x=>x.length))};
}

// ---------- the beds: every shape of two to five squares once, and twelve of six ----------
// [shape, flower, honey, days, hives]
const BEDS = [
  ['xx',0,2,2,0],
  ['xxx',1,1,3,0],
  ['xx/x.',2,4,1,0],
  ['xxxx',3,3,4,1],
  ['xxx/x..',1,4,2,0],
  ['xxx/.x.',0,4,3,1],
  ['xx/xx',3,2,3,0],
  ['xx./.xx',2,6,1,1],
  ['xxxxx',0,2,3,0],
  ['xxxx/x...',1,6,2,1],
  ['xxxx/.x..',2,3,2,0],
  ['xxx/xx.',3,5,7,2],
  ['xxx/x.x',1,6,1,1],
  ['xxx/x../x..',0,5,6,2],
  ['xxx/.x./.x.',3,4,2,1],
  ['xxx./..xx',2,3,2,0],
  ['xx./.xx/.x.',0,2,6,1],
  ['xx./.xx/..x',1,7,1,2],
  ['xx./.x./.xx',2,2,2,0],
  ['.x./xxx/.x.',3,6,2,2],
  ['xxxxx/x....',1,5,4,1],
  ['xxxx/xx..',0,5,7,2],
  ['xxxx/.xx.',3,7,1,1],
  ['xxx/xxx',2,6,6,2],
  ['xxx/xx./x..',0,4,1,0],
  ['xxx/xx./.x.',1,7,5,3],
  ['xxx./.xxx',2,3,6,1],
  ['xxx./..x./..xx',3,7,2,2],
  ['xx./xxx/.x.',1,1,3,0],
  ['xx./xxx/..x',0,7,3,2],
  ['xx./.xx/xx.',3,2,2,0],
  ['.x../xxxx/..x.',2,6,7,3],
].map(([s,f,cost,days,hives],id)=>{ const at=[]; s.split('/').forEach((row,r)=>[...row].forEach((ch,k)=>{ if(ch==='x') at.push([r,k]); })); return {id,s,f,cost,days,hives,at,size:at.length}; });
// The ways a bed can lie: 0 to 3 are quarter turns, 4 to 7 the same turned over. Each is a list of squares from its own top left corner.
for(const b of BEDS){ b.way=[]; b.uniq=[]; const seen={};
  for(let o=0;o<8;o++){ let p=b.at.map(([r,k])=>o>3?[r,-k]:[r,k]); for(let i=0;i<o%4;i++) p=p.map(([r,k])=>[k,-r]);
    const a=Math.min(...p.map(x=>x[0])), c=Math.min(...p.map(x=>x[1])); p=p.map(([r,k])=>[r-a,k-c]); b.way.push({c:p,h:Math.max(...p.map(x=>x[0]))+1,w:Math.max(...p.map(x=>x[1]))+1});
    const key=p.map(x=>x.join()).sort().join(';'); if(!(key in seen)){ seen[key]=o; b.uniq.push(o); } } }
const RING = small => BEDS.filter(b=>!small||b.size<6).map(b=>b.id);

// ---------- luck: only before the first turn ----------
function seedOf(s){ let h=0x811c9dc5; s=String(s); for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,0x01000193); } return h|0; }
function dice(seed){ let a=seed|0; return n=>{ let t=(a=(a+0x6D2B79F5)|0); t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return Math.floor(((t^(t>>>14))>>>0)/4294967296*n); }; }
const shuffle = (l,d) => { l=l.slice(); for(let i=l.length-1;i>0;i--){ const j=d(i+1); [l[i],l[j]]=[l[j],l[i]]; } return l; };

// ---------- the wishes: two a game, open to both. The first to grant one gets more ----------
const count=(l,f)=>{ let n=0; for(const x of l) if(f(x)) n++; return n; };
const WISH = {
  lawn:   {name:'Room for a picnic', on:G=>G.lawn.length>1, now:(p,G)=>{ let m=0; for(const s of G.lawn) m=Math.max(m,count(s,c=>p.grid[c])); return [m,G.lawn[0].length]; }},
  rows:   {name:'Long rows',         on:()=>true,  now:(p,G)=>[count(G.rows,l=>l.every(c=>p.grid[c])),G.R.small?4:6]},
  corners:{name:'Every corner',      on:G=>G.corners.length>3, now:(p,G)=>[count(G.corners,c=>p.grid[c]),G.corners.length]},
  chimney:{name:'Warm bricks',       on:G=>G.around.length>=7&&G.around.length<=16, now:(p,G)=>[count(G.around,c=>p.grid[c]),G.around.length]},
  meadow: {name:'One big meadow',    on:()=>true,  now:(p,G)=>[biggest(p,G),G.R.small?12:20]},
  hum:    {name:'A roof that hums',  on:()=>true,  now:(p,G)=>[p.hives,G.R.small?6:12]},
  mixed:  {name:'A bit of everything',on:()=>true, now:(p,G)=>[mixed(p,G),G.R.small?2:3]},
};
const WISHES = Object.keys(WISH);
// the most squares of one flower that hang together
function biggest(p,G){ const seen=new Uint8Array(N); let m=0; for(const c0 of G.cells){ const f=flowerAt(p,c0); if(f<0||seen[c0]) continue; let n=0; const q=[c0]; seen[c0]=1; while(q.length){ const c=q.pop(); n++; for(const x of G.nb[c]) if(!seen[x]&&G.open[x]&&flowerAt(p,x)===f){ seen[x]=1; q.push(x); } } if(n>m) m=n; } return m; }
// beds that touch beds of the three other flowers
function mixed(p,G){ const t=p.beds.map(()=>0); for(const c of G.cells){ const i=p.grid[c]-1; if(i<0||i>=99) continue; for(const x of G.nb[c]){ const f=flowerAt(p,x); if(f>=0) t[i]|=1<<f; } } return count(p.beds.map((b,i)=>t[i]&~(1<<BEDS[b.id].f)),m=>count([0,1,2,3],f=>m>>f&1)===3); }
// p.grid: 0 bare, 1.. the bed that lies there (its place in p.beds, from 1), 100 a pot
const flowerAt=(p,c)=>{ const g=p.grid[c]; return g>0&&g<100?BEDS[p.beds[g-1].id].f:-1; };

// ---------- a new game ----------
// opts: 1 = no wishes
function newGame({gid,roof,x}){
  const G=geo(roof), d=dice(seedOf('honeyroof:'+gid)), first=d(2)?'A':'B', small=!!G.R.small, ring=shuffle(RING(small),d);
  const pool=shuffle(WISHES.filter(k=>WISH[k].on(G)),d), kinds=shuffle(small?['pot','pot','pot','jar']:['pot','pot','pot','pot','jar','treat'],d), start=small?9:15;
  const P=w=>({day:0,honey:RULE.honey+(w===first?0:RULE.second),hives:0,treats:RULE.treats,grid:Array(N).fill(0),beds:[],pots:[],got:[]});
  return {roof:G.id,x:x||0,ring,cat:0,first,cur:first,last:null,P:{A:P('A'),B:P('B')},gifts:kinds.map((k,i)=>({day:start+i*RULE.week,k,by:null})),wishes:x&1?[]:pool.slice(0,2).map(k=>({k,by:[]})),pots:0,n:0,end:null,over:null,by:null,v:0,fx:[],log:[]};
}
const copyP=p=>({day:p.day,honey:p.honey,hives:p.hives,treats:p.treats,grid:p.grid.slice(),beds:p.beds.slice(),pots:p.pots.slice(),got:p.got.slice()});
const copy=(S,quiet)=>Object.assign({},S,{ring:S.ring.slice(),P:{A:copyP(S.P.A),B:copyP(S.P.B)},gifts:S.gifts.map(g=>({...g})),wishes:S.wishes.map(w=>({k:w.k,by:w.by.slice()})),log:quiet||!S.log?null:S.log.slice(),fx:[]});

// ---------- the market ----------
// The cat sits in the ring. Place i is the bed i steps ahead of it (0 is the next one).
const stall=(S,i)=>S.ring.length?S.ring[(S.cat+i)%S.ring.length]:null;
const reach=(S,w)=>Math.min(S.ring.length,RULE.reach+(S.P[w||S.cur].treats?RULE.more:0));
const needsTreat=i=>i>=RULE.reach;

// ---------- planting ----------
function cellsAt(bed,o,c){ const w=BEDS[bed].way[o], r=Math.floor(c/W), k=c%W; if(r+w.h>H||k+w.w>W) return null; return w.c.map(([a,b])=>c+a*W+b); }
function fits(S,w,bed,o,c){ const G=geo(S.roof), g=S.P[w].grid, l=cellsAt(bed,o,c); if(!l) return false; for(const x of l) if(!G.open[x]||g[x]) return false; return true; }
function spots(S,w,bed){ const out=[]; for(const o of BEDS[bed].uniq) for(let c=0;c<N;c++) if(fits(S,w,bed,o,c)) out.push({o,c}); return out; }
function anySpot(S,w,bed){ for(const o of BEDS[bed].uniq) for(let c=0;c<N;c++) if(fits(S,w,bed,o,c)) return true; return false; }
const bare=(S,w)=>{ const G=geo(S.roof), g=S.P[w].grid; let n=0; for(const c of G.cells) if(!g[c]) n++; return n; };
// the separate patches of bare roof, each a list of squares, the biggest first
function patches(S,w){ const G=geo(S.roof), g=S.P[w].grid, seen=new Uint8Array(N), out=[]; for(const c0 of G.cells){ if(g[c0]||seen[c0]) continue; const l=[], q=[c0]; seen[c0]=1; while(q.length){ const c=q.pop(); l.push(c); for(const x of G.nb[c]) if(G.open[x]&&!g[x]&&!seen[x]){ seen[x]=1; q.push(x); } } out.push(l); } return out.sort((a,b)=>b.length-a.length); }

// ---------- the calendar ----------
const days=S=>geo(S.roof).days;
const harvests=(S,a,b)=>Math.floor(b/RULE.week)-Math.floor(a/RULE.week);                         // harvest days after day a, up to and with day b
const restTo=(S,w)=>Math.min(days(S),S.P[opp(w)].day+1);

// Why this can't be done now, in words for the player; '' when it can
function why(S,a){
  if(S.over) return 'The summer is over'; const w=S.cur, p=S.P[w];
  if(S.pots) return a.t!=='pot'?'First find a place for your flower pot':!geo(S.roof).open[a.c]?'A pot needs a square of roof':p.grid[a.c]?'Something grows there already':'';
  if(a.t==='pot') return 'You have no flower pot to place'; if(a.t==='rest') return ''; if(a.t!=='bed') return 'That isn’t a move';
  const id=a.i>=0&&a.i<S.ring.length?stall(S,a.i):null; if(id==null) return 'There’s no bed there'; if(a.i>=RULE.reach+RULE.more) return 'That bed is too far from the cat';
  if(needsTreat(a.i)&&!p.treats) return 'The cat only goes that far for a treat, and you have none left'; const b=BEDS[id];
  if(b.cost>p.honey) return `That costs ${b.cost} honey, and you have ${p.honey}`; if(a.o==null) return anySpot(S,w,id)?'':'There’s no room for it on your roof'; if(!(a.o>=0&&a.o<8)||!(a.c>=0&&a.c<N)) return 'That isn’t a place';
  return fits(S,w,id,a.o,a.c)?'':'It doesn’t fit there';
}
function log(S,w,t){ if(!S.log) return; S.log.push({w,t,v:S.v,d:S.P[w].day}); if(S.log.length>LOGMAX) S.log.shift(); }
const pl=(n,s,m)=>n+' '+(n===1?s:m||s+'s');
const GIFT={pot:'a flower pot',jar:'a jar of honey',treat:'a treat for the cat'};

// Walk w on to day `to`: harvests and visitors on the way, one after the other
function walk(S,w,to){ const p=S.P[w], from=p.day; p.day=to; S.fx.push({k:'walk',w,from,to});
  for(let d=from+1;d<=to;d++){ if(d%RULE.week===0){ p.honey+=p.hives; S.fx.push({k:'harvest',w,d,n:p.hives}); if(p.hives) log(S,w,`harvests ${p.hives} honey on day ${d}.`); }
    const g=S.gifts.find(x=>x.day===d&&!x.by); if(g){ g.by=w; if(g.k==='jar') p.honey+=RULE.jar; else if(g.k==='treat') p.treats++; else if(bare(S,w)>S.pots) S.pots++; S.fx.push({k:'gift',w,d,g:g.k}); log(S,w,`meets a visitor and gets ${GIFT[g.k]}.`); } }
  if(to>=days(S)&&!S.end) S.end=w; S.last=w; }
function wishes(S,w){ const G=geo(S.roof), p=S.P[w]; for(const q of S.wishes){ if(q.by.includes(w)) continue; const [a,b]=WISH[q.k].now(p,G); if(a<b) continue; const n=RULE.wish[q.by.length]; q.by.push(w); p.got.push({k:q.k,n}); S.fx.push({k:'wish',w,q:q.k,n}); log(S,w,`grants a wish, “${WISH[q.k].name}”: ${n} points.`); } }
// Whoever is behind goes next. On the same day it's whoever came there last: they stopped by for tea and stay a little.
function pass(S){ if(S.pots) return; const D=days(S), a=S.P.A.day, b=S.P.B.day; if(a>=D&&b>=D){ finish(S); return; } const was=S.cur; S.cur=a===b?S.last:a<b?'A':'B'; S.fx.push({k:'turn',w:S.cur,again:S.cur===was}); }
function score(S,w){ const p=S.P[w], q=patches(S,w), n=q.reduce((s,l)=>s+l.length,0), wish=p.got.reduce((s,g)=>s+g.n,0), treat=p.treats*RULE.treat, honey=Math.floor(p.honey/RULE.point); return {honey,left:p.honey,treat,wish,bare:n,patches:q.length,weeds:-(n*RULE.bare+q.length*RULE.patch),sum:honey+treat+wish-n*RULE.bare-q.length*RULE.patch}; }
function finish(S){ const A=score(S,'A'), B=score(S,'B'); let win=A.sum>B.sum?'A':B.sum>A.sum?'B':null, tie=''; if(!win){ if(A.bare!==B.bare){ win=A.bare<B.bare?'A':'B'; tie='bare'; } else { win=S.end; tie='first'; } }
  S.over={win,tie,A,B}; S.fx.push({k:'over',win}); log(S,win,`wins, ${S.over[win].sum} to ${S.over[opp(win)].sum}.`); }

function apply(S0,a,quiet){
  const no=why(S0,a); if(no||a.t==='bed'&&a.o==null) throw new Error(no||'Where does it go?');
  const S=copy(S0,quiet), w=S.cur, p=S.P[w]; S.v++; S.by=w; S.n++;
  if(a.t==='pot'){ p.grid[a.c]=100; p.pots.push(a.c); S.pots--; S.fx.push({k:'pot',w,c:a.c}); log(S,w,'puts a flower pot on the roof.'); wishes(S,w); if(S.pots&&!bare(S,w)) S.pots=0; pass(S); return S; }
  if(a.t==='rest'){ const to=restTo(S,w), n=to-p.day; p.honey+=n; S.fx.push({k:'rest',w,n}); log(S,w,`rests in the sun for ${pl(n,'day')} and gets ${n} honey.`); walk(S,w,to); pass(S); return S; }
  const id=stall(S,a.i), b=BEDS[id], at=(S.cat+a.i)%S.ring.length, cells=cellsAt(id,a.o,a.c);
  if(needsTreat(a.i)){ p.treats--; S.fx.push({k:'treat',w}); }
  p.honey-=b.cost; p.hives+=b.hives; p.beds.push({id,o:a.o,c:a.c}); for(const c of cells) p.grid[c]=p.beds.length;
  S.ring.splice(at,1); S.cat=S.ring.length?at%S.ring.length:0;
  S.fx.push({k:'bed',w,id,i:a.i,o:a.o,c:a.c}); log(S,w,`plants ${b.size} squares of ${FLOWERS[b.f]} for ${b.cost} honey and ${pl(b.days,'day')}${needsTreat(a.i)?', with a treat for the cat':''}.`);
  wishes(S,w); walk(S,w,Math.min(days(S),p.day+b.days)); pass(S); return S;
}
// Every move there is. For a bed, each way it can lie once.
function legal(S){ if(S.over) return []; const w=S.cur; if(S.pots) return geo(S.roof).cells.filter(c=>!S.P[w].grid[c]).map(c=>({t:'pot',c})); const out=[{t:'rest'}]; for(let i=0;i<reach(S,w);i++){ const id=stall(S,i); if(BEDS[id].cost<=S.P[w].honey) for(const q of spots(S,w,id)) out.push({t:'bed',i,o:q.o,c:q.c}); } return out; }
return {W,H,N,RULE,FLOWERS,ROOFS,BEDS,WISH,WISHES,GIFT,opp,clone,roofOf,geo,newGame,copy,apply,why,legal,stall,reach,needsTreat,cellsAt,fits,spots,anySpot,bare,patches,days,harvests,restTo,score,flowerAt,biggest,mixed,seedOf,dice,pl};
})();
