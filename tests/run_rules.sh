#!/bin/bash
# run_rules.sh [name...]: the tests of the rules, the move codes, the computer player and the suggestions, in macOS's jsc. All of them, or only those named (rules proto coach ai).
# Under two minutes on a Mac that has nothing else to do; on a busy one run it through  python3 ../games-ios/tools/slot.py tests/run_rules.sh
cd "$(dirname "$0")/.." || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
HEAD="var crypto=typeof crypto==='undefined'?{getRandomValues(a){ for(let i=0;i<a.length;i++) a[i]=(this.x=((this.x||7)*48271)%2147483647)%256; return a; }}:crypto;"
# the size of each test; FROZEN: what the first game of the test must look like (rules_test prints the new line when it changes)
HEAD="$HEAD const GAMES=320, PAIRS=8, TABLES=24, FROZEN=['B','24,20,30,11,4,3,10,28','15pot,21pot,27treat,33jar,39pot,45pot','chimney,mixed',111440276];"
bad=(); t0=$SECONDS; all=("$@"); [ ${#all[@]} = 0 ] && all=(rules proto coach ai)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
for n in "${all[@]}"; do
  [ -f "tests/${n}_test.js" ] || { echo "there is no tests/${n}_test.js"; bad+=("$n"); continue; }
  { echo "$HEAD"; cat src/engine.js src/ai.js src/coach.js src/proto.js "tests/${n}_test.js"; } > "$T/$n.js"
  "$JSC" "$T/$n.js" > "$T/$n.out" 2>&1; r=$?; cat "$T/$n.out"
  # a test is only fine when it got to its last line and said so
  [ $r = 0 ] && tail -1 "$T/$n.out" | grep -q "^${n}_test: fine" || bad+=("$n")
done
if [ ${#bad[@]} = 0 ]; then echo "run_rules: ALL FINE (${all[*]}), $((SECONDS-t0)) s"; else echo "run_rules: FAILED in ${bad[*]}, $((SECONDS-t0)) s"; exit 1; fi
