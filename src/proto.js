// ===== PROTOCOL: compact moves + messages, shared by internet, nearby and sound =====
const P = (() => {
const b36 = (n,w) => n.toString(36).padStart(w,'0'), UNDO_DEPTH = 60, SETS = 'a';      // which beds, roofs and numbers: a, the first ones. A copy that doesn't know the letter must wait for an update
const MOVE = /^(u|r|p[0-2][0-9a-z]|b[0-5][0-7][0-2][0-9a-z])$/;
// FNV-1a over everything that matters for play (not names, the log or what's on screen)
const canonP = p => [p.day,p.honey,p.hives,p.treats,p.grid,p.beds.map(b=>b.id),p.got];
function canon(S){ return JSON.stringify([S.roof,S.x,S.ring,S.cat,S.cur,S.last,canonP(S.P.A),canonP(S.P.B),S.gifts,S.wishes,S.pots,S.end,S.over]); }
function fnv(s){ let h=0x811c9dc5; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,0x01000193)>>>0; } return h>>>0; }
const check = S => (fnv(canon(S))%36).toString(36), shortHash = s => b36(fnv('hr:'+s)%1679616,4), stateHash = S => b36(fnv(canon(S))%1679616,4).toUpperCase();
function rand(n){ let g=''; const a=new Uint8Array(n); crypto.getRandomValues(a); for(const x of a) g+=(x%36).toString(36); return g; }
const newGid = () => rand(5), cleanName = s => String(s||'').replace(/[^A-Za-z0-9 ._-]/g,'').trim().slice(0,8);
// moves: r rest, p<square> a flower pot, b<steps from the cat><way it lies><square of its top left corner> a bed, u take back
function encode(a){ if(a.t==='rest') return 'r'; if(a.t==='pot') return 'p'+b36(a.c,2); if(a.t==='bed') return 'b'+a.i+a.o+b36(a.c,2); throw new Error('Unencodable move'); }
function decode(c){ if(!MOVE.test(c)||c==='u') throw new Error('Unknown move code '+c); if(c==='r') return {t:'rest'}; if(c[0]==='p') return {t:'pot',c:parseInt(c.slice(1),36)}; return {t:'bed',i:+c[1],o:+c[2],c:parseInt(c.slice(3),36)}; }
// A game is replayed as a short stack of states, so 'u' (take back) can go to the one before. A take-back is never refused here:
// lists of moves are replayed by other devices and saved games. Whether it is offered is up to the page. step never changes the stack it is given.
const fresh = G => [E.newGame({gid:G.gid,roof:G.roof,x:G.x||0})], top = st => st[st.length-1];
function step(st,code){
  if(!MOVE.test(code)) throw new Error('Unknown move code '+code); const S=top(st);
  if(code==='u'){ if(st.length<2) return st; const back=Object.assign({},st[st.length-2],{v:S.v+1,fx:[{k:'undo',w:S.by}]}); return [...st.slice(0,-2),back]; }
  return [...st.slice(-UNDO_DEPTH),E.apply(S,decode(code))];
}
function replay(G,upto){ let st=fresh(G); const n=upto==null?G.moves.length:upto; for(let i=0;i<n;i++) st=step(st,G.moves[i]); return st; }
// ---- messages, one line each, at most 18 characters. The invite: which set, the roof, options, whose seat the host has, and their name
const msgN = G => 'N'+G.gid+(G.set||'a')+G.roof+(G.x||0).toString(36)+G.hostSeat+cleanName(G.names[G.hostSeat]);
const msgJ = G => 'J'+G.gid+cleanName(G.names[E.opp(G.hostSeat)]);
const msgM = (G,i,chk) => 'M'+G.gid+b36(i,2)+G.moves[i]+chk;
const msgX = (G,seat) => 'X'+G.gid+seat, msgY = (G,seat) => 'Y'+G.gid+seat, msgA = (G,seat,id) => 'A'+G.gid+seat+(id||'-');      // A: my turn-alert id (8 characters), or - for off
const msgR = G => 'R'+G.gid+b36(Math.min(G.moves.length,1295),2)+rand(3);                      // "I have this many moves"
function parse(t){
  t=String(t||'').trim(); if(t.length<7||t.length>18) return null; const type=t[0], gid=t.slice(1,6), rest=t.slice(6); let m; if(!/^[0-9a-z]{5}$/.test(gid)) return null;
  if(type==='N'){ if(!(m=/^([a-z])([a-z])([0-9a-z])([AB])(.*)$/.exec(rest))) return null; const newer=!SETS.includes(m[1])||!E.ROOFS.some(r=>r.id===m[2])||parseInt(m[3],36)>1; return {type,gid,set:m[1],roof:m[2],x:parseInt(m[3],36),hostSeat:m[4],name:cleanName(m[5])||'Host',newer}; }
  if(type==='J') return {type,gid,name:cleanName(rest)||'Guest'};
  if(type==='M'){ const code=rest.slice(2,-1); return /^[0-9a-z]{2}/.test(rest)&&MOVE.test(code)?{type,gid,i:parseInt(rest.slice(0,2),36),code,chk:rest.slice(-1)}:null; }
  if(type==='X'||type==='Y') return /^[AB]$/.test(rest)?{type,gid,seat:rest}:null;
  if(type==='A') return /^[AB]([0-9a-z]{8}|-)$/.test(rest)?{type,gid,seat:rest[0],id:rest[1]==='-'?null:rest.slice(1)}:null;
  if(type==='R') return /^[0-9a-z]{5}$/.test(rest)?{type,gid,n:parseInt(rest.slice(0,2),36),nonce:rest.slice(2)}:null;
  return null;
}
return {SETS,MOVE,UNDO_DEPTH,encode,decode,step,top,replay,fresh,check,shortHash,stateHash,newGid,cleanName,msgN,msgJ,msgM,msgX,msgY,msgA,msgR,parse,fnv};
})();
