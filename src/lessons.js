// ===== Four lessons, each a real game. The player makes every move; `reply` is what the neighbour does next. =====
// {id,title,sub,seat,roof,x,gid,start:[actions],steps:[{say,at,want,place,reply,now}]}. `start` plays the game up to where the lesson begins.
// want without o and c: that bed anywhere, and nothing after it may depend on where it went. place: the squares that glow ({o,c}, or {c} for a pot).
// `now` is only for tests/words_test.js: every number in `say`, in order, worked out from the state, and true for each other fact.
// If a rules change breaks a lesson, tests/run_words.py find 1|2|3|4 looks for a new game with the same story.
const LESSONS = (() => {
const {BEDS,RULE,WISH} = E;
// moves as the page writes them: r rest, p<square> a pot, b<steps from the cat><way it lies><square of its top left corner>, squares in base 36
const act = t => t==='r'?{t:'rest'}:t[0]==='p'?{t:'pot',c:parseInt(t.slice(1),36)}:{t:'bed',i:+t[1],o:+t[2],c:parseInt(t.slice(3),36)}, acts = t => t.split(' ').map(act);
const at = t => { const a=act(t); return a.t==='pot'?{c:a.c}:{o:a.o,c:a.c}; }, any = t => ({t:'bed',i:act(t).i});
// what the checks need
const me = S => S.P.A, they = S => S.P.B, b_ = (S,i) => BEDS[E.stall(S,i)], left = S => E.harvests(S,me(S).day,E.days(S)), mine = S => S.cur==='A';
const alone = S => E.patches(S,'A').filter(l=>l.length===1), rows = (S,w) => WISH.rows.now(S.P[w||'A'],E.geo(S.roof)), then = (S,t) => E.apply(S,act(t)), flower = (S,i,f) => E.FLOWERS[b_(S,i).f]===f;
const score = (S,w) => E.score(S,w||'A'), nearest = S => [0,1,2,3,4,5].find(i=>E.spots(S,'A',E.stall(S,i)).some(p=>E.apply(S,{t:'bed',i,o:p.o,c:p.c},true).fx.some(f=>f.k==='wish'&&f.q==='rows')));

return [
{id:'bed', title:'Your first bed', sub:'Take, turn, plant, and whose turn it is', seat:'A', roof:'h', x:1, gid:'first-bed-1787', start:[], steps:[
  {say:'This is your roof. Every square that’s still bare when the summer ends costs you 1 point, so you cover it with flower beds.', at:'roof', want:null, reply:[], now:S=>[RULE.bare,mine(S)]},
  {say:'The beds lie in a ring, and a cat sits among them. On your turn you may take one of the next 3.', at:'market', want:null, reply:[], now:S=>[RULE.reach]},
  {say:'Tap the lavender: it covers 3 squares, costs 1 honey and takes 3 days. Drag it to the glowing squares, tap <b>Turn</b> until it fits, and then <b>Plant it</b>.', at:'bed1', want:act('b1100'), place:at('b1100'), reply:acts('b1000'), now:S=>[b_(S,1).size,b_(S,1).cost,b_(S,1).days,flower(S,1,'lavender')]},
  {say:'That took you to day 3. Your neighbour was behind then, so it was their turn, and they went to day 7.', at:'cal', want:null, reply:[], now:S=>[me(S).day,they(S).day]},
  {say:'Now you’re behind, so it’s your turn. Take the marigolds, and use <b>Flip</b> as well as <b>Turn</b>: their straight side goes along the edge of the roof.', at:'bed0', want:act('b070r'), place:at('b070r'), reply:[], now:S=>[mine(S)&&me(S).day<they(S).day,flower(S,0,'marigold'),![0,1,2,3].some(o=>E.cellsAt(E.stall(S,0),o,27)&&E.cellsAt(E.stall(S,0),o,27).slice().sort().join()===E.cellsAt(E.stall(S,0),7,27).slice().sort().join())]},
  {say:'You’re on day 5 now, and your neighbour is on day 7. You’re still behind, so you go again.', at:'cal', want:null, reply:[], now:S=>[me(S).day,they(S).day,mine(S)]},
  {say:'Take the small poppy bed. This time, plant it wherever you like.', at:'bed1', want:any('b111a'), place:at('b111a'), reply:[], now:S=>[flower(S,1,'poppy')&&b_(S,1).size===2]},
  {say:'Now you’re both on day 7. The last one to arrive goes again, and that’s you.', at:'cal', want:null, reply:[], now:S=>[me(S).day,they(S).day===me(S).day&&S.last==='A'&&mine(S)]},
  {say:'So a turn is: take a bed, plant it, and go on by its days. You’ve spent all your honey, and the next lesson shows how to get more.', at:'honey', want:null, reply:[], now:S=>[me(S).honey===0]},
]},
{id:'honey', title:'Honey and hives', sub:'Harvest days, and when to rest', seat:'A', roof:'a', x:1, gid:'honey-334', start:[], steps:[
  {say:'You start with 6 honey. It pays for your beds, and at the end every 2 honey you have left are 1 point.', at:'honey', want:null, reply:[], now:S=>[me(S).honey,RULE.point,1,mine(S)]},
  {say:'The small houses on a bed are hives. This marigold bed has 3 of them, and it costs all 6 of your honey: plant it on the glowing squares.', at:'bed0', want:act('b010k'), place:at('b010k'), reply:acts('b260k b3006'), now:S=>[b_(S,0).hives,me(S).honey,b_(S,0).cost===me(S).honey&&flower(S,0,'marigold')]},
  {say:'Every 6 days is a harvest, and each hive brings 1 honey. You’ve passed day 6, so your 3 hives have brought 3 honey already.', at:'hives', want:null, reply:[], now:S=>[RULE.week,1,RULE.week,me(S).hives,me(S).honey,me(S).day>=RULE.week]},
  {say:'You have 3 honey, and the 3 beds next to the cat all cost more. So rest: you get 1 honey for each day, up to the day after your neighbour.', at:'rest', want:act('r'), reply:acts('r'), now:S=>[me(S).honey,RULE.reach,1,mine(S)&&[0,1,2].every(i=>b_(S,i).cost>me(S).honey)&&E.restTo(S,'A')===they(S).day+1]},
  {say:'You rested for 6 days and got 6 honey. On the way you passed the harvest on day 12, which brought 3 more.', at:'honey', want:null, reply:[], now:S=>[me(S).day-7,me(S).day-7,2*RULE.week,me(S).hives,me(S).honey===3+6+3]},
  {say:'Now you have 12 honey. The lavender costs 7, but its 2 hives bring 2 honey at each of the 6 harvests to come, and that’s 12.', at:'bed1', want:any('b100m'), place:at('b100m'), reply:[], now:S=>[me(S).honey,b_(S,1).cost,b_(S,1).hives,b_(S,1).hives,left(S),b_(S,1).hives*left(S),flower(S,1,'lavender')]},
  {say:'It took only 1 day, so now you’re both on day 14. You were the last to arrive, so you go again.', at:'cal', want:null, reply:[], now:S=>[1,me(S).day,they(S).day===me(S).day&&mine(S)&&S.last==='A']},
  {say:'Hives are worth the most early in the summer, because they bring honey at every harvest. And when you can’t pay for a good bed, resting is a good turn too.', at:'hives', want:null, reply:[], now:S=>[me(S).hives===5]},
]},
{id:'wish', title:'Holes, treats and wishes', sub:'Flower pots, the cat, and extra points', seat:'A', roof:'c', x:0, gid:'wish-41', start:acts('b0004 b400t r b150n b5201 p0v r b3116 b011a r b011c b2002 p06 b210j b111n b250r b121s b101f b210o r r r b010p b001u p19 b210e b210w b240a b400e r'), steps:[
  {say:'It’s late in the summer, and 1 bare square is all on its own between your beds. No bed is that small: only a flower pot fits there.', at:'roof', want:null, reply:[], now:S=>[alone(S).length,mine(S)&&BEDS.every(b=>b.size>1)]},
  {say:'On day 45 a visitor waits with a flower pot. The first to come that far gets it, and you’re only 3 days away.', at:'cal', want:null, reply:[], now:S=>{ const g=S.gifts.find(g=>!g.by&&g.day>me(S).day); return [g.day,g.day-me(S).day,g.k==='pot']; }},
  {say:'The lavender bed takes exactly 3 days, and its 3 squares fit in the gap at the left edge of your roof.', at:'bed0', want:act('b000i'), place:at('b000i'), reply:[], now:S=>{ const l=E.cellsAt(E.stall(S,0),0,act('b000i').c); return [b_(S,0).days,b_(S,0).size,E.patches(S,'A').some(q=>l.every(c=>q.includes(c)))&&l[0]%E.W===0&&flower(S,0,'lavender')&&then(S,'b000i').pots===1]; }},
  {say:'You met the visitor first. Put the pot in the hole: that saves 1 point for the square and 2 for the patch it was.', at:'roof', want:act('p0m'), place:at('p0m'), reply:acts('r'), now:S=>[RULE.bare,RULE.patch,S.pots===1&&alone(S).length===1&&alone(S)[0][0]===22]},
  {say:'Look at the wish “Long rows”. It wants 6 whole rows planted, and with the pot you have 5.', at:'wishes', want:null, reply:[], now:S=>[rows(S)[1],rows(S)[0],S.wishes.some(q=>q.k==='rows'&&!q.by.length)&&mine(S)]},
  {say:'The marigold bed fits the gap in your next row, but it’s the 6th bed from the cat. The cat only goes that far for a treat, and you have 1 left.', at:'bed5', want:act('b521w'), place:at('b521w'), reply:[], now:S=>[nearest(S)+1,me(S).treats,E.needsTreat(nearest(S))&&flower(S,nearest(S),'marigold')]},
  {say:'You’re the first to grant this wish, so you get 5 points. Your neighbour can still get 2 for it.', at:'wishes', want:null, reply:[], now:S=>[me(S).got.find(g=>g.k==='rows').n,RULE.wish[1],S.wishes.find(q=>q.k==='rows').by.join()==='A']},
  {say:'That was your last treat. A treat you keep to the end is 1 point, so use one only when the bed is worth more than that.', at:'treats', want:null, reply:[], now:S=>[RULE.treat,me(S).treats===0]},
]},
{id:'end', title:'The last days', sub:'What is still worth doing, and the points', seat:'A', roof:'h', x:0, gid:'last-days-507', start:acts('b130k b4000 r b210r p03 b2000 r r r b2004 p13 b001i b121d r b2309 r r b050c p0v b2402 r b0115 b210a'), steps:[
  {say:'You’re both on day 25, and day 30 is the last one. A bed planted now has little time to bring honey, but it still covers bare squares.', at:'cal', want:null, reply:[], now:S=>[me(S).day,E.days(S),they(S).day===me(S).day&&mine(S)]},
  {say:'The small poppy bed fits in the narrow part of your gap. It fills 2 rows at once, and then you have all 4 rows for the wish “Long rows”.', at:'bed0', want:act('b010j'), place:at('b010j'), reply:acts('b2210'), now:S=>{ const X=then(S,'b010j'); return [rows(X)[0]-rows(S)[0],rows(X)[0],flower(S,0,'poppy')&&rows(X)[0]===rows(X)[1]&&X.fx.some(f=>f.k==='wish'&&f.q==='rows')]; }},
  {say:'That was 5 points for the wish. You also reached day 27, where a visitor gave you a jar with 4 honey.', at:'wishes', want:null, reply:[], now:S=>{ const g=S.gifts.find(g=>g.k==='jar'); return [me(S).got.find(g=>g.k==='rows').n,g.day,RULE.jar,g.by==='A'&&g.day<=me(S).day]; }},
  {say:'This daisy bed takes 7 days, but only 3 are left, so the other 4 cost you nothing. Plant it on the glowing squares.', at:'bed1', want:act('b1311'), place:at('b1311'), reply:acts('r'), now:S=>[b_(S,1).days,E.days(S)-me(S).day,b_(S,1).days-E.days(S)+me(S).day,mine(S)&&flower(S,1,'daisy')]},
  {say:'Day 30 is a harvest too, and your 6 hives brought 6 honey. Your neighbour rested to the end, so the summer is over.', at:'hives', want:null, reply:[], now:S=>[E.days(S),me(S).hives,me(S).hives,E.days(S)%RULE.week===0&&!!S.over]},
  {say:'Now the points. Your 7 honey are 3 points, your treat is 1 point, and your 2 wishes are 10.', at:'score', want:null, reply:[], now:S=>[me(S).honey,score(S).honey,score(S).treat,me(S).got.length,score(S).wish,me(S).treats===1]},
  {say:'Then the weeds: 5 bare squares cost you 5 points, and because they’re 1 patch, 2 more.', at:'roof', want:null, reply:[], now:S=>[score(S).bare,score(S).bare*RULE.bare,score(S).patches,score(S).patches*RULE.patch]},
  {say:'Together that’s 7 points for you. Your neighbour has −4, so you win.', at:'score', want:null, reply:[], now:S=>[score(S).sum,score(S,'B').sum,S.over.win==='A']},
]},
];
})();
