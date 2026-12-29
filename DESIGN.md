# Honeyroof: design brief

An original two-player game for phones, tablets and desktops. Two neighbours in a hill town plant flower beds of odd shapes on
their roofs through one summer. Beds cost honey and days; whoever is behind on the calendar goes next; bare roof grows weeds.
The rules are `src/engine.js`. Everything is open to both players and nothing is random after the first turn.

**Everything here is ours**: name, roofs, bed set, numbers, words, drawings, music. Don't copy or imitate the board, pieces, art,
wording or theme of any published game (nothing about quilts, cloth, sewing or buttons), nor any film's or studio's characters,
places or look, nor any existing tune. Don't look such things up.

## The rules in short
- Each player has the same roof (8 roofs with their own outline, some with chimneys or a dome in the way) and starts with 6 honey, 2 cat treats. Whoever starts second gets 1 honey more (measured: the first player then wins about 45 to 50% of games between equals).
- **The market:** beds lie in a ring round the fountain. The market cat sits in it. On your turn take one of the next **3** beds; with a **treat** the cat
  goes further and you may take one of the 3 after those. The cat then sits where that bed was. Pay its **honey**, plant it (turn it, flip it, anywhere it fits), go on its **days**.
- Or **rest in the sun**: go to the day after your neighbour's and get 1 honey a day.
- **Whoever is behind goes next.** On the same day, whoever got there last goes again (they stop by for tea).
- **Every sixth day is harvest**: 1 honey for each **hive** on your roof. **Visitors** stand on some days: the first to get there or past gets a flower **pot** (1 square, placed at once), a **jar** (4 honey) or a **treat**.
- **Two wishes** a game: the first to grant one gets 5 points, the other can still get 2.
- **The same number of points:** fewer bare squares wins; if that's the same too, whoever reached the last day first.
- **At the end:** 1 point for every 2 honey, wishes, 1 for a treat left, minus 1 for every bare square and minus 2 for every separate patch of weeds.

## Look
A hill town by the sea in summer, as a hand-made miniature: warm plaster, clay tiles, timber planters, washing lines without cloth patterns, water tanks, gulls,
sea haze behind. The **flowers are the stars**: lush, saturated, moving in the wind, bees round the hives. The summer passes: a fresh blue
morning at day 0, high noon light in the middle, apricot evening near the end, dusk with string lights and fireflies when it's over.
Clear before pretty: at a glance you must see each square, each bed's edge (a timber border), bare roof against planted roof, and the four flowers apart
**by shape as well as colour**: poppy (coral red cups), lavender (violet spikes), marigold (deep gold pompoms), daisy (white with a yellow heart).
Players: **A** teal `#12807f`, a watering can. **B** raspberry `#b8325f`, a straw hat. Honey gold `#f0a818`. Ink `#22372f`. Paper `#fffaf0`.
Type: Caprasimo for titles and numbers, Instrument Sans for the rest.

## Who does what
| File | What | Global |
|---|---|---|
| `src/engine.js` | rules | `E` |
| `src/ai.js`, `src/coach.js` | the computer gardener; suggestions with reasons | `AI`, `COACH` |
| `src/world.js` | the 3D town and roofs (three.js r170, global `THREE`) | `WORLD` |
| `src/flat.js` | the same roofs drawn flat (Canvas 2D): the Simple view, and where WebGL is missing | `FLAT` |
| `src/sfx.js` | sound effects and music, made in code (Web Audio) | `SFX` |
| `src/guide.js`, `src/lessons.js`, `src/deep.js` | guide, lessons, "Explain everything" | `GUIDE`, `LESSONS`, `DEEP` |
| `src/ui1.js` ... | everything you touch | |
| `src/honeyroof.src.html`, `build.py` | page, move codes, links between devices | `P`, `NET`, ... |

Each file is one classic script (no modules, no imports), `const NAME = (() => { ... return {...}; })();`. No network, no libraries but THREE.

## The view API: WORLD and FLAT are interchangeable
A square is a number `c = row*9 + column` (E.W = 9). `w` is 'A' or 'B'. All x, y, w, h are CSS pixels in the window.
- `init(canvas, {gfx:'auto'|'high'|'low', still, onMove})` may throw when it can't run. `still`: reduced motion. `onMove()` is called while the camera moves and once when it stops (labels follow it).
- `gfx(q)`, `resize()`, `pause(on)` (page hidden: no frames at all).
- `frame({x,y,w,h, wide})`: the free part of the window, between the bars and the market. Roofs must lie inside it; scenery fills the whole canvas behind.
- `look(who)`: 'A', 'B' or 'both'. On a tall screen the looked-at roof fills the frame's width and the other one is seen small, whole, across the street above it. With `frame.wide`, or 'both', the two stand side by side, equally big. Glides (600 ms, eased); `look(who, true)` jumps.
- `sync(model, {quiet})`: show exactly this. `model = {roof, days, P:{A:{grid,beds,pots,hives,day,honey},B:{...}}, day (the lower of the two), cur, over, weeds:bool}`. `grid[c]`: 0 bare, 1.. place in `beds` + 1, 100 a pot. `beds[i] = {id,o,c}`; its squares are `E.cellsAt(id,o,c)`. Cheap to call often: only changes are rebuilt.
- `play(fx, model)` returns a Promise that settles when the animation is done (never rejects; at most 1.6 s, `over` 3 s). `model` is the state after the move. `rush()`: finish everything at once.
- `ghost(g)`: the bed being placed, or null. `g = {w, id, o, c, ok, x, y}`. With `c` it hovers just above its squares there (glide between squares, ~90 ms), leaf green glow on the squares when `ok`, red when not; without `c` it floats under the finger at `x, y`. `id` may be 'pot'. Turning animates (120 ms).
- `mark(list)`: soft highlights, `[{w, cells, k}]`, k: 'hint' (honey glow, slow pulse), 'good', 'bad', 'wish' (violet outline), 'weeds'. `[]` clears.
- `cellAt(x, y, w)` returns `{r, k}` as **fractions** (r = 2.5 is the middle of row 2) on w's roof plane, or null when it misses the plane. `at(w, r, k)` returns `{x, y, s}`: the window position of that spot and the pixels one square takes there. `roofAt(x, y)`: 'A', 'B' or null. They must agree with each other to a pixel, also right after `look(.., true)`, `resize()` or `frame()`.
- `thumb(id, o, size)` returns a canvas (device pixels, transparent) of that bed seen from the same angle as on the roof, for the market. Cached. May return a simple drawing at first and call `onThumb(id)` later when the good one is ready (set by the page: `WORLD.onThumb = f`).
- `home(jump)`: the title view: a slow drift over the town, both roofs planted with a pretty made-up garden.

## What happens: S.fx after a move, in order
`{k:'treat',w}`, `{k:'bed',w,id,i,o,c}` (i: how many steps ahead of the cat), `{k:'pot',w,c}`, `{k:'rest',w,n}`, `{k:'walk',w,from,to}`,
`{k:'harvest',w,d,n}`, `{k:'gift',w,d,g}` (g: pot, jar, treat), `{k:'wish',w,q,n}`, `{k:'turn',w,again}`, `{k:'over',win}`, and from the page `{k:'undo'}`.

## The sound API: SFX
- `init()`, `unlock()` (call from a touch), `on(bool)`, `musicOn(bool)`, `hold(bool)` (true: silent, the microphone is in use), `pause(bool)` (page hidden).
- `play(name, {n, w})`: tap, no, open, close, lift, turnbed, flip, step (the ghost moves one square; tiny, can come 15 times a second), fit (it would fit here), plant (n = squares), pot, rest (n), walk, harvest (n), jar, treat (the cat), cat (a meow or purr), gift, wish, turn (your turn), join, undo, win, lose, draw.
- `music(mood)`: 'home', 'morning', 'noon', 'evening', 'over', null. Moods are the same piece growing with the summer: it crossfades at a bar line, never restarts.

## The words API: GUIDE, LESSONS, DEEP, COACH (strings, never the page itself)
Speak to the player as "you" and call the other one by name. `ctx = {me:'A'|'B', name:{A,B}, both:bool}`: `both` is true when two people share the screen, then use names for both.
All names arrive already escaped. Every number comes from the engine (`E`), never typed in a sentence. Text may hold `<b>` and the icon marks `{honey}` `{day}` `{hive}` `{treat}` `{pot}` `{bare}` `{wish}` `{cat}`, which the page turns into small drawings.
- `GUIDE.toc` = `[[id, title], ...]`, `GUIDE.html({roof, wishes, ctx})` returns the whole guide as `<section id="g-ID"><h3>..</h3>..</section>` (h4, p, ul, ol, table, `.ex` for a worked example). `GUIDE.examples` for the tests: each worked example with its position, and every number in it worked out again.
- `LESSONS` = `[{id, title, sub, seat, roof, x, gid, start:[actions], steps:[...]}]`: real games. A step is `{say, at, want, place, reply, now}`. `at`: what to point at: 'roof', 'other' (the neighbour's roof), 'market', 'bed0'..'bed5', 'rest', 'cal', 'wishes', 'honey', 'hives', 'treats', 'undo', 'go' (the main button), 'turn' (turn and flip), 'score', null.
  `want`: null = the player reads and taps Next; or an action whose missing fields are free (`{t:'bed', i:0}` = that bed anywhere). `place`: `{o, c}` = glow on the squares where it should go. `reply`: what the neighbour does next. `now(S)`: every number in `say`, for the tests.
- `DEEP` ("Explain everything", on by default; shown without any extra touch): each returns `[{i:icon, t:text}]`, shortest and most important first, at most 6 lines, each at most about 90 characters:
  `bed(S, w, i, place|null, ctx)` (i: steps from the cat; what it costs, where the days bring you and what lies on the way, what its hives will bring until the end and what that is in points, the squares it covers, who goes next, what the neighbour can then take, and with `place`: holes it leaves or closes, wishes it helps or grants),
  `rest(S, w, ctx)`, `wish(S, w, k, ctx)`, `day(S, d, ctx)` (a day on the calendar), `pot(S, w, c|null, ctx)`, `treat(S, w, ctx)`, `score(S, w, ctx)` (what the points would be if it ended now, line by line), `why(S0, a, S1, ctx)` (what a move just did and why the turn went where it went), `square(S, w, c, ctx)` (a tapped square of a roof).
- `COACH.start(S)` returns `{step(ms) -> done, list}`; `list` = up to 3 `{a, label, why, more}`, best first and really different ideas (another bed, resting), not three places for one bed. `a` is a whole action (with its place). `label`: at most 34 characters ("Take the lavender for 2 honey"). `why`: one sentence with the real reason. `more`: up to 3 short sentences comparing it with the others. Steady: the same table always gets the same advice, and advice for the turn doesn't jump about while planning. It points; it never plays.

## House rules
- A touch only shows; a button does it. Undo is always in the same place. Hints point, they never play.
- iPhone first: 390 px wide, 60 frames a second on an iPhone 13. **Never block for more than about 30 ms**: prepare scenes a piece per frame. iPhones drop a WebGL page that blocks or uses too much memory. Cap the pixel ratio (2 at most), no shadow map above 1024 on 'low'/'auto' phones.
- No `position:fixed` layer below z 0 inside a scroller. Words: plain, short, warm.
- Tests run in macOS `jsc` or Playwright (`../games-ios/.venv/bin/python`, `channel='chrome'`). Run anything longer than a minute through `python3 ../games-ios/tools/slot.py <command>`: other sessions share this Mac.
