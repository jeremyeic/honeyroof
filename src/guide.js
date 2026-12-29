// ===== The guide: all of Honeyroof in plain words. html({roof,wishes,ctx}) gives the whole page as a string of sections. =====
// Rule numbers are read from the engine. Worked examples are plain sentences with a position beside them (EX), and tests/words_test.js
// plays each one: `now` lists, in order, every number in the sentence as the engine has it (true = another fact, which must hold).
const GUIDE = (() => {
const {RULE,ROOFS,WISH,WISHES,BEDS,FLOWERS,geo,pl} = E;
const [P1,P2] = RULE.wish, BIG = ROOFS.find(r=>!r.small), SMALL = ROOFS.find(r=>r.small), LAST = BIG.days, NEAR = RULE.reach, FAR = RULE.reach+RULE.more;
const SIZES = BEDS.map(b=>b.size), BIGGEST = Math.max(...SIZES), SMALLEST = Math.min(...SIZES);
const G0 = E.newGame({gid:'guide',roof:BIG.id,x:1}), G1 = E.newGame({gid:'guide',roof:SMALL.id,x:1});
const visits = (S,k) => S.gifts.filter(g=>!k||g.k===k).length, harvests = D => Math.floor(D/RULE.week);

// ---------- words ----------
const list = (a,and='and') => a.length<2?a.join(''):a.slice(0,-1).join(', ')+' '+and+' '+a[a.length-1];
const cap = s => s[0].toUpperCase()+s.slice(1), nth = n => n+({1:'st',2:'nd',3:'rd'}[n%100>10&&n%100<14?0:n%10]||'th');
const p = (...s) => s.map(x=>`<p>${x}</p>`).join(''), ul = (...s) => `<ul>${s.map(x=>`<li>${x}</li>`).join('')}</ul>`, ol = (...s) => `<ol>${s.map(x=>`<li>${x}</li>`).join('')}</ol>`, h4 = t => `<h4>${t}</h4>`;
const table = (head,rows) => `<table><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
// what stands on a roof, in words, with how many squares it takes
const STANDS = {a:['a chimney','the chimney'],b:['a water tank','the water tank'],c:['a dome','the dome'],d:['an open courtyard in the middle','the courtyard'],f:['4 chimneys','a chimney'],h:['a skylight','the skylight']};
const LOOKS = {a:'A plain block, good for a first game.',b:'Narrow at the top and wide below.',c:'Round, so it has many corners.',d:'A ring around a hole.',e:'With steps at two of its corners.',f:'There’s only a narrow strip between each chimney and the edge.',g:'Two wings, joined in the middle.',h:'The small one, for a short game.'};
const stands = G => STANDS[G.id]?`${STANDS[G.id][0]}${G.solid.length>1&&!/\d/.test(STANDS[G.id][0])?` (${G.solid.length} squares)`:''}`:'nothing';

// ---------- worked examples: a game, `set` changes what the example needs, then the moves `acts` ----------
const act = t => t==='r'?{t:'rest'}:t[0]==='p'?{t:'pot',c:parseInt(t.slice(1),36)}:{t:'bed',i:+t[1],o:+t[2],c:parseInt(t.slice(3),36)}, acts = t => t.split(' ').filter(Boolean).map(act);
const bed = (S,i) => BEDS[E.stall(S,i)], crop = X => X.fx.filter(f=>f.k==='harvest'), sum = l => l.reduce((n,x)=>n+x,0), SHED = {gid:'first-bed-1787',roof:'h',x:1}, YARD = {gid:'honey-334',roof:'a',x:1};
// a position made to order: the game as it starts, with these days, hives and so on
const put = (S,o={}) => { S=E.clone(S); for(const w of ['A','B']) Object.assign(S.P[w],o[w]||{}); S.gifts.forEach(g=>{ g.by=g.day<=Math.max(S.P.A.day,S.P.B.day)?'B':null; }); if(o.cur) S.cur=o.cur; S.last=o.last||'B'; return S; };
const EX = {
  turn:{game:SHED, acts:acts('b1100'),
    say:'You’re on day 0 with 6 honey. You take the lavender bed: 3 squares, 1 honey, 3 days. You plant it, have 5 honey left, and go to day 3.',
    now:(a,b)=>[a.P.A.day,a.P.A.honey,bed(a,1).size,bed(a,1).cost,bed(a,1).days,b.P.A.honey,b.P.A.day,FLOWERS[bed(a,1).f]==='lavender'&&a.cur==='A']},
  cat:{game:YARD, acts:acts('b1000'),
    say:'You take the 2nd bed after the cat. The cat sits down in its place, so your neighbour can choose from the 3rd, the 4th and the 5th.',
    now:(a,b)=>[b.fx.find(f=>f.k==='bed').i+1,...[0,1,2].map(i=>[0,1,2,3,4,5].findIndex(j=>E.stall(a,j)===E.stall(b,i))+1),b.cur==='B']},
  again:{game:SHED, acts:acts('b1100 b1000 b070r'), from:2,
    say:'You’re on day 3 and your neighbour is on day 7. You plant a bed that takes 2 days and go to day 5. You’re still behind, so you go again.',
    now:(a,b)=>[a.P.A.day,a.P.B.day,bed(a,0).days,b.P.A.day,b.cur==='A']},
  same:{game:SHED, acts:acts('b1100 b1000 b070r b111a'), from:3,
    say:'Then another bed of 2 days brings you to day 7 as well. You were the last to get there, so you go once more.',
    now:(a,b)=>[bed(a,1).days,b.P.A.day,b.P.B.day===b.P.A.day&&b.cur==='A']},
  hives:{game:YARD, set:{A:{day:11,hives:3},B:{day:12}}, acts:acts('b010k'),
    say:'You have 3 hives and you’re on day 11. You plant a bed with 3 more, which takes 7 days, so you go to day 18. The harvests on days 12 and 18 bring you 6 honey each, 12 in all.',
    now:(a,b)=>[a.P.A.hives,a.P.A.day,bed(a,0).hives,bed(a,0).days,b.P.A.day,...crop(b).map(f=>f.d),crop(b)[0].n,sum(crop(b).map(f=>f.n)),crop(b).length===2&&crop(b)[1].n===crop(b)[0].n]},
  rest:{game:YARD, set:{A:{day:14,hives:2},B:{day:19}}, acts:acts('r'),
    say:'You’re on day 14 and your neighbour is on day 19. You rest for 6 days, to day 20, and get 6 honey. Your 2 hives bring 2 more at the harvest on day 18.',
    now:(a,b)=>[a.P.A.day,a.P.B.day,b.fx[0].n,b.P.A.day,b.fx[0].n,a.P.A.hives,crop(b)[0].n,crop(b)[0].d,b.P.A.honey-a.P.A.honey===b.fx[0].n+crop(b)[0].n&&b.cur==='B'&&crop(b).length===1]},
  jar:{game:YARD, set:{A:{day:12},B:{day:13}}, acts:acts('b1000'),
    say:'A visitor waits on day 15 with a jar. You’re on day 12 and your neighbour is on day 13. You plant a bed that takes 4 days and pass the visitor first, so you get the 4 honey.',
    now:(a,b)=>{ const g=b.fx.find(f=>f.k==='gift'); return [g.d,a.P.A.day,a.P.B.day,bed(a,1).days,RULE.jar,g.g==='jar'&&b.P.A.honey===a.P.A.honey-bed(a,1).cost+RULE.jar]; }},
  treat:{game:YARD, acts:acts('b4000'),
    say:'You want the small poppy bed, but it’s the 5th after the cat. You give the cat 1 of your 2 treats, pay the 2 honey the bed costs, and plant it.',
    now:(a,b)=>[b.fx.find(f=>f.k==='bed').i+1,a.P.A.treats-b.P.A.treats,a.P.A.treats,bed(a,4).cost,FLOWERS[bed(a,4).f]==='poppy'&&bed(a,4).size===2&&a.P.A.honey-b.P.A.honey===bed(a,4).cost]},
  // a whole game, to its end: every point of both
  score:{game:{gid:'last-days-341',roof:'h',x:0}, acts:acts('b030k b000j r b201i b0101 r r p0s r r b2104 p0m b100u r r b000c b001a b101i r b521d r b0000 r b170i p1n b2401 r b130i b0611'),
    rows:[['Honey','14: +7','4: +2'],['Wishes','5 and 2: +7','5: +5'],['Treats left','1: +1','2: +2'],['Bare squares','6: −6','5: −5'],['Patches','3: −6','1: −2'],['Total','<b>3</b>','<b>2</b>']],
    say:'You win, 3 to 2. Your neighbour had fewer bare squares and fewer patches, but you granted 2 wishes and saved more honey.',
    now:(a,b)=>{ const s=w=>b.over[w], q=w=>b.P[w].got.map(g=>g.n), r=w=>[[s(w).left,s(w).honey],[...q(w),s(w).wish],[s(w).treat,s(w).treat*RULE.treat],[s(w).bare,-s(w).bare*RULE.bare],[s(w).patches,-s(w).patches*RULE.patch],[s(w).sum]], A=r('A'), B=r('B'); return [...A.flatMap((x,i)=>[...x,...B[i]]),s('A').sum,s('B').sum,q('A').length,b.over.win==='A'&&s('B').bare<s('A').bare&&s('B').patches<s('A').patches&&s('A').left>s('B').left]; }},
};
const text = x => (x.rows?table(['','You','Your neighbour'],x.rows):'')+(x.rows?`<p>${x.say}</p>`:x.say);
const ex = id => `<div class="ex"><b>Example</b> ${text(EX[id])}</div>`;
// for the tests: the position before the last move and after it, and the words with every number in them
const examples = Object.entries(EX).map(([id,x])=>({id,say:text(x),play:()=>{ let S=put(E.newGame(x.game),x.set||{cur:null,last:null}), a=S; if(!x.set) S=a=E.newGame(x.game); const all=[]; for(const m of x.acts){ const no=E.why(S,m); if(no) throw new Error(id+': '+no); a=S; S=E.apply(S,m); all.push(S); } return {a,b:S,all}; },now:x.now}));

// ---------- the wishes: what to do, and what counts, with this roof's numbers when there is one ----------
const goal = (k,G) => WISH[k].now({grid:Array(E.N).fill(0),beds:[],hives:0},G)[1];
const WHAT = {
  lawn:   n=>[`Plant a square of ${Math.sqrt(n)} by ${Math.sqrt(n)} anywhere on the roof, with nothing bare inside it.`,'Flower pots count.'],
  rows:   n=>[`Plant ${n} whole rows, from one edge of the roof to the other.`,'Rows run from left to right; lines from top to bottom don’t count. They don’t have to be next to each other. If something stands in a row, or the roof has a gap there, only its squares of roof have to be planted. Flower pots count.'],
  corners:n=>[`Plant all ${n} corners of the roof.`,'A corner is a square where the roof ends on two sides that meet, for example above it and to its left. Steps in the edge make corners too, but things that stand on the roof don’t. Flower pots count.'],
  chimney:(n,t)=>[`Plant all ${n} squares around ${t}.`,'The ones that touch it only at a corner count too. Flower pots count.'],
  meadow: n=>[`Join ${n} squares of the same flower.`,'They have to touch side by side, not only at a corner. It can be several beds. Flower pots don’t count.'],
  hum:    n=>[`Have ${n} hives on your roof.`,'All hives count, wherever they are.'],
  mixed:  n=>[`Plant ${n} beds that each touch all 3 other flowers.`,'The beds have to touch side by side, not only at a corner. Flower pots don’t count.'],
};
const never = k => ROOFS.filter(r=>!WISH[k].on(geo(r.id))).map(r=>r.name);
const thing = G => G.solid.length?STANDS[G.id][1]:'';
// the seven in general: numbers of the big roofs, then of the small one where it differs
function wishText(k){ const big=ROOFS.filter(r=>!r.small&&WISH[k].on(geo(r.id))), n=[...new Set(big.map(r=>goal(k,geo(r.id))))].sort((a,b)=>a-b), s=WISH[k].on(geo(SMALL.id))?goal(k,geo(SMALL.id)):0, off=never(k);
  const w=k==='chimney'?['Plant every square around what stands on the roof: '+list(big.concat(s?[SMALL]:[]).map(r=>STANDS[r.id][1]),'or')+`. That’s ${list(ROOFS.filter(r=>WISH[k].on(geo(r.id))).map(r=>goal(k,geo(r.id))).filter((x,i,l)=>l.indexOf(x)===i).sort((a,b)=>a-b),'or')} squares.`,WHAT[k]()[1]]:k==='corners'?['Plant every corner of the roof.',WHAT[k]()[1]+` There are ${n[0]} to ${n[n.length-1]} of them, depending on the roof.`]:WHAT[k](n[0]);
  return h4('{wish} '+WISH[k].name)+p(w[0]+(s&&s!==n[0]&&k!=='corners'&&k!=='chimney'?` On ${SMALL.name} it’s ${s}.`:''),w[1]+(off.length?` This wish never comes up on ${list(off,'or')}.`:'')); }

// ---------- the sections: [id, title, body] ----------
const SECTIONS = [
['idea','What you’re trying to do',()=>p(
  `You and your neighbour live in a small hill town. Each of you has a bare roof, and both roofs have the same shape. You have one summer to turn yours into a garden.`,
  `On your turn you take a flower bed from the market, pay for it with honey {honey}, and plant it on your roof. Beds have different shapes, so you turn them until they lie close together.`,
  `At the end of the summer you count points. <b>Bare squares cost points. Honey, wishes and treats bring some.</b> Whoever has more points wins.`,
  `Many games end with a total below 0. That’s normal: you only need more than your neighbour.`,
  `Nothing is hidden. You both see both roofs, all the honey and the whole market, and after the start there’s no luck at all.`)],

['turn','Your turn',()=>p(`On your turn you do one of two things:`)+ol(
  `<b>Take a bed.</b> Choose one of the next ${NEAR} beds after the cat, pay its honey, plant it on your roof, and go forward on the calendar by its days.`,
  `<b>Rest.</b> Go to the day after your neighbour’s day, and get 1 honey for each day.`)
  +ex('turn')+p(`Every bed in the market shows three things: what it costs in honey {honey}, how many days it takes {day}, and how many hives {hive} it has, if any.`,
  `After that it’s not always your neighbour’s turn. Whoever is behind on the calendar goes next.`)],

['market','The market and the cat',()=>p(
  `The beds lie in a ring, and the market cat {cat} sits between two of them. You may take one of the next ${NEAR} beds after the cat.`,
  `When you take a bed, the cat sits down where it was. So you also decide which ${NEAR} beds your neighbour can choose from.`)+ex('cat')
  +p(`The beds the cat walks past stay in the ring and come round again later. A bed that’s taken is gone, and no new ones come. There are ${BEDS.length} beds, or ${G1.ring.length} on ${SMALL.name}. To see them all in order, tap <b>All</b> at the end of the market.`)],

['plant','Planting a bed',()=>p(
  `A bed covers ${SMALLEST} to ${BIGGEST} squares. You can turn it, and you can flip it, which gives you its mirror image. It may go anywhere on your roof, as long as it fits. It doesn’t have to touch your other beds.`,
  `It doesn’t fit if any part of it`)+ul(
  `goes over the edge of the roof,`,
  `lies on another bed or on a flower pot,`,
  `lies on something that stands there, such as a chimney.`)
  +p(`Once a bed is planted, it stays there all summer. If there’s no room for a bed on your roof at all, you can’t take it.`)],

['honey','Honey',()=>p(
  `Honey {honey} is what you pay with. You start with ${RULE.honey}. Whoever goes second gets ${RULE.second} more, because going first helps a little.`,
  `You get more honey in three ways:`)+table(['From','Honey'],[['Hives {hive}','1 for each hive, at every harvest'],['Resting {day}','1 for each day you rest'],['A jar from a visitor',`${RULE.jar}`]])
  +p(`You can’t take a bed that costs more than you have. At the end of the summer, every ${RULE.point} honey you still have are 1 point. If 1 is left over, it’s worth nothing.`)],

['days','Days, and whose turn it is',()=>p(
  `The summer has ${LAST} days, or ${SMALL.days} on ${SMALL.name}. You both start on day 0, and the game chooses who goes first. The watering can on the calendar is the teal player, and the straw hat is the raspberry one.`,
  `When you plant a bed, you go forward by its days. <b>Whoever is behind goes next.</b> So after a long bed your neighbour may have several turns, and after a short one you may go again.`)
  +ex('again')+p(`<b>If you’re both on the same day,</b> the one who got there last goes next.`)+ex('same')],

['hives','Hives and harvest days',()=>p(
  `Some beds have hives {hive}, the small houses with bees. <b>Every ${nth(RULE.week)} day is a harvest</b>: days ${[1,2,3].map(n=>n*RULE.week).join(', ')} and so on. The last day is one too. When you reach a harvest day or go past it, each hive on your roof brings 1 honey.`,
  `A new bed’s hives already count on the way, at the harvests its own days take you past.`)+ex('hives')
  +p(`The earlier you plant a hive, the more it brings. In a summer of ${LAST} days, one hive brings:`)
  +table(['Planted on','Harvests left','Honey','Points'],[0,2,4,6].map(n=>n*RULE.week).map(d=>{ const h=E.harvests(G0,d,LAST); return ['Day '+d,h,h,h/RULE.point]; }))],

['rest','Resting',()=>p(
  `If no bed suits you, or you can’t pay for one, rest. You go to the day after your neighbour’s day, and get 1 honey for each day you go forward. On the way, harvests and visitors count as always.`)
  +ex('rest')+p(`After a rest it’s your neighbour’s turn, because you’re ahead now. You never go past the last day of the summer.`)],

['visitors','Visitors and flower pots',()=>p(
  `On some days a visitor waits on the calendar with a present. <b>The first of you to reach that day, or go past it, gets it.</b> The other one gets nothing.`)
  +table(['Present','What it does'],[['{pot} Flower pot','Covers 1 bare square'],['{honey} Jar',`${RULE.jar} honey`],['{treat} Treat','One more treat for the cat']])
  +p(`In a summer of ${LAST} days there are ${visits(G0)}: ${pl(visits(G0,'pot'),'flower pot')}, ${pl(visits(G0,'jar'),'jar')} and ${pl(visits(G0,'treat'),'treat')}. On ${SMALL.name} there are ${visits(G1)}: ${pl(visits(G1,'pot'),'flower pot')} and ${pl(visits(G1,'jar'),'jar')}. The days are always the same, but each game has the presents in a different order.`)
  +ex('jar')+p(`<b>A flower pot is planted right away,</b> on any bare square you like. No bed is that small, so use it for a hole that nothing else can fill. If your roof has no bare square left, you don’t need it and it’s lost.`)],

['treats','Treats',()=>p(
  `You start with ${RULE.treats} treats {treat}. For ${RULE.treat} treat the cat goes further, and you may take the ${nth(NEAR+1)}, ${nth(NEAR+2)} or ${nth(FAR)} bed after it. You still pay the bed’s honey.`)
  +ex('treat')+p(`Every treat you keep to the end is ${pl(RULE.treat,'point')}. You can’t use more than ${RULE.treat} in a turn, so beds further away have to wait until the cat comes closer.`)],

['wishes','Wishes',()=>p(
  `Two wishes {wish} are chosen for each game, and they’re the same for both of you. You grant one as soon as your roof shows what it asks for. The game sees it by itself, and you can’t lose it again.`,
  `<b>The first to grant a wish gets ${P1} points. The other can still get ${P2} for it later.</b>`,
  `If you’d like a simpler game, turn off <b>Two wishes</b> before you start. These are all ${WISHES.length}:`)+WISHES.map(wishText).join('')],

['end','The end and the points',()=>p(
  `When you reach the last day, you’re done and don’t take any more turns. When both of you are there, the summer is over.`,
  `A bed may take more days than are left. You stop on the last day, and the other days cost you nothing.`)
  +table(['At the end','Points'],[[`Every ${RULE.point} honey left`,'+1'],['A wish you granted',`+${P1} or +${P2}`],['A treat you kept','+'+RULE.treat],['A bare square','−'+RULE.bare],['A patch of bare squares','−'+RULE.patch]])
  +p(`A patch is a group of bare squares that touch side by side. Even a single bare square is a patch, so it costs ${RULE.bare+RULE.patch} points in all. 6 bare squares in 1 patch cost ${6*RULE.bare+RULE.patch} points, and 6 in 3 patches cost ${6*RULE.bare+3*RULE.patch}.`)
  +h4('A whole count')+p(`The end of a game on ${SMALL.name}. In each box, first what was there, then the points for it:`)+ex('score')
  +p(`<b>If you have the same number of points,</b> the one with fewer bare squares wins. If that’s the same too, whoever reached the last day first wins.`)],

['ideas','Good first ideas',()=>ul(
  `<b>Look for hives early.</b> A hive you plant in the first days brings honey at up to ${harvests(LAST)} harvests. Near the end it brings almost nothing.`,
  `<b>Start at an edge or in a corner,</b> and put each new bed right against the last ones. That leaves fewer small gaps.`,
  `<b>Don’t leave holes of 1 square.</b> Only a flower pot fits there, and there are only ${visits(G0,'pot')} in the whole summer for both of you.`,
  `<b>Look at the days as well as the honey.</b> With a bed of few days you may stay behind, and then you go again.`,
  `<b>See what you leave for your neighbour.</b> The cat sits down where your bed was, and the ${NEAR} beds after it are theirs to choose from.`,
  `<b>Rest when you can’t pay for a bed you want,</b> especially if a harvest is on the way.`,
  `<b>Read the wishes before you plant your first bed.</b> ${P1} points are as much as ${P1*RULE.point} honey.`,
  `<b>Near the end, cover squares.</b> 1 more square planted is worth as much as ${RULE.bare*RULE.point} honey, and filling a whole patch saves ${RULE.patch} points more.`)],

['faq','Questions that come up',()=>[
  ['Do my beds have to touch each other?','No. They may lie anywhere they fit. But close together they leave fewer gaps.'],
  ['Can I move a bed later?','No. Once it’s planted it stays. You can only take the whole move back with <b>Undo</b>, as long as your neighbour hasn’t moved.'],
  ['What if I pass two harvests with one bed?','You get both. The hives of the bed you’ve just planted count too.'],
  ['What if a bed takes more days than are left?','You stop on the last day, and the rest of the days cost nothing.'],
  ['My neighbour stops on the day I’m on. Who goes next?','They do. Whoever got there last goes next.'],
  ['My neighbour has finished. Do I still get turns?','Yes, one after the other, until you reach the last day too.'],
  ['Do I have to take a bed if I can pay for one?','No. You may always rest instead, until you’re on the last day.'],
  ['What if I get two flower pots at once?','You plant both, one after the other, before anything else happens.'],
  ['Do we both get what a visitor brings?','No, only the first of you to get there. When the present is gone, its sign on the calendar fades.'],
  ['Can we both grant the same wish?',`Yes. The first gets ${P1} points and the second ${P2}.`],
  ['Does the chimney cost me points?','No. Only bare squares do. Nothing can be planted where something stands.'],
].map(([q,a])=>`<p><b>${q}</b><br>${a}</p>`).join('')],

['words','Words used in the game',()=>table(['Word','What it means'],[
  ['Bed','A box of flowers in one fixed shape. You buy it in the market and plant it on your roof.'],
  ['Market','All the beds nobody has taken yet, in a ring.'],
  ['Cat {cat}',`Sits in the ring. The ${NEAR} beds after it are the ones you may take.`],
  ['Honey {honey}','What you pay with.'],['Days {day}','How far a bed moves you on the calendar.'],['Hive {hive}','Brings 1 honey at every harvest.'],
  ['Harvest',`Every ${nth(RULE.week)} day of the summer.`],['Rest','Go to the day after your neighbour, for 1 honey a day.'],
  ['Visitor','Waits on a day of the calendar with a present for the first to come by.'],['Flower pot {pot}','Covers 1 bare square.'],['Treat {treat}','Makes the cat go further, once.'],
  ['Wish {wish}','Something to do with your roof that brings points.'],['Bare square {bare}',`A square with nothing on it. It costs ${RULE.bare} at the end.`],['Patch',`Bare squares side by side. Each patch costs ${RULE.patch} more. Weeds grow there when the summer ends.`]])],

['roofs',`The ${ROOFS.length===8?'eight':ROOFS.length} roofs`,()=>p(`You both get the same roof. Change it on the first screen, where you can also see its shape.`)
  +table(['Roof','Squares','Days','In the way'],ROOFS.map(r=>{ const G=geo(r.id); return [`<b>${r.name}</b><br>${LOOKS[r.id]}`,G.cells.length,G.days,cap(stands(G))]; }))
  +p(`On ${SMALL.name} there are fewer beds, none of them with ${BIGGEST} squares, and the wishes ask for less.`)],

['hands','Moving and turning a bed',()=>p(
  `Tap a bed in the market to try it on your roof, or drag it there. Trying costs nothing: <b>nothing happens until you press Plant it.</b>`)+ul(
  `<b>Move it:</b> drag it, or tap the square where you want it.`,
  `<b>Turn it:</b> tap the bed on your roof, or press <b>Turn</b>.`,
  `<b>Flip it:</b> press <b>Flip</b>.`,
  `<b>Put it back:</b> tap the small cross on its card in the market.`)
  +p(`Green squares mean it fits, red ones mean it doesn’t. Above the buttons you see your honey, day and bare squares before and after, and who goes next. While it’s your neighbour’s turn, you can already try beds for your own.`,
  `To rest, press <b>Rest</b>, and once more to agree. For a flower pot, tap a bare square and press <b>Put the pot here</b>. To see your neighbour’s roof, tap it.`)
  +h4('With a keyboard')+table(['Key','What it does'],[['1 to 6','Choose a bed'],['Arrows','Move it'],['R','Turn it'],['F','Flip it'],['Enter','Plant it, or rest'],['Esc','Put it back, or skip your neighbour’s turn'],['U or Z','Undo']])+p(`With a mouse, the wheel turns the bed and the right button flips it.`)],

['undo','Undo',()=>p(
  `<b>Undo</b> takes back your last move, until your neighbour has made one. Against the computer it goes back to before your own last move, so you can try something else.`,
  `On one device, every press takes back one more move. When a game on two devices is over, nothing can be taken back any more.`)],

['help','Suggestions and explanations',()=>p(
  `<b>What can I do?</b> gives you a few good ideas for this turn, each with its reason. Tap one to see it on your roof. A small lamp also marks a good bed in the market. Suggestions only show you things: you always make the move yourself.`,
  `<b>Explain everything</b> tells you what each bed, day, wish and square means for you, right where you tap. It’s on when you start. When there’s more to read than fits, a small arrow opens the rest.`,
  `When your neighbour has moved, the words under the market say what they did. <b>All moves</b> beside it lists the whole summer. <b>Skip</b> takes you straight to your own turn.`,
  `In <b>Settings</b> you can turn off the lamp and the explanations. The four lessons on the first screen show you the game one step at a time.`)],

['ways','Ways to play',()=>ul(
  `<b>Against the computer.</b> It has three levels: Beginner, Gardener and Old master.`,
  `<b>On one device.</b> You take turns on the same screen.`,
  `<b>Online.</b> Each on your own device, as far apart as you like. One of you taps <b>Host online</b> and gets a code of 5 letters and numbers. The other taps <b>Join online</b> and types it in.`,
  `<b>Nearby, in the app.</b> Devices in the same room connect to each other directly. You don’t need internet. Tap <b>Host nearby</b> on one and <b>Join nearby</b> on the other.`,
  `<b>By sound, on the website.</b> Two devices in the same room pass the moves as short chirps. Keep them close together.`,
  `<b>With a third device as the table.</b> Put it between you, tap <b>Be the table</b> and type in the game’s code. It shows both roofs and the market, and you can plant from there too.`)
  +p(`You can also switch during a game. The menu has <b>Play on two devices</b> for a game on one device, and <b>Switch to one device</b> for a game on two.`)],

['alerts','Turn alerts',()=>p(
  `In a game on two devices, you can get a message when it’s your turn. Turn on <b>Turn alerts</b> in <b>Settings</b>. In the app it comes as a notification. On the website it comes through ntfy, a free app: Settings shows you what to subscribe to there.`)],

['saved','Your games',()=>p(
  `Every game is saved by itself after each move. Close Honeyroof whenever you like. On the first screen, <b>Carry on</b> opens the last game you haven’t finished, and <b>Your games</b> further down lists them all.`,
  `<b>What happened</b> in the menu shows every move so far.`)],
];
const toc = SECTIONS.map(([id,title])=>[id,title]);

// ---------- the roof on the table, and the wishes of this game ----------
const key = q => q&&typeof q==='object'?q.k:q;
function nowSection(id,wishes){ const r=ROOFS.find(r=>r.id===id); if(!r) return ''; const G=geo(id), open=Array.isArray(wishes), S=r.small?G1:G0, l=open?wishes.map(key).filter(k=>WISH[k]):[];
  return `<section id="g-now" class="now"><h3>${r.name}</h3>`+p(`${open?'The roof of this game':'The roof you’ve chosen'}: ${G.cells.length} squares, ${G.days} days and ${harvests(G.days)} harvests. ${G.solid.length?`On it: ${stands(G)}. Nothing can be planted there.`:'Nothing stands in the way.'}`,
    `Visitors come on days ${list(S.gifts.map(g=>g.day))}.`)
    +(l.length?p(`<b>The wishes of this game</b>, ${P1} points for the first of you and ${P2} for the other:`)+ul(...l.map(k=>`<b>${WISH[k].name}.</b> `+WHAT[k](goal(k,G),thing(G)).join(' '))):open?p('This game has no wishes.'):'')+'</section>'; }
// ctx isn’t needed: the guide speaks to one reader, and calls the other one the neighbour
function html({roof,wishes}={}){ return nowSection(roof,wishes)+SECTIONS.map(([id,title,body])=>`<section id="g-${id}"><h3>${title}</h3>${body()}</section>`).join(''); }
return {toc,html,examples};
})();
