#!/bin/bash
# run.sh <file.js> ["head js"]: the engine, the computer player and one test file in macOS's jsc
cd "$(dirname "$0")/.." || exit 1
T=$(mktemp).js; { echo "$2"; cat src/engine.js; [ -f src/ai.js ] && cat src/ai.js; cat "tests/$1"; } > "$T"
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc "$T"; R=$?; rm -f "$T"; exit $R
