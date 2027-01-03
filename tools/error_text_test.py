"""Every error a person reads in the app is a sentence with a next step, never a raw exception (release run 18, task b5c1).

Two checks, no node and no browser needed (runs in `run_app_tests.py`):
1. the source scan: no `toast(String(e))`, `toast(e.message)` or `text: String(e)` in ui/*.js; a caught error reaches a
   toast or a card only through `errText(e, fallback)` (ui/core.js);
2. `errText` itself, run with Node.js on the function cut out of core.js: the transport texts the app really met
   («TypeError: Failed to fetch», «HTTP 500», «no node», «TimeoutError: signal timed out»), a bare quoted word (a field
   the node missed before 0.160) and the node's own sentences, which pass through.

Usage: python tools/error_text_test.py [OUT_DIR]   (the runner hands an output folder; it is not used)
"""
import json
import pathlib
import re
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
UI = ROOT / "ui"

RAW = re.compile(r"toast\(\s*(String\(e\b|e\.message\b|err\.message\b|String\(err\b|e\s*\))|"
                 r"\btext:\s*(String\(e\)|e\.message\s*[,}])|\berr = e\.message\b")   # `error: String(e)` of a diag record is not shown

CASES = [
    # (input, what the text must contain)
    ("TypeError: Failed to fetch", "does not answer"),
    ({"message": "Failed to fetch", "name": "TypeError"}, "does not answer"),
    ("no node", "does not answer"),
    ({"message": "signal timed out", "name": "TimeoutError"}, "took too long"),
    ("HTTP 500", "HTTP 500"),
    ("HTTP 500", "try again"),
    ("HTTP 404", "same version"),
    ("HTTP 403", "Not allowed"),
    ("'to'", "missing field 'to'"),
    ("Unknown recipient", "Unknown recipient"),
    ("The code has 8 characters", "The code has 8 characters"),
    ("a whole number is needed, not «abc»", "whole number"),
    (None, "does not answer"),
    ("", "does not answer"),
    ("[object Object]", "FALLBACK"),
    ("undefined", "FALLBACK"),
    ("TypeError", "FALLBACK"),
]


def scan():
    found = []
    for f in sorted(UI.glob("*.js")):
        text = f.read_bytes().decode("utf-8", "replace")
        for m in RAW.finditer(text):
            found.append("%s:%d: %s" % (f.name, text.count("\n", 0, m.start()) + 1, m.group(0)))
    return found


def cut_err_text():
    src = (UI / "core.js").read_text(encoding="utf-8")
    m = re.search(r"\nfunction errText\(e, fallback\) \{\n.*?\n\}\n", src, re.S)
    if not m:
        raise SystemExit("ui/core.js: function errText(e, fallback) not found")
    return m.group(0)


def run_cases():
    node = shutil.which("node")
    if not node:
        print("SKIP errText cases: node is not on the PATH")
        return []
    js = cut_err_text() + "\nconst cases = JSON.parse(process.argv[1]);\n" \
        "const out = cases.map(([inp, want]) => { const e = inp && typeof inp === 'object' ? Object.assign(new Error(inp.message), { name: inp.name }) : inp;" \
        " return [inp, want, errText(e, 'FALLBACK')]; });\nprocess.stdout.write(JSON.stringify(out));\n"
    r = subprocess.run([node, "-e", js, json.dumps(CASES)], capture_output=True, text=True, encoding="utf-8", timeout=60)
    if r.returncode != 0:
        raise SystemExit("node failed: " + r.stderr[-800:])
    bad = []
    for inp, want, got in json.loads(r.stdout):
        if want not in got:
            bad.append("errText(%r) = %r, expected %r in it" % (inp, got, want))
        if re.search(r"^\w*Error\b|\[object|^undefined$", got):
            bad.append("errText(%r) = %r still reads like a raw exception" % (inp, got))
        if len(got) > 140:
            bad.append("errText(%r) is %d characters long" % (inp, len(got)))
    return bad


def main():
    problems = scan()
    for p in problems:
        print("raw error text reaches a person:", p)
    bad = run_cases()
    for b in bad:
        print(b)
    files = len(list(UI.glob("*.js")))
    if problems or bad:
        print("FAIL: %d raw sites, %d errText cases wrong (%d ui files, %d cases)" % (len(problems), len(bad), files, len(CASES)))
        return 1
    print("OK: %d ui files without a raw error text, errText passes %d cases" % (files, len(CASES)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
