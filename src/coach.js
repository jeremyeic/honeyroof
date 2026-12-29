// ===== COACH: the suggestions ("What can I do?"). It only points: nothing here ever moves for the player. =====
// COACH.start(S) -> {step(ms) -> done, list}. list is empty until it's done, then holds up to three ideas {a, label, why, more}, best first:
//   a: a whole move, with its place; label: at most 34 characters; why: the one reason that sets it apart; more: up to three short sentences beside the other ideas
//   (k and n say which reason it is and with which numbers, gap how many points it comes out behind the first: for the tests)
// It looks exactly as far as the strongest computer gardener and judges with the same eyes, so its first idea is a move that one would make too.
// Then it follows each idea to where the looking ahead ends and compares what lies there: that's where the reason comes from, not from a list of nice things to say.
// It only looks at the table (never at names, the log or how often something was taken back), and counts moves, not time: same table, same advice.
const COACH = (() => {
const {W,BEDS,RULE,WISH,pl} = E, opp = E.opp, T = AI.T, L = AI.LEVELS[AI.LEVELS.length-1];
const X = {near:2.5, nearPot:1.5, list:3, rivals:4, pots:8, late:.25, early:.6};      // near: ideas further behind than this aren't worth reading
// how much a reason gains when things a few moves on bear it out
const LATER = {wish:.5,deny:.5,near:.3,again:.3,both:.3,hives:.3,price:.3,full:.3,days:.3,gift:.2,harvest:.2,single:.2,fill:.15,nook:.1,one:.1,corner:.1,room:.1,keep:.05};
const half = n => n/RULE.point;                                          // honey (or a day in the sun) in points

// ---------- the words ----------
const cap = s => s.charAt(0).toUpperCase()+s.slice(1), FL = E.FLOWERS.map(f=>f==='lavender'?f:f.endsWith('y')?f.slice(0,-1)+'ies':f+'s'), one = id => FL[BEDS[id].f]==='lavender';
const UNIT = {lawn:'squares',rows:'full rows',corners:'corners',chimney:'squares',meadow:'squares',hum:'hives',mixed:'beds'}, quote = k => `“${WISH[k].name}”`;
const GIFT = {pot:'a flower pot for any one square',jar:`a jar of ${RULE.jar} honey`,treat:'a treat for the cat'};
// What to call a bed, so that it can't be mistaken for another one in reach
function called(S,id){ const l=[]; for(let i=0;i<E.reach(S);i++) l.push(E.stall(S,i)); const b=BEDS[id], f=FL[b.f], steps=z=>(S.ring.indexOf(z)-S.cat+S.ring.length)%S.ring.length, same=l.filter(x=>x!==id&&BEDS[x].f===b.f), cost=same.filter(x=>BEDS[x].cost===b.cost), days=cost.filter(x=>BEDS[x].days===b.days);
  const n=!cost.length?f:!days.length?`${b.days}-day ${f}`:`${steps(id)<steps(days[0])?'near':'far'} ${f}`; return {n, the:`the ${same.length&&!cost.length?`${f} for ${b.cost} honey`:n}`}; }
const short = (...l) => l.find(t=>t.length<=34)||l[l.length-1];
function rowOf(G,c){ const r=Math.floor(c/W), all=[...G.cells,...G.solid].filter(x=>Math.floor(x/W)===r), top=Math.floor(Math.min(...G.cells,...G.solid)/W); return `row ${r-top+1}, square ${c-Math.min(...all)+1}`; }

// ---------- what a table is worth to one of the two, in parts that add up to AI.value ----------
function parts(S,w,G){ const p=S.P[w]; if(S.over){ const s=E.score(S,w); return {ground:s.weeds,hives:0,honey:s.honey,wish:s.wish,treat:s.treat}; }
  const D=G.days, left=(D-p.day)/D, all=AI.value(S,w,G,T), o={ground:-AI.rough(p.grid,G,left,T),hives:half(p.hives*E.harvests(S,p.day,D)*T.hive),honey:half(p.honey+(D-p.day)*T.day)-(p.honey<4&&left>.15?(4-p.honey)*T.honeyLow*4:0),treat:p.treats*(left>.08?T.treat:RULE.treat)}; o.wish=all-o.ground-o.hives-o.honey-o.treat; return o; }
const FAM = ['ground','hives','honey','wish','treat'];
function balance(S,w,G){ const a=parts(S,w,G), b=parts(S,opp(w),G), o={them:0}; for(const f of FAM){ o[f]=a[f]; o.them-=b[f]; } return o; }
// how much closer a wish is, in points: the same rule the computer uses
const wishing = (q,a,b,left) => a>=b?RULE.wish[q.by.length]||0:(RULE.wish[q.by.length]||0)*T.wish*Math.pow(a/b,3)*Math.min(1,.25+left*2);

// ---------- looking ahead, a small piece at a time ----------
// The same as AI.job, move for move and to the last digit (the test holds the two side by side), only that it can stop for a breath in between more often:
// on an open roof AI.job's longest pieces are too long for a screen that has to keep moving.
function* look(S,w,d,al,be){ if(!d||S.over) return AI.judge(S,w,T); const me=S.cur===w; let best=me?-1e9:1e9;
  for(const a of AI.options(S,1,T)){ const v=yield* look(E.apply(S,a,true),w,d-1,al,be); if(me){ if(v>best) best=v; if(best>al) al=best; } else { if(v<best) best=v; if(best<be) be=best; } if(al>=be) break; } if(d<3) yield; return best; }
const bare1 = a => a.t==='pot'?{t:'pot',c:a.c}:a;
// What the table Y is worth to w with d more moves looked at, and every answer to it, best first for whoever moves
function* deep(Y,w,d){ if(!d||Y.over) return {v:AI.judge(Y,w,T),l:[]}; const u=Y.cur, l=[]; for(const [n,a] of AI.options(Y,1,T).entries()){ l.push({a:bare1(a),v:yield* look(E.apply(Y,a,true),u,d-1,-1e9,1e9),n}); if(d===1) yield; } l.sort((x,y)=>y.v-x.v||x.n-y.n); return {v:u===w?l[0].v:-l[0].v,l}; }
// The best moves of both from Y on, to where the looking ahead ends
function* follow(Y,w,d,l){ const path=[]; while(d>0&&!Y.over){ const a=l[0].a; path.push({w:Y.cur,t:a.t,id:a.t==='bed'?E.stall(Y,a.i):null}); Y=E.apply(Y,a,true); d--; yield; l=(yield* deep(Y,w,d)).l; } return {end:Y,path}; }
// The computer only tries the places that leave the best shape. A place that helps a wish more is worth a look too.
function* wishPlace(S,w,id,G,tried){
  const p=S.P[w], b=BEDS[id], open=S.wishes.filter(q=>{ if(q.k==='hum'||q.by.includes(w)) return false; const [a,n]=WISH[q.k].now(p,G); return ['meadow','mixed'].includes(q.k)||n-a<=b.size+4; }); if(!open.length||!tried.length) return null;
  const left=Math.max(0,(G.days-p.day-b.days)/G.days), g=p.grid.slice(), bed=p.beds.length+1, me={grid:g,beds:[...p.beds,{id}],hives:p.hives+b.hives}; let best=null, n=0;
  const worth=(o,c)=>{ const l=E.cellsAt(id,o,c); for(const x of l) g[x]=bed; let v=-AI.rough(g,G,left,T); for(const q of open){ const [a,m]=WISH[q.k].now(me,G); v+=wishing(q,a,m,left); } for(const x of l) g[x]=0; return v; };
  const least=Math.max(...tried.map(q=>worth(q.o,q.c)))+.3; for(const q of E.spots(S,w,id)){ const v=worth(q.o,q.c); if(v>least&&(!best||v>best.v+1e-9)) best={o:q.o,c:q.c,v}; if(++n%16===0) yield; } return best; }

// ---------- everything that could be a reason, each with what it's worth in points and which part of the balance it belongs to ----------
const dead = (g,G) => G.cells.filter(c=>!g[c]&&G.nb[c].filter(x=>G.open[x]&&!g[x]).length<2);      // bare squares with at most one bare neighbour: a bed hardly gets there
function facts(S,w,x,all,G){
  const p=S.P[w], q=S.P[opp(w)], Y=x.Y, y=Y.P[w], D=G.days, left=(D-p.day)/D, out=[], add=(k,fam,pts,t,n)=>{ if(pts>0) out.push({k,fam,pts,t,n:n||{}}); };
  const got=Y.fx.filter(f=>f.k==='wish'), gift=Y.fx.filter(f=>f.k==='gift'), n0=E.patches(S,w), n1=x.patches, bare=E.bare(Y,w);
  if(got.length>1) add('wish','wish',got.reduce((s,f)=>s+f.n,0)*1.5,`It grants both wishes at once, for ${got.reduce((s,f)=>s+f.n,0)} points.`,{q:got.map(f=>f.q),n:got.reduce((s,f)=>s+f.n,0)});
  else if(got.length) add('wish','wish',got[0].n*1.5,`It grants the wish ${quote(got[0].q)} for ${got[0].n} points${got[0].n===RULE.wish[0]?', before {them} can':''}.`,{q:[got[0].q],n:got[0].n});
  for(const v of S.wishes){ if(v.by.includes(w)) continue; const [a,b]=WISH[v.k].now(p,G), [c]=WISH[v.k].now(y,G); if(c>a&&c<b&&c/b>=.6) add('near','wish',wishing(v,c,b,left)-wishing(v,a,b,left),`It brings you to ${c} of the ${b} ${UNIT[v.k]} for ${quote(v.k)}.`,{q:v.k,a:c,b}); }
  for(const f of gift){ if(f.g==='pot'&&!bare) continue; add('gift',f.g==='jar'?'honey':f.g==='treat'?'treat':'ground',f.g==='jar'?half(RULE.jar):f.g==='treat'?T.treat:1.8,`You reach the visitor on day ${f.d} first and get ${GIFT[f.g]}.`,{d:f.d,g:f.g}); }
  const more=x.again&&x.path[0]&&x.path[0].t==='bed'?x.path[0].id:null, open=[]; for(let i=0;i<E.reach(S);i++) open.push(E.stall(S,i));
  if(more!=null&&open.includes(more)) add('both','me',x.next+.5,`You ${y.day===q.day?'land on':'only get to'} day ${y.day}, so you go again and can still take ${called(S,more).the}.`,{d:y.day,id:more});
  else if(x.again) add('again','me',Math.min(2.5,x.next),y.day===q.day?`You land on day ${y.day} just like {them}, so you go again.`:`You only get to day ${y.day} and {them} is on day ${q.day}, so you go again.`,{d:y.day,e:q.day});
  const crop=Y.fx.filter(f=>f.k==='harvest'&&f.n); if(crop.length){ const n=crop.reduce((s,f)=>s+f.n,0), low=p.honey-(x.b?x.b.cost:0); add(low<6?'harvest':'-harvest','honey',Math.min(n,6)*.22,crop.length>1?`You pass ${crop.length} harvests and get ${n} honey right away.`:`You reach the harvest on day ${crop[0].d} and get ${n} honey right away.`,{d:crop.map(f=>f.d),n}); }
  const loose=()=>{                                       // what stays bare, and how well it hangs together
    const was=AI.rough(p.grid,G,x.left,T), now=AI.rough(y.grid,G,x.left,T), sq=RULE.bare+(T.sq-RULE.bare)*Math.min(1,x.left*4), better=was-now-x.cells.length*sq, whole=n0.find(l=>l.every(c=>x.cells.includes(c))), n=x.cells.length;
    if(!bare) add('full','ground',better+n*.5,n===1?'It covers your last bare square, so no weeds grow at all.':`It covers your last ${n} bare squares, so no weeds grow at all.`,{n});
    else if(whole&&n>1) add('fill','ground',better+.4,whole.length===n?`It fills a gap of ${n} squares exactly, so no weeds can grow there.`:`It closes a gap of ${pl(whole.length,'square')} for good.`,{n:whole.length});
    else if(whole) add('single','ground',better+.6,left<X.late?`Filling this single square saves you ${RULE.bare+RULE.patch} points of weeds.`:'No bed fits on a single square, so only a pot can fill it.',{n:1});
    else { const a=dead(p.grid,G).filter(c=>x.cells.includes(c)).length; if(x.b&&a&&dead(y.grid,G).length<dead(p.grid,G).length) add('nook','ground',better,`It fills ${a===1?'a narrow corner':`${a} narrow corners`} that few beds can reach.`,{n:a});
      if(!x.b&&x.shut===3) add('nook','ground',Math.max(.6,better),'Three of its four sides are closed, so few beds could ever use it.',{n:3});
      if(!x.b&&x.shut===2) add('corner','ground',.3,'Two of its four sides are closed, so a pot here is hardly in the way of other beds.',{n:2});
      if(n1===1&&(x.b||n0.length>1)) add('one','ground',Math.max(0,better)+.05,`What stays bare hangs together, one patch of ${bare} squares.`,{n:bare}); } };
  if(x.b){ const b=x.b, h=E.harvests(S,p.day,D), sum=b.hives*h, days=y.day-p.day;
    if(sum) add('hives','hives',half(sum*T.hive),h===1?`Its ${b.hives===1?'hive brings':`${b.hives} hives bring`} ${sum} honey at the last harvest.`:b.hives===1?`${left>X.early?'This early, its':'Its'} hive brings 1 honey at each of the ${h} harvests to come.`:`${left>X.early?'This early, its':'Its'} ${b.hives} hives bring ${sum} honey by the end, ${b.hives} at each of ${h} harvests.`,{v:b.hives,h,n:sum});
    loose();
    const rate=z=>(BEDS[z].cost+BEDS[z].days)/BEDS[z].size, near=[]; for(let i=0;i<E.reach(S);i++) near.push(E.stall(S,i)); const best=near.length>1&&near.every(z=>z===b.id||rate(z)>rate(b.id)+1e-9), sq=RULE.bare+(T.sq-RULE.bare)*Math.min(1,left*4), price=`${b.cost} honey and ${pl(days,'day')}`;
    add('price','gh',Math.max(.05,b.size*sq-half(b.cost+days)+(best?.5:0)),best?`${b.size} squares for ${price} is the best price per square in reach.`:left<X.late?`Bare squares cost points soon, and this covers ${b.size} for ${price}.`:`It covers ${b.size} squares for ${rate(b.id)<=1.2?'only ':''}${price}.`,{s:b.size,c:b.cost,d:days,best});
    if(left<=X.late&&days<3&&D>y.day) add('days','honey',x.slow>days?half(x.slow-days)+.4:0,`It takes only ${pl(days,'day')}, and just ${pl(D-p.day,'day is','days are')} left for you.`,{d:days,left:D-p.day});
    // would the neighbour really take it? Ask their best answer to the best other thing you could do
    const alt=all.find(z=>z!==x&&z.k!==x.k&&!z.again&&!z.Y.over&&!z.Y.pots&&z.Y.cur!==w&&z.l.length), a=alt&&alt.l[0].a; if(a&&a.t==='bed'&&E.stall(alt.Y,a.i)===b.id){ const o=alt.l.find(z=>z.a.t!=='bed'||E.stall(alt.Y,z.a.i)!==b.id); if(o) add('deny','them',Math.min(3,alt.l[0].v-o.v),`{them} can pay the ${b.cost} honey for it and would probably take it next.`,{id:b.id,c:b.cost,alt:alt.a}); }
  } else if(S.pots){ loose(); const n=x.fit; add('room','ground',.02+n*.01,!n?'It covers a bare square, and that saves a point of weeds.':n===x.reach?`All ${n} beds in reach still fit on your roof after this.`:`${n} of the ${x.reach} beds in reach still fit on your roof after this.`,{n,m:x.reach}); }
  else rest(S,w,x,all,G,add,left);
  return out; }

// Reasons for resting
function rest(S,w,x,all,G,add,left){
  const p=S.P[w], n=x.Y.P[w].day-p.day, near=[], bare=E.bare(S,w); for(let i=0;i<E.reach(S);i++) near.push(E.stall(S,i)); const fit=near.filter(id=>E.anySpot(S,w,id)), pay=near.filter(id=>BEDS[id].cost<=p.honey), can=fit.filter(id=>pay.includes(id)), min=l=>Math.min(...l.map(id=>BEDS[id].cost));
  if(!can.length){ const t=!bare?`Your roof is full, and every day in the sun brings 1 honey.`:!S.ring.length?'The market is empty, and every day in the sun brings 1 honey.':!fit.length?`${near.length===1?'The last bed doesn’t fit':`None of the ${near.length} beds in reach fits`} on your roof any more.`:fit.length<near.length?`The beds that still fit cost ${min(fit)} honey or more, and you have ${p.honey}.`:`The cheapest bed in reach costs ${min(fit)} honey, and you have ${p.honey}.`;
    add('only','me',9,t,{why:!bare?'full':!S.ring.length?'empty':!fit.length?'room':'honey',c:fit.length?min(fit):0,h:p.honey}); return; }
  const h=x.Y.P[w].honey, own=x.path.filter(z=>z.w===w&&z.t==='bed').map(z=>z.id), id=own.length?own[0]:null, then=x.path.findIndex(z=>z.w===w&&z.t==='bed'), between=x.path.slice(0,Math.max(0,then)).some(z=>z.w!==w), first=all[0]===x, gap=first?x.v-Math.max(...all.filter(z=>z.b).map(z=>z.v)):0;
  const at=id==null?'':called(S,id).the.replace(/ for \d+ honey$/,'');
  if(id!=null&&BEDS[id].cost>p.honey&&BEDS[id].cost<=h) add('afford','me',2.2,`You then have ${h} honey, enough for ${at} at ${BEDS[id].cost}.`,{id,h,c:BEDS[id].cost});
  else if(own.length>1&&BEDS[own[0]].cost+BEDS[own[1]].cost>p.honey&&BEDS[own[0]].cost+BEDS[own[1]].cost<=h) add('two','me',1.6,`You then have ${h} honey, enough for two good beds instead of one.`,{h,c:BEDS[own[0]].cost+BEDS[own[1]].cost});
  else if(id!=null&&!near.includes(id)&&between) add('next','me',1.3,`Once {them} has chosen, ${at} at ${BEDS[id].cost} honey may come in reach.`,{id});
  else if(id!=null&&can.includes(id)&&between) add('wait','me',.9,`${cap(called(S,id).the)} can wait: {them} probably won’t take ${one(id)?'it':'them'} next.`,{id});
  const dear=can.every(id=>{ const b=BEDS[id]; return b.size*RULE.bare+RULE.patch<half(b.cost+Math.min(b.days,G.days-p.day)-b.hives*E.harvests(S,p.day,G.days)); });
  if(first&&left<X.late&&dear) add('end','honey',1.5,`The end is near, and no bed you can pay for saves more points than it costs.`,{n:can.length});
  if(first&&gap>=.5) add('nothing','honey',.5,can.length===1?`The one bed you could take now, ${called(S,can[0]).the}, looks worse than resting.`:`You could take ${can.length} beds now, but resting looks better than any of them.`,{n:can.length});
  else if(first) add('even','honey',.5,`${n} honey for ${pl(n,'day')} is worth as much as any bed you could take now.`,{n});
  if(n<3&&!x.again&&x.Y.cur!==w&&!x.Y.over) add('turn','them',.6,`It takes only ${pl(n,'day')}, and then {them} has to choose before you.`,{n});
  add('keep','honey',.1,`It costs nothing and leaves you with ${h} honey.`,{h}); }

// The reason: what this idea has and the others don't, borne out by how things stand a few moves on
function reason(S,x,others,used){ const n=others.length||1; let best=null;
  for(const f of x.facts){ if(used.includes(f.t)||f.k[0]==='-') continue; const rest=others.reduce((s,o)=>{ const l=o.facts.filter(z=>z.k.replace('-','')===f.k); return s+(l.length?Math.max(...l.map(z=>z.pts)):0); },0)/n, turn=fam=>x.bal[fam]-others.reduce((s,o)=>s+o.bal[fam],0)/n;
    const later=others.length?(f.fam==='me'?FAM:f.fam==='gh'?['ground','honey']:[f.fam]).reduce((s,k)=>s+turn(k),0):0, v=f.pts-rest+(LATER[f.k]||.3)*Math.max(-4,Math.min(4,later)); f.score=v; if(!best||v>best.score+1e-9) best=f; }
  return best; }      // null: nothing to say that hasn't been said already

// ---------- one idea beside another, in one sentence ----------
function versus(S,w,y,x,G){                               // about y, seen from x
  const good=[], bad=[], p=S.P[w], h=E.harvests(S,p.day,G.days), sg=!y.b||one(y.b.id), put=(d,pts,a,b)=>{ if(pts) (d>0?good:bad).push([Math.abs(pts),sg?b||a.replace(/^\w+/,m=>m+'s'):a]); }, dy=y.Y.P[w].day-p.day, dx=x.Y.P[w].day-p.day;
  if(y.b&&x.b){ const s=y.b.size-x.b.size, c=y.b.cost-x.b.cost, d=dy-dx, v=y.b.hives-x.b.hives;
    if(s) put(s,s*.9,`cover ${pl(Math.abs(s),'square')} ${s>0?'more':'fewer'}`); if(c) put(-c,half(c),`cost ${Math.abs(c)} honey ${c>0?'more':'less'}`); if(d) put(-d,half(d),`take ${pl(Math.abs(d),'day')} ${d>0?'longer':'less'}`);
    if(v&&h){ const t=y.b.hives?`${pl(Math.abs(v),'hive')} ${v>0?'more':'fewer'}`:'no hives'; put(v,half(v*h),`have ${t}`,`has ${t}`); } }
  else if(y.b){ put(1,y.b.size*.8,`cover ${y.b.size} squares`); if(y.b.hives&&h>1) put(1,half(y.b.hives*h),`have ${pl(y.b.hives,'hive')}`,`has ${pl(y.b.hives,'hive')}`); put(-1,half(y.b.cost+dy),`cost ${y.b.cost} honey and ${pl(dy,'day')}`); }
  else if(x.b){ const n=dy; put(1,half(n)+.1,`bring ${n} honey`); const d=x.facts.find(f=>f.k==='deny'); put(-1,d?x.b.size:x.b.size*.8,d?`leave ${called(S,x.b.id).the} to {them}`:`leave these ${x.b.size} squares bare`); }
  if(y.again!==x.again) put(y.again?1:-1,1.1,y.again?'let you go again':'give {them} the next turn');
  if(y.b&&x.b&&y.patches!==x.patches) put(x.patches-y.patches,1.2*(y.patches-x.patches),`leave ${pl(y.patches,'bare patch','bare patches')} instead of ${x.patches}`);
  const far=z=>!!z.b&&E.needsTreat(z.a.i), won=z=>z.Y.fx.filter(f=>f.k==='wish'), met=z=>z.Y.fx.filter(f=>f.k==='gift'); if(y.b&&far(y)!==far(x)) put(far(y)?-1:1,T.treat,far(y)?'take a treat for the cat':'need no treat for the cat');
  if(won(y).length>won(x).length){ const f=won(y).find(z=>!won(x).some(q=>q.q===z.q)); if(f) put(1,f.n,`grant ${quote(f.q)}`); } else if(won(y).length<won(x).length) put(-1,5,won(y).length?'grant only one wish':'don’t grant a wish',won(y).length?null:'doesn’t grant a wish');
  if(met(y).length>met(x).length) put(1,1.6,`get you to the visitor on day ${met(y)[0].d}`); else if(met(y).length<met(x).length) put(-1,1.6,`don’t get you to the visitor on day ${met(x)[0].d}`,`doesn’t get you to the visitor on day ${met(x)[0].d}`);
  const by=(a,b)=>b[0]-a[0], who=y.b?cap(called(S,y.b.id).the):'Resting'; good.sort(by); bad.sort(by); const behind=y.v<x.v-.25, last=sg?'comes':'come';
  if(good.length&&bad.length) return y.v>x.v?`${who} ${bad[0][1]}, but ${good[0][1]}.`:`${who} ${good[0][1]}, but ${bad[0][1]}.`;
  const l=(good.length?good:bad).slice(0,2).map(z=>z[1]); if(!l.length) return `${who} ${last} out about the same.`; return good.length&&behind?`${who} ${l[0]}, but ${last} out behind a few turns on.`:`${who} ${l.join(' and ')}.`; }
function versusPot(S,w,y,x,G){ const at=cap(y.at), won=z=>z.Y.fx.some(f=>f.k==='wish'); if(won(x)&&!won(y)) return `${at} doesn’t grant a wish.`; if(won(y)&&!won(x)) return `${at} grants a wish.`; if(y.patches!==x.patches) return `${at} leaves ${pl(y.patches,'bare patch','bare patches')} instead of ${x.patches}.`;
  if(x.k.startsWith('near')&&!y.k.startsWith('near')) return `${at} brings no wish closer.`; if(y.fit!==x.fit) return `${at} leaves room for ${y.fit===x.reach?`all ${x.reach}`:`${y.fit||'none'} of the ${x.reach}`} beds in reach, not ${y.fit>x.fit?'just ':''}${x.fit||'none'}.`; if(y.shut!==x.shut) return y.shut<x.shut?`${at} is more open, so a bed could still use it well.`:`${at} is more closed in, so beds need it less.`; return `${at} would do ${Math.abs(x.v-y.v)<.25?'just as well':'nearly as well'}.`; }
const treatLine = (S,w,x) => { const n=S.P[w].treats-1; return x.b&&E.needsTreat(x.a.i)?`The cat wants a treat to go that far, and you have ${n||'none'} left after that.`:''; };
const behind = g => g<.5?'It’s about as good as the first idea.':`It comes out about ${pl(Math.max(1,Math.round(g)),'point')} behind the first idea.`;
function alone(S,w,x){                                    // when there is nothing to compare with
  const p=x.Y.P[w], l=[]; if(!x.b&&!S.pots){ l.push(`You get ${p.day-S.P[w].day} honey and are then on day ${p.day}.`); const c=x.Y.fx.filter(f=>f.k==='harvest'&&f.n), g=x.Y.fx.find(f=>f.k==='gift'); if(c.length) l.push(`On the way ${c.length>1?`${c.length} harvests bring`:'the harvest brings'} ${c.reduce((s,f)=>s+f.n,0)} more.`); if(g) l.push(`A visitor on day ${g.d} gives you ${g.g==='pot'?'a flower pot':GIFT[g.g]}.`); } return l; }

// ---------- all of it, a piece at a time ----------
function* think(S,out){
  if(S.over) return; const w=S.cur, G=E.geo(S.roof), p=S.P[w], D=G.days, found=[];
  // what could be done, in the computer's order
  if(S.pots){ const j=AI.job(S,1,99,T), first=AI.options(S,L.k,T); while(!j.step(0)) yield; for(const a of first) found.push({a:{t:'pot',c:a.c}}); for(const z of j.list){ if(found.length>=X.pots) break; if(!found.some(f=>f.a.c===z.a.c)) found.push({a:z.a}); } }
  else { const more=[]; found.push({a:{t:'rest'},k:'rest'}); for(let i=0;i<E.reach(S);i++){ const id=E.stall(S,i); if(BEDS[id].cost>p.honey) continue; const l=AI.places(S,w,id,L.k,T), a=q=>({a:{t:'bed',i,o:q.o,c:q.c},k:'bed'+id,b:BEDS[id]}); yield; for(const q of l) found.push(a(q)); const q=yield* wishPlace(S,w,id,G,l); if(q) more.push(a(q)); } found.push(...more); }
  // how each of them turns out
  for(const [n,x] of found.entries()){ x.n=n; x.Y=E.apply(S,x.a,true); const y=x.Y.P[w], q=S.P[opp(w)]; const r=yield* deep(x.Y,w,L.d-1); x.v=r.v; x.l=r.l; x.again=x.a.t!=='pot'&&!x.Y.over&&(y.day<q.day||y.day===q.day); x.patches=E.patches(x.Y,w).length; x.left=Math.max(0,(D-y.day)/D); x.cells=x.b?E.cellsAt(x.b.id,x.a.o,x.a.c):x.a.t==='pot'?[x.a.c]:[];
    x.next=1; if(x.again&&x.l.length&&!x.Y.pots) x.next=Math.max(.3,Math.min(6,AI.judge(E.apply(x.Y,x.l[0].a,true),w,T)-AI.judge(x.Y,w,T)));
    if(S.pots){ x.at=rowOf(G,x.a.c); x.shut=4-G.nb[x.a.c].filter(y=>G.open[y]&&!p.grid[y]).length; x.k=spotKind(S,w,x,G); x.reach=Math.min(S.ring.length,RULE.reach+RULE.more); x.fit=0; for(let i=0;i<x.reach;i++) if(E.anySpot(x.Y,w,E.stall(S,i))) x.fit++; } yield; }
  found.sort((a,b)=>b.v-a.v||a.n-b.n);
  // one place for each idea, and where each of the best few leads
  const ideas=found.filter((x,i)=>found.findIndex(y=>y.k===x.k)===i), top=ideas.slice(0,X.rivals);
  for(const x of top){ const f=yield* follow(x.Y,w,L.d-1,x.l); x.path=f.path; x.end=f.end; x.bal=balance(f.end,w,G); yield; }
  const slow=top.filter(x=>x.b).map(x=>x.Y.P[w].day-p.day); for(const x of top){ x.slow=slow.length?slow.reduce((a,b)=>a+b,0)/slow.length:0; x.facts=facts(S,w,x,found,G); yield; }
  const near=top.filter((x,i)=>top[0].v-x.v<=(S.pots?X.nearPot:X.near)&&!(i&&x.k==='open')), pick=[], used=[], tight=S.pots?G.cells.filter(c=>!p.grid[c]&&G.nb[c].filter(y=>G.open[y]&&!p.grid[y]).length===1).length:0;
  for(const x of near){ if(pick.length>=X.list) break; x.why=reason(S,x,top.filter(y=>y!==x),used); if(!x.why) continue; used.push(x.why.t); pick.push(x); }
  const vs=S.pots?versusPot:versus, labels=[]; for(const x of pick){ let t; if(x.b){ const n=called(S,x.b.id).n; t=short(`Take the ${n} for ${x.b.cost} honey`,`Take the ${n}, ${x.b.cost} honey`); } else if(S.pots){ t=x.k==='single'?'Put the pot in a single gap':x.k==='nook'&&tight<2?'Put the pot in the narrow corner':`Put the pot in ${x.at}`; if(labels.includes(t)) t=`Put the pot in ${x.at}`; } else { const n=x.Y.P[w].day-p.day; t=`Rest ${pl(n,'day')} for ${n} honey`; } labels.push(t); x.label=t; }
  const list=pick.map((x,i)=>{ const gap=pick[0].v-x.v, others=i?[pick[0]]:pick.slice(1); let m=[treatLine(S,w,x)];
    if(i) m.push(behind(gap)); else if(!others.length){ if(top.length>1){ const g=Math.floor(top[0].v-top[1].v); m.push(vs(S,w,top[1],x,G)); if(g>0) m.push(`Every other idea comes out at least ${pl(g,'point')} behind.`); } else if(S.pots) m.push(found.length>1?versusPot(S,w,found[1],x,G):'It’s your only bare square.'); else m.push(...alone(S,w,x)); } for(const y of others) m.push(vs(S,w,y,x,G));
    m=m.filter(t=>t&&t!==x.why.t); return {a:x.a,label:x.label,why:x.why.t,more:m.slice(0,3),k:x.why.k,n:x.why.n,gap}; });
  out.push(...list); }
// What kind of place a square is for a pot. Two squares of the same kind are the same idea.
function spotKind(S,w,x,G){ const f=x.Y.fx.find(z=>z.k==='wish'); if(f) return 'wish'+f.q; for(const q of S.wishes) if(!q.by.includes(w)&&WISH[q.k].now(x.Y.P[w],G)[0]>WISH[q.k].now(S.P[w],G)[0]) return 'near'+q.k; return ['open','open','corner','nook','single'][x.shut]; }

function start(S0){ const S=Object.assign({},S0,{log:null,fx:[]}), out=[], it=think(S,out), o={list:[],step(ms){ const end=ms==null?Infinity:Date.now()+ms; for(;;){ if(it.next().done){ o.list=out; return true; } if(Date.now()>=end) return false; } }}; return o; }
function advise(S){ const o=start(S); o.step(); return o.list; }
return {start, advise, X, parts, balance, deep, follow};      // the last four for the tests
})();
