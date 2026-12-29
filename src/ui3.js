// ===== UI 3: choosing a bed and finding its place. A touch only shows; the button at the bottom does it. =====
// ui.sel: what is being tried out. {k:'bed',w,id,o,c,ok,fr,fk}: c is the square of its top left corner, fr and fk the middle it should have (in squares).
// {k:'pot',w,c,ok}, {k:'rest',w}. It can also be tried while the other gardener is choosing.
const MAGNET=1.2, TURNPULL=2.6;                           // how far (in squares) a bed is pulled to a place where it fits: while it's moved, and when it's turned (at an edge it needs more)
const base=w=>V.cur===w&&!V.over?V:Object.assign({},V,{cur:w,pots:0});
const selAt=()=>{ const n=V.ring.length, i=V.ring.indexOf(ui.sel.id); return i<0?-1:(i-V.cat+n)%n; };
const selAct=()=>{ const s=ui.sel; return !s?null:s.k==='bed'?{t:'bed',i:selAt(),o:s.o,c:s.c}:s.k==='pot'?{t:'pot',c:s.c}:{t:'rest'}; };
// why the chosen bed can't be had at all, wherever it goes
function selWhy(){ const s=ui.sel; if(!s||s.k!=='bed') return ''; return E.why(base(s.w),{t:'bed',i:selAt(),o:null,c:null}); }
let planC=null; function planned(){ const s=ui.sel; if(!s||!V||V.over||s.k!=='rest'&&!s.ok) return null; const k=[s.k,s.w,s.id,s.o,s.c].join(); if(planC&&planC.V===V&&planC.k===k) return planC.r; let r=null; try{ const b=base(s.w), a=selAct(); if(!E.why(b,a)) r={w:s.w,S:E.apply(b,a,true)}; }catch(_){} planC={V,k,r}; return r; }
function goNote(){ const s=ui.sel; if(!canAct()) return V.over?'The summer is over':watching()?'This device only watches':`Wait for ${nm(V.cur)}`; if(playing) return 'One moment'; if(!s) return 'Choose a bed first'; if(s.k==='pot') return s.ok?'':'Tap a bare square'; return selWhy()||(s.k==='bed'&&!s.ok?'It doesn’t fit there':''); }

const box=(id,o)=>BEDS[id].way[o];
// Put the bed's middle as near to (fr, fk) as it can go. Where it fits close by, it snaps there.
function place(s,fr,fk,pull=MAGNET){ const b=box(s.id,s.o), r0=fr-b.h/2, k0=fk-b.w/2, R=Math.round(r0), K=Math.round(k0); let best=null, bd=pull;
  for(let r=R-3;r<=R+3;r++) for(let k=K-3;k<=K+3;k++){ if(r<0||k<0||r+b.h>E.H||k+b.w>E.W) continue; const d=Math.hypot(r-r0,k-k0); if(d<bd&&E.fits(V,s.w,s.id,s.o,r*E.W+k)){ bd=d; best=[r,k]; } }
  const at=best||[Math.max(0,Math.min(E.geo(V.roof).h-b.h,R)),Math.max(0,Math.min(E.geo(V.roof).w-b.w,K))]; s.c=at[0]*E.W+at[1]; s.ok=!!best; s.fr=fr; s.fk=fk; return s; }
const settle=s=>{ if(s.k==='bed'&&s.c!=null){ const b=box(s.id,s.o); s.fr=Math.floor(s.c/E.W)+b.h/2; s.fk=s.c%E.W+b.w/2; } return s; };
function showGhost(at){ const s=ui.sel; if(!s||ui.home||!V){ WD.ghost(null); return; } if(s.k==='rest'){ WD.ghost(null); return; } const id=s.k==='pot'?'pot':s.id, o=s.k==='pot'?0:s.o; WD.ghost(at?{w:s.w,id,o,x:at.x,y:at.y,ok:false}:s.c==null?null:{w:s.w,id,o,c:s.c,ok:s.ok}); }
// after any change to the chosen thing: ghost, numbers and buttons follow
function selChanged(was){ const s=ui.sel; if(s&&was&&(was.c!==s.c||was.o!==s.o)) snd(s.ok&&!was.ok?'fit':'step'); showGhost(); drawDeck(); drawSay(); movePins(); fillSel(); }
const fillSel=()=>document.querySelectorAll('.bed').forEach(e=>e.classList.toggle('sel',!!(ui.sel&&ui.sel.id===+e.dataset.id)));
const snapOf=s=>s?{c:s.c,o:s.o,ok:s.ok}:null;

function selectBed(id,quietly){ if(!V||V.over) return; const w=mine(V); if(V.pots&&V.cur===w){ snd('no'); toast('First your flower pot','Tap a bare square for it.'); return; }
  if(watching()) return; const s=ui.sel; if(!quietly&&s&&s.id===id){ unselect(); return; } const g=E.geo(V.roof), n={k:'bed',w,id,o:0,c:null,ok:false}; place(n,g.h/2,g.w/2,99);
  if(!n.ok){ const sp=E.spots(V,w,id).filter(q=>q.o===0); if(sp.length){ const b=box(id,0), dist=q=>Math.hypot(Math.floor(q.c/E.W)+b.h/2-g.h/2,q.c%E.W+b.w/2-g.w/2); sp.sort((x,y)=>dist(x)-dist(y)); n.c=sp[0].c; n.ok=true; } }
  settle(n); ui.sel=n; ui.info=null; ui.more=false; if(ui.peek) ui.peek=null; if(!quietly){ snd('lift'); hap('light'); } render(); aimView(); showGhost(); if(quietly&&!drag) showCard(id); }
function unselect(){ const pot=V&&V.pots&&V.cur===mine(V); ui.sel=pot?{k:'pot',w:V.cur,c:null,ok:false}:null; ui.more=false; WD.ghost(null); render(); aimView(); }
function selectRest(){ if(!V||V.over||watching()) return; const w=mine(V); if(V.pots&&V.cur===w){ snd('no'); toast('First your flower pot','Tap a bare square for it.'); return; } if(V.cur!==w){ snd('no'); toast('You can rest when it’s your turn'); return; } ui.sel={k:'rest',w}; ui.info=null; ui.tips=ui.more=false; snd('tap'); WD.ghost(null); render(); }
function turnBed(d=1){ const s=ui.sel; if(!s||s.k!=='bed') return; const was=snapOf(s); s.o=(s.o>3?4:0)+((s.o%4+d+4)%4); place(s,s.fr,s.fk,TURNPULL); snd('turnbed'); hap('light'); selChanged(); if(s.ok&&was&&!was.ok) snd('fit'); }
// Turned over left to right as you see it, however it lies: way o is "mirrored if above 3, then turned o%4 times", so the turns run the other way round
function flipBed(){ const s=ui.sel; if(!s||s.k!=='bed') return; const t=s.o%4; s.o=(s.o>3?0:4)+(4-t)%4; place(s,s.fr,s.fk,TURNPULL); snd('flip'); hap('light'); selChanged(); }
function nudge(dr,dk){ const s=ui.sel; if(!s||s.k==='rest') return; const g=E.geo(V.roof), was=snapOf(s); if(s.k==='pot'){ let c=s.c==null?g.cells[0]:s.c, r=Math.floor(c/E.W), k=c%E.W; for(let i=0;i<9;i++){ r+=dr; k+=dk; if(r<0||k<0||r>=E.H||k>=E.W) break; const x=r*E.W+k; if(g.open[x]&&!V.P[s.w].grid[x]){ s.c=x; s.ok=true; break; } } if(s.c==null){ s.c=g.cells.find(x=>!V.P[s.w].grid[x]); s.ok=s.c!=null; } selChanged(was); return; }
  const b=box(s.id,s.o), r=Math.max(0,Math.min(g.h-b.h,Math.floor(s.c/E.W)+dr)), k=Math.max(0,Math.min(g.w-b.w,s.c%E.W+dk)); s.c=r*E.W+k; s.ok=E.fits(V,s.w,s.id,s.o,s.c); settle(s); selChanged(was); }
function moveTo(p){ const s=ui.sel, was=snapOf(s); if(s.k==='pot'){ const g=E.geo(V.roof), r=Math.floor(p.r), k=Math.floor(p.k), c=r*E.W+k, ok=r>=0&&k>=0&&r<E.H&&k<E.W&&g.open[c]; if(!ok) return; s.c=c; s.ok=!V.P[s.w].grid[c]; if(!s.ok&&!(drag&&drag.on)) snd('no'); } else { place(s,p.r,p.k); if(s.ok) settle(s); } selChanged(was); }
function go(){ const no=goNote(); if(no){ snd('no'); hap('bad'); toast(no); return; } act(selAct()); }

// After a move of either one: is what I was trying still there, and does it still fit?
function keepSel(){ if(!V||V.over||!G){ ui.sel=null; return; } const w=mine(V), s=ui.sel;
  if(V.pots&&V.cur===w){ if(!(s&&s.k==='pot'&&s.w===w)) ui.sel={k:'pot',w,c:null,ok:false}; else if(s.c!=null) s.ok=!V.P[w].grid[s.c]; return; }
  if(!s) return; if(s.w!==w||s.k==='pot'||s.k==='rest'&&V.cur!==w){ ui.sel=null; return; }
  if(s.k==='bed'){ if(!V.ring.includes(s.id)){ ui.sel=null; if(!quiet()) toast('That bed is gone','Your neighbour took it.'); return; } s.ok=E.fits(V,w,s.id,s.o,s.c); } }

// ---------- looking at things: your roof, the other roof ----------
let peekT=0; function peekAt(w){ clearTimeout(peekT); ui.peek={w}; ui.info=null; render(); aimView(); peekT=setTimeout(()=>{ if(ui.peek&&!ui.home){ ui.peek=null; render(); aimView(); } },7000); }
function unpeek(){ clearTimeout(peekT); ui.peek=null; render(); aimView(); }
function tapRoof(x,y){ const who=WD.roofAt(x,y); if(!who){ if(ui.peek) unpeek(); else if(ui.info){ ui.info=null; render(); } return; }
  const small=lookAt()!==who&&lookAt()!=='both'; if(small){ snd('open'); peekAt(who); return; }
  const p=WD.cellAt(x,y,who), r=p?Math.floor(p.r):-1, k=p?Math.floor(p.k):-1, c=r*E.W+k; if(r<0||k<0||r>=E.H||k>=E.W||!E.geo(V.roof).open[c]) return; if(ui.sel&&ui.sel.k==='rest') ui.sel=null; ui.more=false; ui.info=ui.info&&ui.info.k==='square'&&ui.info.c===c&&ui.info.w===who?null:{k:'square',w:who,c}; ui.tips=false; snd('tap'); render(); }

// ---------- fingers, mouse and keys ----------
let drag=null, noClick=false, raf=0; const LIFT=1.6;     // squares a bed floats above a finger, so the finger doesn't hide it
const inGame=()=>V&&!ui.home&&!ui.sheet&&!(ui.over&&V.over)&&!playing;
document.addEventListener('pointerdown',e=>{ noClick=false; SX.unlock(); if(drag||e.button>0||!inGame()) return; const t=e.target.closest('.bed'), onView=e.target.id==='view', touch=e.pointerType!=='mouse';
  if(t){ if(!V.over) drag={k:'card',id:+t.dataset.id,x:e.clientX,y:e.clientY,p:e.pointerId,touch}; return; } if(!onView) return;
  const s=ui.sel, d={k:'view',x:e.clientX,y:e.clientY,p:e.pointerId,touch}; if(s&&(s.k==='bed'||s.k==='pot')){ const p=WD.cellAt(e.clientX,e.clientY,s.w); if(p&&s.k==='bed'&&s.c!=null){ const l=E.cellsAt(s.id,s.o,s.c)||[]; d.hit=l.some(c=>Math.abs(Math.floor(c/E.W)+.5-p.r)<.75&&Math.abs(c%E.W+.5-p.k)<.75); if(d.hit){ d.dr=p.r-s.fr; d.dk=p.k-s.fk; } } d.free=!d.hit; }
  drag=d; });
document.addEventListener('pointermove',e=>{ const d=drag; if(!d||e.pointerId!==d.p) return; if(e.pointerType==='mouse'&&!e.buttons){ drop({pointerId:d.p,type:'pointercancel'}); return; } d.nx=e.clientX; d.ny=e.clientY;
  if(!d.on){ const dx=d.nx-d.x, dy=d.ny-d.y; if(Math.hypot(dx,dy)<9) return; if(d.k==='card'){ if(d.touch&&!wide()&&Math.abs(dx)>Math.abs(dy)) return; if(V.pots&&V.cur===mine(V)||watching()){ drag=null; return; } if(!ui.sel||ui.sel.id!==d.id) selectBed(d.id,true); if(!ui.sel||ui.sel.id!==d.id){ drag=null; return; } snd('lift'); hap('light'); } else if(!ui.sel||ui.sel.k==='rest'){ d.k='none'; return; }
    d.on=true; d.off=true; try{ $('#view').setPointerCapture(d.p); }catch(_){} document.body.classList.add('dragging'); }
  if(!raf) raf=requestAnimationFrame(dragStep); });
function dragStep(){ raf=0; const d=drag, s=ui.sel; if(!d||!d.on||!s||!V||playing) return; const own=WD.at(s.w,0,0), lift=d.touch&&!d.hit&&s.k==='bed'?LIFT*(own?own.s:40):0, p=WD.cellAt(d.nx,d.ny-lift,s.w), g=E.geo(V.roof);
  if(p&&p.r>-1.2&&p.k>-1.2&&p.r<g.h+1.2&&p.k<g.w+1.2){ d.off=false; const r=p.r-(d.dr||0), k=p.k-(d.dk||0); const was=snapOf(s); if(s.k==='pot'){ moveTo(p); return; } place(s,r,k); if(was.c!==s.c||was.ok!==s.ok||d.was) selChanged(was); d.was=false; }
  else { d.off=d.was=true; showGhost({x:d.nx,y:d.ny-lift}); } }
function drop(e){ const d=drag; if(!d||e.pointerId!==d.p) return; drag=null; document.body.classList.remove('dragging'); if(raf){ cancelAnimationFrame(raf); raf=0; }
  if(d.on){ noClick=true; setTimeout(()=>noClick=false,80); if(d.k==='card') setTimeout(()=>{ if(V&&!ui.home) drawDeck(); },0); const s=ui.sel; if(!s) return; if(d.off&&s.k==='bed'){ if(e.type==='pointerup'&&d.k==='card'&&d.ny>$('#deck').getBoundingClientRect().top&&!wide()){ unselect(); return; } place(s,s.fr,s.fk,99); } settle(s); snd(s.ok?'fit':'step'); selChanged(); return; }
  if(e.type!=='pointerup'||d.k!=='view'||!inGame()) return; const s=ui.sel; if(s&&s.k!=='rest'){ const p=WD.cellAt(d.x,d.y,s.w), g=E.geo(V.roof); if(d.hit){ turnBed(); return; } if(p&&p.r>-.5&&p.k>-.5&&p.r<g.h+.5&&p.k<g.w+.5&&WD.roofAt(d.x,d.y)===s.w){ moveTo(p); return; } } tapRoof(d.x,d.y); }
document.addEventListener('pointerup',drop); document.addEventListener('pointercancel',drop);
let wheelT=0; addEventListener('wheel',e=>{ if(e.target.id!=='view'||!inGame()||!ui.sel||ui.sel.k!=='bed') return; const n=Date.now(); if(n-wheelT<170||Math.abs(e.deltaY)<4) return; wheelT=n; turnBed(e.deltaY>0?1:-1); },{passive:true});
addEventListener('contextmenu',e=>{ if(e.target.id==='view'&&ui.sel&&ui.sel.k==='bed'){ e.preventDefault(); flipBed(); } else if(drag&&!drag.touch) drop({pointerId:drag.p,type:'pointercancel'}); });
// A finger lifting a card upwards is a drag, not a scroll of the market: tell Safari before its own scroll begins.
document.addEventListener('touchmove',e=>{ const d=drag, t=e.touches[0]; if(d&&d.k==='card'&&e.cancelable&&(d.on||e.touches.length===1&&Math.abs(t.clientY-d.y)>=Math.abs(t.clientX-d.x))) e.preventDefault(); },{passive:false});
let touchT=0; document.addEventListener('touchend',e=>{ const n=Date.now(); if(n-touchT<320&&!e.target.closest('input,button')) e.preventDefault(); touchT=n; },{passive:false});
document.addEventListener('keydown',e=>{ if(e.target.closest&&e.target.closest('input')){ if(e.key==='Enter'&&e.target.id==='jcode') DO.joingo(); return; }
  if(e.key==='Escape'){ if(!ui.sheet&&!ui.home&&theirs()&&!hurry) skip(); else if(ui.sheet&&ui.sheet.k!=='seat') closeSheet(); else if(ui.over&&V&&V.over) DO.closeover(); else if(ui.sel&&ui.sel.k!=='pot') unselect(); else if(ui.info||ui.tips||ui.more){ ui.info=null; ui.tips=ui.more=false; render(); } return; }
  if(!inGame()||e.metaKey||e.ctrlKey&&e.key!=='z'||e.altKey) return; const k=e.key.toLowerCase(), A={arrowup:[-1,0],arrowdown:[1,0],arrowleft:[0,-1],arrowright:[0,1]}[k];
  if(A){ if(ui.sel){ e.preventDefault(); nudge(...A); } } else if(k==='r') turnBed(e.shiftKey?-1:1); else if(k==='f') flipBed(); else if(k==='enter'){ const on=e.target.closest&&e.target.closest('button'); if(ui.sel&&(!on||on.matches('.bed')&&+on.dataset.id===ui.sel.id)){ e.preventDefault(); go(); } } else if(k==='z'||k==='u') undo(); else if(/^[1-6]$/.test(k)){ const id=E.stall(V,+k-1); if(id!=null&&+k<=V.ring.length) selectBed(id); } });
