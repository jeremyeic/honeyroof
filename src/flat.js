// ===== FLAT: the two roofs seen from straight above, painted on a 2D canvas. The Simple view, and where WebGL is missing. =====
// Same functions as WORLD (see DESIGN.md), plus stop(). How it works:
//  - every roof has one place T = {x, y, s} (window pixels of its top left square, pixels per square). Drawing, at, cellAt and roofAt all read it,
//    and only a frame of the glide changes it, so they can't disagree.
//  - flowers, leaves, hives and so on are painted once into a sheet of stamps (SHEET), beds are put together from stamps onto a layer per roof,
//    and the canvas on the page only gets layers, bees, highlights and the light of the day.
//  - lengths in the painting code are in squares, light comes from the top left.
const FLAT = (() => {
const TAU = Math.PI*2, W = E.W, PAR = .34, PADL = .62, PADR = 1.05;           // the wall round a roof; room for the wall and the shadow in a roof's layer
const TEAL = '#12807f', RASP = '#b8325f', GLIDE = 600, GHOST = 90, TURN = 120, MAXPX = 3.2e6, BGPX = .8e6;
const cos = Math.cos, sin = Math.sin, min = Math.min, max = Math.max, abs = Math.abs;
const clamp = (v,a,b) => v<a?a:v>b?b:v, lerp = (a,b,t) => a+(b-a)*t, ease = t => t<.5?4*t*t*t:1-Math.pow(2-2*t,3)/2, out = t => 1-(1-t)*(1-t)*(1-t);
const back = t => { const u=t-1; return 1+2.4*u*u*u+1.4*u*u; };                                   // overshoots a little, then settles
const rng = seed => { const d=E.dice(seed*7919+13); return (a=1,b=0) => b+(a-b)*d(100000)/100000; };
const hex = h => [1,3,5].map(i=>parseInt(h.slice(i,i+2),16)), rgba = (h,a) => { const c=hex(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
const tint = (h,v) => { const t=v<0?0:255, k=abs(v); return '#'+hex(h).map(x=>Math.round(lerp(x,t,k)).toString(16).padStart(2,'0')).join(''); };

// ---------- canvases: all made here, so that they can be counted and given back ----------
const pool = new Set(), stats = {draws:0,idle:0,built:0,items:0,scenes:0};
function mk(w,h){ const c=document.createElement('canvas'); c.width=max(1,Math.ceil(w)); c.height=max(1,Math.ceil(h)); pool.add(c); return c; }
function drop(c){ if(c){ pool.delete(c); c.width=c.height=0; } return null; }
const bytes = () => { let n=cv?cv.width*cv.height*4:0; for(const c of pool) n+=c.width*c.height*4; for(const t of thumbs.values()) n+=t.width*t.height*4; return n; };

// ---------- small helpers for painting ----------
const disc = (c,x,y,r,f) => { c.fillStyle=f; c.beginPath(); c.arc(x,y,max(0,r),0,TAU); c.fill(); };
const ring = (c,x,y,r,s,w) => { c.strokeStyle=s; c.lineWidth=w; c.beginPath(); c.arc(x,y,max(0,r),0,TAU); c.stroke(); };
const oval = (c,x,y,a,b,t,f) => { c.fillStyle=f; c.beginPath(); c.ellipse(x,y,a,b,t,0,TAU); c.fill(); };
const line = (c,x0,y0,x1,y1) => { c.beginPath(); c.moveTo(x0,y0); c.lineTo(x1,y1); c.stroke(); };
const glow = (c,x,y,r,stops) => { const g=c.createRadialGradient(x,y,0,x,y,r); stops.forEach(([p,s])=>g.addColorStop(p,s)); return g; };
function rrect(c,x,y,w,h,r){ r=min(r,w/2,h/2); c.beginPath(); c.moveTo(x+r,y); c.arcTo(x+w,y,x+w,y+h,r); c.arcTo(x+w,y+h,x,y+h,r); c.arcTo(x,y+h,x,y,r); c.arcTo(x,y,x+w,y,r); c.closePath(); }
// a leaf from (x,y) in direction t
function leaf(c,x,y,t,l,w,f,rib){ c.save(); c.translate(x,y); c.rotate(t); c.fillStyle=f; c.beginPath(); c.moveTo(0,0); c.quadraticCurveTo(l*.45,-w,l,0); c.quadraticCurveTo(l*.45,w,0,0); c.fill(); if(rib){ c.strokeStyle=rib; c.lineWidth=.008; line(c,l*.08,0,l*.85,0); } c.restore(); }

// The outline of a set of squares [[r,k],..]: closed loops of corners, the inside always to the right of the way round.
function outline(cells){
  const has=new Set(cells.map(([r,k])=>r+','+k)), H=(r,k)=>has.has(r+','+k), edge={}, loops=[];
  const add=(r,k,d,a,b)=>{ (edge[r+','+k]=edge[r+','+k]||[]).push({r,k,d,to:[a,b],used:false}); };                    // d: 0 right, 1 down, 2 left, 3 up
  for(const [r,k] of cells){ if(!H(r-1,k)) add(r,k,0,r,k+1); if(!H(r,k+1)) add(r,k+1,1,r+1,k+1); if(!H(r+1,k)) add(r+1,k+1,2,r+1,k); if(!H(r,k-1)) add(r+1,k,3,r,k); }
  for(const l of Object.values(edge)) for(const e0 of l){ if(e0.used) continue; const loop=[]; let e=e0;
    while(!e.used){ e.used=true; const n=(edge[e.to.join()]||[]).filter(x=>!x.used), f=n.find(x=>x.d===(e.d+1)%4)||n.find(x=>x.d===e.d)||n[0]||e0; if(f.d!==e.d) loop.push({r:e.to[0],k:e.to[1],in:e.d,out:f.d}); e=f; }
    loops.push(loop); }
  return loops; }
const DX=[1,0,-1,0], DY=[0,1,0,-1];
// The same outline as a path, d squares further in (less than 0: further out), with rounded corners.
function trace(c,loops,d,rad,fresh=true){ if(fresh) c.beginPath();
  for(const l of loops){ const n=l.length, p=l.map(v=>{ const a=(v.in+1)%4, b=(v.out+1)%4; return [v.k+(DX[a]+DX[b])*d, v.r+(DY[a]+DY[b])*d]; });
    const m=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2], s=m(p[n-1],p[0]); c.moveTo(s[0],s[1]);
    for(let i=0;i<n;i++){ const a=p[i], b=p[(i+1)%n], z=p[(i+n-1)%n], convex=l[i].out===(l[i].in+1)%4, r=min(max(.01,convex?rad-d:rad*.55+d),(abs(a[0]-b[0])+abs(a[1]-b[1]))/2,(abs(a[0]-z[0])+abs(a[1]-z[1]))/2); c.arcTo(a[0],a[1],b[0],b[1],r); }
    c.closePath(); } }

// ---------- the stamps ----------
const LEAF = [{a:'#4a9a3e',b:'#6dbb52',d:'#2b6a2f',n:10,l:.25,w:.055},{a:'#86a880',b:'#afc9a2',d:'#56755c',n:14,l:.26,w:.03},{a:'#398a3c',b:'#57aa49',d:'#24602c',n:11,l:.24,w:.05},{a:'#52a442',b:'#83c95a',d:'#2f7030',n:9,l:.22,w:.075}];
const TIMBER = [{t:'#b06d43',h:'#e3aa7a',e:'#4a2613'},{t:'#b9aa9b',h:'#eae0d3',e:'#453936'},{t:'#d59c55',h:'#fbd598',e:'#573413'},{t:'#e0cda9',h:'#fff4da',e:'#6b5230'}];
const HUE = ['#ee4a36','#8b63dc','#f6a21a','#ffffff'];
const P4 = {
  poppy(c,q){ const R=.215; for(const i of [0,2,1,3]){ c.save(); c.rotate(i*TAU/4+q(.16,-.16)); const w=R*q(1.05,.92), l=R*q(1.04,.94), wob=q(.05,-.05);
      c.fillStyle=glow(c,0,0,R*1.04,[[0,'#7a0d1b'],[.3,'#c42226'],[.66,'#ee4634'],[1,'#ff8f6c']]); c.beginPath(); c.moveTo(0,0); c.bezierCurveTo(l*.2,-w*.75,l*.72,-w*1.02,l*(.93+wob),-w*.42); c.quadraticCurveTo(l*1.1,-w*.2,l*(1-wob),0); c.quadraticCurveTo(l*1.1,w*.22,l*(.93-wob),w*.44); c.bezierCurveTo(l*.7,w*1.02,l*.2,w*.75,0,0); c.fill(); c.strokeStyle='rgba(110,8,22,.4)'; c.lineWidth=.008; c.stroke();
      c.strokeStyle='rgba(140,14,26,.28)'; c.lineWidth=.006; for(const a of [-.42,-.14,.14,.42]) line(c,l*.34*cos(a),l*.34*sin(a),l*.84*cos(a),l*.84*sin(a)); c.restore(); }
    disc(c,0,0,R*.4,'rgba(50,6,22,.6)'); disc(c,0,0,R*.33,'#2b0d1d'); for(let i=0;i<13;i++) disc(c,cos(i*TAU/13)*R*.44,sin(i*TAU/13)*R*.44,.0125,'#230a18'); disc(c,0,0,R*.17,'#a8c47a'); c.strokeStyle='#4f6b35'; c.lineWidth=.008; for(let i=0;i<4;i++){ const a=i*TAU/8; line(c,-cos(a)*R*.15,-sin(a)*R*.15,cos(a)*R*.15,sin(a)*R*.15); } },
  marigold(c,q){ const R=.195; for(const [r,n,f,e] of [[1,15,'#d2690a','#8f3f05'],[.8,13,'#ec8a0c','#b05606'],[.58,10,'#fba71b','#cf7408'],[.36,7,'#ffc53a','#dd8a0e']]){ const o=q(TAU), l=r*R*2.7/n; for(let i=0;i<n;i++){ const a=o+i*TAU/n, d=r*R-l*.75; oval(c,cos(a)*d,sin(a)*d,l*1.12,l*.86,a,e); oval(c,cos(a)*(d-.004),sin(a)*(d-.004),l*1.0,l*.74,a,f); } disc(c,0,0,r*R-l,f); }
    disc(c,0,0,R*.13,'#d9820c'); },
  daisy(c,q){ const R=.2, n=12; for(const [o,l,f,e] of [[.5,.94,'#d5deea','#7f90a6'],[0,1,'#ffffff','#8c9bb0']]) for(let i=0;i<n;i++){ const a=(i+o)*TAU/n+q(.05,-.05), L=R*l*q(1.04,.93); oval(c,cos(a)*L*.62,sin(a)*L*.62,L*.4,R*.135,a,e); oval(c,cos(a)*L*.62,sin(a)*L*.62,L*.375,R*.108,a,f); }
    disc(c,0,0,R*.36,'#b86a06'); disc(c,0,0,R*.32,'#ffc91f'); disc(c,-R*.07,-R*.08,R*.17,'#ffe169'); for(let i=0;i<9;i++) disc(c,cos(i*TAU/9)*R*.22,sin(i*TAU/9)*R*.22,.007,'#d98d0a'); },
  sprig(c,q){ c.strokeStyle='#6d8a5c'; c.lineWidth=.018; line(c,0,0,.16,0); const f=['#5b3aa8','#7d57d2','#a98af0','#cdb8ff']; for(let i=0;i<7;i++){ const x=.09+i*.041, w=.036*(1-i*.085); for(const s of [-1,1]){ disc(c,x,s*w*.95,w*.95,f[0]); disc(c,x-.002,s*w*.9-.003,w*.76,f[1]); } disc(c,x+.012,0,w*.8,f[1]); disc(c,x+.008,-.008,w*.52,f[2]); if(i%2) disc(c,x+.004,-.014,w*.26,f[3]); } disc(c,.368,0,.014,f[2]); },
  tuft(c,q){ const f=['#5b3aa8','#7d57d2','#a98af0','#cdb8ff']; for(const [r,n] of [[.07,7],[.035,4]]) for(let i=0;i<n;i++){ const a=i*TAU/n+r*9; disc(c,cos(a)*r,sin(a)*r,.034,f[0]); disc(c,cos(a)*r-.003,sin(a)*r-.004,.027,f[1]); disc(c,cos(a)*r-.008,sin(a)*r-.01,.014,f[2]); } disc(c,0,0,.026,f[2]); disc(c,-.004,-.006,.013,f[3]); }
};
function hive(c){ disc(c,.03,.05,.4,'rgba(30,18,8,.45)'); disc(c,0,0,.385,'#6f4a26'); disc(c,0,0,.365,'#f3e7cb'); for(let i=0;i<8;i++){ const a=i*TAU/8+.2; c.strokeStyle='rgba(140,108,70,.4)'; c.lineWidth=.012; line(c,cos(a)*.31,sin(a)*.31,cos(a)*.365,sin(a)*.365); }
  disc(c,.025,.035,.305,'rgba(70,38,10,.45)'); disc(c,0,0,.3,'#6a3d10'); c.save(); c.beginPath(); c.arc(0,0,.282,0,TAU); c.clip(); c.fillStyle=glow(c,-.09,-.11,.42,[[0,'#fff0b8'],[.4,'#f4cb68'],[.8,'#d8962f'],[1,'#a9651a']]); c.fillRect(-.3,-.3,.6,.6); c.restore();
  for(const r of [.232,.18,.128,.076]){ ring(c,0,0,r,'rgba(128,72,14,.85)',.017); c.strokeStyle='rgba(150,92,24,.45)'; c.lineWidth=.009; const n=Math.round(r*90); for(let i=0;i<n;i++){ const a=i*TAU/n; line(c,cos(a)*r,sin(a)*r,cos(a+.12)*(r+.044),sin(a+.12)*(r+.044)); } }
  disc(c,0,0,.036,'#fff3c4'); ring(c,0,0,.036,'rgba(128,72,14,.8)',.01); c.fillStyle='#2f1808'; c.beginPath(); c.ellipse(0,.256,.062,.036,0,0,TAU); c.fill(); rrect(c,-.075,.285,.15,.05,.02); c.fillStyle='#b9824c'; c.fill(); }
function pot(c){ disc(c,.05,.07,.4,'rgba(30,18,8,.4)'); disc(c,0,0,.4,'#74331a'); disc(c,0,0,.38,'#d8794a'); c.save(); c.beginPath(); c.arc(0,0,.38,0,TAU); c.clip(); disc(c,-.05,-.06,.36,'#eb9a69'); disc(c,.02,.03,.345,'#cf6d3f'); c.restore(); disc(c,0,0,.3,'#6b2d15'); disc(c,.012,.02,.285,'#3a2416');
  for(const [n,l,w,a,b,o] of [[9,.31,.075,'#3f8f78','#67b498',0],[7,.225,.065,'#5aa98c','#8fd3b2',.4],[5,.14,.05,'#7cc4a4','#b9ebcd',.1]]) for(let i=0;i<n;i++){ const t=o+i*TAU/n; leaf(c,0,0,t,l,w*1.25,'#1f5546'); leaf(c,cos(t)*.01,sin(t)*.01,t,l*.95,w,i%2?a:b); disc(c,cos(t)*l*.9,sin(t)*l*.9,.013,'#e88aa0'); } disc(c,0,0,.03,'#d6f5dc'); }
const DANDE = (c,x,y,r) => { for(let i=0;i<16;i++) leaf(c,x,y,i*TAU/16+.1,r,r*.16,i%2?'#e8d21c':'#fff04d'); disc(c,x,y,r*.4,'#f2dc22'); disc(c,x-.004,y-.004,r*.2,'#d8b80c'); };
const PUFF = (c,x,y,r) => { disc(c,x,y,r,'rgba(255,255,255,.55)'); c.strokeStyle='rgba(255,255,255,.95)'; c.lineWidth=.007; for(let i=0;i<18;i++){ const a=i*TAU/18, d=r*(i%2?1:.78); line(c,x,y,x+cos(a)*d,y+sin(a)*d); disc(c,x+cos(a)*d,y+sin(a)*d,.011,'#fff'); } disc(c,x,y,.02,'#7d8a5a'); };
function toothed(c,x,y,t,l,f){ c.save(); c.translate(x,y); c.rotate(t); c.fillStyle='rgba(30,44,16,.35)'; c.beginPath(); c.ellipse(l*.5+.012,.018,l*.5,l*.16,0,0,TAU); c.fill(); c.fillStyle=f; c.beginPath(); c.moveTo(0,-.008); for(let i=1;i<5;i++){ const x1=l*i/5.2, w=l*.17*(i<4?.62+i*.14:.8); c.lineTo(x1-.012,-w); c.lineTo(x1+.012,-w*.35); } c.quadraticCurveTo(l*.95,-l*.1,l,0); c.quadraticCurveTo(l*.95,l*.1,l*4/5.2+.012,l*.05); for(let i=4;i>0;i--){ const x1=l*i/5.2, w=l*.17*(i<4?.62+i*.14:.8); c.lineTo(x1+.012,w*.35); c.lineTo(x1-.012,w); } c.closePath(); c.fill(); c.strokeStyle='rgba(214,232,150,.7)'; c.lineWidth=.009; line(c,0,0,l*.9,0); c.restore(); }
function weed(c,v,q){ const g=['#5c8a34','#6f9c3c','#4d7a30'];
  if(v===3){ const o=q(TAU); for(let i=0;i<7;i++) toothed(c,0,0,o+i*TAU/7+q(.25,-.25),q(.2,.14),g[i%3]); DANDE(c,.01,-.01,.05); return; }
  if(v===4){ for(let i=0;i<13;i++){ const t=q(TAU), l=q(.2,.1); leaf(c,.012,.018,t,l,.026,'rgba(30,44,16,.3)'); leaf(c,0,0,t,l,.02,i%3?g[i%3]:'#a3b552'); } return; }            // young ones, while the summer still lasts
  if(v===2){ for(let i=0;i<20;i++){ const t=q(TAU), l=q(.4,.2); leaf(c,.02,.03,t,l,.03,'rgba(30,44,16,.3)'); leaf(c,0,0,t,l,.024,i%3?g[i%3]:'#a3b552'); } for(let i=0;i<5;i++){ const t=q(TAU), l=q(.36,.26); c.strokeStyle='#b8a865'; c.lineWidth=.012; line(c,0,0,cos(t)*l,sin(t)*l); oval(c,cos(t)*l,sin(t)*l,.045,.016,t,'#d9c88a'); } return; }
  const n=8, o=q(TAU); for(let i=0;i<n;i++) toothed(c,0,0,o+i*TAU/n+q(.2,-.2),q(.42,.33),g[i%3]); if(v===0){ DANDE(c,.02,-.03,.16); DANDE(c,-.2,.16,.11); } else { PUFF(c,.04,-.06,.17); DANDE(c,-.17,.18,.11); } }
function bee(c){ oval(c,-.012,-.052,.05,.03,-.5,'rgba(255,255,255,.85)'); oval(c,-.012,.052,.05,.03,.5,'rgba(255,255,255,.85)'); oval(c,0,0,.074,.046,0,'#2b1a08'); oval(c,-.002,0,.066,.039,0,'#ffc21c'); c.save(); c.beginPath(); c.ellipse(-.002,0,.066,.039,0,0,TAU); c.clip(); c.fillStyle='#2b1a08'; c.fillRect(-.046,-.05,.02,.1); c.fillRect(-.008,-.05,.02,.1); c.restore(); disc(c,.062,0,.026,'#2b1a08'); }
// name: [size of its square in the sheet, painter]
const STAMPS = {}, VAR = 3;
for(let f=0;f<4;f++) for(let v=0;v<VAR;v++){
  if(f!==1) STAMPS['f'+f+v]=[.5,c=>P4[E.FLOWERS[f]](c,rng(f*10+v+3))]; else STAMPS['f1'+v]=[.24,c=>P4.tuft(c,rng(v))];
  STAMPS['l'+f+v]=[.62,c=>{ const q=rng(f*31+v+90), L=LEAF[f]; for(let i=0;i<L.n;i++){ const t=i*TAU/L.n+q(.3,-.3), l=L.l*q(1.12,.86); leaf(c,.008,.014,t,l,L.w*1.3,L.d); leaf(c,0,0,t,l*.97,L.w,i%2?L.a:L.b,rgba(tint(L.b,.35),.6)); } }]; }
STAMPS.sprig0=[.8,c=>P4.sprig(c)]; STAMPS.hive=[.96,hive]; STAMPS.pot=[1,pot]; STAMPS.bee=[.26,bee];
for(let v=0;v<5;v++) STAMPS['w'+v]=[1,c=>weed(c,v,rng(v*17+5))];
STAMPS.shade=[.6,c=>{ c.fillStyle=glow(c,0,0,.3,[[0,'rgba(14,20,8,.62)'],[.55,'rgba(14,20,8,.4)'],[1,'rgba(14,20,8,0)']]); c.fillRect(-.3,-.3,.6,.6); }];
STAMPS.lamp=[1.2,c=>{ c.fillStyle=glow(c,0,0,.6,[[0,'rgba(255,226,150,.95)'],[.1,'rgba(255,200,105,.55)'],[.4,'rgba(255,165,70,.16)'],[1,'rgba(255,150,60,0)']]); c.fillRect(-.6,-.6,1.2,1.2); }];
STAMPS.drop=[.5,c=>{ c.fillStyle='rgba(120,60,0,.35)'; c.beginPath(); c.moveTo(.02,-.19); c.bezierCurveTo(.05,-.09,.17,-.02,.17,.08); c.arc(.02,.08,.15,0,Math.PI); c.bezierCurveTo(-.13,-.02,-.01,-.09,.02,-.19); c.fill(); c.fillStyle=glow(c,-.04,.02,.24,[[0,'#fff0a8'],[.45,'#ffc02e'],[1,'#e08a08']]); c.beginPath(); c.moveTo(0,-.21); c.bezierCurveTo(.03,-.11,.15,-.04,.15,.06); c.arc(0,.06,.15,0,Math.PI); c.bezierCurveTo(-.15,-.04,-.03,-.11,0,-.21); c.fill(); c.strokeStyle='#a85f04'; c.lineWidth=.016; c.stroke(); oval(c,-.055,.05,.028,.05,.3,'rgba(255,255,255,.85)'); }];
['#ff8a6b','#b79af5','#ffc94a','#ffffff','#f7b6cf'].forEach((f,i)=>{ STAMPS['p'+i]=[.24,c=>{ c.fillStyle=f; c.beginPath(); c.moveTo(-.1,0); c.quadraticCurveTo(-.02,-.085,.09,-.03); c.quadraticCurveTo(.075,0,.09,.03); c.quadraticCurveTo(-.02,.085,-.1,0); c.fill(); c.strokeStyle='rgba(60,20,40,.22)'; c.lineWidth=.007; c.stroke(); }]; });
STAMPS.spark=[.4,c=>{ c.fillStyle=glow(c,0,0,.19,[[0,'rgba(255,244,190,.9)'],[.3,'rgba(255,220,120,.35)'],[1,'rgba(255,210,90,0)']]); c.fillRect(-.2,-.2,.4,.4); c.fillStyle='#fffbe0'; for(const [l,w,t] of [[.17,.022,0],[.17,.022,TAU/4],[.09,.016,TAU/8],[.09,.016,TAU*3/8]]) oval(c,0,0,l,w,t,'#fffbe0'); }];
STAMPS.dust=[.5,c=>{ c.fillStyle=glow(c,0,0,.25,[[0,'rgba(255,240,214,.85)'],[.5,'rgba(240,216,180,.45)'],[1,'rgba(230,205,170,0)']]); c.fillRect(-.25,-.25,.5,.5); }];
let SHEET = null;                                         // {c, P: pixels per square, at: {name: [x, y, size in pixels, size in squares]}}
function sheet(P,shrink){ P=clamp(Math.ceil(P/8)*8,48,144); if(SHEET&&SHEET.P>=P&&!(shrink&&SHEET.P>P*1.5)) return SHEET; if(SHEET) drop(SHEET.c);
  const names=Object.keys(STAMPS).sort((a,b)=>STAMPS[b][0]-STAMPS[a][0]), wide=P*8, at={}; let x=0, y=0, h=0; for(const n of names){ const z=Math.ceil(STAMPS[n][0]*P)+2; if(x+z>wide){ x=0; y+=h; h=0; } at[n]=[x,y,z,z/P]; x+=z; h=max(h,z); }
  const c=mk(wide,y+h), g=c.getContext('2d'); for(const n of names){ const [a,b,z]=at[n]; g.save(); g.translate(a+z/2,b+z/2); g.scale(P,P); g.lineCap='round'; STAMPS[n][1](g); g.restore(); } return SHEET={c,P,at}; }
// Put a stamp down: M is the context's own transform (one unit is one square), z a size factor, t an angle.
function put(c,M,n,x,y,z,t){ const s=SHEET.at[n]; if(z<=.001) return; const a=cos(t)*z, b=sin(t)*z; c.setTransform(M.a*a+M.c*b,M.b*a+M.d*b,M.c*a-M.a*b,M.d*a-M.b*b,M.a*x+M.c*y+M.e,M.b*x+M.d*y+M.f); const w=s[3]; c.drawImage(SHEET.c,s[0],s[1],s[2],s[2],-w/2,-w/2,w,w); }

// ---------- how each bed is planted: worked out once, turned with the bed ----------
const PLAN = {};
function plan(id){ if(PLAN[id]) return PLAN[id];
  const B=E.BEDS[id], q=rng(id+401), has=(r,k)=>B.at.some(([a,b])=>a===r&&b===k), h=Math.max(...B.at.map(x=>x[0]))+1, w=Math.max(...B.at.map(x=>x[1]))+1;
  // hives as far from one another as they can be, towards the middle when that is no matter
  let best=null, bv=-1e9; const mid=[B.at.reduce((s,x)=>s+x[0],0)/B.size,B.at.reduce((s,x)=>s+x[1],0)/B.size], go=(i,l)=>{ if(l.length===B.hives){ let v=0; for(let a=0;a<l.length;a++){ v-=.12*Math.hypot(l[a][0]-mid[0],l[a][1]-mid[1]); for(let b=0;b<a;b++) v+=min(2.2,Math.hypot(l[a][0]-l[b][0],l[a][1]-l[b][1])); } if(v>bv){ bv=v; best=l; } return; } for(let j=i;j<B.at.length;j++) go(j+1,[...l,B.at[j]]); }; go(0,[]);
  const fl=[], lf=[], hv=best.map(([r,k])=>[k+.5,r+.5]);
  for(const [r,k] of B.at){ const x=k+.5, y=r+.5, hs=best.some(b=>b[0]===r&&b[1]===k), f=B.f, o=q(TAU), free=[has(r,k-1),has(r-1,k),has(r,k+1),has(r+1,k)], R=[.22,0,.2,.2][f];                 // flowers may lean over their own timber, never onto the neighbours'
    const F=(dx,dy,z,top)=>{ const e=.475-R*z, m=i=>free[i]?.42:e; fl.push({x:x+clamp(dx,-m(0),m(2)),y:y+clamp(dy,-m(1),m(3)),z,t:q(TAU),n:'f'+f+Math.floor(q(VAR-.001)),top:!!top}); };
    for(const [a,b] of [[-.24,-.24],[.24,-.24],[-.24,.24],[.24,.24],[0,-.2],[.2,.05],[-.16,.12],[0,.24]]) lf.push({x:x+a+q(.05,-.05),y:y+b+q(.05,-.05),t:q(TAU),n:'l'+f+Math.floor(q(VAR-.001))});
    if(hs){ const z=.66; for(const [a,b] of [[-.32,-.32],[.32,-.32],[-.32,.32],[.32,.32]]) if(f===1){ const t=Math.atan2(b,a); fl.push({x:x+a*.62,y:y+b*.62,z:.62,t:t+q(.2,-.2),n:'sprig0'}); } else F(a,b,z*q(1.05,.95)); continue; }
    if(f===0){ for(let i=0;i<3;i++) F(cos(o+(i+.5)*TAU/3)*.34,sin(o+(i+.5)*TAU/3)*.34,q(.56,.46)); for(let i=0;i<3;i++) F(cos(o+i*TAU/3)*.222,sin(o+i*TAU/3)*.222,q(1.06,.97),i===2); }
    else if(f===2){ const p=q(.35,-.35)+TAU/8; F(0,0,.62); for(let i=0;i<4;i++) F(cos(p+i*TAU/4)*.268,sin(p+i*TAU/4)*.268,q(1.06,.94),i===3); }
    else if(f===3){ for(let i=0;i<4;i++) F(cos(o+i*TAU/4)*.29,sin(o+i*TAU/4)*.29,q(.99,.9)); F(q(.03,-.03),q(.03,-.03),q(1.04,.98),true); }
    else { for(let i=0;i<11;i++){ const t=o+i*TAU/11+q(.12,-.12), a=max(abs(cos(t)),abs(sin(t))); fl.push({x:x+cos(t)*.06,y:y+sin(t)*.06,z:q(1.02,.92)/lerp(a,1,.45),t,n:'sprig0'}); } for(let i=0;i<7;i++){ const t=o+.3+i*TAU/7+q(.15,-.15); fl.push({x,y,z:q(.76,.64),t,n:'sprig0'}); } fl.push({x,y,z:1.05,t:o,n:'f1'+Math.floor(q(VAR-.001)),top:true}); } }
  return PLAN[id]={id,f:B.f,h,w,fl,lf,hv,cx:mid[1]+.5,cy:mid[0]+.5}; }
const LAID = {};
function laid(id,o){ const key=id*8+o; if(LAID[key]) return LAID[key]; const p=plan(id), way=E.BEDS[id].way[o]; let H=p.h, Wd=p.w; const steps=[]; if(o>3) steps.push(1); for(let i=0;i<o%4;i++) steps.push(0);
  const mv=(x,y,t)=>{ let h=H, w=Wd; for(const m of steps){ if(m){ x=w-x; t=Math.PI-t; } else { const nx=h-y; y=x; x=nx; t+=TAU/4; [h,w]=[w,h]; } } return {x,y,t}; };
  const turn=l=>l.map(f=>Object.assign({},f,mv(f.x,f.y,f.t))), c=mv(p.cx,p.cy,0);
  return LAID[key]={id,o,f:p.f,h:way.h,w:way.w,cells:way.c,loops:outline(way.c),fl:turn(p.fl),lf:turn(p.lf),hv:p.hv.map(([x,y])=>mv(x,y,0)),cx:c.x,cy:c.y}; }

// A bed, its top left square at 0,0, one unit is one square. pop(x, y): how far a flower there has come up, 0 to 1 and a bit over.
function paintBed(c,id,o,pop){ const B=laid(id,o), T=TIMBER[B.f], L=LEAF[B.f], cells=B.cells;
  c.save(); c.lineJoin='round'; c.lineCap='butt';
  trace(c,B.loops,.032,.2); c.fillStyle=T.e; c.fill(); trace(c,B.loops,.056,.2); c.fillStyle=T.t; c.fill();
  c.save(); trace(c,B.loops,.056,.2); c.clip(); c.translate(.016,.02); trace(c,B.loops,.05,.2); c.strokeStyle=T.h; c.lineWidth=.034; c.stroke(); c.restore();                      // light on the edges towards the sun
  c.strokeStyle=rgba(T.e,.75); c.lineWidth=.016; const has=(r,k)=>cells.some(x=>x[0]===r&&x[1]===k);                                                                      // planks end where squares do
  for(const [r,k] of cells){ if(!has(r-1,k)&&has(r,k+1)&&!has(r-1,k+1)) line(c,k+1,r+.05,k+1,r+.15); if(!has(r+1,k)&&has(r,k+1)&&!has(r+1,k+1)) line(c,k+1,r+.85,k+1,r+.95); if(!has(r,k-1)&&has(r+1,k)&&!has(r+1,k-1)) line(c,k+.05,r+1,k+.15,r+1); if(!has(r,k+1)&&has(r+1,k)&&!has(r+1,k+1)) line(c,k+.85,r+1,k+.95,r+1); }
  trace(c,B.loops,.146,.2); c.fillStyle='#24160c'; c.fill(); c.save(); trace(c,B.loops,.156,.2); c.clip(); c.translate(.02,.028); trace(c,B.loops,.156,.2); c.fillStyle=tint(L.d,-.12); c.fill();
  const M=c.getTransform(); for(const f of B.lf) put(c,M,f.n,f.x,f.y,1,f.t); c.setTransform(M);
  c.lineCap='round'; for(const [w,a] of [[.08,.16],[.034,.36]]){ c.strokeStyle=`rgba(18,22,8,${a})`; c.lineWidth=w; for(const [r,k] of cells){ if(has(r,k+1)) line(c,k+1,r+.12,k+1,r+.88); if(has(r+1,k)) line(c,k+.12,r+1,k+.88,r+1); } }
  c.restore();
  if(pop!==null){ const M=c.getTransform(), P=pop||(()=>1);
    for(const f of B.fl) if(f.n!=='sprig0') put(c,M,'shade',f.x+.022,f.y+.04,.86*f.z*min(1,P(f.x,f.y))*(B.f===1?.5:1),0);
    for(const f of B.fl) put(c,M,f.n,f.x,f.y,f.z*P(f.x,f.y),f.t);
    for(const h of B.hv) put(c,M,'hive',h.x,h.y,P(h.x,h.y,1),0); c.setTransform(M); }
  c.restore(); }
// The same at the size of a stamp collection, for the roof across the street: one mark a square.
function paintTiny(c,id,o){ const B=laid(id,o), T=TIMBER[B.f]; c.save(); trace(c,B.loops,.03,.22); c.fillStyle=T.e; c.fill(); trace(c,B.loops,.1,.22); c.fillStyle=B.f===3?'#4f9a3e':B.f===1?'#6f8f6c':'#3c7d34'; c.fill();
  for(const [r,k] of B.cells){ const x=k+.5, y=r+.5; if(B.hv.some(h=>abs(h.x-x)<.1&&abs(h.y-y)<.1)) continue; if(B.f===0){ disc(c,x,y,.35,'#ef4a36'); disc(c,x,y,.13,'#3a0d1d'); } else if(B.f===1){ for(let i=0;i<4;i++) oval(c,x,y,.38,.11,i*TAU/8,'#8358d8'); disc(c,x,y,.12,'#c3a9ff'); } else if(B.f===2){ disc(c,x,y,.36,'#d9730a'); disc(c,x,y,.25,'#ffb01f'); } else { for(let i=0;i<4;i++) oval(c,x,y,.38,.12,i*TAU/8,'#ffffff'); disc(c,x,y,.15,'#ffc61c'); } }
  for(const h of B.hv){ disc(c,h.x,h.y,.4,'#5d3610'); disc(c,h.x,h.y,.3,'#ffe6a0'); disc(c,h.x,h.y,.11,'#8a4f14'); } c.restore(); }

// ---------- the roofs ----------
const LOOKS = {
  a:{pave:'#f5d2a0',joint:'#b98a58',wall:'#fdf1da'}, b:{pave:'#f5c8ac',joint:'#b57f64',wall:'#fff0e2'}, c:{pave:'#ebdfca',joint:'#a3937d',wall:'#fbf6ea'}, d:{pave:'#f6e2b6',joint:'#b99c68',wall:'#fff6e0'},
  e:{pave:'#f0b98f',joint:'#ab7350',wall:'#fdebd6'}, f:{pave:'#f2c5a6',joint:'#ab7a62',wall:'#fbeadb'}, g:{pave:'#f3dda9',joint:'#b2935c',wall:'#fff4d8'}, h:{pave:'#e2bd8d',joint:'#8f6a42',wall:'#f3e2c4',wood:true}};
const rc = c => [Math.floor(c/W),c%W];
function box(c,x,y,w,h,f,r=.05){ rrect(c,x,y,w,h,r); c.fillStyle=f; c.fill(); }
const cast = (c,f) => { for(let i=1;i<=5;i++){ c.save(); c.translate(.045*i,.06*i); c.fillStyle='rgba(52,30,18,.11)'; f(); c.fill(); c.restore(); } };
function chimney(c,x,y,w,h){ cast(c,()=>rrect(c,x+.1,y+.1,w-.2,h-.2,.05)); box(c,x+.08,y+.08,w-.16,h-.16,'#6e2f20'); box(c,x+.105,y+.105,w-.21,h-.21,'#c4694a');
  c.save(); rrect(c,x+.105,y+.105,w-.21,h-.21,.04); c.clip(); c.strokeStyle='rgba(255,214,186,.55)'; c.lineWidth=.016; for(let i=1;i<w*6;i++) line(c,x+.105+i*.165,y+.1,x+.105+i*.165,y+h-.1); for(let i=1;i<h*6;i++) line(c,x+.1,y+.105+i*.165,x+w-.1,y+.105+i*.165); c.restore();
  box(c,x+.22,y+.22,w-.44,h-.44,'#7b3a28',.04); box(c,x+.235,y+.235,w-.47,h-.47,'#e0a07e',.04);
  const n=Math.round(h*1.5), m=n>1?n:1; for(let i=0;i<m;i++){ const a=x+w/2, b=y+h*(i+.5)/m+(m>1?(m/2-.5-i)*.1:0); disc(c,a+.03,b+.045,.185,'rgba(70,28,14,.45)'); disc(c,a,b,.18,'#8a4024'); disc(c,a,b,.16,'#e58a5c'); disc(c,a-.01,b-.015,.145,'#d5744a'); disc(c,a,b,.105,'#2b1512'); disc(c,a+.012,b+.02,.075,'#160b0a'); } }
function tank(c,x,y){ const a=x+.5, b=y+.5; cast(c,()=>{ c.beginPath(); c.arc(a,b,.41,0,TAU); }); c.strokeStyle='#5f6f74'; c.lineWidth=.07; c.lineCap='round'; line(c,a+.3,b+.3,x+.95,y+.95); c.strokeStyle='#a9bcc0'; c.lineWidth=.03; line(c,a+.3,b+.3,x+.94,y+.94); disc(c,a,b,.43,'#4a2c18'); disc(c,a,b,.41,'#9c6a42');
  c.save(); c.beginPath(); c.arc(a,b,.405,0,TAU); c.clip(); for(let i=-3;i<4;i++){ c.fillStyle=i%2?'#c08b5a':'#b17c4c'; c.fillRect(a+i*.125-.0625,b-.45,.119,.9); } c.fillStyle=glow(c,a-.15,b-.18,.6,[[0,'rgba(255,240,205,.5)'],[.6,'rgba(255,240,205,0)'],[1,'rgba(40,16,4,.35)']]); c.fillRect(x,y,1,1); c.restore();
  ring(c,a,b,.365,'#6e7f84',.045); ring(c,a-.005,b-.008,.368,'#b9c9cc',.016); box(c,a-.11,b-.13,.22,.2,'#5a3820',.03); box(c,a-.095,b-.118,.19,.172,'#d6a470',.03); disc(c,a,b-.03,.024,'#5a3820'); }
function dome(c,x,y){ const a=x+.5, b=y+.5; cast(c,()=>{ c.beginPath(); c.arc(a,b,.44,0,TAU); }); disc(c,a,b,.465,'#7c6a55'); disc(c,a,b,.445,'#fbf3e2'); disc(c,a,b,.385,'#24564f'); c.fillStyle=glow(c,a-.14,b-.16,.62,[[0,'#d3f3e4'],[.3,'#86cdb8'],[.7,'#4a9c8c'],[1,'#2c6d64']]); c.beginPath(); c.arc(a,b,.365,0,TAU); c.fill();
  c.strokeStyle='rgba(22,70,64,.5)'; c.lineWidth=.013; for(let i=0;i<14;i++){ const t=i*TAU/14+.1; line(c,a+cos(t)*.05,b+sin(t)*.05,a+cos(t)*.36,b+sin(t)*.36); } c.save(); c.translate(a,b); c.rotate(-TAU/8); c.fillStyle='#12312f'; c.fillRect(-.02,-.062,.375,.124); c.strokeStyle='#d8efe4'; c.lineWidth=.018; c.strokeRect(-.02,-.062,.375,.124); c.fillStyle='#e8b54a'; c.fillRect(.08,-.036,.25,.072); disc(c,.33,0,.036,'#fbe8b0'); disc(c,.33,0,.02,'#3a5f8a'); c.restore(); disc(c,a,b,.045,'#e8b54a'); disc(c,a-.01,b-.012,.02,'#fff2c4'); }
function skylight(c,x,y){ cast(c,()=>rrect(c,x+.1,y+.1,.8,.8,.04)); box(c,x+.07,y+.07,.86,.86,'#6b4a2c'); box(c,x+.095,y+.095,.81,.81,'#fff8e8'); for(let i=0;i<2;i++) for(let j=0;j<2;j++){ const a=x+.155+i*.36, b=y+.155+j*.36; const g=c.createLinearGradient(a,b,a+.33,b+.33); g.addColorStop(0,'#d9f3f6'); g.addColorStop(.5,'#8fc9d6'); g.addColorStop(1,'#5b9fb3'); c.fillStyle=g; c.fillRect(a,b,.33,.33); for(const [u,v,f] of [[.1,.2,'#ef5a42'],[.22,.1,'#ffd04a'],[.2,.25,'#4f9a4a']]) disc(c,a+u,b+v,.045,rgba(f,.4)); c.fillStyle='rgba(255,255,255,.6)'; c.beginPath(); c.moveTo(a+.04,b+.2); c.lineTo(a+.2,b+.04); c.lineTo(a+.27,b+.04); c.lineTo(a+.04,b+.27); c.fill(); } }
function court(c,x,y,n){ // looking down into the yard, three floors below
  box(c,x-.02,y-.02,n+.04,n+.04,'#8d7145',.06); box(c,x+.01,y+.01,n-.02,n-.02,'#fff6e0',.06); c.save(); rrect(c,x+.17,y+.17,n-.34,n-.34,.03); c.clip(); const a=x+.17, b=y+.17, m=n-.34; c.fillStyle='#b98f62'; c.fillRect(a,b,m,m); c.fillStyle='#d8b482'; c.fillRect(a+.38,b+.52,m,m);
  for(let i=0;i<12;i++) for(let j=0;j<12;j++){ c.fillStyle=(i+j)%2?'#cfa874':'#dcb989'; c.fillRect(a+.38+i*.19,b+.52+j*.19,.178,.178); } c.fillStyle='#8f6a45'; for(let i=0;i<5;i++){ c.fillRect(a+.5+i*.48,b+.14,.2,.24); c.fillRect(a+.1,b+.66+i*.48,.18,.2); } c.fillStyle='#ffd98a'; c.fillRect(a+1.46,b+.14,.2,.24);
  c.fillStyle='rgba(38,24,40,.42)'; c.beginPath(); c.moveTo(a,b); c.lineTo(a+m,b); c.lineTo(a+m,b+.78); c.lineTo(a+1.02,b+.78); c.lineTo(a+.7,b+1.2); c.lineTo(a+.7,b+m); c.lineTo(a,b+m); c.fill();
  const X=x+n/2+.12, Y=y+n/2+.18; for(let i=1;i<4;i++) disc(c,X+.06*i,Y+.08*i,.62,'rgba(30,20,20,.14)'); canopy(c,X,Y,.62,['#2f6a35','#4a8f3e','#74b552'],rng(5)); const q=rng(77); for(let i=0;i<13;i++){ const t=q(TAU), d=Math.sqrt(q())*.5; disc(c,X+cos(t)*d+.012,Y+sin(t)*d+.018,.058,'rgba(20,40,10,.5)'); disc(c,X+cos(t)*d,Y+sin(t)*d,.054,'#f58a1c'); disc(c,X+cos(t)*d-.014,Y+sin(t)*d-.016,.02,'#ffd08a'); }
  c.restore(); c.strokeStyle='#8d7145'; c.lineWidth=.025; rrect(c,x+.17,y+.17,n-.34,n-.34,.03); c.stroke(); }
// a tree from above
function canopy(c,x,y,r,col,q){ disc(c,x,y,r*.93,col[0]); const n=11; for(let i=0;i<n;i++){ const t=i*TAU/n+q(.3), d=r*.74; disc(c,x+cos(t)*d,y+sin(t)*d,r*q(.34,.26),col[0]); } for(let i=0;i<16;i++){ const t=q(TAU), d=r*Math.sqrt(q())*.74; disc(c,x+cos(t)*d-r*.05,y+sin(t)*d-r*.06,r*q(.27,.17),col[1]); } for(let i=0;i<12;i++){ const t=q(TAU), d=r*Math.sqrt(q())*.55; disc(c,x+cos(t)*d-r*.2,y+sin(t)*d-r*.24,r*q(.17,.09),col[2]); } }
function can(c){ c.save(); c.rotate(-.5); disc(c,.03,.04,.17,'rgba(40,20,10,.35)'); c.strokeStyle='#0a4a49'; c.lineCap='round'; c.lineWidth=.075; line(c,.12,0,.33,0); c.strokeStyle='#2fb0ab'; c.lineWidth=.045; line(c,.12,0,.33,0); oval(c,.34,0,.034,.075,0,'#0a4a49'); oval(c,.345,0,.022,.058,0,'#8fe0da'); ring(c,-.16,0,.1,'#0a4a49',.05); ring(c,-.16,0,.1,'#2fb0ab',.026); disc(c,0,0,.165,'#0a4a49'); disc(c,0,0,.145,'#1d9a96'); disc(c,-.02,-.025,.115,'#3cc0ba'); disc(c,.01,.01,.085,'#0d5553'); disc(c,.02,.02,.06,'#7fd0e8'); c.restore(); }
function hat(c){ disc(c,.035,.05,.245,'rgba(40,20,10,.35)'); disc(c,0,0,.25,'#8a5a1c'); disc(c,0,0,.235,'#f3cf7a'); for(const r of [.21,.18,.15]) ring(c,0,0,r,'rgba(160,104,30,.5)',.012); disc(c,.012,.018,.13,'rgba(110,64,10,.45)'); disc(c,0,0,.125,'#8e1f47'); disc(c,0,0,.1,'#f7dc94'); disc(c,-.02,-.025,.06,'#fff0c0'); c.save(); c.rotate(.6); oval(c,.15,.03,.055,.024,.4,'#c93d70'); oval(c,.15,-.03,.055,.024,-.4,'#c93d70'); c.restore(); }

function paintBase(c,r){ const G=r.G, L=LOOKS[G.id]||LOOKS.a, q=rng(G.id.charCodeAt(0)), me=r.w==='A'?TEAL:RASP; c.save(); c.lineJoin='round';
  for(let i=1;i<=7;i++){ c.save(); c.translate(.075*i,.105*i); trace(c,r.loops,-PAR+.02,.1); c.fillStyle=`rgba(38,32,54,${.05+(7-i)*.006})`; c.fill(); c.restore(); }                                       // the house's shadow on the street
  trace(c,r.loops,-PAR,.12); c.fillStyle=tint(L.joint,-.42); c.fill(); trace(c,r.loops,-PAR+.025,.12); c.fillStyle=L.wall; c.fill();
  c.save(); trace(c,r.loops,-PAR+.025,.12); c.clip(); c.translate(-.022,-.03); trace(c,r.loops,-PAR+.02,.12); c.strokeStyle='rgba(120,84,60,.4)'; c.lineWidth=.05; c.stroke(); c.restore();
  trace(c,r.loops,-PAR*.52,.12); c.strokeStyle=tint(me,-.35); c.lineWidth=.17; c.stroke(); c.strokeStyle=me; c.lineWidth=.135; c.stroke(); c.save(); c.translate(-.012,-.016); c.strokeStyle=tint(me,.38); c.lineWidth=.035; c.stroke(); c.restore(); c.setLineDash([.022,.228]); c.strokeStyle='rgba(255,250,236,.9)'; c.lineWidth=.14; c.stroke(); c.setLineDash([]);     // a row of glazed tiles in the gardener's colour
  trace(c,r.loops,-.035,.05); c.fillStyle=tint(L.joint,-.35); c.fill(); trace(c,r.loops,0,.05); c.fillStyle=L.joint; c.fill();
  c.save(); trace(c,r.loops,0,.05); c.clip();
  for(const x of G.cells){ const [a,b]=rc(x), v=((a+b)%2?-.05:.07)+q(.035,-.035), f=tint(L.pave,v); 
    if(L.wood){ const up=(a+b)%2; c.fillStyle=tint(L.pave,-.18); c.fillRect(b+.018,a+.018,.964,.964); for(let i=0;i<4;i++){ c.fillStyle=tint(L.pave,q(.14,-.04)); if(up) c.fillRect(b+.03+i*.238,a+.025,.222,.95); else c.fillRect(b+.025,a+.03+i*.238,.95,.222); c.fillStyle='rgba(90,60,30,.6)'; const m=.141+i*.238; for(const e of [.1,.9]) disc(c,b+(up?m:e),a+(up?e:m),.014,'rgba(90,60,30,.6)'); } continue; }
    box(c,b+.022,a+.022,.956,.956,tint(f,-.13),.05); box(c,b+.022,a+.022,.932,.93,tint(f,.42),.05); box(c,b+.04,a+.042,.914,.912,f,.045);
    for(let i=0;i<3;i++) oval(c,b+q(.85,.15),a+q(.85,.15),q(.16,.05),q(.07,.03),q(3),rgba(tint(f,q()<.5?-.2:.3),.2)); if(q()<.14){ c.strokeStyle=rgba(tint(L.joint,-.25),.55); c.lineWidth=.012; const x0=b+q(.8,.2), y0=a+.04; c.beginPath(); c.moveTo(x0,y0); c.lineTo(x0+q(.12,-.12),y0+q(.25,.12)); c.lineTo(x0+q(.2,-.2),y0+q(.5,.3)); c.stroke(); } if(q()<.12) for(let i=0;i<4;i++) disc(c,b+.03+q(.09),a+.95-q(.12),q(.035,.015),'rgba(112,142,70,.6)'); }
  for(const [w,al] of [[.34,.07],[.22,.1],[.12,.14]]){ c.save(); c.translate(.045,.06); trace(c,r.loops,0,.05); c.strokeStyle=`rgba(74,40,24,${al})`; c.lineWidth=w; c.stroke(); c.restore(); } c.restore();
  const S=G.solid.map(rc); if(S.length===9) court(c,S[0][1],S[0][0],3); else if(S.length===2) chimney(c,S[0][1],S[0][0],1,2); else for(const [a,b] of S) (G.id==='c'?dome:G.id==='b'?tank:G.id==='h'?skylight:chimney)(c,b,a,1,1);
  const top=r.props; c.save(); c.translate(top[0],top[1]); (r.w==='A'?can:hat)(c); c.restore(); c.restore(); }
function paintTinyBase(c,r){ const G=r.G, L=LOOKS[G.id]||LOOKS.a, me=r.w==='A'?TEAL:RASP; c.save(); for(let i=1;i<=4;i++){ c.save(); c.translate(.12*i,.17*i); trace(c,r.loops,-PAR,.1); c.fillStyle='rgba(38,32,54,.1)'; c.fill(); c.restore(); }
  trace(c,r.loops,-PAR-.06,.12); c.fillStyle='#fffaf0'; c.fill(); trace(c,r.loops,-PAR+.06,.12); c.fillStyle=me; c.fill(); trace(c,r.loops,-.03,.05); c.fillStyle=tint(L.joint,-.1); c.fill();
  for(const x of G.cells){ const [a,b]=rc(x); c.fillStyle=tint(L.pave,(a+b)%2?0:.22); c.fillRect(b+.03,a+.03,.94,.94); }
  const S=G.solid.map(rc); if(S.length===9){ c.fillStyle='#8a6a48'; c.fillRect(S[0][1]+.1,S[0][0]+.1,2.8,2.8); disc(c,S[0][1]+1.6,S[0][0]+1.6,.8,'#4a8f3e'); } else for(const [a,b] of S){ c.fillStyle='#7a3a28'; if(G.id==='c'||G.id==='b'){ disc(c,b+.5,a+.5,.46,G.id==='c'?'#2f7468':'#6b4526'); disc(c,b+.45,a+.45,.3,G.id==='c'?'#9bdac6':'#c99561'); } else if(G.id==='h'){ c.fillRect(b+.06,a+.06,.88,.88); c.fillStyle='#a9dbe4'; c.fillRect(b+.2,a+.2,.6,.6); } else { c.fillRect(b+.06,a+.06,.88,.88); c.fillStyle='#d5744a'; c.fillRect(b+.18,a+.18,.64,.64); disc(c,b+.5,a+.5,.17,'#26120e'); } } c.restore(); }

// ---------- the town below: painted once for a window, a few milliseconds per frame ----------
const CLAY = ['#d98d60','#cf7b50','#e3a274','#c56f4a','#dd9468','#b9684a'], hitR = (a,b,g) => a[0]<b[0]+b[2]+g&&b[0]<a[0]+a[2]+g&&a[1]<b[1]+b[3]+g&&b[1]<a[1]+a[3]+g;
function house(c,x,y,w,h,col,u,q){ const quad=(p,f)=>{ c.fillStyle=f; c.beginPath(); p.forEach(([a,b],i)=>i?c.lineTo(a,b):c.moveTo(a,b)); c.closePath(); c.fill(); }; for(let i=1;i<6;i++){ c.fillStyle='rgba(44,38,60,.075)'; c.fillRect(x+i*1.7*u,y+i*2.3*u,w,h); } box(c,x-1.5*u,y-1.5*u,w+3*u,h+3*u,'#fff1d9',2*u);
  if(q()<.2){ box(c,x,y,w,h,'#c9a77c',1); box(c,x+2*u,y+2*u,w-4*u,h-4*u,q()<.5?'#efdcb8':'#e8cdb0',1); c.fillStyle='rgba(90,50,30,.16)'; c.fillRect(x+2*u,y+2*u,w-4*u,3*u); c.fillRect(x+2*u,y+2*u,3*u,h-4*u); parasol(c,x+w*q(.68,.36),y+h*q(.66,.4),min(w,h)*.22,q()<.5?'#e8604c':'#2d9b98',q); for(let i=0;i<4;i++){ const a=x+w*(.14+.24*i), b=y+h-6*u; disc(c,a,b,3*u,'#b8623c'); disc(c,a,b,2.3*u,'#5c9a48'); } return; }
  const lie=w>=h, m=(lie?h:w)/2, A=[x,y], B=[x+w,y], C=[x+w,y+h], D=[x,y+h], P=lie?[x+m,y+m]:[x+m,y+m], Q=lie?[x+w-m,y+m]:[x+m,y+h-m];
  if(lie){ quad([A,B,Q,P],tint(col,.16)); quad([D,C,Q,P],tint(col,-.12)); quad([A,P,D],tint(col,.05)); quad([B,Q,C],tint(col,-.2)); } else { quad([A,P,Q,D],tint(col,.16)); quad([B,P,Q,C],tint(col,-.14)); quad([A,B,P],tint(col,.08)); quad([D,C,Q],tint(col,-.2)); }
  c.strokeStyle='rgba(96,36,18,.17)'; c.lineWidth=.8*u; for(let i=1;i*3.6*u<m;i++){ const d=i*3.6*u; c.strokeRect(x+d,y+d,w-2*d,h-2*d); } c.strokeStyle=tint(col,.4); c.lineWidth=1.5*u; line(c,P[0],P[1],Q[0],Q[1]); c.lineWidth=.9*u; for(const [a,b] of lie?[[A,P],[D,P],[B,Q],[C,Q]]:[[A,P],[B,P],[D,Q],[C,Q]]) line(c,a[0],a[1],b[0],b[1]);
  if(q()<.6){ const a=x+w*q(.78,.2), b=y+h*q(.75,.25), z=4*u; c.fillStyle='rgba(50,24,20,.3)'; c.fillRect(a+1.5*u,b+2*u,z*1.5,z); c.fillStyle='#f3e0c4'; c.fillRect(a,b,z*1.5,z); c.fillStyle='#5a3226'; c.fillRect(a+1.3*u,b+1.2*u,z*.4,z*.4); c.fillRect(a+3.6*u,b+1.2*u,z*.4,z*.4); } }
function parasol(c,x,y,r,f,q){ for(let i=1;i<4;i++) disc(c,x+r*.12*i,y+r*.16*i,r,'rgba(50,30,30,.09)'); const o=q(TAU); for(let i=0;i<8;i++){ c.fillStyle=i%2?'#fff6e4':f; c.beginPath(); c.moveTo(x,y); c.arc(x,y,r,o+i*TAU/8,o+(i+1)*TAU/8); c.fill(); } c.fillStyle=glow(c,x-r*.3,y-r*.35,r*1.5,[[0,'rgba(255,255,255,.35)'],[.5,'rgba(255,255,255,0)'],[1,'rgba(60,20,20,.25)']]); c.beginPath(); c.arc(x,y,r,0,TAU); c.fill(); disc(c,x,y,r*.09,'#8a5a36'); }
const GREENS = [['#3f7a45','#5f9d52','#8fc070'],['#567f4c','#7ba160','#a9c480'],['#2f6b4c','#4c8d60','#7bb583'],['#6a8a4e','#93ad68','#c2d08e']];
function* paintTown(c,w,h,keep,homes,seed,top){ const q=rng(seed+41), u=clamp(min(w,h)/390,.85,1.8), done=[];
  c.fillStyle='#e6d5b4'; c.fillRect(-20,-20,w+40,h+40); const z=Math.round(26*u), pat=mk(z*2*2,z*2*2), g=pat.getContext('2d'); g.scale(2,2); g.fillStyle='#d8c39d'; g.fillRect(0,0,z*2,z*2); const n=6, st=z*2/n; for(let i=0;i<n;i++) for(let j=-1;j<n;j++){ const x=j*st+(i%2?st/2:0), y=i*st; rrect(g,x+.7*u,y+.7*u,st-1.4*u,st-1.4*u,st*.3); g.fillStyle=tint('#ead9b8',q(.12,-.09)); g.fill(); if(x+st>z*2||x<0){ rrect(g,x+(x<0?z*2:-z*2)+.7*u,y+.7*u,st-1.4*u,st-1.4*u,st*.3); g.fill(); } }
  const p=c.createPattern(pat,'repeat'); c.save(); c.scale(.5,.5); c.fillStyle=p; c.fillRect(-40,-40,w*2+80,h*2+80); c.restore(); drop(pat); yield;
  // green corners and gardens
  for(let i=0;i<w*h/15000;i++){ const x=q(w), y=q(h), r=q(58,28)*u, l=[]; for(let j=0;j<7;j++){ const t=j*TAU/7+i, d=r*q(1.15,.75); l.push([x+cos(t)*d*1.15,y+sin(t)*d*.85]); } const m=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2], s=m(l[6],l[0]); c.beginPath(); c.moveTo(s[0],s[1]); for(let j=0;j<7;j++){ const e=m(l[j],l[(j+1)%7]); c.quadraticCurveTo(l[j][0],l[j][1],e[0],e[1]); } c.closePath(); c.fillStyle=i%3?'#bccb8b':'#aabf7c'; c.fill(); c.strokeStyle='rgba(255,250,226,.55)'; c.lineWidth=1.6*u; c.stroke();
    c.save(); c.clip(); c.strokeStyle='rgba(104,140,66,.4)'; c.lineWidth=.9*u; for(let j=0;j<r*.8;j++){ const a=x+q(r*1.2,-r*1.2), b=y+q(r,-r); line(c,a,b,a+1.3*u,b-3*u); } c.restore(); } yield;
  // the sea, where there is room above
  const sh=top>70?min(top*.5,h*.15):0; if(sh){ const shore=d=>{ c.beginPath(); c.moveTo(-20,-20); c.lineTo(w+20,-20); for(let x=w+20;x>=-20;x-=12) c.lineTo(x,sh+d+sin(x*.021+seed)*7*u+sin(x*.052)*3*u); c.closePath(); }; shore(16*u); c.fillStyle='#f6e6bd'; c.fill(); shore(5*u); c.fillStyle='#fffdf2'; c.fill(); shore(2*u); const s=c.createLinearGradient(0,-10,0,sh); s.addColorStop(0,'#3f9fb5'); s.addColorStop(.7,'#6fc0c4'); s.addColorStop(1,'#a8e0d2'); c.fillStyle=s; c.fill(); c.strokeStyle='rgba(255,255,255,.5)'; c.lineCap='round'; c.lineWidth=1.3*u; for(let i=0;i<w/16;i++){ const x=q(w), y=q(sh*.8), l=q(9,4)*u; c.beginPath(); c.moveTo(x,y); c.quadraticCurveTo(x+l/2,y-2.5*u,x+l,y); c.stroke(); }
    for(let i=0;i<max(2,w/260);i++){ const x=q(w*.92,w*.08), y=q(sh*.7,sh*.18), t=q(.5,-.5)+(i%2?Math.PI:0), l=13*u; c.save(); c.translate(x,y); c.rotate(t); oval(c,2*u,4*u,l,l*.36,0,'rgba(20,70,90,.25)'); c.fillStyle='#8a4a2a'; c.beginPath(); c.moveTo(-l,-l*.26); c.quadraticCurveTo(l*.5,-l*.45,l*1.1,0); c.quadraticCurveTo(l*.5,l*.45,-l,l*.26); c.fill(); c.fillStyle='#e8c08a'; c.beginPath(); c.moveTo(-l*.8,-l*.15); c.quadraticCurveTo(l*.4,-l*.28,l*.8,0); c.quadraticCurveTo(l*.4,l*.28,-l*.8,l*.15); c.fill(); c.fillStyle='rgba(20,60,80,.18)'; c.beginPath(); c.moveTo(l*.75,l*.12); c.quadraticCurveTo(0,l*.75,-l*.75,l*.3); c.fill(); c.fillStyle='#fffdf4'; c.beginPath(); c.moveTo(l*.8,0); c.quadraticCurveTo(0,l*.5,-l*.72,l*.1); c.quadraticCurveTo(0,l*.12,l*.8,0); c.fill(); disc(c,l*.12,l*.03,l*.07,'#6b3a1e'); c.restore(); } done.push([-20,-20,w+40,sh+40*u]); } yield;
  for(let i=0;i<420;i++){ const lie=q()<.55, a=q(96,52)*u, b=q(66,40)*u, R=[q(w+30,-50),q(h+30,-50),lie?a:b,lie?b:a]; if(keep.some(k=>hitR(R,k,7*u))||done.some(k=>hitR(R,k,(i%3?9:14)*u))) continue; done.push(R); house(c,R[0],R[1],R[2],R[3],CLAY[Math.floor(q(5.99))],u,q); if(done.length%4===0) yield; } yield;
  for(let i=0;i<520;i++){ const r=q(17,7)*u, x=q(w),y=q(h), R=[x-r,y-r,2*r,2*r]; if(homes.some(k=>hitR(R,k,1))||done.some(k=>hitR(R,k,1.5*u))) continue; done.push([x-r*.8,y-r*.8,1.6*r,1.6*r]); for(let j=1;j<4;j++) disc(c,x+r*.16*j,y+r*.22*j,r*.98,'rgba(44,44,50,.09)'); if(i%13===4) parasol(c,x,y,r*.8,['#e8604c','#2d9b98','#f0a818'][i%3],q); else canopy(c,x,y,r,GREENS[Math.floor(q(3.99))],q); if(done.length%7===0) yield; }
  c.fillStyle='rgba(255,246,228,.2)'; c.fillRect(-20,-20,w+40,h+40); }

// ---------- what is shown ----------
let cv=null, ctx=null, still=false, onMove=()=>{}, qual='auto', ratio=1, CW=0, CH=0, OX=0, OY=0, paused=false;
let FR=null, who='A', atHome=false, homeT=0, clock=null;
const roof = w => ({w,id:null,G:null,loops:[],lamps:[],props:[0,0],T:{x:0,y:0,s:10},beds:[],pots:[],weeds:0,keys:[],sig:'',hold:new Set(),hi:null,hs:0,baked:null,lo:null,ls:0,loSig:'',tops:[],hives:[],full:new Set(),gone:null});
let R = {A:roof('A'),B:roof('B')};
const both = [()=>R.A,()=>R.B], now = () => clock==null?performance.now():clock;
const spotKey = b => 'b'+b.id+','+b.o+','+b.c;

function setRoof(r,id){ if(r.id===id) return false; const G=r.G=E.geo(id); r.id=id; r.keys=[]; r.gone=null; const all=[...G.cells,...G.solid].map(rc); r.loops=outline(all); r.sig=''; r.baked=null; r.loSig='';
  r.lamps=[]; let off=0; for(const l of r.loops) for(let i=0;i<l.length;i++){ const a=l[(i+l.length-1)%l.length], b=l[i], d=b.in, len=abs(b.r-a.r)+abs(b.k-a.k), nx=-DX[(d+1)%4]*PAR*.52, ny=-DY[(d+1)%4]*PAR*.52; for(;off<len;off+=.75) r.lamps.push([a.k+DX[d]*off+nx,a.r+DY[d]*off+ny]); off-=len; }
  const row=min(...all.map(x=>x[0])), k0=min(...all.filter(x=>x[0]===row).map(x=>x[1])), k1=max(...all.filter(x=>x[0]===row).map(x=>x[1])); r.props=r.w==='A'?[k0-.17,row-.17]:[k1+1.17,row-.17]; return true; }
function setGarden(r,beds,pots,weeds){ const sig=beds.map(spotKey).join(';')+'|'+pots.join()+'|'+weeds; if(sig===r.sig) return false; const was=r.keys; r.sig=sig; r.beds=beds.map(b=>({id:b.id,o:b.o,c:b.c})); r.pots=pots.slice(); r.weeds=weeds;
  const l=r.beds.map(spotKey), full=new Set(pots); for(const c of pots) l.push('p'+c); for(const b of beds) for(const c of E.cellsAt(b.id,b.o,b.c)||[]) full.add(c); if(weeds) for(const c of r.G.cells) if(!full.has(c)) l.push('w'+weeds+','+c); r.keys=l; r.full=full;
  const lost=was.filter(k=>k[0]!=='w'&&!l.includes(k)); if(lost.length&&lost.length<4) r.gone=lost; return true; }
const wanted = r => r.hold.size?r.keys.filter(k=>!r.hold.has(k)&&!(k[0]==='w'&&r.hold.has('w'))):r.keys;
function paintItem(c,r,key){ const [a,o,p]=key.slice(1).split(',').map(Number); stats.items++; c.save();
  if(key[0]==='b'){ const [y,x]=rc(p); c.translate(x,y); paintBed(c,a,o); } else { const cell=key[0]==='p'?a:o, [y,x]=rc(cell), q=rng(cell+7), M=c.getTransform(); if(key[0]==='p') put(c,M,'pot',x+.5,y+.5,.96,0); else { const [u,v]=weedAt(cell,a); put(c,M,weedOf(cell,a),x+u,y+v,a>1?.98:.95,q(TAU)); } } c.restore(); }
const weedAt = (cell,big) => { const q=rng(cell+91), d=big>1?.04:.2; return [.5+q(d,-d),.5+q(d,-d)]; };
const weedOf = (cell,big) => 'w'+(big>1?[0,2,1,0,1,2,0][(cell*5+(cell>>2))%7]:3+(cell*7+(cell>>3))%2);
// Bring a roof's layer up to date. Something new is painted on top; anything taken away means painting the roof again.
function bake(r){ if(!r.G) return; const G=r.G, want=wanted(r), wpx=Math.round((G.w+PADL+PADR)*r.hs), hpx=Math.round((G.h+PADL+PADR)*r.hs); let c;
  if(!r.hi||r.hi.width!==wpx||r.hi.height!==hpx||!r.baked||r.baked.some(k=>!want.includes(k))){ if(r.hi&&(r.hi.width!==wpx||r.hi.height!==hpx)) r.hi=drop(r.hi); r.hi=r.hi||mk(wpx,hpx); c=r.hi.getContext('2d'); c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,wpx,hpx); sheet(r.hs,true); c.setTransform(r.hs,0,0,r.hs,Math.round(PADL*r.hs),Math.round(PADL*r.hs)); paintBase(c,r); r.baked=[]; stats.built++; }
  else { c=r.hi.getContext('2d'); sheet(r.hs); c.setTransform(r.hs,0,0,r.hs,Math.round(PADL*r.hs),Math.round(PADL*r.hs)); }
  const had=new Set(r.baked); for(const k of want) if(!had.has(k)) paintItem(c,r,k); r.baked=want.slice(); r.tops=[]; r.hives=[];
  for(const k of want) if(k[0]==='b'){ const [id,o,p]=k.slice(1).split(',').map(Number), B=laid(id,o), [y,x]=rc(p); for(const f of B.fl) if(f.top) r.tops.push([f.n,x+f.x,y+f.y,f.z,f.t]); for(const h of B.hv) r.hives.push([x+h.x,y+h.y]); } }
const stale = r => !!r.G&&(!r.hi||!r.baked||r.hi.width!==Math.round((r.G.w+PADL+PADR)*r.hs)||r.baked.length!==wanted(r).length||wanted(r).some((k,i)=>r.baked[i]!==k)&&(()=>{ const s=new Set(r.baked); return wanted(r).some(k=>!s.has(k)); })());
function bakeTiny(r){ const G=r.G, sig=[r.id,r.ls,wanted(r).join(';')].join('/'); if(!r.ls||sig===r.loSig) return; r.loSig=sig; const wpx=Math.round((G.w+PADL+PADR)*r.ls), hpx=Math.round((G.h+PADL+PADR)*r.ls); if(r.lo&&(r.lo.width!==wpx||r.lo.height!==hpx)) r.lo=drop(r.lo); r.lo=r.lo||mk(wpx,hpx); const c=r.lo.getContext('2d'); c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,wpx,hpx); c.setTransform(r.ls,0,0,r.ls,Math.round(PADL*r.ls),Math.round(PADL*r.ls)); paintTinyBase(c,r);
  for(const k of wanted(r)){ const [a,o,p]=k.slice(1).split(',').map(Number); c.save(); if(k[0]==='b'){ const [y,x]=rc(p); c.translate(x,y); paintTiny(c,a,o); } else { const [y,x]=rc(k[0]==='p'?a:o); if(k[0]==='p'){ disc(c,x+.5,y+.5,.42,'#7c3717'); disc(c,x+.5,y+.5,.34,'#dd8152'); disc(c,x+.5,y+.5,.22,'#7cc4a4'); } else { disc(c,x+.5,y+.55,a>1?.32:.2,'#6d8f38'); if(a>1) disc(c,x+.5,y+.5,.14,'#f2e23a'); } } c.restore(); } }

// ---------- where everything is ----------
const frameNow = () => FR||{x:OX+CW*.02,y:OY+CH*.12,w:CW*.96,h:CH*.6,wide:CW>CH};
// Where both roofs come to rest when `look` is looked at: {A:{x,y,s},B:{..},big}
function places(look){ const f=frameNow(), S=o=>max(3,Math.floor(o*ratio))/ratio, sx=x=>OX+Math.round((x-OX)*ratio)/ratio, sy=y=>OY+Math.round((y-OY)*ratio)/ratio, res={};
  const dim=r=>[r.G.w+2*PAR,r.G.h+2*PAR], put2=(r,cx,cy,s)=>{ res[r.w]={x:sx(cx-r.G.w*s/2),y:sy(cy-r.G.h*s/2),s}; }, [aw,ah]=dim(R.A), [bw,bh]=dim(R.B);
  if(look==='home'){ const wide=f.w>f.h*1.15; let s; if(wide){ s=S(min(f.w*.47/max(aw,bw),f.h*.94/max(ah,bh))); put2(R.A,f.x+f.w*.26,f.y+f.h*.5,s); put2(R.B,f.x+f.w*.74,f.y+f.h*.5,s); } else { s=S(min(f.w*.66/max(aw,bw),f.h*.475/max(ah,bh))); put2(R.A,f.x+f.w*.03+aw*s/2,f.y+f.h*.02+ah*s/2,s); put2(R.B,f.x+f.w*.97-bw*s/2,f.y+f.h*.98-bh*s/2,s); } res.big=s; return res; }
  if(f.wide||look==='both'){ const m=clamp(f.w*.012,4,18), s=S(min((f.w/2-1.5*m)/max(aw,bw),(f.h-2*m)/max(ah,bh))), gap=min(f.w/2,max(aw,bw)*s+3*m+(f.w/2-max(aw,bw)*s-1.5*m)*.7); put2(R.A,f.x+f.w/2-gap/2,f.y+f.h/2,s); put2(R.B,f.x+f.w/2+gap/2,f.y+f.h/2,s); res.big=s; return res; }
  const [n,o]=look==='B'?[R.B,R.A]:[R.A,R.B], [nw,nh]=dim(n), [ow,oh]=dim(o), m=clamp(f.w*.015,3,12), v=clamp(f.h*.008,2,8), gap=clamp(f.h*.028,8,26), least=clamp(f.h*.165,50,130);
  const s=S(min((f.w-2*m)/nw,(f.h-least-gap-2*v)/nh)), room=f.h-nh*s-2*v-gap, z=S(min(room/oh,s*.44,(f.w*.6)/ow)), spare=max(0,f.h-2*v-gap-nh*s-oh*z);
  put2(o,f.x+f.w/2,f.y+v+spare*.35+oh*z/2,z); put2(n,f.x+f.w/2,f.y+f.h-v-spare*.3-nh*s/2,s); res.big=s; res.small=z; return res; }
let glide=null;
const scene = () => atHome?'home':who;
function aim(jump){ if(!cv||!R.A.G||!R.B.G) return; const to=places(scene()), mid=(r,p)=>({x:p.x+r.G.w*p.s/2,y:p.y+r.G.h*p.s/2,s:p.s});
  const hs=max(6,Math.round((atHome?to.big:places(who==='both'?'A':who).big)*ratio)); for(const g of both){ const r=g(); if(r.hs!==hs){ r.hs=hs; r.baked=null; } const z=to[r.w].s*ratio; if(z<hs*.42){ if(r.ls!==Math.round(z)){ r.ls=Math.round(z); r.loSig=''; } } else if(!r.ls&&!frameNow().wide&&!atHome){ const p=places(who==='B'?'A':'B')[r.w].s*ratio; if(p<hs*.42) r.ls=Math.round(p); } }
  const there=!glide&&both.every(g=>{ const r=g(), p=to[r.w]; return abs(p.x-r.T.x)+abs(p.y-r.T.y)+abs(p.s-r.T.s)<.01; });
  if(there||jump||still){ glide=null; for(const g of both){ const r=g(); r.T=to[r.w]; } dirty=true; kick(); onMove(); }
  else if(glide&&glide.keep) Object.assign(glide,{to,end:{A:mid(R.A,to.A),B:mid(R.B,to.B)}});          // the frame changed on the way: the same glide, another place to land
  else glide={t:now(),to,from:{A:mid(R.A,R.A.T),B:mid(R.B,R.B.T)},end:{A:mid(R.A,to.A),B:mid(R.B,to.B)},swap:(R.A.T.s-R.B.T.s)*(to.A.s-to.B.s)<0};
  askTown(); kick(); }
function stepGlide(t){ const u=clamp((t-glide.t)/GLIDE,0,1), p=ease(u); if(u>=1){ R.A.T=glide.to.A; R.B.T=glide.to.B; glide=null; return true; }
  for(const g of both){ const r=g(), a=glide.from[r.w], b=glide.end[r.w], s=a.s*Math.pow(b.s/a.s,p), side=glide.swap?sin(p*Math.PI)*frameNow().w*.235*(r.w==='A'?-1:1):0; r.T={x:lerp(a.x,b.x,p)+side-r.G.w*s/2,y:lerp(a.y,b.y,p)-r.G.h*s/2,s}; } return true; }
const drawOrder = () => { const l=[R.A,R.B].sort((a,b)=>a.T.s-b.T.s); if(abs(R.A.T.s-R.B.T.s)<.01&&who==='A') l.reverse(); return l; };

// ---------- the town picture ----------
let town=null, job=null;                                 // town: {c, k: its pixels per CSS pixel, m: margin, key, rects}
function askTown(){ if(!cv) return; const L=atHome?['home']:frameNow().wide?['both']:['A','both'], rects=[], pad=(r,p)=>[p.x-OX-PAR*p.s,p.y-OY-PAR*p.s,(r.G.w+2*PAR)*p.s,(r.G.h+2*PAR)*p.s];
  for(const l of L){ const p=places(l); rects.push(pad(R.A,p.A),pad(R.B,p.B)); } const key=[CW,CH,R.A.id,R.B.id,atHome].join(), cur=job||town;
  if(cur&&cur.key===key&&cur.rects.every((a,i)=>a.every((v,j)=>abs(v-rects[i][j])<14))) return; if(job) drop(job.c);
  const m=16, k=min(ratio,1.6,Math.sqrt(BGPX*(qual==='high'?1.5:1)/((CW+2*m)*(CH+2*m)))), c=mk((CW+2*m)*k,(CH+2*m)*k), g=c.getContext('2d'); g.setTransform(k,0,0,k,m*k,m*k);
  const small=atHome||frameNow().wide?rects:rects.slice(1); job={c,k,m,key,rects,run:paintTown(g,CW,CH,rects,small,R.A.id.charCodeAt(0)*3+R.B.id.charCodeAt(0),min(...rects.map(r=>r[1])))}; stats.scenes++; }
function stepTown(ms){ const t=performance.now(); let d; do d=job.run.next(); while(!d.done&&performance.now()-t<ms); if(!d.done) return; if(town) drop(town.c); town=job; town.run=null; job=null; dirty=true; }

// ---------- the light of the day ----------
const SKY = [[0,[245,250,255],[226,239,255]],[.22,[252,254,255],[238,245,255]],[.42,[255,255,250],[251,249,246]],[.66,[255,251,234],[251,238,218]],[1,[255,233,196],[246,198,164]]], DUSK = [[142,134,196],[104,100,168]], LIT = [[218,196,186],[252,226,190]];
const L = {a:[0,0],b:[0,0],t:0,d:1};                      // [how far the summer is, dusk]
const lightNow = t => { const p=ease(clamp((t-L.t)/L.d,0,1)); return [lerp(L.a[0],L.b[0],p),lerp(L.a[1],L.b[1],p)]; };
function setLight(d,k,ms){ if(L.b[0]===d&&L.b[1]===k) return; const t=now(); L.a=ms?lightNow(t):[d,k]; L.b=[d,k]; L.t=t; L.d=ms||1; if(!ms) L.t=t-2; kick(); }
const skyMix = (li,j,to) => { let i=1; while(i<SKY.length-1&&li[0]>SKY[i][0]) i++; const a=SKY[i-1], b=SKY[i], p=clamp((li[0]-a[0])/(b[0]-a[0]),0,1); return 'rgb('+a[j+1].map((v,n)=>Math.round(lerp(lerp(v,b[j+1][n],p),to[j][n],li[1]))).join()+')'; };
function skyFill(c,li){ const g=c.createLinearGradient(0,0,CW*.8,CH); g.addColorStop(0,skyMix(li,0,DUSK)); g.addColorStop(1,skyMix(li,1,DUSK)); return g; }

// ---------- highlights and the bed in hand ----------
let marks=[], markKey='[]', ghost_=null;
const TONE = {hint:['#ffc62e','#fff0b0','#8a5200'],good:['#5ccc4c','#dcffc8','#1d5a1c'],bad:['#e8402f','#ffd2c4','#6e120c'],wish:['#a26cf2','#ecdcff','#43207c'],weeds:['#a7ad2e','#f3f3b4','#4b5212']};
function glowSquares(c,loops,k,a,planted){ const [f,h,d]=TONE[k]||TONE.hint; c.save(); c.lineJoin='round'; c.globalAlpha=a; trace(c,loops,.04,.2); c.fillStyle=rgba(f,planted?.08:k==='weeds'?.26:.34); c.fill(); if(k==='weeds') c.setLineDash([.2,.13]); c.lineCap='butt'; c.strokeStyle=rgba(d,.75); c.lineWidth=.13; c.stroke(); c.strokeStyle=f; c.lineWidth=.085; c.stroke(); c.strokeStyle=rgba(h,.95); c.lineWidth=.026; c.stroke(); c.restore(); }
const CELL = [[0,0]], shapeOf = g => g.id==='pot'?{h:1,w:1,cells:CELL,loops:outline(CELL)}:laid(g.id,g.o||0);
function ghostAim(g){ const s=shapeOf(g), r=R[g.w]; if(g.c!=null){ const [a,b]=rc(g.c); return [b+s.w/2,a+s.h/2]; } return [(g.x-r.T.x)/r.T.s,(g.y-r.T.y)/r.T.s]; }
function ghostNow(t){ const G=ghost_; if(G.g.c==null&&!G.free0){ const p=clamp((t-G.t)/GHOST,0,1), to=ghostAim(G.g); return [lerp(G.from[0],to[0],out(p)),lerp(G.from[1],to[1],out(p))]; } if(G.g.c==null) return ghostAim(G.g); const p=out(clamp((t-G.t)/GHOST,0,1)); return [lerp(G.from[0],G.to[0],p),lerp(G.from[1],G.to[1],p)]; }
function drawGhost(c,t){ const G=ghost_, g=G.g, r=R[g.w], T=r.T, s=shapeOf(g), pos=ghostNow(t), born=still?1:clamp((t-G.born)/130,0,1), u=still?1:clamp((t-G.turnT)/TURN,0,1), a=G.ang*(1-out(u)), fx=G.flip?lerp(-1,1,ease(u)):1, k=(T.s*ratio), X=(T.x-OX)*ratio, Y=(T.y-OY)*ratio;
  if(g.c!=null){ const [y,x]=rc(g.c), p=out(clamp((t-G.t)/GHOST,0,1)); c.setTransform(k,0,0,k,X+(x+(pos[0]-G.to[0])*(still?0:1))*k,Y+(y+(pos[1]-G.to[1])*(still?0:1))*k); const [f,h,d]=TONE[g.ok?'good':'bad']; c.save(); c.lineJoin='round'; trace(c,s.loops,-.03,.16); c.fillStyle=rgba(f,.5); c.fill(); if(!g.ok){ c.save(); c.clip(); c.strokeStyle=rgba(h,.5); c.lineWidth=.07; for(let i=-6;i<8;i++) line(c,i*.36-.5,-.5,i*.36+6,6); c.restore(); } trace(c,s.loops,-.06,.16); c.strokeStyle=rgba(d,.6); c.lineWidth=.17; c.stroke(); c.strokeStyle=f; c.lineWidth=.115; c.stroke(); c.strokeStyle=rgba(h,.95); c.lineWidth=.035; c.stroke(); c.restore(); }
  const lift=lerp(.02,.15,out(born)), z=lerp(1,1.035,out(born)); c.setTransform(k,0,0,k,X+pos[0]*k,Y+pos[1]*k); c.rotate(a); c.scale(fx*z,z); c.translate(-s.w/2,-s.h/2);
  const drop2=(dx,dy,al)=>{ c.save(); const q=cos(-a), w=sin(-a); c.translate((dx*q-dy*w)/(fx||.01),dx*w+dy*q); trace(c,s.loops,.05,.2); c.fillStyle=`rgba(24,18,30,${al})`; c.fill(); c.restore(); }; if(abs(fx)>.05){ for(let i=0;i<4;i++) drop2(.02+i*.022,.02+i*.03,.1); }
  const q=cos(-a), w=sin(-a), dx=-.03, dy=-lift; c.translate(abs(fx)<.05?0:(dx*q-dy*w)/fx,dx*w+dy*q); if(g.id==='pot') put(c,c.getTransform(),'pot',.5,.5,.96,0); else { sheet(r.hs); paintBed(c,g.id,g.o||0); if(g.c!=null&&!g.ok){ trace(c,s.loops,.03,.2); c.fillStyle='rgba(214,40,26,.13)'; c.fill(); } }
  c.setTransform(1,0,0,1,0,0); return u<1||born<1||t-G.t<GHOST; }

// ---------- what happens, acted out ----------
const TIME = {bed:1000,pot:640,rest:950,harvest:1000,wish:1300,gift:900,treat:700,turn:340,undo:340,walk:240,over:2700};
let acts=[];
function done(f){ if(f.over) return; f.over=true; clearTimeout(f.timer); acts=acts.filter(x=>x!==f); for(const k of f.holds||[]) R[f.w].hold.delete(k); if(f.k==='over') for(const g of both) g().hold.delete('w'); dirty=true; kick(); f.ok(); }
// under: before the light of the day, in the squares of roof r. t: ms since the start.
const UNDER = {
  bed(c,f,t){ const B=laid(f.id,f.o), [y,x]=rc(f.c), u=t/230, far=Math.max(...B.fl.map(l=>Math.hypot(l.x-B.cx,l.y-B.cy)))||1, z=u<1?lerp(1.22,1,u*u):1-.035*sin(clamp((t-230)/90,0,1)*Math.PI)+.012*sin(clamp((t-320)/110,0,1)*Math.PI); c.translate(x+B.w/2,y+B.h/2);
    if(t>220&&t<760){ const p=(t-220)/540, M=c.getTransform(); c.globalAlpha=(1-p)*.8; for(let i=0;i<18;i++){ const a=i*TAU/18, e=1/max(abs(cos(a))/(B.w/2),abs(sin(a))/(B.h/2)), d=e*.96+out(p)*.42; put(c,M,'dust',cos(a)*d,sin(a)*d,.6+p*.7,i); } c.globalAlpha=1; c.setTransform(M); }
    c.scale(z,z); c.translate(-B.w/2,-B.h/2); if(u<1){ const h=1-u*u; for(let i=1;i<4;i++){ c.save(); c.translate(.12*h*i,.17*h*i); trace(c,B.loops,.04,.2); c.fillStyle='rgba(24,18,30,.12)'; c.fill(); c.restore(); } c.globalAlpha=clamp(u*4,0,1); }
    paintBed(c,f.id,f.o,(a,b,hive)=>{ const s=(t-300-Math.hypot(a-B.cx,b-B.cy)/far*330-(hive?90:0))/270; return s<=0?0:s>=1?1:max(0,back(s)); }); },
  pot(c,f,t){ const [y,x]=rc(f.c), u=t/210, z=u<1?lerp(1.55,1,u*u):1-.09*sin(clamp((t-210)/110,0,1)*Math.PI)+.04*sin(clamp((t-320)/130,0,1)*Math.PI), M=c.getTransform(); if(t>200){ const p=(t-200)/440; c.globalAlpha=(1-p)*.85; for(let i=0;i<9;i++) put(c,M,'dust',x+.5+cos(i*TAU/9)*(.34+out(p)*.34),y+.5+sin(i*TAU/9)*(.34+out(p)*.34),.45+p*.4,i); c.globalAlpha=1; } if(u<1) put(c,M,'shade',x+.5+(1-u)*.3,y+.5+(1-u)*.4,1.3,0); c.globalAlpha=clamp(u*4,0,1); put(c,M,'pot',x+.5,y+.5,.96*z,0); c.globalAlpha=1; },
  undo(c,f,t){ const p=t/TIME.undo, M=c.getTransform(); for(const key of f.lost||[]){ const [a,o,q]=key.slice(1).split(',').map(Number); c.setTransform(M); c.globalAlpha=(1-p)*(1-p); if(key[0]==='b'){ const [y,x]=rc(q), B=laid(a,o); c.translate(x+B.w/2,y+B.h/2-p*.3); c.scale(1+p*.08,1+p*.08); c.translate(-B.w/2,-B.h/2); paintBed(c,a,o); } else { const [y,x]=rc(a); put(c,M,'pot',x+.5,y+.5-p*.3,.96,0); } } c.globalAlpha=1; },
  over(c,f,t,r){ const M=c.getTransform(), big=r.T.s*ratio>r.hs*.4; if(!big) return; for(const k of r.keys) if(k[0]==='w'){ const cell=+k.split(',')[1], [y,x]=rc(cell), s=(t-450-((cell*37)%100)*11)/330, [u,v]=weedAt(cell,2); put(c,M,weedOf(cell,2),x+u,y+v,.98*(s<=0?0:s>=1?1:max(0,back(s))),rng(cell+7)(TAU)); } }
};
// upon: after the light, so that they shine
const petals = (c,M,r,t,n,seed,cols,box) => { const q=rng(seed); for(let i=0;i<n;i++){ const x=q(box[2],box[0]), y=q(box[3],box[1]), wait=q(500), life=q(1500,1000), p=(t-wait)/life, a=q(TAU), v=q(1.5,.7), col=cols[i%cols.length], z=q(1.3,.8); if(p<=0||p>=1) continue; c.globalAlpha=min(1,p*6,(1-p)*3); put(c,M,'p'+col,x+sin(p*5+a)*.35,y-1+p*v*2,z*(.75+.25*abs(sin(p*7+a))),a+p*5); } c.globalAlpha=1; };
const UPON = {
  harvest(c,f,t,r){ const M=c.getTransform(), l=(f.hv||[]), z=max(1,13/(.4*r.T.s)*.5); l.forEach((h,i)=>{ const p=(t-i*min(70,300/l.length))/650; if(p<=0||p>=1) return; c.globalAlpha=(1-p)*.8; c.setTransform(M); ring(c,h[0],h[1],.3+out(p)*.35,'#ffdf80',.07*(1-p)+.01); c.globalAlpha=min(1,p*7,(1-p)*3.2); put(c,M,'drop',h[0]+sin(p*6+i)*.06,h[1]-out(p)*1.25,z*(p<.25?back(p*4):1),0); if(p>.35) put(c,M,'spark',h[0]+.22,h[1]-out(p)*1.25-.18,z*.7*sin((p-.35)/.65*Math.PI),p*2); }); c.globalAlpha=1; },
  rest(c,f,t,r){ const G=r.G, p=t/TIME.rest, D=G.w+G.h, x=lerp(-3,D+1,ease(p)), M=c.getTransform(); c.save(); trace(c,r.loops,-PAR,.12); c.clip(); c.globalCompositeOperation='lighter'; const g=c.createLinearGradient((x-1.8)/2,(x-1.8)/2,(x+1.8)/2,(x+1.8)/2); g.addColorStop(0,'rgba(255,214,120,0)'); g.addColorStop(.5,'rgba(255,214,120,.5)'); g.addColorStop(.62,'rgba(255,240,200,.32)'); g.addColorStop(1,'rgba(255,214,120,0)'); c.fillStyle=g; c.fillRect(-1,-1,G.w+2,G.h+2); c.restore(); const q=rng(f.n*7+3); for(let i=0;i<9;i++){ const a=q(G.w), b=q(G.h), s=1-abs((a+b-x)/1.6+.6); if(s>0) put(c,M,'spark',a,b,s*1.1,s); } },
  wish(c,f,t,r){ const p=t/TIME.wish, a=min(1,p*6)*min(1,(1-p)*2.4), G=r.G, M=c.getTransform(); c.save(); c.lineJoin='round'; for(const [w,al,s] of [[.75,.16,'#a26cf2'],[.42,.3,'#a26cf2'],[.2,.95,'#8d4fe8'],[.07,1,'#f0e2ff']]){ trace(c,r.loops,-PAR*.6-.1*sin(p*Math.PI),.3); c.globalAlpha=a*al; c.strokeStyle=s; c.lineWidth=w; c.stroke(); } c.restore(); petals(c,M,r,t,34,f.n+r.w.charCodeAt(0),[1,3,4],[0,0,G.w,G.h-1]); },
  gift(c,f,t,r){ const p=t/TIME.gift, G=r.G, M=c.getTransform(), x=G.w/2, y=.9-out(p)*.5, z=(p<.3?max(0,back(p/.3)):1)*max(1.25,26/r.T.s); c.globalAlpha=min(1,(1-p)*4); for(let i=0;i<8;i++) put(c,M,'spark',x+cos(i*TAU/8+p)*z*(.35+out(p)*.5),y+sin(i*TAU/8+p)*z*(.35+out(p)*.5),z*.5*(1-p),i); c.setTransform(M); c.translate(x,y); c.scale(z,z); if(f.g==='jar') jar(c); else if(f.g==='treat') fish(c); else put(c,c.getTransform(),'pot',0,0,.8,0); c.globalAlpha=1; },
  treat(c,f,t,r){ const p=t/TIME.treat, G=r.G, z=max(1,20/r.T.s), x=lerp(-.2,G.w+.2,p); c.globalAlpha=min(1,p*7,(1-p)*7); c.translate(x,-PAR*.6); c.scale(z,z); cat(c,t); c.globalAlpha=1; },
  turn(c,f,t,r){ const p=t/TIME.turn; c.lineJoin='round'; trace(c,r.loops,-PAR-.05-p*.12,.15); c.globalAlpha=sin(p*Math.PI)*.9; c.strokeStyle=r.w==='A'?'#5fe0da':'#ff8fb8'; c.lineWidth=.14; c.stroke(); c.globalAlpha=1; },
  over(c,f,t,r){ if(f.win&&f.win!==r.w) return; petals(c,c.getTransform(),r,t-700,f.win?46:24,9,[0,1,2,3,4],[-.5,-.5,r.G.w+.5,r.G.h-1]); }
};
function jar(c){ disc(c,.04,.05,.3,'rgba(40,20,0,.3)'); rrect(c,-.24,-.2,.48,.46,.12); c.fillStyle='#8a4d05'; c.fill(); rrect(c,-.215,-.175,.43,.41,.1); c.fillStyle='#f7ae1e'; c.fill(); rrect(c,-.18,-.14,.13,.33,.06); c.fillStyle='#ffd977'; c.fill(); rrect(c,-.25,-.29,.5,.13,.05); c.fillStyle='#7c3f1a'; c.fill(); rrect(c,-.23,-.275,.46,.09,.04); c.fillStyle='#d98f58'; c.fill(); rrect(c,-.13,-.03,.26,.15,.03); c.fillStyle='#fff7e2'; c.fill(); disc(c,0,.045,.045,'#f0a818'); }
function fish(c){ c.fillStyle='rgba(40,20,0,.3)'; c.beginPath(); c.ellipse(.03,.05,.26,.13,0,0,TAU); c.fill(); for(const [z,f] of [[1,'#7d4a1c'],[.86,'#eab46c']]){ c.fillStyle=f; c.beginPath(); c.moveTo(-.12*z,0); c.lineTo(-.32*z,-.16*z); c.quadraticCurveTo(-.26*z,0,-.32*z,.16*z); c.closePath(); c.fill(); oval(c,.05,0,.26*z,.15*z,0,f); } disc(c,.19,-.04,.022,'#5a3010'); c.strokeStyle='rgba(125,74,28,.6)'; c.lineWidth=.016; for(const x of [-.04,.04,.12]){ c.beginPath(); c.arc(x-.05,0,.08,-.8,.8); c.stroke(); } }
function cat(c,t){ const s=sin(t*.03)*.05; c.lineCap='round'; oval(c,.03,.06,.34,.13,0,'rgba(30,20,30,.3)'); c.strokeStyle='#5a3418'; c.lineWidth=.1; c.beginPath(); c.moveTo(-.26,0); c.quadraticCurveTo(-.45,s*3,-.58,-.08+s*2); c.stroke(); c.strokeStyle='#e88f3e'; c.lineWidth=.07; c.stroke(); for(const [x,y] of [[.16,.1],[-.18,.1],[.16,-.1],[-.18,-.1]]) disc(c,x+s*(y>0?1:-1)*(x>0?1:-1),y,.05,'#fff3e0'); oval(c,-.02,0,.29,.135,0,'#5a3418'); oval(c,-.02,0,.265,.112,0,'#ee9a48'); c.strokeStyle='#b85f20'; c.lineWidth=.03; for(const x of [-.18,-.08,.02]) line(c,x,-.085,x+.015,.085); c.fillStyle='#5a3418'; for(const y of [-1,1]){ c.beginPath(); c.moveTo(.2,y*.05); c.lineTo(.27,y*.17); c.lineTo(.33,y*.05); c.fill(); } disc(c,.29,0,.12,'#5a3418'); disc(c,.29,0,.1,'#f2a557'); disc(c,.375,0,.028,'#fff3e0'); }

// ---------- a frame ----------
let raf=0, nap=0, dirty=false, last=0;
// To spare the battery: what moves is drawn at full speed, bees and wind alone 20 times a second, 15 after 20 seconds without a touch or a change, 10 behind a menu.
// After a minute the picture rests (behind a menu after 10 seconds) and nothing runs at all, until a touch, a key or a change. air: the clock of bees, wind, glow and lamps; it stands still at rest
let stirred=0, air=0, covered=()=>false, ears=false;
const pace = () => { const calm=now()-stirred, c=covered(); return calm>(c?10000:60000)?0:c?100:calm>20000?60:50; };      // ms to sleep before the next picture, 0: rest
const touched = () => { const far=now()-stirred>10000; stirred=now(); if(far) kick(); };
const bigEnough = r => r.T.s>13;
const place = (c,r) => { const k=r.T.s*ratio; c.setTransform(k,0,0,k,(r.T.x-OX)*ratio,(r.T.y-OY)*ratio); };
function drawRoof(c,r){ if(!r.G) return; const k=r.T.s*ratio, X=(r.T.x-OX)*ratio, Y=(r.T.y-OY)*ratio, lay=(l,s,a)=>{ const z=k/s, o=Math.round(PADL*s)*z; c.setTransform(1,0,0,1,0,0); c.globalAlpha=a; c.imageSmoothingEnabled=true; c.imageSmoothingQuality='high'; if(abs(z-1)<.001&&!glide&&!atHome) c.drawImage(l,Math.round(X-o),Math.round(Y-o)); else c.drawImage(l,X-o,Y-o,l.width*z,l.height*z); c.globalAlpha=1; };
  const q=r.lo&&r.ls?clamp((k/r.hs-.3)/.16,0,1):1; if(q<1||!r.hi||!r.baked){ if(r.lo) lay(r.lo,r.ls,1); } if(q>0&&r.hi&&r.baked) lay(r.hi,r.hs,q); }
function drawLive(c,r,t,li){ if(!bigEnough(r)||!r.baked||r.T.s*ratio<r.hs*.4) return; place(c,r); const M=c.getTransform();
  if(!still&&qual!=='low') for(const [n,x,y,z,a] of r.tops){ const w=sin(t*.0013+x*1.1+y*.7)+.5*sin(t*.0031+x*2.3); put(c,M,n,x+w*.011,y+w*.006,z*1.03,a+w*.06); }
  const al=1-li[1]; if(al>.02) r.hives.forEach(([x,y],i)=>{ const n=r.hives.length<2?2:1; for(let j=0;j<n;j++){ const p=still?i*1.7+j*2.6:t*.00105+i*2.1+j*3.3, at=u=>[x+.5*sin(u*1.1+i)+.17*sin(u*2.9),y+.4*cos(u*.9+j*2)+.15*sin(u*3.7+i)], [a,b]=at(p), [e,f]=at(p+.05); c.globalAlpha=al*.5; put(c,M,'shade',a+.07,b+.11,.24,0); c.globalAlpha=al; put(c,M,'bee',a,b,1.2,Math.atan2(f-b,e-a)); } }); c.globalAlpha=1; }
function drawLamps(c,r,t,w,li){ if(li[1]<.02||!r.G) return; place(c,r); const M=c.getTransform(), f=acts.find(a=>a.k==='over'), p=f?clamp((t-f.t0-700)/1100,0,1):1, n=r.lamps.length; c.globalCompositeOperation='lighter'; r.lamps.forEach(([x,y],i)=>{ if(i/n>p) return; c.globalAlpha=li[1]*(still?.62:.62+.12*sin(w*.002+i*1.7)); put(c,M,'lamp',x,y,.95,0); }); c.globalCompositeOperation='source-over'; c.setTransform(M); c.globalAlpha=li[1]; r.lamps.forEach(([x,y],i)=>{ if(i/n<=p){ disc(c,x,y,.07,'#ffd98c'); disc(c,x,y,.045,'#fffbe6'); } });
  if(!still&&bigEnough(r)){ c.globalCompositeOperation='lighter'; for(let i=0;i<12;i++){ const a=i*2.4+w*.00021*(1+i%3*.4), x=r.G.w*(.5+.52*sin(a+i*i)), y=r.G.h*(.5+.5*cos(a*1.3+i*3)); c.globalAlpha=li[1]*clamp(sin(w*.0017+i*2.2)*1.3,0,1)*.9; put(c,M,'lamp',x,y,.42,0); } c.globalCompositeOperation='source-over'; } c.globalAlpha=1; }
function draw(t,idle){ const c=ctx, cw=cv.width, ch=cv.height, li=lightNow(t), w=clock==null?air:t; stats.draws++; if(idle) stats.idle++; c.setTransform(1,0,0,1,0,0); c.globalAlpha=1; c.globalCompositeOperation='source-over'; c.save();
  if(idle&&!atHome){ c.beginPath(); for(const g of both){ const r=g(), k=r.T.s*ratio; if(!bigEnough(r)&&li[1]<.02) continue; c.rect(Math.floor((r.T.x-OX)*ratio-PADL*k),Math.floor((r.T.y-OY)*ratio-PADL*k),Math.ceil((r.G.w+2*PADL)*k),Math.ceil((r.G.h+2*PADL)*k)); } c.clip(); }
  if(town){ const z=ratio/town.k, d=atHome?[(sin(homeT*.00011)*9)*ratio,(cos(homeT*.00009)*8-8)*ratio]:[0,0]; c.imageSmoothingEnabled=true; c.imageSmoothingQuality='low'; c.drawImage(town.c,-town.m*ratio+d[0]*.6,-town.m*ratio+d[1]*.6,town.c.width*z,town.c.height*z); } else { c.fillStyle='#e3d3b2'; c.fillRect(0,0,cw,ch); }
  let more=false; const order=drawOrder(); for(const r of order){ drawRoof(c,r); place(c,r); c.save(); for(const f of acts) if(f.w===r.w&&UNDER[f.k]||f.k==='over'){ if(still) continue; c.save(); UNDER[f.k](c,f,t-f.t0,r); c.restore(); place(c,r); } c.restore();
    for(const m of marks) if(m.w===r.w){ place(c,r); glowSquares(c,m.loops,m.k,still||m.k!=='hint'?.95:.72+.28*sin(w*.0032),m.cells.every(x=>r.full.has(x))); } drawLive(c,r,w,li); }
  if(ghost_&&R[ghost_.g.w].G) more=drawGhost(c,t)&&!still;
  c.setTransform(ratio,0,0,ratio,0,0); c.globalAlpha=1; c.globalCompositeOperation='multiply'; c.fillStyle=skyFill(c,li); if(li[1]<=0) c.fillRect(0,0,CW+1,CH+1);
  else { c.beginPath(); c.rect(0,0,CW+1,CH+1); for(const r of order){ place(c,r); trace(c,r.loops,-PAR,.12,false); } c.setTransform(ratio,0,0,ratio,0,0); c.fill('evenodd');              // when it's over the town lies in the dusk and the roofs in the light of their lamps
    for(const r of order){ place(c,r); const g=c.createRadialGradient(r.G.w/2,r.G.h/2,0,r.G.w/2,r.G.h/2,r.G.w*.68); g.addColorStop(0,skyMix(li,0,LIT)); g.addColorStop(1,skyMix(li,1,LIT)); c.fillStyle=g; trace(c,r.loops,-PAR,.12); c.fill(); } }
  c.globalCompositeOperation='source-over';
  for(const r of order) drawLamps(c,r,t,w,li);
  for(const f of acts) if(UPON[f.k]&&!still) for(const r of order) if(f.w===r.w||f.k==='over'){ place(c,r); c.save(); UPON[f.k](c,f,t-f.t0,r); c.restore(); }
  if(still) for(const f of acts) if(f.ring&&f.w){ place(c,R[f.w]); glowSquares(c,f.ring,f.k==='wish'?'wish':'hint',.9); }
  c.restore(); return more; }
const lively = () => !still&&!paused&&!!cv&&(atHome||qual!=='low'&&[R.A,R.B].some(r=>r.G&&(r.tops.length||r.hives.length)&&bigEnough(r))||L.b[1]>0||marks.some(m=>m.k==='hint'));
function kick(){ if(!cv) return; stirred=now(); if(paused||raf||clock!=null) return; if(!nap) last=stirred; clearTimeout(nap); nap=0; raf=requestAnimationFrame(tick); }
function tick(){ raf=0; if(!cv||paused) return; const again=step(now()); if(clock!=null||!cv||raf||paused) return; if(again) raf=requestAnimationFrame(tick); else doze(); }
function doze(){ if(nap||!lively()) return; const e=pace(); if(e) nap=setTimeout(()=>{ nap=0; if(cv&&!paused&&!raf){ napped=true; raf=requestAnimationFrame(tick); } },e);
  else if(now()-stirred<60000) nap=setTimeout(()=>{ nap=0; if(cv&&!paused&&!raf) doze(); },1000); }      // at rest only because of a menu: look now and then whether it has gone
let napped=false, wasMoving=false, handMoving=false;       // napped: this frame is only for the bees
// One frame: move what moves, paint at most one whole roof, draw if anything changed. True when the next frame should follow at once.
function step(t){ let moving=false, busy=false;
  if(glide){ stepGlide(t); moving=true; busy=!!glide; }
  else if(atHome&&!still){ homeT+=clamp(t-last,0,120); const p=places('home'), dx=sin(homeT*.00011)*9, dy=cos(homeT*.00009)*8-8; for(const g of both){ const r=g(), b=p[r.w]; r.T={x:b.x+dx,y:b.y+dy,s:b.s}; } moving=true; }
  air+=clamp(t-last,0,120); last=t; if(clock!=null) for(const f of acts.slice()) if(t-f.t0>=f.d) done(f);
  if(job){ stepTown(clock!=null?1e9:5); busy=busy||!!job; }
  let whole=0; for(const r of drawOrder().reverse()){ if(!r.G) continue; if(r.ls) bakeTiny(r); if(!stale(r)) continue; const want=wanted(r), all=!r.baked||!r.hi||r.baked.some(k=>!want.includes(k)), hidden=r.ls&&r.T.s*ratio<r.hs*.3;
    if(all&&clock==null&&(whole||hidden&&acts.length)){ busy=true; continue; } bake(r); if(all) whole++; dirty=true; }
  const anim=acts.length>0||t<L.t+L.d; if(dirty||moving||anim||wasMoving||handMoving||napped){ const idle=napped&&!dirty&&!moving&&!anim&&!wasMoving&&!handMoving; dirty=false; handMoving=draw(t,idle); }
  napped=false; wasMoving=anim; if(moving) onMove(); return busy||anim||wasMoving||handMoving||moving&&!atHome||dirty; }

// ---------- the title: two gardens that nobody planted ----------
const MADE = {};
function madeUp(id){ if(MADE[id]) return MADE[id]; const G=E.geo(id), g=new Int16Array(E.N), q=rng(id.charCodeAt(0)*11+4), beds=[], left=E.BEDS.map(b=>b.id).sort((a,b)=>E.BEDS[b].size-E.BEDS[a].size+q(1.6,-1.6)), pots=[];
  for(const b of left){ let best=null, bv=2.2; const f=E.BEDS[b].f; for(const o of E.BEDS[b].uniq) for(const c of G.cells){ const l=E.cellsAt(b,o,c); if(!l||l.some(x=>!G.open[x]||g[x])) continue; let v=q(.5), n=0; for(const x of l){ n+=4-G.nb[x].length; for(const y of G.nb[x]) if(!l.includes(y)){ if(!G.open[y]||g[y]) n++; if(g[y]===f+1) v-=.9; } } v+=n/l.length*2.4; if(v>bv){ bv=v; best={id:b,o,c,l}; } } if(best){ for(const x of best.l) g[x]=f+1; beds.push({id:b,o:best.o,c:best.c}); } }
  for(const c of G.cells) if(!g[c]&&pots.length<5) pots.push(c); return MADE[id]={beds,pots}; }

// ---------- what the page calls ----------
function measure(){ const b=cv.getBoundingClientRect(), dpr=window.devicePixelRatio||1; OX=b.left; OY=b.top; CW=Math.round(b.width||innerWidth); CH=Math.round(b.height||innerHeight); const most=(qual==='low'?1.4e6:qual==='high'?4e6:MAXPX)/(CW*CH); ratio=min(dpr,qual==='low'?2:3,Math.sqrt(most)); if(ratio<dpr) ratio=Math.floor(ratio*20)/20; ratio=max(ratio,.75); const w=Math.round(CW*ratio), h=Math.round(CH*ratio); if(cv.width!==w||cv.height!==h){ cv.width=w; cv.height=h; } dirty=true; }
const fresh = () => { for(const g of both){ const r=g(); r.baked=null; r.loSig=''; } if(town) town=(drop(town.c),null); if(job) job=(drop(job.c),null); SHEET=SHEET&&(drop(SHEET.c),null); if(cv){ aim(true); } };
function init(canvas,o={}){ if(cv) stop(); const c=canvas.getContext('2d',{alpha:false}); if(!c) throw new Error('no 2D canvas here'); cv=canvas; ctx=c; qual=o.gfx||'auto'; still=!!o.still; covered=o.covered||covered; stirred=now(); onMove=()=>{}; paused=false; R={A:roof('A'),B:roof('B')}; atHome=false; marks=[]; markKey='[]'; ghost_=null; acts=[]; glide=null; L.a=[0,0]; L.b=[0,0]; L.t=-1e6; L.d=1;
  if(!ears){ ears=true; for(const e of ['pointerdown','pointermove','keydown','wheel']) addEventListener(e,touched,{passive:true,capture:true}); }
  cv.addEventListener('contextrestored',fresh); measure(); for(const g of both) setRoof(g(),'a'); aim(true); onMove=o.onMove||onMove; }
function stop(){ if(!cv) return; cancelAnimationFrame(raf); clearTimeout(nap); raf=nap=0; for(const f of acts.slice()) done(f); cancelAnimationFrame(raf); raf=0; cv.removeEventListener('contextrestored',fresh); cv=ctx=null; FR=null; who='A'; onMove=()=>{}; glide=null; ghost_=null; marks=[]; town=job=null; for(const c of [...pool]) drop(c); SHEET=null; thumbs.clear(); for(const g of both){ const r=g(); r.hi=r.lo=r.baked=null; r.loSig=''; } }
function gfx(q){ q=q||'auto'; if(q===qual) return; qual=q; if(cv){ measure(); aim(true); } }
function resize(){ if(cv){ measure(); aim(true); } }
function pause(on){ paused=!!on; if(paused){ cancelAnimationFrame(raf); clearTimeout(nap); raf=nap=0; } else { dirty=true; last=now(); kick(); } }
function frame(f){ if(!f) return; const g={x:+f.x||0,y:+f.y||0,w:max(40,+f.w||0),h:max(40,+f.h||0),wide:!!f.wide}; if(FR&&['x','y','w','h','wide'].every(k=>FR[k]===g[k])) return; FR=g; if(glide) glide.keep=true; aim(!glide); if(glide) glide.keep=false; }
function look(w,jump){ if(w!=='A'&&w!=='B'&&w!=='both') return; if(w===who&&!atHome&&!(jump&&glide)) return; const was=atHome; who=w; atHome=false; aim(!!jump); if(was) dirty=true; }
function take(m,o={}){ if(!m||!m.P) return; let shape=false; const gone=both.map(g=>g().gone); for(const g of both) g().gone=null; let same=true; for(const g of both){ const r=g(), p=m.P[r.w]; if(setRoof(r,m.roof)) shape=true; if(setGarden(r,p.beds||[],p.pots||[],m.weeds||m.over?m.over?2:1:0)){ same=false; kick(); } } if(same) both.forEach((g,i)=>{ g().gone=gone[i]; });          // what the last change took away, for play({k:'undo'})
  setLight(clamp((m.day||0)/(m.days||48),0,1),m.over?1:0,o.quiet||still?0:o.slow||700); if(shape){ if(ghost_) ghost_=null; aim(true); } }
function sync(m,o){ if(cv) take(m,{quiet:!!(o&&o.quiet)}); }
function play(f,m){ if(!cv||!f) return Promise.resolve(); let d=TIME[f.k]||0; const r=R[f.w]; if(f.k==='harvest'&&!f.n) d=0; if(!d||f.w&&!r||!f.w&&f.k!=='over'&&f.k!=='undo'){ if(m) take(m); return Promise.resolve(); }
  const a=Object.assign({},f,{t0:now(),d:still?200:d,holds:[]});
  if(!still){ if(f.k==='bed') a.holds=[spotKey(f)]; if(f.k==='pot') a.holds=['p'+f.c]; for(const k of a.holds) r.hold.add(k); if(f.k==='over') for(const g of both) g().hold.add('w'); }
  if(m) take(m,{slow:f.k==='over'?1500:0}); if(f.k==='undo'){ a.w=null; for(const g of both){ const x=g(); if(x.gone){ a.w=x.w; a.lost=x.gone; } x.gone=null; } if(!a.w) return Promise.resolve(); }
  if(f.k==='harvest'){ a.hv=[]; for(const b of r.beds){ const B=laid(b.id,b.o), [y,x]=rc(b.c); for(const h of B.hv) a.hv.push([x+h.x,y+h.y]); } }
  if(still) a.ring=f.k==='bed'?outline(E.cellsAt(f.id,f.o,f.c).map(rc)):f.k==='pot'?outline([rc(f.c)]):f.k==='wish'||f.k==='rest'?r.loops:null;
  return new Promise(ok=>{ a.ok=ok; acts.push(a); if(clock==null) a.timer=setTimeout(()=>done(a),a.d); dirty=true; kick(); }); }
function rush(){ if(!cv) return; for(const f of acts.slice()) done(f); if(ghost_) ghost_.t=ghost_.born=ghost_.turnT=-1e6; if(L.d>1){ L.a=L.b.slice(); L.d=1; } if(glide) aim(true); dirty=true; kick(); }
const poseOf = o => o>3?[true,o%4]:[false,o];
function ghost(g){ if(!cv) return; const t=now(); if(!g||!R[g.w]||!R[g.w].G||g.c==null&&g.x==null){ if(ghost_){ ghost_=null; dirty=true; kick(); } return; } g={w:g.w,id:g.id,o:g.o||0,c:g.c==null?null:g.c,ok:!!g.ok,x:g.x,y:g.y}; const G=ghost_;
  if(!G||G.g.id!==g.id||G.g.w!==g.w){ const p=ghostAim(g); ghost_={g,from:p,to:p,t:-1e6,born:t,turnT:-1e6,ang:0,flip:false,free0:g.c==null}; }
  else { const same=G.g.c===g.c&&G.g.o===g.o&&G.g.ok===g.ok&&(g.c!=null||G.g.x===g.x&&G.g.y===g.y); if(same) return; const p=ghostNow(t); if(g.o!==G.g.o&&g.id!=='pot'){ const [m0,q0]=poseOf(G.g.o), [m1,q1]=poseOf(g.o); G.turnT=t; if(m0===m1){ let d=(q1-q0+4)%4; if(d===3) d=-1; G.ang=-d*TAU/4; G.flip=false; } else { G.ang=0; G.flip=true; } } const wasFree=G.g.c==null, move=g.c!==G.g.c||g.o!==G.g.o; G.g=g; G.to=ghostAim(g); if(g.c==null){ if(!wasFree){ G.from=p; G.t=t; G.free0=false; } else if(t-G.t>=GHOST) G.free0=true; } else if(move){ G.from=p; G.t=t; } }
  dirty=true; kick(); }
function mark(l){ if(!cv) return; const k=JSON.stringify((l||[]).map(m=>[m.w,m.cells,m.k])); if(k===markKey) return; markKey=k; marks=(l||[]).filter(m=>R[m.w]&&m.cells&&m.cells.length).map(m=>({w:m.w,k:m.k,cells:m.cells,loops:outline(m.cells.map(rc))})); dirty=true; kick(); }
function cellAt(x,y,w){ const r=R[w||who]; if(!r||!r.G||!isFinite(x)||!isFinite(y)) return null; return {r:(y-r.T.y)/r.T.s,k:(x-r.T.x)/r.T.s}; }
function at(w,r,k){ const T=(R[w]||R.A).T; return {x:T.x+k*T.s,y:T.y+r*T.s,s:T.s}; }
function roofAt(x,y){ for(const r of drawOrder().reverse()){ if(!r.G) continue; const p=cellAt(x,y,r.w); if(p&&p.r>=-PAR&&p.k>=-PAR&&p.r<=r.G.h+PAR&&p.k<=r.G.w+PAR) return r.w; } return null; }
const thumbs = new Map();
const THUMBS = 7*1048576;                                // the market's pictures may take this much; past 160 pixels they are twice as fine as the page, not three times
function thumb(id,o,size){ const px=max(8,Math.round(min(size*min(3,window.devicePixelRatio||1),max(size*2,160)))), isPot=id==='pot', key=[id,o||0,px].join(); let c=thumbs.get(key); if(c){ thumbs.delete(key); thumbs.set(key,c); return c; } if(!isPot&&!E.BEDS[id]) return null;
  const s=isPot?{h:1,w:1}:laid(id,o||0), u=px/(max(isPot?1.25:3,s.w,s.h)+.24); sheet(max(u,SHEET?0:cv?R.A.hs:80)); c=document.createElement('canvas'); c.width=c.height=px; c.style.width=c.style.height=size+'px'; const g=c.getContext('2d'); g.setTransform(u,0,0,u,(px-s.w*u)/2,(px-s.h*u)/2-u*.02); if(isPot) put(g,g.getTransform(),'pot',.5,.5,1,0); else { for(let i=1;i<4;i++){ g.save(); g.translate(.02*i,.03*i); trace(g,s.loops,.03,.2); g.fillStyle='rgba(30,20,20,.13)'; g.fill(); g.restore(); } paintBed(g,id,o||0); }
  thumbs.set(key,c); let sum=0; for(const t of thumbs.values()) sum+=t.width*t.height*4; for(const [k,t] of thumbs){ if(sum<=THUMBS) break; if(t===c) continue; thumbs.delete(k); sum-=t.width*t.height*4; } return c; }
function home(jump){ if(!cv) return; if(!atHome) homeT=0; atHome=true; ghost_=null; marks=[]; markKey='[]'; for(const [w,id] of [['A','c'],['B','d']]){ setRoof(R[w],id); const g=madeUp(id); setGarden(R[w],g.beds,g.pots,0); } setLight(.5,0,0); aim(!!jump); dirty=true; }
// for the tests: a clock that is moved by hand, everything finished at once, and what it all takes
const test = {clock(t){ clock=t; if(t==null){ last=now(); kick(); } else { cancelAnimationFrame(raf); clearTimeout(nap); raf=nap=0; } }, step(t){ clock=t; dirty=true; for(let i=0;i<4&&step(t);i++); }, full(){ dirty=true; draw(now()); }, frame(){ cancelAnimationFrame(raf); raf=0; return step(now()); }, busy:()=>!!(glide||job||acts.length||[R.A,R.B].some(stale)||now()<L.t+L.d), stats, bytes, pool:()=>pool.size, live:()=>({raf,nap,cv:!!cv,acts:acts.length}), age(ms){ stirred=now()-ms; }, get air(){ return air; }, T:w=>R[w].T, get ratio(){ return ratio; }};
return {init,gfx,resize,pause,frame,look,sync,play,rush,ghost,mark,cellAt,at,roofAt,thumb,onThumb:null,home,stop,test};
})();
