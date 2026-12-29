#!/usr/bin/env python3
"""Checks of the Simple view (src/flat.js): the functions, that at/cellAt/roofAt/the drawing agree, that every animation settles in time,
speed, memory, and that stop() stops.

    ../games-ios/.venv/bin/python tests/flat_check.py [chrome|webkit] [390x844@3 ...]      (both browsers and every size by default)"""
import glob, os, sys, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
site = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=ROOT)); site.daemon_threads = True
threading.Thread(target=site.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/tests/flat.html#bar=0' % site.server_address[1]
SIZES = [(390, 844, 3), (360, 640, 3), (466, 678, 2), (951, 669, 2), (844, 390, 3), (834, 1194, 2), (1376, 1032, 1), (1376, 1032, 2)]
MB = 40

HELP = """
window.ok=[]; window.bad=[]; window.T=(c,t)=>{ (c?ok:bad).push(t); }; const F=FLAT, X=F.test; window.zz=ms=>new Promise(r=>setTimeout(r,ms));
window.settle=async()=>{ for(let i=0;i<200&&X.busy();i++) await zz(20); };
// at and cellAt are each other's inverse, roofAt finds every square, both roofs lie in the frame
window.agree=(tag,rest)=>{ let far=0, lost=0, out=0; const f=frameFor(); for(const w of ['A','B']){ const G=E.geo(S.roof); for(const [r,k] of [[0,0],[G.h,G.w],[2.5,3.25],[-.3,5],[7.9,.1]]){ const p=F.at(w,r,k), q=F.cellAt(p.x,p.y,w), b=F.at(w,q.r,q.k); far=Math.max(far,Math.abs(p.x-b.x),Math.abs(p.y-b.y),Math.abs(q.r-r)*p.s,Math.abs(q.k-k)*p.s); }
    const a=F.at(w,0,0), z=F.at(w,G.h,G.w); if(Math.abs((z.x-a.x)-G.w*a.s)>.5||Math.abs((z.y-a.y)-G.h*a.s)>.5) far=99;
    if(rest){ const e=.34*a.s; if(a.x-e<f.x-.5||a.y-e<f.y-.5||z.x+e>f.x+f.w+.5||z.y+e>f.y+f.h+.5) out++; for(const c of G.cells){ const p=F.at(w,Math.floor(c/9)+.5,c%9+.5); if(F.roofAt(p.x,p.y)!==w) lost++; } } }
  T(far<1,tag+': at and cellAt agree ('+far.toFixed(3)+' px)'); if(rest){ T(!out,tag+': roofs inside the frame'); T(!lost,tag+': roofAt finds every square'); } };
window.pixels=()=>{ const v=cv(); return v.getContext('2d').getImageData(0,0,v.width,v.height); };
// the box, in window pixels, in which two pictures differ
window.differ=(a,b)=>{ let x0=1e9,y0=1e9,x1=-1,y1=-1; const k=X.ratio; for(let y=0;y<a.height;y++) for(let x=0;x<a.width;x++){ const i=(y*a.width+x)*4; if(Math.abs(a.data[i]-b.data[i])+Math.abs(a.data[i+1]-b.data[i+1])+Math.abs(a.data[i+2]-b.data[i+2])>90){ if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; } } return [x0/k,y0/k,(x1+1)/k,(y1+1)/k]; };
"""

def launch(pw, which):
    if which == 'chrome': return pw.chromium.launch(channel='chrome', headless=True, args=['--use-angle=metal'])
    try: return pw.webkit.launch(headless=True)
    except Exception:
        exe = sorted(glob.glob(os.path.expanduser('~/Library/Caches/ms-playwright/webkit-*/pw_run.sh'))); return pw.webkit.launch(headless=True, executable_path=exe[-1])

def one(pw, which, only=()):
    b = launch(pw, which); errs = []; good = bad = 0; info = []
    for (w, h, d) in SIZES:
        tag = '%dx%d@%d' % (w, h, d)
        if only and tag not in only: continue
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=d); pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(tag + ' ' + str(e)[:300])); pg.on('console', lambda m: m.type == 'error' and errs.append(tag + ' ' + m.text[:200]))
        pg.goto(URL); pg.evaluate('()=>{' + HELP.replace('const F=FLAT, X=F.test;', 'window.F=FLAT; window.X=FLAT.test;') + '}')
        # where things are: every roof, every way to look, at rest, half way, after a new frame and a new size
        pg.evaluate("""async()=>{ X.clock(1000); for(const R of E.ROOFS){ show(R.id,'mid','A'); for(const l of ['A','B','both']){ F.look(l,true); agree(R.id+' '+l,true); } }
          show('c','late','A'); let t=2000; for(const l of ['B','both','A','both','B','A']){ X.step(t); F.look(l); for(const d of [1,120,300,480,599]){ X.step(t+d); agree('gliding to '+l+' '+d+' ms'); } X.step(t+600); agree('arrived '+l,true); t+=1000; }
          F.look('A',true); X.step(t); F.look('B'); let was=null, leap=0; for(let d=0;d<=620;d+=4){ if(d===200) F.frame(Object.assign(frameFor(),{h:frameFor().h-20})); X.step(t+d); const p=[F.at('A',4,4),F.at('B',4,4)]; if(was) for(const i of [0,1]) leap=Math.max(leap,Math.hypot(p[i].x-was[i].x,p[i].y-was[i].y)); was=p; if(d===200||d===204) agree('new frame while gliding'); } T(leap<Math.hypot(innerWidth,innerHeight)*.03,'a new frame half way makes no leap ('+leap.toFixed(1)+' px in 4 ms)'); X.step(t+900); F.frame(frameFor()); agree('new frame',true); F.resize(); agree('resized',true); F.home(true); X.step(t+2000); const p=F.at('A',1,1), q=F.cellAt(p.x,p.y,'A'); T(Math.abs(q.r-1)+Math.abs(q.k-1)<.01,'home: at and cellAt agree'); }""")
        # what is painted lies where at() says: the picture with and without one bed or pot differs in just its squares
        pg.evaluate("""async()=>{ for(const l of ['A','B','both']){ show('d','start',l); X.step(1e6); const m=model(S), a=pixels(), id=27, o=1, c=11, P={A:{...m.P.A,beds:[{id,o,c}]},B:{...m.P.B,beds:[{id,o,c}]}}, w=l==='B'?'B':'A', only={...m,P:{A:m.P.A,B:m.P.B,[w]:P[w]}}; F.sync(only,{quiet:true}); X.step(1e6); const [x0,y0,x1,y1]=differ(a,pixels()), y=E.BEDS[id].way[o], p=F.at(w,1,2), z=F.at(w,1+y.h,2+y.w), e=Math.max(Math.abs(x0-p.x),Math.abs(y0-p.y),Math.abs(x1-z.x),Math.abs(y1-z.y)); T(e<1+.05*p.s,'a bed is painted where at() says, look '+l+' ('+e.toFixed(2)+' px)'); } }""")
        # a roof planted move by move looks the same as one painted at once
        if d != 1: pg.evaluate("""async()=>{ X.clock(1e6); const l=game('g'); F.sync(model(l[0]),{quiet:true}); F.look('A',true); X.step(1e6); for(const s of l.slice(1,-8)){ F.sync(model(s),{quiet:true}); X.step(1e6); } const n=X.stats.built, a=pixels(); F.sync(model(l[0]),{quiet:true}); X.step(1e6); F.sync(model(l[l.length-9]),{quiet:true}); X.step(1e6); const e=differ(a,pixels()); T(e[2]<1,'planted one by one or all at once: the same picture '+(e[2]<1?'':e.map(Math.round))); }""")
        pg.evaluate("()=>{ X.clock(null); }")
        # memory, with a full late garden on both roofs, a bed in hand and the whole market of pictures
        mem = pg.evaluate("""async()=>{ show('d','over','A'); await settle(); F.look(innerWidth>innerHeight?'both':'B'); await settle(); show('d','late',innerWidth>innerHeight?'both':'A'); await settle(); for(const z of [48,64,72,96,120]) for(const o of [0,1]) for(const b of E.BEDS) F.thumb(b.id,o,z); const t0=F.thumb(3,0,96); for(const b of E.BEDS) F.thumb(b.id,0,96); T(F.thumb(3,0,96)===t0,'a whole market of pictures stays in the cache'); F.ghost(hand('A',true)); await zz(200); const n=X.bytes(); F.ghost(null); T(n<%d*1048576,'canvases take '+(n/1048576).toFixed(1)+' MB'); return n/1048576; }""" % MB)
        # speed. The one-pixel read makes the browser finish painting before the clock is read. After one such read Chrome paints that canvas
        # without the graphics chip, so every reading gets a new canvas; "by hand" is what it takes without the chip. Other work shares this Mac: the quicker readings count.
        # The first sync is the first frame, with the roof that is looked at. The other roof and the town follow in the next ones.
        sp = pg.evaluate("""async()=>{ const med=l=>l.sort((a,b)=>a-b)[l.length>>2], done=()=>cv().getContext('2d').getImageData(0,0,1,1), full=[], calls=[], slow=[], first=[], late=S, both=innerWidth>innerHeight?'both':'A';
          for(let i=0;i<7;i++){ boot(); show('d','late',both); await settle(); await zz(60); const t=performance.now(); X.full(); calls.push(performance.now()-t); done(); full.push(performance.now()-t); for(let j=0;j<2;j++){ await zz(5); const u=performance.now(); X.full(); done(); if(j) slow.push(performance.now()-u); } }
          for(let i=0;i<5;i++){ boot(); const m=model(stateAt('b','late')); await zz(200); const t=performance.now(); F.sync(m,{quiet:true}); X.frame(); done(); first.push(performance.now()-t); await settle(); }
          return {full:med(full),calls:med(calls),slow:med(slow),first:med(first)}; }""")
        fine = pg.evaluate("([a,b])=>{ T(a<8,'a full redraw takes '+a.toFixed(1)+' ms'); T(b<60,'the first sync takes '+b.toFixed(1)+' ms'); }", [sp['full'], sp['first']])
        info.append('%-12s %4.1f MB, redraw %.1f ms (the calls %.1f, by hand %.1f), first sync %.0f ms' % (tag, mem, sp['full'], sp['calls'], sp['slow'], sp['first']))
        if (w, h) in [(390, 844), (1376, 1032)] and d != 1:
            pg.evaluate("""async()=>{ for(const k of ['init','gfx','resize','pause','frame','look','sync','play','rush','ghost','mark','cellAt','at','roofAt','thumb','home','stop']) T(typeof F[k]==='function','there is '+k+'()'); T('onThumb' in F,'there is onThumb');
              const LIMIT={over:3000}, fx=w=>[{k:'treat',w},{k:'bed',w,id:3,i:1,o:0,c:0},{k:'pot',w,c:40},{k:'rest',w,n:4},{k:'walk',w,from:1,to:5},{k:'harvest',w,d:6,n:4},{k:'harvest',w,d:6,n:0},{k:'gift',w,d:9,g:'pot'},{k:'gift',w,d:9,g:'jar'},{k:'gift',w,d:9,g:'treat'},{k:'wish',w,q:'rows',n:5},{k:'turn',w,again:false},{k:'undo'},{k:'undo',w},{k:'over',win:w},{k:'over',win:null},{k:'something new',w},{}];
              for(const st of [false,true]){ boot({still:st}); show('b','late','A'); await settle(); for(const w of ['A','B']) for(const f of fx(w)){ const t=performance.now(); let how='late'; await Promise.race([F.play(f,model(S)).then(()=>how='',()=>how='refused'),zz(4000)]); const ms=performance.now()-t; T(!how&&ms<(LIMIT[f.k]||1600)+60,(st?'still, ':'')+f.k+' settles ('+Math.round(ms)+' ms'+(how?', '+how:'')+')'); } }
              boot(); show('b','mid','A'); await settle(); let left=0, t=performance.now(); const all=fx('A').filter(f=>f.k).map(f=>{ left++; return F.play(f,model(S)).then(()=>left--); }); F.rush(); await Promise.all(all); T(performance.now()-t<80&&!left,'rush finishes everything at once'); T(!X.live().acts,'nothing left to play');
              // a whole game, played out and rushed, never ends in a different picture than the same state shown at once
              const l=game('f'); F.sync(model(l[0]),{quiet:true}); await settle(); for(const s of l.slice(1)){ for(const f of s.fx){ const p=F.play(f,model(s)); F.rush(); await p; } F.sync(model(s)); } await settle();
              // the still picture: the same sync twice paints nothing, and nothing moves by itself
              boot({still:true}); show('a','late','A'); await settle(); await zz(80); let n=X.stats.draws; F.sync(model(S)); F.sync(E.clone(model(S))); F.sync(model(S),{quiet:true}); F.look('A'); F.frame(frameFor()); F.mark([]); F.ghost(null); await zz(500); T(X.stats.draws===n,'still: the same sync again paints nothing ('+(X.stats.draws-n)+')');
              boot(); show('a','late','A'); await settle(); await zz(100); n=X.stats.draws; const i0=X.stats.items, b0=X.stats.built; F.sync(E.clone(model(S))); await zz(1000); n=X.stats.draws-n; T(n>5&&n<=21,'bees fly at '+n+' frames a second'); T(X.stats.items===i0&&X.stats.built===b0,'the same sync again plants nothing');
              n=X.stats.draws; F.pause(true); await zz(300); T(X.stats.draws===n,'paused: no frames'); const pp=F.play({k:'bed',w:'A',id:3,i:0,o:0,c:0},model(S)); let on=true; pp.then(()=>on=false); await zz(1400); T(!on,'an animation settles while paused'); F.pause(false); await zz(200); T(X.stats.draws>n,'and on again');
              // odd things a finger can do
              F.ghost({w:'A',id:31,o:0,c:80,ok:false}); await zz(60); F.ghost({w:'A',id:31,o:5,c:null,x:10,y:900}); await zz(60); F.ghost({w:'B',id:'pot',o:0,c:3,ok:true}); await zz(60); F.ghost({w:'A',id:2,o:1,x:200,y:300}); await zz(30); F.ghost({w:'A',id:2,o:2,c:12,ok:true}); await zz(150); F.ghost(null); F.mark([{w:'A',cells:[0,1,10,80],k:'hint'},{w:'B',cells:[],k:'bad'},{w:'A',cells:[3],k:'none such'}]); await zz(100); F.mark([]); F.look('B'); await zz(100); F.look('A'); F.home(); await zz(700); F.home(true); F.sync(model(S)); F.look('A'); await settle(); T(F.cellAt(NaN,3,'A')===null,'cellAt says null to nonsense');
              for(const gap of [0,700]){ show('a','mid','A'); await settle(); const l=game('a'), i=l.indexOf(S), j=[...Array(i).keys()].reverse().find(k=>l[k+1].fx[0].k==='bed'||l[k+1].fx[0].k==='treat'); F.sync(model(l[j+1]),{quiet:true}); await settle(); F.sync(model(l[j]),{quiet:true}); await zz(gap); const t=performance.now(); await F.play({k:'undo',w:l[j+1].by},model(l[j])); T(performance.now()-t>250,'taking back is acted out '+gap+' ms after the sync'); }
              const m0=boot.moves||0; F.look('B'); await settle(); await zz(60); const m1=boot.moves; T(frameFor().wide?m1-m0<3:m1-m0>5,frameFor().wide?'side by side nothing glides':'onMove is called while it glides'); await zz(200); T(boot.moves===m1,'and not after'); T(F.thumb(5,1,60)===F.thumb(5,1,60)&&F.thumb('pot',0,60).width>0,'thumb is kept');
              // stop
              const q=F.play({k:'wish',w:'A',n:5},model(S)); F.look('A'); F.stop(); const was=X.stats.draws; let end=false; q.then(()=>end=true); await zz(500); T(end,'stop settles what was playing'); T(X.stats.draws===was&&!X.live().raf&&!X.live().nap&&!X.live().cv,'stop stops'); T(X.pool()===0&&X.bytes()===0,'stop gives every canvas back'); F.sync(model(S)); F.look('B'); F.ghost(null); F.mark([]); F.rush(); F.resize(); F.pause(false); await F.play({k:'rest',w:'A',n:2},model(S)); F.stop(); const lone=F.thumb(4,0,64); T(lone&&lone.width>0,'thumb works without init');
              boot(); show('e','mid','B'); await settle(); agree('after a new start',true); F.gfx('low'); await settle(); agree('low',true); F.gfx('high'); await settle(); agree('high',true); }""")
        r = pg.evaluate('()=>[ok.length,[...new Set(bad)]]'); good += r[0]; bad += len(r[1]); [print('  FAIL', which, tag, x) for x in r[1]]; ctx.close()
    b.close()
    for e in sorted(set(errs)): print('  ERROR', which, e)
    print(which, good, 'fine,', bad + len(set(errs)), 'wrong'); [print('  ', i) for i in info]
    return bad + len(set(errs))

if __name__ == '__main__':
    with sync_playwright() as pw: n = sum(one(pw, x, [a for a in sys.argv[1:] if '@' in a]) for x in ([a for a in sys.argv[1:] if '@' not in a] or ['chrome', 'webkit']))
    sys.exit(1 if n else 0)
