#!/usr/bin/env python3
"""Tests for the guide, the lessons and "Explain everything", in macOS's jsc (no Node needed).
  run_words.py                    every worked example, every lesson and DEEP over many positions; exits 1 on any failure
  run_words.py deep|guide|lessons only that part
  run_words.py find 1|2|3|4 [n]   look for games whose story suits a lesson, if a rules change ever breaks one. It prints the gid, the
                                  moves and what happens; the words in src/lessons.js then have to follow the ones that come up."""
import os, subprocess, sys, tempfile
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JSC = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc'

def run(files, head='', tail=''):
    js = head + '\n'.join(open(os.path.join(R, f), encoding='utf-8').read() for f in files) + tail
    with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as t: t.write(js)
    try:
        p = subprocess.run([JSC, t.name], capture_output=True, text=True, cwd=R)
    finally:
        os.unlink(t.name)
    print((p.stdout + p.stderr).rstrip()); return p

a = sys.argv[1:]
if a[:1] == ['find']:  # 
    sys.exit(run(['src/engine.js', 'src/ai.js'], f'const WHICH={int(a[1])}, MANY={int(a[2]) if len(a) > 2 else 3};\n', open(os.path.join(R, 'tests/run_words.py'), encoding='utf-8').read().split("FIND" + " = r'''")[1].split("'''")[0]).returncode)
p = run(['src/engine.js', 'src/ai.js', 'src/guide.js', 'src/lessons.js', 'src/deep.js', 'tests/words_test.js'], f'const ONLY={a[0]!r};\n' if a else "const ONLY='';\n")
sys.exit(1 if p.returncode or 'FAIL' in p.stdout or 'all passed' not in p.stdout else 0)
