// ===== DEEP: "Explain everything". What a bed, a rest, a wish or a day means right now, in a few short lines. Needs engine.js only. =====
// It only explains: nothing here ends up in a move. Every number is worked out from the state, so a changed rule changes the words.
//   bed(S,w,i,place|null,ctx)  rest(S,w,ctx)  wish(S,w,k,ctx)  day(S,d,ctx)  pot(S,w,c|null,ctx)  treat(S,w,ctx)  score(S,w,ctx)  why(S0,a,S1,ctx)  square(S,w,c,ctx)
// Each returns [{i:icon, t:text}], the most important first, at most 6. icon: honey day hive treat pot bare wish cat.
// ctx = {me, name:{A,B}, both}. The player `me` is "you", unless both share the screen. Names arrive escaped.
// Fast enough for every step of a bed that is being moved: one quiet E.apply at the most, no computer player.
const DEEP = (() => {
const {W,N,BEDS,RULE,FLOWERS,WISH,GIFT,opp,geo,pl} = E, MAX = 6, LONG = 90;

// ---------- small words ----------
const list = (a,and='and') => a.length<2?a.join(''):a.slice(0,-1).join(', ')+' '+and+' '+a[a.length-1];
const cap = s => s[0].toUpperCase()+s.slice(1), q_ = k => `“${WISH[k].name}”`;
const len = t => t.replace(/<[^>]+>/g,'').replace(/&[a-z#0-9]+;/g,'x').length;
const L = (i,t) => ({i,t}), cut = l => l.filter(x=>x&&x.t).slice(0,MAX);
// at most 6 lines, in the order they are given. When there are more, the ones with the highest number are left out
const trim = l => { l=l.filter(x=>x&&x[1]&&x[1].t); while(l.length>MAX){ let k=0; l.forEach((x,i)=>{ if(x[0]>=l[k][0]) k=i; }); l.splice(k,1); } return l.map(x=>x[1]); };
// two sentences on one line when they fit, on two when they don't
const fit = (i,a,b,i2) => !b?[L(i,a)]:!a?[L(i2||i,b)]:len(a+' '+b)<=LONG?[L(i,a+' '+b)]:[L(i,a),L(i2||i,b)];
// 2 honey make 1 point. An odd amount is worth one point more or less, depending on what else is in the pot
const pts = h => { const q=RULE.point; return h%q===0?pl(h/q,'point'):h===1?'half a point':`${Math.floor(h/q)} or ${Math.ceil(h/q)} points`; };
// how to speak about a player: "you have" or "Bea has"
function who(ctx,w){ const c=ctx||{}, me=!c.both&&(c.me||w)===w, n=(c.name||{})[w]||(w==='A'?'Teal':'Raspberry');
  return {me,n:me?'you':n,N:me?'You':n,your:me?'your':n+'’s',Your:me?'Your':n+'’s',have:me?'have':'has',are:me?'’re':' is',v:(x,y)=>me?x:y||x+'s'}; }

// ---------- what the rules say about the days ----------
const last = S => E.days(S), both = ctx => ctx&&ctx.both?'both are':'you’re both';
// walking w from its day to `to` with that many hives: harvest days, what they bring, and the visitors nobody has met yet
function way(S,w,to,hives,bare){ const from=S.P[w].day, h=[], g=[]; let pots=0;
  for(let d=from+1;d<=to;d++){ if(d%RULE.week===0) h.push(d); const x=S.gifts.find(x=>x.day===d&&!x.by); if(x){ const none=x.k==='pot'&&bare<=pots; if(x.k==='pot'&&!none) pots++; g.push({d,k:x.k,none}); } }
  return {h,g,pots,honey:h.length*hives+g.filter(x=>x.k==='jar').length*RULE.jar,treats:g.filter(x=>x.k==='treat').length,crop:h.length*hives}; }
// whose turn it is once w stands on day `to` and every pot has its place: a letter, or 'over'
function after(S,w,to){ const D=last(S), o=S.P[opp(w)].day; return to>=D&&o>=D?'over':to<=o?w:opp(w); }
const gift = g => g.k==='jar'?`a jar of ${RULE.jar} honey`:g.k==='pot'&&g.none?'a flower pot you have no room for':GIFT[g.k];
function wayText(y,none){ if(!y.crop&&!y.g.length) return ''; const n=g=>g.none?none:gift(g);
  const h=!y.crop?[]:[y.h.length<2?`harvest on day ${y.h[0]} (${y.crop} honey)`:`harvests on days ${list(y.h)} (${y.crop} honey)`], t='On the way: '+list([...h,...y.g.map(g=>`${n(g)} on day ${g.d}`)])+'.';
  if(len(t)<=LONG) return t; const c=k=>y.g.filter(g=>g.k===k&&!g.none).length;                          // a long way: only the sums
  return 'On the way: '+list([y.crop?`${pl(y.h.length,'harvest')} (${y.crop} honey)`:'',c('pot')?pl(c('pot'),'flower pot'):'',c('jar')?`a jar of ${RULE.jar} honey`:'',c('treat')?'a treat':''].filter(Boolean))+'.'; }
const wayIcon = y => { const g=y.g[0]; return y.crop?'honey':g?g.k==='jar'?'honey':g.k:'day'; };
// who goes next, and why. `to` is where w stands then
function turnText(S,w,to,next,pots,ctx){ const a=who(ctx,w), b=who(ctx,opp(w)), D=last(S), o=S.P[opp(w)].day, p=pots?`${a.N} ${a.v('place')} the ${pots>1?'pots':'pot'} first. `:'';
  if(next==='over') return p+`Then ${both(ctx)} on the last day, and the points are counted.`;
  if(next===w) return p+(to===o?`${b.N}${b.are} there too, and the last to arrive goes again: ${a.n}.`:o>=D?`${b.N} ${b.v('have','has')} finished, so ${a.n} ${a.v('go','goes')} again.`:`${b.N}${b.are} on day ${o}, so ${a.n} ${a.v('go','goes')} again.`);
  return p+(to>=D?`That’s ${a.your} last turn. ${b.N} ${b.v('go','goes')} on from day ${o}.`:`${b.N}${b.are} on day ${o}, so ${b.n}${b.are} next.`); }

// ---------- the market, as somebody will find it ----------
const bedName = b => `${b.size}-square ${FLOWERS[b.f]}`;
// what w could take in state X: [near, with a treat]
function choice(X,w){ const p=X.P[w], near=[], far=[]; for(let i=0;i<E.reach(X,w);i++){ const id=E.stall(X,i); if(BEDS[id].cost<=p.honey&&E.anySpot(X,w,id)) (E.needsTreat(i)?far:near).push(BEDS[id]); } return [near,far]; }
function choiceText(X,w,ctx){ const a=who(ctx,w), [near,far]=choice(X,w), c={}; near.forEach(b=>{ const n=bedName(b); c[n]=(c[n]||0)+1; }); const n=Object.keys(c).map(k=>k+(c[k]>1?` (${c[k]>2?c[k]+' times':'twice'})`:''));
  if(!near.length) return far.length?`${a.N} can then take ${pl(far.length,'bed')}, but only for a treat.`:`${a.N} can’t take any bed then, only rest.`;
  const t=`${a.N} can then take: ${list(n,'or')}`, more=far.length?`, or ${far.length} more for a treat`:''; return len(t+more)<LONG?t+more+'.':t+'.'; }

// ---------- a bed ----------
// what a bed leaves behind on the bare roof
const fitsIn = (id,l) => { const b=BEDS[id]; return b.size<=l.length&&b.uniq.some(o=>l.some(c0=>{ const r0=Math.floor(c0/W), k0=c0%W, [a,q]=b.way[o].c[0]; return b.way[o].c.every(([r,k])=>{ const R=r0+r-a, K=k0+k-q; return K>=0&&K<W&&l.includes(R*W+K); }); })); };
function gaps(S,X,w){ const was=E.patches(S,w), is=E.patches(X,w), fresh=is.filter(l=>!was.some(m=>m.length===l.length&&m.includes(l[0]))), one=fresh.filter(l=>l.length===1).length, small=fresh.filter(l=>l.length>1&&l.length<6).sort((a,b)=>a.length-b.length)[0];
  if(!is.length) return 'The whole roof is planted then.';
  if(one) return one===1?'It leaves 1 square alone, and only a flower pot fits there.':`It leaves ${one} squares alone, and only flower pots fit there.`;
  if(small){ const n=X.ring.filter(id=>fitsIn(id,small)).length; return `It leaves a gap of ${small.length} squares. ${n?`${n===1?'1 bed':n+' beds'} still in the market ${n===1?'fits':'fit'} it.`:'No bed in the market fits it.'}`; }
  if(is.length>was.length) return `It cuts the bare roof into ${is.length} patches, and each costs ${RULE.patch} points.`;
  if(is.length<was.length){ const n=was.length-is.length; return `It closes ${n>1?n+' patches':'a patch'}, which saves ${n*RULE.patch} more points.`; }
  return ''; }
const MEASURE = {lawn:(a,b)=>`${a} of ${b} squares`,rows:(a,b)=>`${a} of ${b} rows`,corners:(a,b)=>`${a} of ${b} corners`,chimney:(a,b)=>`${a} of ${b} squares`,meadow:(a,b)=>`${a} of ${b} squares`,hum:(a,b)=>`${a} of ${b} hives`,mixed:(a,b)=>`${a} of ${b} beds`};
const togo = (S,w) => S.wishes.filter(q=>!q.by.includes(w));
function wishText(S,X,w){ const G=geo(S.roof); let best='', v=0; for(const q of togo(S,w)){ const [a]=WISH[q.k].now(S.P[w],G), [c,m]=WISH[q.k].now(X.P[w],G); if(c>a&&c<m&&c/m>v){ v=c/m; best=`It helps ${q_(q.k)}: ${MEASURE[q.k](c,m)}, up from ${a}.`; } } return best; }
const granted = (X,w) => X.fx.filter(f=>f.k==='wish'&&f.w===w).map(f=>L('wish',`It grants ${q_(f.q)}: ${pl(f.n,'point')}.`));
function hiveText(b,n){ return !b.hives?'':n===1?`Its ${pl(b.hives,'hive')} ${b.hives===1?'brings':'bring'} ${b.hives} honey at the last harvest: ${pts(b.hives)}.`:`Its ${pl(b.hives,'hive')} ${b.hives===1?'brings':'bring'} ${b.hives} honey at each of ${n} harvests to come: ${b.hives*n} honey, ${pts(b.hives*n)}.`; }
// why it doesn't fit there
function blocked(S,w,id,at){ const G=geo(S.roof), g=S.P[w].grid, l=E.cellsAt(id,at.o,at.c); if(!l||l.some(c=>!G.open[c]&&!G.solid.includes(c))) return 'It doesn’t fit there: part of it is over the edge.'; if(l.some(c=>G.solid.includes(c))) return `It doesn’t fit there: the ${THING[S.roof]||'chimney'} is in the way.`; const n=l.filter(c=>g[c]).length; return `It doesn’t fit there: ${pl(n,'square')} ${n===1?'is':'are'} planted already.`; }
// Only about two lines show on a phone without scrolling, so what decides the choice comes first: going again or something on the way, then the hives, then holes and wishes. The cost is last: the page shows it anyway.
function bed(S,w,i,place,ctx){
  const id=i>=0&&i<S.ring.length?E.stall(S,i):null; if(id==null) return [L('cat','There’s no bed there.')]; if(S.over) return [L('day','The summer is over, so nobody plants any more.')];
  const b=BEDS[id], p=S.P[w], a=who(ctx,w), o=who(ctx,opp(w)), D=last(S), now=S.cur===w&&!S.pots, far=E.needsTreat(i), cover=`It covers ${b.size} squares`; let no=null;
  if(p.day>=D) return [L('day',`${a.N}${a.are} on the last day, so ${a.n} ${a.v('plant')} no more beds.`)];
  const to=Math.min(D,p.day+b.days), free=b.days-(to-p.day), go=free?`It takes ${pl(b.days,'day')}, but only ${to-p.day===1?'1 is':to-p.day+' are'} left. The other ${free===1?'1 costs':free+' cost'} nothing.`:`It takes ${pl(b.days,'day')}, to day ${to}.`, hive=b.hives?L('hive',hiveText(b,E.harvests(S,p.day,D))):null;
  // what's missing, if it can't be done
  if(i>=RULE.reach+RULE.more) no=L('cat','It’s too far away: the cat doesn’t go there, not even for a treat.');
  else if(far&&!p.treats) no=L('treat',`${a.N} ${a.v('need')} a treat for the cat to go that far, and ${a.n} ${a.have} none.`);
  else if(b.cost>p.honey) no=L('honey',`${a.N}${a.are} ${b.cost-p.honey} honey short: it costs ${b.cost}, and ${a.n} ${a.have} ${p.honey}.`);
  else if(place&&!E.fits(S,w,id,place.o,place.c)) no=L('bare',blocked(S,w,id,place)); else if(!place&&!E.anySpot(S,w,id)) no=L('bare',`There’s no room for it on ${a.your} roof, however it lies.`);
  if(no||!now){ let more=null; if(no&&no.i==='honey'&&now){ const t=E.restTo(S,w), n=p.honey+t-p.day+way(S,w,t,p.hives,E.bare(S,w)).honey; more=L('honey',`Resting now would bring ${a.n} to ${n} honey${n<b.cost?', still too few':''}.`); }
    return cut([no,S.cur!==w?L('cat',`It’s ${o.your} turn now, so this bed may be gone later.`):S.pots?L('pot',`${a.N} ${a.v('place')} the flower pot first.`):null,more,hive,L('day',go),L('bare',cover+'.')]); }
  const bare0=E.bare(S,w), n=bare0-b.size, left=p.honey-b.cost, y=way(S,w,to,p.hives+b.hives,n), X=place?E.apply(S,{t:'bed',i,o:place.o,c:place.c},true):null, next=!X||X.pots?after(S,w,to):X.over?'over':X.cur, again=next!==opp(w)||free>0||to>=D, hole=X?gaps(S,X,w):'';
  const turn=turnText(S,w,to,next,X?X.pots:y.pots,ctx), days=(len(go+' '+turn)<=LONG?[L('day',go+' '+turn)]:[L('day',turn),L('day',go)]).map((x,k)=>[k?3:1,x]);
  let Y=X; if(!Y){ const at=(S.cat+i)%S.ring.length, ring=S.ring.filter(x=>x!==id); Y=Object.assign({},S,{ring,cat:ring.length?at%ring.length:0}); }
  return trim([...(again?days:[]),[2,L(wayIcon(y),wayText(y,`a flower pot ${a.n} ${a.v('have','has')} no room for`))],[2,hive],...(X?granted(X,w).map(x=>[1,x]):[]),[2,L('bare',hole&&(len(cover+'. '+hole)<=LONG?cover+'. '+hole:hole))],X?[5,L('wish',wishText(S,X,w))]:null,...(again?[]:days),
    next===opp(w)?[4,L('cat',choiceText(Y,next,ctx))]:null,hole?null:[6,L('bare',X?`${cover}. ${n} ${n===1?'stays':'stay'} bare, in ${pl(E.patches(X,w).length,'patch','patches')}.`:`${cover}: ${pl(b.size*RULE.bare,'point')} less to lose at the end.`)],
    [7,far?L('treat',`It costs ${b.cost} honey and 1 treat: ${a.n} ${a.v('keep')} ${left||'no'} honey and ${p.treats>1?pl(p.treats-1,'treat'):'no treats'}.${b.hives?'':' It has no hives.'}`):L('honey',`It costs ${b.cost} honey${b.hives?'':' and has no hives'}. ${a.N} ${a.have} ${p.honey}, so ${left||'nothing'} ${left>1?'are':'is'} left.`)]]); }

// ---------- resting ----------
function rest(S,w,ctx){
  const p=S.P[w], a=who(ctx,w), o=who(ctx,opp(w)), D=last(S); if(S.over) return [L('day','The summer is over. Now everybody rests.')]; if(p.day>=D) return [L('day',`${a.N}${a.are} on the last day, so there’s nothing left to rest for.`)];
  if(S.cur!==w) return [L('day',`It’s ${o.your} turn now. ${a.N} can rest when it’s ${a.your} turn.`),L('honey',`Resting goes to the day after ${o.n}, and brings 1 honey a day.`)];
  if(S.pots) return [L('pot',`${a.N} ${a.v('place')} the flower pot first.`),L('honey',`Resting goes to the day after ${o.n}, and brings 1 honey a day.`)];
  const to=E.restTo(S,w), n=to-p.day, y=way(S,w,to,p.hives,E.bare(S,w)), all=p.honey+n+y.honey, next=after(S,w,to), Y=Object.assign({},S,{P:Object.assign({},S.P,{[w]:Object.assign({},p,{honey:all,treats:p.treats+y.treats})})});
  return cut([...fit('honey',`Resting brings ${n} honey, 1 for each day.`,`That makes ${all} in all${y.honey?', with what’s on the way':''}.`),
    ...fit('day',to>=D?`${a.N} ${a.v('go','goes')} to day ${to}, the last one.`:`${a.N} ${a.v('go','goes')} to day ${to}, the day after ${o.n}.`,turnText(S,w,to,next,y.pots,ctx)),
    L(wayIcon(y),wayText(y,`a flower pot ${a.n} ${a.v('have','has')} no room for`)),
    ...(next==='over'?[]:next===w?[L('cat','The cat stays where it is.')]:(t=>len(t)<LONG-28?[L('cat','The cat stays where it is. '+t)]:[L('cat',t)])(choiceText(Y,next,ctx))),
    L('bare',`Nothing gets planted: ${pl(E.bare(S,w),'square')} ${E.bare(S,w)===1?'stays':'stay'} bare.`)]); }

// ---------- wishes ----------
// what to do for it, in plain words, and then what exactly counts
const RULES = {
  lawn:   (G,m)=>{ const n=Math.sqrt(m); return [`Plant a square of ${n} by ${n} anywhere on the roof, with nothing bare inside it.`,'Flower pots count too.']; },
  rows:   (G,m)=>[`Plant ${m} whole rows, from one edge of the roof to the other.`,'A row runs from left to right. Gaps in it don’t matter, and flower pots count too.'],
  corners:(G,m)=>[`Plant all ${m} corners of the roof.`,'A corner is a square with no roof on two sides that meet. Flower pots count too.'],
  chimney:(G,m)=>[`Plant all ${m} squares around the ${THING[G.id]||'chimney'}, also the ones at its corners.`,'Flower pots count too.'],
  meadow: (G,m)=>[`Join ${m} squares of the same flower, side by side.`,'Touching only at a corner isn’t enough, and flower pots don’t count.'],
  hum:    (G,m)=>[`Get ${m} hives onto one roof. They’re the small houses on some beds.`,'Each hive also brings 1 honey at every harvest.'],
  mixed:  (G,m)=>[`Plant ${m} beds that each touch all 3 other flowers.`,'They have to touch side by side, not only at a corner. Flower pots don’t count.'],
};
const HAVE = {lawn:(a,b,x)=>`${x.Your} best place for it has ${a} of ${b} squares planted.`,rows:(a,b,x)=>`${x.N} ${x.have} ${a} of the ${b} rows.`,corners:(a,b,x)=>`${x.N} ${x.have} ${a} of the ${b} corners.`,chimney:(a,b,x)=>`${x.N} ${x.have} planted ${a} of the ${b} squares.`,
  meadow:(a,b,x)=>`${x.Your} biggest meadow has ${a} of the ${b} squares.`,hum:(a,b,x)=>`${x.N} ${x.have} ${a} of the ${b} hives.`,mixed:(a,b,x)=>`${x.N} ${x.have} ${a} of the ${b} beds.`};
// what is closest to being finished
function nearest(S,w,k){ const G=geo(S.roof), g=S.P[w].grid; if(k!=='rows') return ''; const l=G.rows.map(r=>r.filter(c=>!g[c]).length).filter(n=>n).sort((a,b)=>a-b); return l.length?`The fullest open row needs ${l[0]} more ${l[0]===1?'square':'squares'}.`:''; }
function wish(S,w,k,ctx){
  const q=S.wishes.find(x=>x.k===k), G=geo(S.roof), a=who(ctx,w), b=who(ctx,opp(w)), o=opp(w), [n,m]=WISH[k].now(S.P[w],G), [n2]=WISH[k].now(S.P[o],G), [todo,exact]=RULES[k](G,m).map(t=>L('wish',t)), [P1,P2]=RULE.wish;
  if(!q) return [todo,exact,L('wish','This wish isn’t in this game.')]; const A=q.by.indexOf(w), B=q.by.indexOf(o), did=(x,i)=>L('wish',`${x.N} granted it ${i?'second':'first'}: ${pl(RULE.wish[i],'point')}.`), left=x=>L('wish',`${x.N} can still get ${pl(P2,'point')} for it.`);
  return cut([todo,A>=0?did(a,A):L('wish',HAVE[k](n,m,a)),B>=0?did(b,B):L('wish',HAVE[k](n2,m,b)),S.over?null:A>=0&&B>=0?null:A>=0?left(b):B>=0?left(a):L('wish',`The first to grant it gets ${pl(P1,'point')}. The other can still get ${P2}.`),A<0&&!S.over?L('wish',nearest(S,w,k)):null,exact]); }

// ---------- a day on the calendar ----------
const WHAT = {pot:'It fills 1 square, and it has to be placed at once.',jar:`${RULE.jar} honey are ${pts(RULE.jar)}.`,treat:'With a treat the cat goes further.'};
function day(S,d,ctx){
  d=Math.max(0,Math.min(last(S),Math.round(+d)||0)); const D=last(S), out=[], g=S.gifts.find(x=>x.day===d), P=ctx&&ctx.me==='B'?['B','A']:['A','B'], A=P.map(w=>who(ctx,w)), two=ctx&&ctx.both, crop=d>0&&d%RULE.week===0, icon=g&&(g.k==='jar'?'honey':g.k), met=g&&g.by&&L(icon,`${who(ctx,g.by).N} met the visitor here and got ${GIFT[g.k]}.`);
  // over and done with: one line
  if(S.over||S.P.A.day>d&&S.P.B.day>d) return [met||(crop?L('hive',`Harvest. Both${two?'':' of you'} have had it.`):L('day',d?`Day ${d}. Nothing special happened here.`:`The first day of summer, where ${two?'both':'you both'} started.`))];
  if(d===D) out.push(L('day',`Day ${D}, the last one. When ${both(ctx)} here, the points are counted.`)); if(d===0) out.push(L('day',`The first day of summer. This is where ${two?'both':'you both'} start.`));
  if(crop) out.push(...(S.P.A.day>=d&&S.P.B.day>=d?[L('hive',`Harvest. Both${two?'':' of you'} have had it.`)]:P.map((w,i)=>{ const p=S.P[w], x=A[i]; return L('hive',p.day>=d?`Harvest: ${x.n} ${x.have} had it.`:`Harvest: ${x.n} ${x.v('get')} ${p.hives} honey here, with ${pl(p.hives,'hive')} so far.`); })));
  if(g) out.push(...(met?[met]:[L(icon,`A visitor waits here with ${GIFT[g.k]}. The first to come this far gets it.`),L(icon,WHAT[g.k])]));
  if(!out.length) out.push(L('day',`Day ${d}. Nothing special happens here.`));
  out.push(...P.map((w,i)=>{ const x=A[i], n=d-S.P[w].day; return n>0?L('day',`${x.N}${x.are} ${pl(n,'day')} away from it.`):n===0?L('day',`${x.N}${x.are} here now.`):null; }));
  return cut(out); }

// ---------- a flower pot ----------
function pot(S,w,c,ctx){
  const a=who(ctx,w), G=geo(S.roof), g=S.P[w].grid, now=S.pots>0&&S.cur===w, wait=S.gifts.filter(x=>x.k==='pot'&&!x.by).map(x=>x.day), one=E.patches(S,w).filter(l=>l.length===1).length, out=[];
  if(!now) return cut([L('pot','A flower pot fills 1 square and costs nothing.'),L('pot',S.over?'':wait.length?`Visitors bring ${wait.length===1?'1 more':wait.length+' more'}, on ${wait.length===1?'day':'days'} ${list(wait)}.`:'No visitor brings another one.'),L('bare',one&&!S.over?`${a.N} ${a.have} ${pl(one,'square')} that only a pot can fill.`:''),L('wish','It counts as planted, but it isn’t one of the four flowers.')]);
  const n0=E.bare(S,w); if(c==null) return cut([L('pot','Put it on any bare square. It costs no honey and no days.'),L('bare',one?`${a.N} ${a.have} ${pl(one,'square')} on ${one===1?'its':'their'} own, where only a pot fits.`:'No square is on its own yet. A spot where beds hardly fit is good.'),L('bare',n0===1?'It fills the last bare square.':`${n0} squares are bare, and each costs ${pl(RULE.bare,'point')} at the end.`),S.pots>1?L('pot',`${S.pots} pots have to be placed, one after the other.`):null,S.wishes.length?L('wish','For wishes it counts as planted, but not as a flower.'):null]);
  if(!G.open[c]) return [L('pot','A pot needs a square of roof.')]; if(g[c]) return [L('pot',g[c]<100?'Something grows there already.':'There’s a pot there already.')];
  const X=E.apply(S,{t:'pot',c},true), was=E.patches(S,w), is=E.patches(X,w), left=E.bare(X,w), lone=l=>l.filter(x=>x.length===1).length;
  out.push(...granted(X,w)); out.push(L('bare',!left?'It fills the last bare square: the whole roof is planted.':is.length<was.length?`It fills a square on its own: ${pl(RULE.bare+RULE.patch,'point')} saved.`:lone(is)>lone(was)?`Careful: it leaves ${pl(lone(is)-lone(was),'square')} alone, where only ${lone(is)-lone(was)===1?'another pot fits':'other pots fit'}.`:is.length>was.length?`It cuts the bare roof into ${is.length} patches, and each costs ${RULE.patch} points.`:`It fills 1 square: ${pl(RULE.bare,'point')} saved.`));
  if(left) out.push(L('bare',`${pl(left,'square')} ${left===1?'stays':'stay'} bare, in ${pl(is.length,'patch','patches')}.`)); const day_=S.P[w].day; out.push(X.pots?L('pot',`After it, ${X.pots===1?'1 more pot has':X.pots+' more pots have'} to be placed.`):L('day',turnText(S,w,day_,X.over?'over':X.cur,0,ctx))); out.push(L('wish',wishText(S,X,w)));
  return cut(out); }

// ---------- treats for the cat ----------
function treat(S,w,ctx){
  const p=S.P[w], a=who(ctx,w), out=[], g=S.gifts.find(x=>x.k==='treat'&&!x.by); if(S.over) return [L('treat',p.treats?`${a.N} kept ${pl(p.treats,'treat')}: ${pl(p.treats*RULE.treat,'point')}.`:`${a.N} kept no treats.`)];
  out.push(L('treat',p.treats?`${a.N} ${a.have} ${pl(p.treats,'treat')}. Each one kept to the end is ${pl(RULE.treat,'point')}.`:`${a.N} ${a.have} no treats, so ${a.n} ${a.v('choose')} from the next ${RULE.reach} beds.`));
  out.push(L('cat',`For a treat the cat goes past ${RULE.reach} beds, and ${a.n} may take one of the ${RULE.more} after them.`));
  if(S.cur===w&&!S.pots&&p.treats){ const far=choice(S,w)[1].map(bedName); out.push(L('honey',far.length?`With ${p.honey} honey, a treat would get ${a.n} ${list(far.map(x=>'the '+x),'or')}.`:`Right now a treat wouldn’t get ${a.n} anything: no honey or no room for those.`)); if(len(out[2].t)>LONG) out[2]=L('honey',`With ${p.honey} honey, a treat would get ${a.n} one of ${far.length} more beds.`); }
  if(g) out.push(L('treat',`A visitor brings one more, on day ${g.day}.`)); return cut(out); }

// ---------- the points, if it ended now ----------
const sgn = n => n<0?'−'+-n:''+n;
function score(S,w,ctx){
  const q=S.over?S.over[w]:E.score(S,w), r=S.over?S.over[opp(w)]:E.score(S,opp(w)), a=who(ctx,w), b=who(ctx,opp(w)), odd=q.left-q.honey*RULE.point, t=S.over&&S.over.tie, win=S.over&&who(ctx,S.over.win), P=n=>`${sgn(n)} ${Math.abs(n)===1?'point':'points'}`;
  const end=!S.over?`If it ended now: ${a.n} ${sgn(q.sum)}, ${b.n} ${sgn(r.sum)}.`:t?`Both have ${P(q.sum)}. ${win.N} ${win.v('win')}: ${t==='bare'?'fewer bare squares':'first on the last day'}.`:`${a.N} ${a.have} ${P(q.sum)}, ${b.n} ${b.have} ${sgn(r.sum)}. ${win.N} ${win.v('win')}.`;
  return cut([L('day',end),L('honey',`${q.left} honey: ${pl(q.honey,'point')}${odd?`, and ${odd} left over`:''}.`),L('bare',q.bare?`${pl(q.bare,'bare square')}: ${P(-q.bare*RULE.bare)}.`:'No bare square: nothing to take off.'),q.patches?L('bare',`${pl(q.patches,'patch','patches')} of weeds: ${P(-q.patches*RULE.patch)}.`):null,
    L('wish',q.wish?`${pl(S.P[w].got.length,'wish','wishes')} granted: ${pl(q.wish,'point')}.`:S.wishes.length?`No wish granted${S.over?'':' yet'}.`:''),L('treat',S.P[w].treats?`${pl(S.P[w].treats,'treat')} kept: ${pl(q.treat,'point')}.`:'')]); }

// ---------- what a move just did ----------
function why(S0,m,S1,ctx){
  const w=S0.cur, a=who(ctx,w), p0=S0.P[w], p=S1.P[w], out=[], fx=S1.fx||[], walk=fx.find(f=>f.k==='walk'), to=p.day, crop=fx.filter(f=>f.k==='harvest'&&f.n), gifts=fx.filter(f=>f.k==='gift');
  if(m.t==='bed'){ const b=BEDS[E.stall(S0,m.i)]; out.push(L('bare',`${a.N} planted ${b.size} squares of ${FLOWERS[b.f]} for ${b.cost} honey${E.needsTreat(m.i)?' and 1 treat':''}.`)); }
  else if(m.t==='rest') out.push(L('honey',`${a.N} rested for ${pl(to-p0.day,'day')} and got ${to-p0.day} honey.`));
  else { const n=E.bare(S1,w); out.push(L('pot',`${a.N} put a flower pot on the roof. ${n?`${pl(n,'square')} ${n===1?'is':'are'} still bare.`:'Nothing is bare any more.'}`)); }
  if(S1.pots) out.push(L('pot',`${a.N} ${a.v('place')} ${S1.pots===1?'a flower pot':S1.pots+' flower pots'} now. After that the days decide who’s next.`)); else out.push(L('day',(walk&&walk.to>walk.from?`${a.N} went from day ${walk.from} to day ${to}. `:'')+turnNow(S1,w,ctx)));
  if(len(out[1].t)>LONG) out.splice(1,1,L('day',`${a.N} went from day ${walk.from} to day ${to}.`),L('day',turnNow(S1,w,ctx)));
  for(const f of fx) if(f.k==='wish') out.push(L('wish',`That granted ${q_(f.q)}: ${pl(f.n,'point')}.`));
  if(crop.length) out.push(L('hive',crop.length===1?`Harvest on day ${crop[0].d}: ${pl(crop[0].n,'hive')} brought ${crop[0].n} honey.`:`${crop.length} harvests on the way brought ${crop.reduce((s,f)=>s+f.n,0)} honey.`));
  if(gifts.length){ const lost=gifts.filter(f=>f.g==='pot').length-S1.pots, t=f=>`${gift({k:f.g})} on day ${f.d}`; out.push(L('pot',`${gifts.length===1?'A visitor':gifts.length+' visitors'} brought ${list(gifts.map(t))}.${lost>0?` There was no room for ${lost===1?'a pot':lost+' pots'}.`:''}`)); if(len(out[out.length-1].t)>LONG) out[out.length-1]=L('pot',`${gifts.length} visitors on the way brought gifts.`); }
  return cut(out); }
function turnNow(S,w,ctx){ const a=who(ctx,w), b=who(ctx,opp(w)), D=last(S), x=S.P[w].day, o=S.P[opp(w)].day; if(S.over) return `${cap(both(ctx))} on the last day, so the summer is over.`;
  return S.cur===w?(x===o?`${b.N}${b.are} there too, and the last to arrive goes again: ${a.n}.`:o>=D?`${b.N} ${b.have} finished, so ${a.n} ${a.v('go','goes')} again.`:`${b.N}${b.are} on day ${o}, so ${a.n} ${a.v('go','goes')} again.`)
    :x>=D?`${a.N} ${a.have} finished, so ${b.n} ${b.v('go','goes')} on alone.`:x===o?`${b.N} came to day ${o} last, so ${b.n}${b.are} next.`:`${b.N}${b.are} on day ${o}, so ${b.n}${b.are} next.`; }

// ---------- one square of a roof ----------
const THING = {a:'chimney',b:'water tank',c:'dome',d:'courtyard',f:'chimney',h:'skylight'};
function square(S,w,c,ctx){
  const G=geo(S.roof), p=S.P[w], a=who(ctx,w), D=last(S), g=p.grid[c], out=[]; if(!(c>=0&&c<N)||!G.open[c]&&!G.solid.includes(c)) return [L('bare','That’s not a part of the roof.')];
  if(!G.open[c]) return cut([L('bare',`The ${THING[S.roof]||'chimney'}: nothing can be planted here, and it costs no points.`),S.wishes.some(q=>q.k==='chimney')?L('wish',`${q_('chimney')} wants all ${G.around.length} squares around it planted.`):null]);
  if(g===100) out.push(L('pot','A flower pot. It counts as planted, but it isn’t one of the four flowers.'));
  else if(g){ const b=BEDS[p.beds[g-1].id], n=E.harvests(S,p.day,D); out.push(L('bare',`${cap(FLOWERS[b.f])}, a bed of ${b.size} squares.${b.hives?'':' It has no hives.'}`));
    if(b.hives) out.push(L('hive',S.over||!n?`It has ${pl(b.hives,'hive')}.`:hiveText(b,n))); if(togo(S,w).some(q=>q.k==='meadow')&&!S.over) out.push(L('wish',`${a.Your} biggest meadow has ${E.biggest(p,G)} squares, and ${q_('meadow')} wants ${WISH.meadow.now(p,G)[1]}.`)); }
  else { const l=E.patches(S,w).find(x=>x.includes(c)), n=l.length, k=S.ring.filter(id=>fitsIn(id,l)).length;
    out.push(L('bare',n===1?'Bare roof, 1 square on its own. Only a flower pot fits here.':`Bare roof, in a patch of ${n} squares.`)); out.push(L('bare',`${S.over?'It cost':'Left like this it costs'} ${pl(n*RULE.bare+RULE.patch,'point')}: ${n*RULE.bare} for ${n===1?'the square':'the squares'} and ${RULE.patch} for the patch.`));
    if(n>1&&!S.over) out.push(L('cat',k?`${k===S.ring.length?`All ${k} beds`:pl(k,'bed')} still in the market ${k===1?'fits':'fit'} in here.`:'No bed still in the market fits in here.')); }
  if(!S.over) for(const q of togo(S,w)){ if(q.k==='corners'&&G.corners.includes(c)) out.push(L('wish',`A corner of the roof: it counts for ${q_('corners')}.`)); if(q.k==='chimney'&&G.around.includes(c)) out.push(L('wish',`Next to the ${THING[S.roof]||'chimney'}: it counts for ${q_('chimney')}.`)); if(q.k==='rows'){ const r=G.rows.find(l=>l.includes(c)), n=r.filter(x=>!p.grid[x]).length; out.push(L('wish',n?`This row needs ${n} more for ${q_('rows')}.`:`This row is full, and counts for ${q_('rows')}.`)); } }
  return cut(out); }
return {bed,rest,wish,day,pot,treat,score,why,square,THING};
})();
