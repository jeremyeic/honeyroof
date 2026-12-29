// ===== UI 2: drawing. Everything here reads V, the state on the screen. =====
const last={}; function put(id,h){ if(last[id]===h) return false; last[id]=h; const el=$('#'+id); if(el) el.innerHTML=h; return true; }
const L=(d,w=2)=>`<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const SYM={menu:L('M4 7h16M4 12h16M4 17h16'),x:L('M6 6l12 12M18 6L6 18',2.3),undo:L('M8 5L4 9l4 4M4.500 9H14a5.500 5.500 0 0 1 0 11H9'),turn:L('M19 12a7 7 0 1 1-2.500-5.400M19.500 3.500v4.300h-4.300'),flip:L('M12 3v18M8.500 7L3 17h5.500zM15.500 7L21 17h-5.500z',1.900),
 gear:'<circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/>'+L('M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1'),globe:'<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.9"/>'+L('M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',1.9),join:L('M14 4h5v16h-5M3 12h11M10 8l4 4-4 4'),near:L('M5 9a10 10 0 0 1 14 0M8 12.500a5.700 5.700 0 0 1 8 0')+'<circle cx="12" cy="17" r="2" fill="currentColor"/>',
 pass:L('M4 8h13l-3-3M20 16H7l3 3'),chip:L('M5 7h14v11H5zM12 7V3M9 12h.1M15 12h.1',2.2),sound:'<path d="M4 9.500h3.500L12 6v12l-4.500-3.500H4z" fill="currentColor"/>'+L('M15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11'),eye:L('M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z')+'<circle cx="12" cy="12" r="3" fill="currentColor"/>',book:L('M4 5c3-1 6-1 8 1v14c-2-2-5-2-8-1zM20 5c-3-1-6-1-8 1v14c2-2 5-2 8-1z',1.8),again:L('M18.500 8.500A7.500 7.500 0 1 0 19.500 13M14.500 8.500h5v-5'),trash:L('M5 7h14M9 7V4.500h6V7M7 7l1 13h8l1-13'),bulb:L('M9 17.500h6M10 21h4M8 13.500a6 6 0 1 1 8 0c-.8.8-1 1.600-1 2.500H9c0-.9-.2-1.700-1-2.500z',1.9),
 share:L('M12 15V4M8 7.500L12 3.500l4 4M6 12v8h12v-8'),tick:L('M5 12.500l4.500 4.500L19 7.500',2.6),grid:L('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',1.8),
 // the things of the game, in their own colours
 honey:'<path d="M12 2.500c4 5.400 6.500 8.400 6.500 12a6.500 6.500 0 0 1-13 0c0-3.600 2.500-6.600 6.500-12z" fill="#f0a818" stroke="#a96a05" stroke-width="1.300"/><path d="M8.500 14.500a3.600 3.600 0 0 0 2.500 3.300" fill="none" stroke="#fff3c9" stroke-width="1.700" stroke-linecap="round"/>',
 day:'<circle cx="12" cy="12" r="4.700" fill="#ff8f4d" stroke="#b9501a" stroke-width="1.300"/><path d="M12 2.500v2.700M12 18.800v2.700M2.500 12h2.700M18.800 12h2.700M5.300 5.300l1.900 1.900M16.800 16.800l1.900 1.900M18.700 5.300l-1.900 1.900M7.200 16.800l-1.900 1.900" stroke="#d9672a" stroke-width="1.900" stroke-linecap="round"/>',
 hive:'<path d="M5 20c-1.500-3 .2-5 .8-7C6.700 7.500 9 4 12 4s5.300 3.500 6.200 9c.6 2 2.300 4 .8 7z" fill="#e8b04a" stroke="#8a5a12" stroke-width="1.300"/><path d="M8 8.500h8M6.200 12.500h11.600M5.200 16.300h13.600" stroke="#a8741d" stroke-width="1.300"/><path d="M10 20v-2.600a2 2 0 0 1 4 0V20z" fill="#5b3a0c"/>',
 treat:'<path d="M3 12c3-5.500 10-6 14-1.500L21 7v10l-4-3.500C13 18 6 17.500 3 12z" fill="#7fb6d6" stroke="#2f6485" stroke-width="1.300" stroke-linejoin="round"/><circle cx="7.600" cy="11" r="1.200" fill="#173a50"/>',
 pot:'<path d="M12 11c-5 0-5.500-4-5.500-6 3.500 0 5.500 1.500 5.500 4 0-3 2-5 6-5 0 4-2 7-6 7z" fill="#4f9d50" stroke="#2c6330" stroke-width="1.200"/><path d="M5.500 12h13l-.6 3H17l-1.200 6H8.200L7 15h-.9z" fill="#cf6b3f" stroke="#85401f" stroke-width="1.200" stroke-linejoin="round"/>',
 bare:'<rect x="4" y="4" width="16" height="16" rx="2.500" fill="#f3d2ab" stroke="#a5683a" stroke-width="1.600" stroke-dasharray="3.300 2.300"/>',
 weeds:'<path d="M12 21c0-6-1-9-6-12 0 6 2 9 6 12zM12 21c0-7 2-10 6.500-13 .5 6-2 10-6.500 13zM12 20c-.8-7-.5-11 1-16.500" fill="#7f9a52" stroke="#4d6330" stroke-width="1.200" stroke-linejoin="round"/>',
 wish:'<path d="M12 2.800l2.700 5.900 6.400.7-4.800 4.300 1.400 6.400L12 16.800l-5.700 3.300 1.400-6.400L2.900 9.400l6.400-.7z" fill="#a77be0" stroke="#5e3a94" stroke-width="1.300" stroke-linejoin="round"/>',
 cat:'<path d="M4 4l4 2.600a11 11 0 0 1 8 0L20 4v9c0 4.500-3.500 7.500-8 7.500S4 17.500 4 13z" fill="#4c5a7a" stroke="#28324a" stroke-width="1.300" stroke-linejoin="round"/><path d="M8.700 11.300v1.600M15.300 11.300v1.600" stroke="#ffe48a" stroke-width="2" stroke-linecap="round"/><path d="M11 15.300h2l-1 1.100z" fill="#f5a6a6"/>',
 rest:'<path d="M3 10c1-4.500 5-7 9-7s8 2.500 9 7c-2-1.500-4-1.500-6 0-2-1.500-4-1.500-6 0-2-1.500-4-1.500-6 0z" fill="#f2b04a" stroke="#a5600d" stroke-width="1.300" stroke-linejoin="round"/><path d="M12 10v8.500a2.200 2.200 0 0 0 4.400 0" fill="none" stroke="#7b4a17" stroke-width="1.900" stroke-linecap="round"/>',
 seatA:'<path d="M5 9h10v11H6.500A1.500 1.500 0 0 1 5 18.500zM15 12.500l5.500-4M18.800 6.500l3 3.400" fill="currentColor" stroke="currentColor" stroke-width="1.900" stroke-linejoin="round" stroke-linecap="round"/><path d="M6.500 9c0-6 7-6 7 0" fill="none" stroke="currentColor" stroke-width="1.900"/>',
 seatB:'<ellipse cx="12" cy="15.500" rx="10" ry="3.700" fill="currentColor"/><path d="M6.500 14.500C6.500 8.500 8.500 6 12 6s5.500 2.500 5.500 8.500c-3 1.300-8 1.300-11 0z" fill="currentColor"/>'};
const ic=(k,c='')=>`<svg class="ic i-${k} ${c}" viewBox="0 0 24 24" aria-hidden="true">${SYM[k]||''}</svg>`;
// icon marks in texts: {honey} and so on. {them} is the other gardener
const MARKS=/\{(honey|day|hive|treat|pot|bare|wish|cat|weeds)\}/g, fmt=(s,w)=>String(s==null?'':s).replace(/\{them\}/g,()=>nm(opp(w||mine(V)))).replace(/\{Them\}/g,()=>nm(opp(w||mine(V)))).replace(MARKS,(_,k)=>ic(k,'in'));
const btn=(act,t,s='',c='',x='')=>`<button class="btn ${c}" data-act="${act}" ${x}>${t}${s?`<small>${s}</small>`:''}</button>`;
const hb=(act,i,t,s='',c='',x='')=>`<button class="hb ${c}" data-act="${act}" ${x}>${ic(i)}<span>${t}${s?`<small>${s}</small>`:''}</span></button>`;
const D_=typeof DEEP!=='undefined'?DEEP:{}, ctx=()=>({me:mine(V),name:{A:nm('A'),B:nm('B')},both:shared()||isTable()||watching()});
const deep=(f,...a)=>{ if(!prefs.explain||!D_[f]) return []; try{ return (D_[f](...a,ctx())||[]).filter(Boolean); }catch(e){ console.warn(e); return []; } };
const linesHTML=l=>l.length?`<ul class="ln">${l.map(x=>`<li>${ic(SYM[x.i]?x.i:'bulb')}<span>${fmt(x.t)}</span></li>`).join('')}</ul>`:'';

function render(){
  document.body.className=(ui.home?'in-home':'in-game')+(isTable()?' table':'')+(NEAR.on?' app':'')+(G&&G.lesson?' lesson':'')+(ui.sel?' picking':'')+(wide()?' wide':'');
  if(ui.home){ put('home',homeHTML()); fillThumbs(); renderLayer(); fitHome(); return; }
  put('home',''); put('top',topHTML()); put('tools',toolsHTML()); drawCal(); drawDeck(); drawSay(); renderLayer(); fitScene(); drawMarks(); }

// ---------- the bar at the top: both gardeners and what they have ----------
const modeLabel=()=>G.table?'Table':G.lesson?'Lesson':G.ai?'Computer':G.role==='local'?'One device':watching()?'Watching':NEAR.has(G.gid)?'Nearby':'Online';
function linkDot(){ if(!isNet()) return ''; const near=NEAR.has(G.gid), st=near?NEAR.status:G.net.internet?NET.status:'off', ok=st==='online'||G.net.sound&&SND.started; return `<button class="dot ${ok?'on':'warn'}" data-act="link" aria-label="Connection: ${ok?'connected':'not connected'}"><i></i></button>`; }
// Playing by sound: chirp the last move again, or turn the microphone back on after the page was closed.
const quick=()=>!isNet()||isTable()||!G.net.sound?'':`<button class="ib" data-act="${SND.started?'qresend':'soundon'}" aria-label="${SND.started?'Chirp the last move again':'Turn sound on'}">${ic(SND.started?'again':'sound')}</button>`;
function plate(w){ const p=V.P[w], n=E.bare(V,w), on=!V.over&&V.cur===w, s=V.over?V.over[w].sum:null;
  return `<button class="pl ${w} ${on?'on':''} ${ui.info&&ui.info.k==='score'&&ui.info.w===w?'open':''}" data-act="plate" data-w="${w}" aria-label="${nm(w)}: ${p.honey} honey, ${E.pl(p.hives,'hive')}, ${E.pl(p.treats,'treat')}, ${n} bare squares, day ${p.day}"><span class="nm">${ic('seat'+w)}<b>${isMe(w)?'You':nm(w)}</b>${s!=null?`<em>${s}</em>`:p.got.length?`<em class="st">${p.got.map(()=>ic('wish')).join('')}</em>`:''}</span><span class="nu"><i class="n-honey">${ic('honey')}${p.honey}</i><i class="n-hives">${ic('hive')}${p.hives}</i><i class="n-treats">${ic('treat')}${p.treats}</i><i class="n-bare">${ic('bare')}${n}</i></span></button>`; }
function topHTML(){ return `<button class="ib" data-act="menu" aria-label="Menu">${ic('menu')}</button><div class="pls">${plate('A')}${plate('B')}</div>${quick()}${linkDot()}`; }

// ---------- the calendar: one line of days with both gardeners on it ----------
const VIS={pot:'pot',jar:'honey',treat:'treat'};
let calDay=null;                                          // the days the two pins stand on: they walk after the move, not with it
const calPos=d=>(d/E.days(V)*100).toFixed(2)+'%';
function drawCal(){ if(!V) return; const D=E.days(V); if(!calDay||calDay.g!==G||!playing) calDay={g:G,A:V.P.A.day,B:V.P.B.day}; let h=`<div class="tr"><i class="sun"></i>`;
  for(let d=RULE.week;d<=D;d+=RULE.week) h+=`<i class="hv" style="left:${calPos(d)}">${ic('honey')}</i>`;
  for(const g of V.gifts) h+=`<i class="vi ${g.by?'gone':''}" style="left:${calPos(g.day)}">${ic(VIS[g.k])}</i>`;
  h+=`<i class="to" id="calto"></i><b class="pin A" id="pinA">${ic('seatA')}</b><b class="pin B" id="pinB">${ic('seatB')}</b></div>`; put('cal',`<button data-act="calendar" aria-label="Calendar. ${nm('A')} is on day ${V.P.A.day}, ${nm('B')} on day ${V.P.B.day} of ${D}">${h}</button>`); movePins(); }
function movePins(){ const a=$('#pinA'), b=$('#pinB'), t=$('#calto'); if(!a||!b||!calDay) return; a.style.left=calPos(calDay.A); b.style.left=calPos(calDay.B); const s=playing?null:planned(), w=s&&s.w; t.className='to '+(s?w:''); if(s){ const f=V.P[w].day, e=s.S.P[w].day; t.style.left=calPos(f); t.style.width=((e-f)/E.days(V)*100).toFixed(2)+'%'; } }
function walkCal(f){ if(!calDay) return; calDay[f.w]=f.to; const p=$('#pin'+f.w); if(p) p.style.transitionDuration=(RM?0:Math.min(900,200+70*(f.to-f.from)))+'ms'; movePins(); }

// ---------- wishes ----------
function toolsHTML(){ const G0=E.geo(V.roof); return V.wishes.map(q=>{ const W=E.WISH[q.k], c=w=>{ if(q.by.includes(w)) return `<b class="${w} ok">${ic('tick')}${V.P[w].got.find(g=>g.k===q.k).n}</b>`; return `<b class="${w}">${Math.min(...W.now(V.P[w],G0))}</b>`; }, need=W.now(V.P.A,G0)[1];
  return `<button class="wi ${q.by.length?'got':''} ${ui.info&&ui.info.q===q.k?'open':''}" data-act="wish" data-q="${q.k}">${ic('wish')}<span>${esc(W.name)}</span><u>${c('A')}${c('B')}<i>of ${need}</i></u></button>`; }).join(''); }

// ---------- what a line of words above the market says ----------
function sayText(){
  if(ui.cap) return ui.cap; if(V.over) return V.over.win&&isMe(V.over.win)?'Your garden wins':`${who(V.over.win,1)} ${isMe(V.over.win)?'win':'wins'} the summer`;
  const w=V.cur, me=mine(V); if(playing) return '';
  if(ui.peek&&!wide()) return isMe(ui.peek.w)?'Your roof':`${nm(ui.peek.w)}’s roof`;
  if(watching()) return `${nm(w)} is choosing. This device only watches.`;
  if(!shared()&&!isTable()&&w!==me) return G.ai?`${nm(w)} is thinking…`:`${nm(w)} is choosing. You can plan ahead.`;
  if(V.pots) return shared()||isTable()?`${nm(w)}: where does the flower pot go?`:'Where does your flower pot go?';
  const again=V.by===w&&V.n>0&&!V.fx.some(f=>f.k==='undo'); return shared()||isTable()?`${nm(w)}, it’s your turn${again?' again':''}`:`Your turn${again?' again':''}`; }
function drawSay(){ if(!V) return; const l=G.lesson&&lessonHTML(), t=sayText(); put('say',l||(t?`<span class="${!V.over&&!playing?V.cur:''}">${t}${ui.peek&&!wide()?btn('unpeek','Back'):''}</span>`:'')); $('#say').classList.toggle('les',!!l); }

// ---------- the market, the chosen thing explained, and the buttons ----------
const thumb=(id,c='')=>`<canvas class="th ${c}" data-id="${id}"></canvas>`;
function fillThumbs(only){ document.querySelectorAll('canvas.th').forEach(c=>{ const id=+c.dataset.id; if(only!=null&&id!==only) return; const o=+(c.dataset.o||0), css=c.clientWidth||64, dpr=Math.min(3,devicePixelRatio||1), t=WD.thumb(id,o,css); if(!t) return; const n=Math.round(css*dpr); if(c.width!==n){ c.width=n; c.height=n; } const x=c.getContext('2d'); x.clearRect(0,0,n,n); const s=Math.min(n/t.width,n/t.height); x.drawImage(t,(n-t.width*s)/2,(n-t.height*s)/2,t.width*s,t.height*s); }); }
function bedCard(i,{all}={}){ const id=E.stall(V,i), b=BEDS[id], w=mine(V), p=V.P[w], far=E.needsTreat(i), out=i>=E.reach(V,w), dear=b.cost>p.honey, room=E.anySpot(V,w,id), tip=ui.hint&&ui.hint.s===S&&live()&&!G.lesson&&!V.pots&&ui.hint.list[0]&&ui.hint.list[0].a.t==='bed'&&ui.hint.list[0].a.i===i;
  return `<button class="bed f${b.f} ${far?'far':''} ${out?'out':''} ${dear?'dear':''} ${room?'':'full'} ${ui.sel&&ui.sel.id===id?'sel':''} ${tip?'tip':''}" data-act="bed" data-id="${id}" data-n="${i}" aria-label="${E.pl(b.size,'square')} of ${E.FLOWERS[b.f]}, ${b.cost} honey, ${E.pl(b.days,'day')}, ${E.pl(b.hives,'hive')}${far?', needs a treat for the cat':''}">${tip?`<i class="tp">${ic('bulb')}</i>`:''}${far&&!out?`<i class="tr1">${ic('treat')}</i>`:''}${thumb(id)}<span class="co"><i class="c">${ic('honey')}${b.cost}</i><i>${ic('day')}${b.days}</i>${b.hives?`<i>${ic('hive')}${b.hives}</i>`:''}</span>${!room?'<span class="no">No room</span>':''}</button>`; }
function marketHTML(){ if(V.over) return ''; const n=V.ring.length, near=Math.min(n,RULE.reach), more=Math.min(n,RULE.reach+RULE.more); if(!n) return '<p class="em">The market is empty.</p>'; let h=`<span class="ct" aria-label="The market cat">${ic('cat')}</span>`; for(let i=0;i<near;i++) h+=bedCard(i); if(more>near) h+=`<span class="gap">${ic('treat')}<small>${V.P[mine(V)].treats?'with a treat':'no treats left'}</small></span>`; for(let i=near;i<more;i++) h+=bedCard(i); return h+`<button class="allb" data-act="allbeds">${ic('grid')}<span>All ${n}</span></button>`; }
const chg=(k,a,b,t)=>`<i class="ch ${a===b?'same':''}">${ic(k)}<s>${a}</s>${a===b?'':`<em>→</em><b>${b}</b>`}<small>${t}</small></i>`;
// The numbers before and after, and who goes next
function planHTML(q){ const a=V.P[q.w], S1=q.S, b=S1.P[q.w], n0=E.bare(V,q.w), n1=E.bare(S1,q.w), nx=S1.over?'The end':S1.pots?'A pot to place':S1.cur===q.w?(isMe(q.w)?'You go again':nm(q.w)+' again'):isMe(S1.cur)?'Then you':`Then ${nm(S1.cur)}`;
  return `<div class="pr">${chg('honey',a.honey,b.honey,'honey')}${chg('day',a.day,b.day,'day')}${a.hives!==b.hives?chg('hive',a.hives,b.hives,'hives'):''}${n0!==n1?chg('bare',n0,n1,'bare'):''}<i class="nx ${S1.over?'':S1.cur}">${nx}</i></div>`; }
function infoHTML(){
  const close='<button class="xs" data-act="uninfo" aria-label="Close">'+ic('x')+'</button>', w=mine(V), s=ui.sel, i=ui.info;
  if(s&&!playing){ const q=planned();
    if(s.k==='bed'){ const b=BEDS[s.id], at=selAt(), no=!q&&selWhy(); return (q?planHTML(q):`<div class="pr"><i class="ch same">${ic('honey')}<s>${V.P[w].honey}</s><small>honey</small></i><i class="ch same">${ic('day')}<s>${V.P[w].day}</s><small>day</small></i><i class="nx bad">${esc(no||'Find a place for it')}</i></div>`)+linesHTML(deep('bed',V,w,at,s.ok?{o:s.o,c:s.c}:null))+(prefs.explain?'':`<p>${E.pl(b.size,'square')} of ${E.FLOWERS[b.f]}.</p>`); }
    if(s.k==='rest') return (q?planHTML(q):'')+linesHTML(deep('rest',V,w))+(prefs.explain?'':'<p>Rest to the day after your neighbour’s, 1 honey a day.</p>');
    if(s.k==='pot') return (x=>`${q&&s.c!=null?planHTML(q):''}${x||(s.c==null?'<p>Tap a bare square. A flower pot fills the holes no bed can.</p>':'')}`)(linesHTML(deep('pot',V,w,s.c))); }
  if(i){ const t={wish:()=>[esc(E.WISH[i.q].name),deep('wish',V,w,i.q)],score:()=>[isMe(i.w)?'Your points':`${nm(i.w)}’s points`,scoreLines(i.w)],square:()=>[`${isMe(i.w)?'Your roof':nm(i.w)+'’s roof'}`,deep('square',V,i.w,i.c)],day:()=>[`Day ${i.d}`,deep('day',V,i.d)]}[i.k](); return `<h4>${t[0]}${close}</h4>${linesHTML(t[1])}`; }
  if(ui.tips) return tipsHTML(close);
  if(V.over){ const x=solo()||isNet()&&!isTable()&&!shared()?w:V.over.win; return `<h4>${isMe(x)?'Your summer':nm(x)+'’s summer'}</h4>${linesHTML(scoreLines(x))}`; }
  const was=stack&&stack.length>1&&stack[stack.length-2], a=lastAct(), l=was&&a&&!playing&&V.by?deep('why',was,a,V):[]; if(l.length) return `<h4>${isMe(V.by)?'Your last move':nm(V.by)+'’s last move'}</h4>${linesHTML(l)}`;
  return `<p class="em">${V.n?'Tap a bed to try it on your roof.':'Tap a bed in the market to try it on your roof. Nothing is decided until you tap <b>Plant it</b>.'}</p>`; }
// the score so far in lines, also when explanations are off
function scoreLines(w){ const d=deep('score',V,w); if(d.length) return d; const s=E.score(V,w); return [{i:'honey',t:`${s.left} honey: ${s.honey} points`},{i:'wish',t:`Wishes: ${s.wish}`},{i:'treat',t:`Treats left: ${s.treat}`},{i:'bare',t:`${E.pl(s.bare,'bare square')} in ${E.pl(s.patches,'patch','patches')}: ${s.weeds}`},{i:'tick',t:`Together: <b>${s.sum}</b>`}]; }
const lastAct=()=>{ const c=G&&G.moves[G.moves.length-1]; return c&&c!=='u'&&V===S?P.decode(c):null; };
// The log speaks of both by name. About you it says "You plant", not "You plants"
function logText(l){ const me=isMe(l.w)||nm(l.w)==='You'; return `<b class="${l.w}">${me?'You':nm(l.w)}</b> ${esc(me?l.t.replace(/^(\w+)s\b/,'$1').replace(' and gets ',' and get '):l.t)}`; }
function tipsHTML(close){ const h=ui.hint&&ui.hint.s===S?ui.hint.list:null; if(!live()) return `<h4>Ideas${close}</h4><p>Ideas come when it’s your turn.</p>`; if(!h) return `<h4>Ideas${close}</h4><p>Looking at the market…</p>`;
  return `<h4>What you could do${close}</h4>${h.map((t,n)=>`<button class="tipb ${ui.tip===n?'on':''}" data-act="tip" data-n="${n}">${ic(t.a.t==='bed'?'bulb':t.a.t==='rest'?'rest':'pot')}<span><b>${fmt(esc(t.label))}</b><small>${fmt(esc(t.why))}</small>${ui.tip===n&&prefs.explain&&t.more?(Array.isArray(t.more)?t.more:[t.more]).map(m=>`<small>${fmt(esc(m))}</small>`).join(''):''}</span></button>`).join('')}`; }
// Undo, then what fits the moment. Undo never moves.
function actsHTML(){
  const u=canUndo(), s=ui.sel, on=live(), un=`<button class="btn un ${u?'':'off'}" data-act="undo" aria-label="Undo">${ic('undo')}<span>Undo</span></button>`; if(G.lesson&&G.lesson.end) return '';
  if(V.over) return G.lesson?'':un+btn('showover','See the score','','main wide');
  if(s&&s.k==='bed'){ const ok=on&&s.ok&&!selWhy(); return un+`<button class="btn sq" data-act="turnbed" aria-label="Turn">${ic('turn')}<span>Turn</span></button><button class="btn sq" data-act="flipbed" aria-label="Flip">${ic('flip')}<span>Flip</span></button><button class="btn main wide ${ok?'':'off'}" data-act="go">Plant it<small>${ok?'':esc(goNote())}</small></button>`; }
  if(s&&s.k==='rest'){ const n=E.restTo(V,mine(V))-V.P[mine(V)].day; return un+btn('unsel','Back')+`<button class="btn main wide ${on?'':'off'}" data-act="go">Rest ${E.pl(n,'day')}<small>${on?'':esc(goNote())}</small></button>`; }
  if(V.pots&&(s&&s.k==='pot'||V.cur===mine(V))) return un+btn('tips',ic('bulb')+'Ideas','','tb')+`<button class="btn main wide ${on&&s&&s.ok?'':'off'}" data-act="go">Put the pot here</button>`;
  return un+`<button class="btn rs ${on?'':'dim'}" data-act="rest">${ic('rest')}<span>Rest<small>${restNote()}</small></span></button>`+btn('tips',ic('bulb')+'<span>What can I do?</span>','','tb wide'); }
const restNote=()=>{ const w=mine(V); if(V.over||V.P[w].day>V.P[opp(w)].day||V.cur!==w) return 'on your turn'; const n=E.restTo(V,w)-V.P[w].day; return `+${n} honey`; };
function drawDeck(){ if(!V) return; const m=$('#mk'), keep=m?m.scrollLeft:0; if(!$('#mk')) put('deck','<div id="nets"></div><div id="mk"></div><div id="info"></div><div id="acts"></div>'); const key=V.ring.length+':'+V.cat; put('nets',isNet()?SYNC.banner((t,a,l)=>`<div class="nbar"><span>${t}</span>${l?`<button class="btn" ${a}>${l}</button>`:''}</div>`):'');
  if(put('mk',marketHTML())){ fillThumbs(); const n=$('#mk'); n.scrollLeft=ui.mkK===key?keep:0; } ui.mkK=key; if(put('info',infoHTML())) $('#info').scrollTop=0; $('#info').classList.toggle('tall',!wide()&&!playing&&!V.over&&(!!ui.info||ui.tips&&ui.tip==null)); $('#info').classList.toggle('cl',$('#info').scrollHeight>$('#info').clientHeight+6); put('acts',actsHTML()); }

// ---------- where the roofs may be: between the wishes and the market ----------
let frameK=''; const below=e=>{ const r=e.getBoundingClientRect(); return r.height?r.bottom:0; };
// the title picture: under the title, above the buttons (beside them on a wide screen)
function fitHome(){ const h=$('#home'), c=h.querySelector('.col'), t=h.querySelector('.tag'); if(!c||!t) return; const cr=c.getBoundingClientRect(), y=Math.round(t.getBoundingClientRect().bottom+h.scrollTop+6), two=cr.left>innerWidth*.35, f=two?{x:0,y,w:Math.round(cr.left-8),h:innerHeight-y,wide:true}:{x:0,y,w:innerWidth,h:Math.round(cr.top+h.scrollTop-y-8),wide:false}, k='home'+JSON.stringify(f); if(k===frameK) return; frameK=k; try{ WD.frame(f); }catch(e){ console.warn(e); } }
function fitScene(jump){ if(ui.home||!V) return; const y=$('#yard').getBoundingClientRect(), t=$('#tools').children.length?below($('#tools')):y.top, l=$('#say'), lr=l.getBoundingClientRect(), b=l.classList.contains('les')?Math.min(y.bottom,lr.top):y.bottom, x=Math.max(0,y.left)+6, r=y.right-(wide()?2:6);
  const f={x:Math.round(x),y:Math.round(t),w:Math.round(r-x),h:Math.round(b-t),wide:lookAt()==='both'}, k=JSON.stringify(f)+innerWidth+'x'+innerHeight; if(k===frameK&&!jump) return; frameK=k; try{ WD.frame(f); }catch(e){ console.warn(e); } lookK=''; aimView(true); }

// ---------- glows on the roofs ----------
function drawMarks(){ if(!V||ui.home) return; const l=[], w=mine(V), g=E.geo(V.roof), step=G.lesson&&!playing&&lstep();
  if(step&&step.place&&step.want&&!G.lesson.go){ const id=step.want.t==='bed'?E.stall(V,step.want.i):null; if(id!=null){ const c=E.cellsAt(id,step.place.o,step.place.c); if(c) l.push({w:V.cur,cells:c,k:'hint'}); } else if(step.want.t==='pot') l.push({w:V.cur,cells:[step.place.c],k:'hint'}); }
  if(!playing&&ui.tips&&ui.tip!=null&&ui.hint&&ui.hint.s===S){ const t=ui.hint.list[ui.tip]; if(t&&t.a.t==='bed') l.push({w,cells:E.cellsAt(E.stall(S,t.a.i),t.a.o,t.a.c)||[],k:'hint'}); if(t&&t.a.t==='pot') l.push({w,cells:[t.a.c],k:'hint'}); }
  if(!playing&&ui.info&&ui.info.k==='wish'){ const c={corners:g.corners,chimney:g.around}[ui.info.q]; for(const x of ['A','B']){ const best=ui.info.q==='lawn'?g.lawn.slice().sort((a,b)=>b.filter(q=>V.P[x].grid[q]).length-a.filter(q=>V.P[x].grid[q]).length)[0]:ui.info.q==='rows'?g.rows.filter(r=>r.every(q=>V.P[x].grid[q])).flat():c; if(best&&best.length) l.push({w:x,cells:best,k:'wish'}); } }
  if(!playing&&ui.info&&ui.info.k==='square') l.push({w:ui.info.w,cells:[ui.info.c],k:'good'}); if(V.over&&!playing) for(const x of ['A','B']){ const c=E.patches(V,x).flat(); if(c.length) l.push({w:x,cells:c,k:'weeds'}); }
  const k=JSON.stringify(l); if(k===last.marks) return; last.marks=k; try{ WD.mark(l); }catch(e){ console.warn(e); } }
