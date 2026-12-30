// ===== UI 1: state on this device, who may do what, playing moves out one by one, taking back =====
const $ = s => document.querySelector(s), esc = s => String(s==null?'':s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const {opp,BEDS,RULE} = E, RM = matchMedia('(prefers-reduced-motion: reduce)').matches, QS = new URLSearchParams(location.search);
const INAPP = !!(window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.app), APPDEL = INAPP?QS.get('appdelete'):null;
const LISTONLY = QS.get('applist')==='1'||!!APPDEL;      // the app only wants to know which games are in progress (and first delete one of them): read, tell, do nothing else
const LS = {get(k,d){ try{ const v=localStorage.getItem('honeyroof.'+k); return v==null?d:JSON.parse(v); }catch(e){ return d; } }, set(k,v){ if(LISTONLY) return true; try{ localStorage.setItem('honeyroof.'+k,JSON.stringify(v)); return true; }catch(e){ return false; } }};
const prefs = Object.assign({coach:true,explain:true,alerts:false,seen:{},fx:true,music:true,haptic:true,gfx:'auto',view:'garden',fast:false,lvl:0,roof:'a',wishes:true,glow:true},LS.get('prefs',{})||{});
const savePrefs = () => LS.set('prefs',prefs);
function alertId(){ let id=LS.get('alertId',null); if(!/^[0-9a-z]{8}$/.test(id||'')){ id=[...crypto.getRandomValues(new Uint8Array(8))].map(x=>(x%36).toString(36)).join(''); LS.set('alertId',id); } return id; }
const myAlert = () => prefs.alerts?alertId():null;
if(!LISTONLY&&NEAR.alertsDefault()){ prefs.alerts=true; savePrefs(); }
NEAR.alertTopic = () => prefs.alerts?ALERT.topic(alertId()):'';

const SX = typeof SFX!=='undefined'?SFX:{init(){},unlock(){},play(){},music(){},on(){},musicOn(){},hold(){},pause(){}};
// Pocket Table has sound switches of its own: window.__appAudio = {fx, music}, and 'appaudio' when they change. A sound plays only when both are on
const appOff = k => (window.__appAudio||{})[k]===false, sxSet = () => { SX.on(prefs.fx&&!appOff('fx')); SX.musicOn(prefs.music&&!appOff('music')); };
const snd = (n,o) => { try{ SX.play(n,o); }catch(_){} };
function hap(kind){ if(!prefs.haptic) return;
  try{ if(NEAR.on){ window.webkit.messageHandlers.app.postMessage({op:'haptic',kind}); return; } }catch(_){}
  try{ if(navigator.userActivation&&navigator.userActivation.hasBeenActive&&navigator.vibrate) navigator.vibrate({light:8,medium:18,ok:[12,40,18],bad:[40,40,40]}[kind]||10); }catch(_){} }

// The view: the 3D garden, or the same roofs drawn flat. Either one can be swapped for the other at any moment, and the game goes on without both.
const NOVIEW = {init(){},gfx(){},resize(){},pause(){},frame(){},look(){},sync(){},play:()=>Promise.resolve(),rush(){},ghost(){},mark(){},cellAt:()=>null,at:()=>null,roofAt:()=>null,thumb:()=>null,home(){},stop(){}};
let WD = NOVIEW, viewKind = '';

// stack holds the states so far, S is the last one and always up to date. V is what the screen shows: it follows S as each move is played out.
const okGame = (g,k) => !!(g&&typeof g==='object'&&g.gid===k&&Array.isArray(g.moves)&&g.names&&g.names.A&&g.names.B&&g.net);
let games = LS.get('games',{})||{}, book = LS.get('book',{})||{}; for(const k of Object.keys(games)) if(!okGame(games[k],k)) delete games[k];      // a damaged entry mustn't take the whole list with it
if(LISTONLY){ if(APPDEL&&games[APPDEL]){ delete games[APPDEL]; try{ localStorage.setItem('honeyroof.games',JSON.stringify(games)); }catch(_){} if(NEAR.on) NEAR.keep(x=>x!==APPDEL); } tellOngoing(); return; }
let G=null, stack=null, S=null, V=null, applied=0, myName=LS.get('name','');
// Pocket Table has one name for every game: window.__appPlayer = {name}, and 'appplayer' when it changes. "" (or a name with no letters this game knows) leaves the name here as it is
const appName = () => P.cleanName((window.__appPlayer||{}).name);
if(appName()&&appName()!==myName){ myName=appName(); LS.set('name',myName); }
let toldName=myName, nameT=0;      // the last name both sides know, and the wait until typing is over
const postName = () => { try{ window.webkit.messageHandlers.app.postMessage({op:'name',name:myName}); }catch(_){} };
const tellName = () => { clearTimeout(nameT); if(!INAPP||!window.__appPlayer||!myName||myName===toldName) return; toldName=myName; postName(); };
const ui = {home:true,sheet:null,sel:null,toastQ:[],joining:null,invite:null,joinBox:false,nearBox:false,asTable:false,over:false,overSeen:null,quietUntil:0,quietCap:0,peek:null,info:null,tips:false,tip:null,cap:'',hint:null};
const quiet = () => Date.now()<ui.quietUntil;
// Report a problem (games-ios docs/LAYOUT.md section 7): the open game's record (its moves, names, seats and settings), the prefs and what's showing
REPORT.setup({game:'honeyroof', name:()=>myName,
  state:()=>({home:ui.home, sheet:ui.sheet&&ui.sheet.k, over:ui.over, sel:ui.sel, view:viewKind, cur:G&&G.gid, prefs, game:G?{...G, sentA:G.sentA?'set':G.sentA}:null, look:G&&LOOK[G.gid]||null, count:Object.keys(games).length})});

// ---------- who is who ----------
const isNet = () => !!(G&&G.role!=='local');
const isTable = () => !!(G&&G.table);
const watching = () => !!(isNet()&&!G.table&&G.oneSeat&&G.oneSeat!==G.mySeat);
const solo = () => !!(G&&(G.ai||G.lesson));
const shared = () => !!(G&&(G.role==='local'&&!solo()||G.oneSeat&&G.oneSeat===G.mySeat));       // both gardeners on this device
const seated = () => !!(G&&(G.role==='local'||G.mySeat));
// whose side this screen takes: the player it belongs to, or whoever's turn it is when it's shared or the table
function mine(st){ st=st||V; return G.ai?opp(G.ai.seat):G.lesson?G.lesson.seat:shared()||G.table||!G.mySeat?st.cur:G.mySeat; }
function canAct(){ if(!S||!G||S.over||watching()||!G.known) return false; if(G.table) return !!G.hostSeat; return seated()&&(shared()||S.cur===mine(S)); }
const live = () => !playing&&V===S&&canAct();
// Nothing is secret here, so the table device may play every move.
const tableMay = () => true;
const nm = w => esc((G&&G.names[w])||'Player');
const isMe = w => !!(G&&(G.ai||G.lesson||isNet()&&!G.table&&!shared()&&!watching())&&w===mine(S));     // may this screen say "you" about w?
const who = (w,cap) => isMe(w)?cap?'You':'you':nm(w);

// ---------- the view ----------
function model(st){ return {roof:st.roof,days:E.days(st),P:st.P,day:Math.min(st.P.A.day,st.P.B.day),cur:st.cur,over:st.over,weeds:!!st.over}; }          // weeds only grow once the summer is over: before that they look like something planted
const wide = () => innerWidth>=560&&innerWidth>innerHeight||innerWidth>=1000;
const pair = () => wide()&&innerHeight>500||isTable()&&innerWidth>innerHeight;      // both roofs side by side. A phone held sideways is too low for that
// The camera goes over to the other roof when something is planted there, not when its gardener only rests
const lookAt = () => ui.peek&&ui.peek.w?ui.peek.w:pair()?'both':ui.act&&(ui.planting||isMe(ui.act))?ui.act:(ui.sel&&ui.sel.w)||mine(V);
let lookK=''; function aimView(jump){ if(!V||ui.home) return; const k=lookAt(); if(k===lookK&&!jump) return; lookK=k; WD.look(k,jump||RM); }

// ---------- playing moves out ----------
const Q=[]; let playing=false, tok=0;
// Skip: everything still to be played out goes by at once, the computer's next moves too, until this device is asked again
let hurry=false, naps=[];
const wait = ms => hurry?Promise.resolve():new Promise(r=>{ const f=()=>{ clearTimeout(t); naps=naps.filter(x=>x!==f); r(); }, t=setTimeout(f,ms*(prefs.fast?.5:1)); naps.push(f); });
const theirs = () => !!(G&&V&&!G.lesson&&!isTable()&&!shared()&&(playing?ui.act&&!isMe(ui.act):!V.over&&G.ai&&V.cur===G.ai.seat));      // the other one's turn is being shown
function skip(){ if(!theirs()) return; hurry=true; try{ WD.rush(); }catch(_){} naps.slice().forEach(f=>f()); }
// Moves that arrive while nobody looks at the page wait until somebody does, so none is missed
const seen = () => document.hidden?new Promise(r=>{ const f=()=>{ if(document.hidden) return; document.removeEventListener('visibilitychange',f); r(); }; document.addEventListener('visibilitychange',f); }):Promise.resolve();
const CUE = {bed:f=>['plant',{n:BEDS[f.id].size}],pot:()=>['pot'],rest:f=>['rest',{n:f.n}],treat:()=>['treat'],harvest:f=>f.n?['harvest',{n:f.n}]:null,gift:f=>[f.g==='jar'?'jar':f.g==='treat'?'cat':'gift'],wish:()=>['wish'],undo:()=>['undo']};
const VISITOR = {pot:'brings a flower pot',jar:`brings ${RULE.jar} honey`,treat:'brings a treat for the cat'};
const CAP = {bed:f=>theirs()?`${nm(f.w)} plants ${E.pl(BEDS[f.id].size,'square')} of ${E.FLOWERS[BEDS[f.id].f]}`:'',pot:f=>theirs()?`${nm(f.w)} places a flower pot`:'',treat:()=>'A treat for the cat',rest:f=>`${who(f.w,1)} ${isMe(f.w)?'rest':'rests'} in the sun: ${f.n} honey`,harvest:f=>f.n?`Harvest on day ${f.d}: ${f.n} honey`:'',gift:f=>`A visitor ${VISITOR[f.g]}`,wish:f=>`${esc(E.WISH[f.q].name)}! ${f.n} points`,undo:f=>theirs()&&f.w?`${nm(f.w)}’s last move is taken back`:'Taken back'};
const TIME = {bed:1600,over:3200};
async function pump(){
  if(playing) return; playing=true; const t=tok;
  while(Q.length&&t===tok){
    if(document.hidden){ await seen(); if(t!==tok) return; if(Q.length>3){ V=Q[Q.length-4]; Q.splice(0,Q.length-3); WD.sync(model(V),{quiet:true}); } }
    const was=V; V=Q.shift(); const f0=V.fx[0]; ui.held=V.fx.some(f=>f.k==='bed')?was:null; ui.planting=V.fx.some(f=>f.k==='bed'||f.k==='pot'||f.k==='undo'); ui.act=f0&&f0.w&&f0.k!=='turn'?f0.w:null; if(f0&&f0.k==='undo'){ WD.sync(model(V),{quiet:true}); } render(); aimView();
    if(ui.act&&ui.planting&&!isMe(ui.act)&&!pair()&&!shared()&&!RM) await wait(300);
    for(const f of V.fx){ if(t!==tok) return; const c=!hurry&&CUE[f.k]&&CUE[f.k](f); if(c) snd(c[0],Object.assign({w:f.w},c[1])); const cap=CAP[f.k]&&CAP[f.k](f); if(cap){ ui.cap=cap; drawSay(); }
      if(ui.held&&f.k!=='treat'&&f.k!=='bed'){ ui.held=null; drawDeck(); }      // the market moves up once the bed is planted
      if(f.k==='walk'){ walkCal(f,was); await wait(RM?0:Math.min(900,240+70*(f.to-f.from))); continue; } if(f.k==='turn') continue;
      if(f.k==='wish') hap('ok'); if(f.k==='over'){ ui.act=null; WD.look(pair()?'both':f.win,RM); snd(solo()||isNet()&&!isTable()&&!shared()?f.win===mine(S)?'win':'lose':'win'); }
      await Promise.race([WD.play(f,model(V)).catch(()=>{}),wait(TIME[f.k]||1500)]); if(cap) await wait(RM?420:260); }
  }
  if(t!==tok) return; const wasAct=ui.act; if(hurry) try{ WD.rush(); }catch(_){} playing=false; ui.held=null; ui.cap=''; ui.act=null; calDay=null; keepSel(); WD.sync(model(V)); render(); aimView(); showGhost();
  if(!V.over&&wasAct&&!isMe(wasAct)&&!shared()&&!isTable()&&live()){ snd('turn'); hap('medium'); yourTurn(); } if(live()){ hurry=false; const m=$('#mk'); if(m&&!ui.sel) m.scrollLeft=0; } if(V.over) hurry=false; after();
}
// Your turn: the edge of the screen glows twice in your colour
let glowT=0; function yourTurn(){ if(!prefs.glow) return; const e=$('#edge'); if(!e) return; clearTimeout(glowT); e.className=''; void e.offsetWidth; e.className=mine(V)+' on'; glowT=setTimeout(()=>{ e.className=''; },1900); }
function jump(){ tok++; Q.length=0; playing=false; hurry=false; ui.held=null; ui.cap=''; ui.act=null; S=V=P.top(stack); calDay=null; keepSel(); WD.rush(); WD.sync(model(V),{quiet:true}); saveStore(); render(); aimView(); showGhost(); after(); }
function show(){ S=P.top(stack); Q.push(S); saveStore(); pump(); }
let aiT=0, overT=0;
function after(){                                         // things that wait until everything has settled
  if(!S||ui.home||playing||V!==S) return; const d=Math.min(S.P.A.day,S.P.B.day)/E.days(S);
  SX.music(S.over?'over':d<.34?'morning':d<.7?'noon':'evening');
  if(S.over){ if(G.lesson){ lessonTick(); return; } if(!G.booked){ G.booked=true; note2book(); saveStore(); } if(ui.overSeen!==G.gid){ const g=G; clearTimeout(overT); overT=setTimeout(()=>{ if(G===g&&S&&S.over&&V===S&&!ui.home&&ui.overSeen!==g.gid){ ui.over=true; renderLayer(); } },RM?0:prefs.fast?700:1700); } return; }      // a moment for the lamps before the points cover them
  if(G.lesson){ lessonTick(); return; }
  clearTimeout(aiT); if(G.ai&&S.cur===G.ai.seat) aiTurn(); else thinkHint();
}
// The computer thinks in slices of a few milliseconds, so nothing on the screen stutters. How far it looks is counted in positions, not in time: the same table, the same move.
function slices(job,g,s,done){ const go=()=>{ if(G!==g||S!==s||ui.home) return; let fin; try{ fin=job.step(7); }catch(e){ console.warn(e); return; } if(fin) done(job); else aiT=setTimeout(go,0); }; aiT=setTimeout(go,0); }
function aiTurn(){ const g=G, s=S, t0=performance.now(), least=hurry?0:(RM?500:700)*(prefs.fast?.5:1); slices(AI.start(s,g.ai.level),g,s,job=>{ const go=()=>{ if(G!==g||S!==s||ui.home) return; if(ui.sheet&&ui.sheet.k==='intro') aiT=setTimeout(go,250); else commit(P.encode(job.best)); }; aiT=setTimeout(go,Math.max(0,least-(performance.now()-t0))); }); }
// what the coach says about the position on the table, worked out once
function thinkHint(asked){ if(!prefs.coach&&!asked&&!ui.tips||typeof COACH==='undefined'||isTable()||!live()||ui.hint&&ui.hint.s===S) return; const g=G, s=S; ui.hint=null; slices(COACH.start(s),g,s,job=>{ ui.hint={s,list:job.list}; drawSay(); drawDeck(); }); }

function commit(code){ const was=S; stack=P.step(stack,code); G.moves.push(code); applied=G.moves.length; if(isNet()) G.mineAt=applied-1; ui.sel=null; ui.hint=null; ui.peek=null; ui.info=null; ui.tips=false; ui.tip=null; ui.more=false; WD.ghost(null); WD.mark([]); if(isNet()) sendMove(applied-1,P.top(stack)); show(); if(isNet()) turnAlert(was,S); }
function act(a){
  if(!live()) return false; const no=E.why(S,a); if(no){ snd('no'); toast(no); return false; } if(G.lesson&&!lessonAllows(a)) return false;
  hap('light'); hurry=false; G.mineU=false; if(a.t==='bed') noteMove(); commit(P.encode(a)); return true; }

// ---------- taking back ----------
// Nothing is ever hidden, so a move can always be taken back until the other gardener has made theirs. Against the computer: back to your own last move, its answers included.
const UNDOS=200;                                         // between devices moves are numbered up to 1295
function undoCount(){                                     // how many moves the button takes back now, or a reason why none
  if(!G||!S||watching()) return 'There’s nothing to take back.'; if(G.lesson) return 'A lesson only goes forward. You can start it again from the menu.';
  if((playing||V!==S)&&!(G.ai&&theirs())) return 'Wait until everything has settled.'; if(stack.length<2) return G.moves.length?'Everything is taken back already.':'Nobody has done anything yet.'; if(S.over&&isNet()) return 'The summer is over.';
  if(G.moves.reduce((n,c)=>n+(c==='u'),0)>=UNDOS) return 'Take-back has been used too often in this game.';
  if(G.ai){ const me=opp(G.ai.seat); for(let n=1;n<stack.length;n++) if(stack[stack.length-n].by===me) return n; return 'You haven’t done anything yet.'; }
  return shared()||isTable()||S.by===mine(S)?1:`${nm(S.by)} moved last, so yours stays.`; }
const canUndo = () => typeof undoCount()==='number';
function undo(){ const n=undoCount(); if(typeof n!=='number'){ snd('no'); toast(n); return; } if(playing) jump(); G.mineU=true; if(G.booked){ unbook(); G.booked=false; } ui.over=false; ui.overSeen=null; ui.sel=null; ui.hint=null; ui.info=null; ui.tips=false; ui.tip=null; ui.more=false; hurry=false; clearTimeout(aiT); clearTimeout(overT); WD.ghost(null); WD.mark([]);
  for(let i=0;i<n;i++){ stack=P.step(stack,'u'); G.moves.push('u'); applied=G.moves.length; if(isNet()){ G.mineAt=applied-1; sendMove(applied-1,P.top(stack)); } } hap('light'); show(); }

let toastT=0;
function toast(t,p,ms){ ui.toastQ.push({t,p:p||'',ms:ms||(p?4600:2600)}); if(ui.toastQ.length>3) ui.toastQ.shift(); nextToast(); }
function nextToast(){ clearTimeout(toastT); renderLayer(); if(ui.toastQ.length) toastT=setTimeout(()=>{ ui.toastQ.shift(); nextToast(); },ui.toastQ[0].ms); }
