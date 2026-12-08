#!/usr/bin/env python3
"""Tests for the story engine's layout and the planner's layout loop. No credits: the layout runs with silent voices
(make.py --check-layout) and Claude is replaced by a stand-in that hands back example specs.

    python3 engines/story/test_story.py            (all, about a minute: needs Playwright's Chromium)
    python3 engines/story/test_story.py --quick    (the planner's loop only, no browser, a few seconds)

1. the planner sends the engine's layout problems back to the writer, and after three tries plans the next format;
   a slot whose render the layout check held is planned in another format
2. the story held twice on 2026-12-08 (riddle, ng, "card:ring": the tick ran outside the safe area and the teachers'
   card took three rows) now passes the layout check (fixtures/held-2026-12-08-1930.json)
3. every example the writer gets passes the layout check (KNOWN lists the ones reported, not failed)
4. the check still holds a caption card that cannot fit two rows
"""
import copy, glob, json, subprocess, sys, tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT / 'pipeline'))
import kinds  # noqa: E402

FAILS = []
# examples the planner never hands the writer, with a layout problem from before these tests (reported, not failed)
KNOWN = {'sheep_sea': 'the engine sample with its own takes: Amma\'s face in its show_card runs past x 918 (already so '
                      'before 2026-12-08, on the engine of 39dbb49)'}


def ok(cond, what):
    print(('ok   ' if cond else 'FAIL ') + what)
    if not cond:
        FAILS.append(what)


def check_layout(spec):
    """(exit code, warnings) of make.py --check-layout"""
    with tempfile.TemporaryDirectory() as d:
        sp = Path(d) / 'spec.json'
        sp.write_text(json.dumps(spec, ensure_ascii=False))
        r = subprocess.run([sys.executable, str(HERE / 'make.py'), '--spec', str(sp), '--out', str(Path(d) / 'out'), '--check-layout'],
                           cwd=ROOT, capture_output=True, text=True, timeout=900)
        rep = Path(d) / 'out' / 'report.json'
        return r.returncode, (json.loads(rep.read_text()).get('warnings') if rep.exists() else [(r.stderr or r.stdout)[-400:]])


# ---------------------------------------------------------------- 1. the planner's layout loop (no browser)
def planner_tests():
    examples = {p.stem: json.loads(p.read_text()) for p in (HERE / 'examples').glob('*.json')}
    by_name = {v: k for k, v in kinds.FORMAT_NAMES.items()}
    asked = []

    def fake_ask(prompt, **kw):
        asked.append(prompt)
        name = prompt.split("Today's format: ", 1)[1].split('.\n', 1)[0]
        return copy.deepcopy(examples.get(by_name[name]) or examples['cat_kite'])

    def fake_layout(spec):   # every riddle "fails" the layout, every other format passes
        t0 = (spec.get('shots') or [{}])[0].get('template')
        return ['shot 1 (riddle) at 9.85 s: the tick [697, 552, 979, 834] runs outside the safe area (8 probes)'] if t0 == 'riddle' else []

    saved = (kinds.claude.ask_json, kinds.story_layout, kinds.check_story, kinds.check_format)
    kinds.claude.ask_json, kinds.story_layout = fake_ask, fake_layout
    kinds.check_story = lambda spec, sound: []
    kinds.check_format = lambda spec, fmt: []
    try:
        sid = 'test-20261208-1930'
        first = kinds.story_format(sid, [], kinds._least_recent(
            [s['id'] for s in kinds.SOUNDS.values() if s.get('note_en')], lambda s: s, [], 'story', 'fact', sid))
        ok(first == 'riddle', f'the slot of 2026-12-08 starts as a riddle ({first})')
        spec, summary, topic = kinds.plan_story(sid, [])
        ok(topic['format'] != 'riddle', f'three layout failures of the riddle: the next format is planned ({topic["format"]})')
        ok(len(asked) == 4, f'three tries of the riddle, then one of the next format ({len(asked)} writer calls)')
        ok(all(kinds.LAYOUT_HELP in p and 'the tick' in p for p in asked[1:3]),
           'each riddle retry tells the writer the layout problem and how to fix it')
        ok(spec['shots'][0]['template'] != 'riddle', 'the spec handed on is the new format\'s')
        asked.clear()
        spec, summary, topic = kinds.plan_story(sid, [], 'Your last spec was stopped by the engine (exit 4)...',
                                                retry={'topic': {'format': 'riddle'}, 'render': 4})
        fmts = [p.split("Today's format: ", 1)[1].split('.\n', 1)[0] for p in asked]
        ok(kinds.FORMAT_NAMES['riddle'] not in fmts and len(asked) == 1,
           f'a riddle whose render the layout check held: the retry is planned in another format at once ({fmts})')
        ok(all('stopped by the engine' in p for p in asked), 'the render\'s reasons are in every prompt of the retry')
        ok(kinds.story_format(sid, [], 'ng', skip={'riddle', 'hunt'}) not in ('riddle', 'hunt'), 'story_format skips the formats it is given')
    finally:
        kinds.claude.ask_json, kinds.story_layout, kinds.check_story, kinds.check_format = saved


# ---------------------------------------------------------------- 2 to 4. the layout check (browser)
def layout_tests():
    held = json.loads((HERE / 'fixtures' / 'held-2026-12-08-1930.json').read_text())
    rc, warn = check_layout(held)
    ok(rc == 0 and not warn, f'the story held on 2026-12-08 passes the layout check now ({rc}: {warn})')
    ok(kinds.story_layout(held) == [], 'kinds.story_layout says the same')
    for p in sorted(glob.glob(str(HERE / 'examples' / '*.json'))):
        rc, warn = check_layout(json.loads(Path(p).read_text()))
        if Path(p).stem in KNOWN:
            print(f'note {Path(p).name}: {KNOWN[Path(p).stem]} ({"clean now" if rc == 0 else warn})')
            continue
        ok(rc == 0, f'example {Path(p).name}: layout clean ({warn})')
    long = copy.deepcopy(held)
    l4 = long['lines'][4]
    extra = 'ഓരോ ശബ്ദവും ശരിയായി പതുക്കെ'
    l4['say'] = l4['say'].replace('ഇംഗ്ലീഷിലും', 'ഇംഗ്ലീഷിലും ' + extra)
    l4['show'] = l4['show'].replace('ഇംഗ്ലീഷിലും', 'ഇംഗ്ലീഷിലും ' + extra)
    l4['cards'][1] += ' ' + extra
    rc, warn = check_layout(long)
    ok(rc == 4 and any('rows' in w for w in warn), f'a teachers\' card too long for two rows is still held ({rc}: {warn})')
    probs = kinds.story_layout(long)
    ok(any('rows' in w for w in probs), 'and kinds.story_layout hands that problem to the writer')


if __name__ == '__main__':
    planner_tests()
    if '--quick' not in sys.argv:
        layout_tests()
    print(f'\n{len(FAILS)} failed' if FAILS else '\nall passed')
    sys.exit(1 if FAILS else 0)
