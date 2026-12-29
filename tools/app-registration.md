# Honeyroof in Pocket Table

What the iOS session needs once the website is live and tested. Port 47823 is reserved (13th game, after Hearthfold and Thousand Eaves: both must be in the lists first, because the port follows the place).

`tools/games.py`
```python
    {'id': 'honeyroof',   'folder': 'honeyroof',      'port': 47823, 'files': []},
```
`App/Sources/Catalog.swift`
```swift
            ("honeyroof", "Honeyroof", "Two neighbours, two roofs, one summer", "2 players",
             Color(red: 0.95, green: 0.68, blue: 0.16)),
```
`tools/sync_games.py`, WORDS
```python
    'honeyroof': [('Close Honeyroof and open it again to update it.', 'Update Pocket Table in TestFlight to play it.')],
```
`tools/check_all.sh`: `honeyroof` at the end of IDS, and
```bash
    honeyroof)  dir=honeyroof;      src=src/honeyroof.src.html;  own=("tests/run_rules.sh" "python3 tests/run_words.py" "$PY tests/e2e.py" "$PY tests/edges.py" "$PY tests/appside.py" "$PY tests/keys.py" "$PY tests/taps.py") ;;
```
- Test player: `tests/bots/honeyroof.{js,json}` and `honeyroof_standins.js` are in already (aec310c).
- Fonts: Caprasimo and Instrument Sans, one Google Fonts link. ggwave: one script tag, so `chirps` stays on.
- One player against the computer works too; "2 players" is what the game is.
- docs/LAYOUT.md sections 1 to 6 are done: the clock corner, big screens, the list, deleting (`canDelete`, `__deleteSaved`, `?appdelete=`) and the app's sound switches (`__appAudio`, `appaudio`), and the one player name (`__appPlayer`, `appplayer`, `{op:'name'}`). `tests/appside.py` checks them.
- Nothing is hidden between the players, so the table device may make any move.
