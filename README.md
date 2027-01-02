# Honeyroof

A two-player garden duel for phones, tablets and computers. You and your neighbour each have a bare roof and one summer.
Buy flower beds of odd shapes with honey, fit them close together, and mind the days: whoever is behind on the calendar
goes next.

**Play:** https://jeremyeic.github.io/honeyroof/

An original game: its beds, prices, roofs, calendar, wishes, words, pictures, sounds and music are its own.

## A summer
- **Take a bed** from the next 3 after the market cat (or the 3 behind those, for a treat), pay its honey, plant it on your
  roof, and go forward by its days. Or **rest** to the day after your neighbour's, for 1 honey a day.
- **Hives** on your beds bring honey at every harvest, once a week. The earlier, the better.
- **Visitors** on the calendar bring whoever gets there first a flower pot (the only thing that fills a single square), a jar
  of honey or a treat.
- **Wishes**: two for each game, the same for both. The first to grant one gets 5 points, the other can still get 2.
- **At the end** every 2 honey are a point, every bare square costs one, and every patch of weeds two more.

Eight roofs, from a plain block to a ring around a courtyard, and a small one for a short game.

## Ways to play
Four played-through lessons, the computer at three levels, one device for both, two devices online with a code, nearby in the
Pocket Table app, by sound, and a third device as the table. A game can change from one to another while it's going on. Try any
bed on your roof before you decide, also while your neighbour is choosing. Undo, suggestions with reasons, "Explain everything",
a guide, a logbook for each roof, turn alerts, a 3D town or a simple flat view, and it works without internet once it has loaded.

## Work on it
`src/` is the source, `python3 build.py` (needs Pillow) writes `index.html`, `sw.js`, the manifest and icons at the root, which
GitHub Pages serves. Don't edit those by hand. `DESIGN.md` has the rules with all their numbers and says how the parts talk to
each other.

| File | What it is |
|---|---|
| `src/engine.js` | the rules, beds and roofs, no page needed. Frozen: a saved or online game is replayed from its moves |
| `src/ai.js`, `src/coach.js` | the computer gardeners; the suggestions and their reasons |
| `src/proto.js` | move codes, the messages between devices, undo |
| `src/honeyroof.src.html` | the page and the links between devices |
| `src/world.js`, `src/flat.js` | the 3D town and the flat view, both with the same calls |
| `src/sfx.js` | every sound and the music, made on the device |
| `src/guide.js`, `src/lessons.js`, `src/deep.js` | the guide, the lessons, "Explain everything" |
| `src/ui1.js` to `ui5.js`, `src/style.css` | turns and undo; drawing; choosing and placing; home and sheets; links and start |

NET, NEAR, SYNC, SND and ALERT in the page are shared with the other games: change their masters, not this copy.

## Tests
- `tests/run_rules.sh` rules against a second, slower telling of them, move codes, the computer, the suggestions
- `python3 tests/run_words.py` the guide, lessons and explanations say what the rules do, in thousands of positions
- `tests/e2e.py` (needs Playwright) two devices, the table, seats, no internet, crossed take-backs, alerts, every roof, lessons
- `tests/edges.py` the awkward moments: rematches, a declined invitation, two pages open, full storage, late joiners, Skip
- `tests/keys.py` a whole game with only the keyboard
- `tests/taps.py` whole games with real touches only, on six screen sizes and in Safari's engine
- `tests/screens.py` every screen size with the foldable iPhone's clock corner; `tests/appside.py` the app's hooks and offline
- `tests/flat_check.py`, `tests/world_check.py`, `tests/sfx_check.py` the two views and the sounds, measured. The limit of 490k triangles in a frame that redraws shadows is there to notice growth (the tablet's title view needs 480,597); how fast a real iPhone draws hasn't been measured
- `tests/rest.py` a game nobody touches: fewer pictures after 20 seconds, none after a minute, in both views, and back at once with a touch or a move; `real` also waits the minute out with two devices
- `tools/match.py`, `tools/tune.py` how strong the computer is and how even the two seats are
