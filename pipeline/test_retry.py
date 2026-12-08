#!/usr/bin/env python3
"""Tests for a held attempt and its retry (the song and the story held on 2026-12-08). No credits: Claude, the music and
the renders are stand-ins; the song's take is engines/song/fake_timeline.py (silence and evenly timed words).

    python3 pipeline/test_retry.py        (a few seconds; needs ffmpeg)

1. the song engine refuses a sung piece of a word ("du", "d-u") and an "after X ... word" line X does not spell;
   every example passes
2. a new take replaces the one kept in work/ (the second attempt of 2026-12-08 was built from the first take)
3. the lines the review failed for phonics are found from what it quoted; the hook and "together" lines never are
4. plan_song sends a broken spelling claim, and a line the last review failed, back to the writer
5. daily.py: each attempt renders into a clean directory; a render the engine stopped gives the writer its reasons;
   a failed review gives the writer the lyrics, what was heard, the problems, the fixes and the failed lines
"""
import copy, json, os, shutil, sys, tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import daily, kinds  # noqa: E402

FAILS = []
SONG = kinds._engine('song')
STYLES = kinds._song_styles()
HANDS = json.loads((ROOT / 'engines' / 'song' / 'examples' / 'hands.json').read_text())
RECORD = json.loads((ROOT / 'data' / 'reels' / '2026-12-08-1700.json').read_text())
BAD = 'Put them after du and it says duck!'
GOOD = 'Put them at the end, and it says duck!'


def ok(cond, what):
    print(('ok   ' if cond else 'FAIL ') + what)
    if not cond:
        FAILS.append(what)


def lullaby(gag_line=GOOD):
    """the ck song in today's style, with this gag line (the first attempt of 2026-12-08 sang BAD)"""
    sp = STYLES.restyle(copy.deepcopy(HANDS), 'lullaby')
    sp['song']['chunks'][0]['text'] = sp['song']['chunks'][0]['text'].replace(GOOD, gag_line)
    return sp


# ---------------------------------------------------------------- 1
def phonics_tests():
    for line, bad in [(BAD, True), ('Put them after do and it says duck.', True), ('Put C and K after d-u, and it says duck.', True),
                      (GOOD, False), ('K, k, rock, stars so bright.', False), ('They hold hands at the end of the day.', False)]:
        sp = lullaby()
        sp['song']['chunks'][0]['text'] = '[Verse]\n' + line
        errs = SONG.phonics_errors(sp)
        ok(bool(errs) == bad, f'"{line}": {"refused" if bad else "sung"} ({errs[:1]})')
    for p in sorted((ROOT / 'engines' / 'song' / 'examples').glob('*.json')):
        ok(SONG.check_spec(json.loads(p.read_text())) == [], f'example {p.name} passes check_spec')


# ---------------------------------------------------------------- 2
def take_tests():
    with tempfile.TemporaryDirectory() as d:
        out = Path(d)
        first = lullaby(BAD); first['fake_song'] = True
        SONG.prepare(first, str(out))
        second = lullaby(GOOD); second['fake_song'] = True
        _, tl = SONG.prepare(second, str(out))
        heard = ' '.join(w['text'] for w in tl['words']).lower()
        ok('end' in heard and 'du' not in heard.split(), f'the second take is the one built, not the first one kept in work/ ({heard[:90]}...)')


# ---------------------------------------------------------------- 3
def flagged_tests():
    r1, r2 = RECORD['attempts'][0]['review'], RECORD['attempts'][1]['review']
    a1 = kinds.flagged_lines('song', lullaby(BAD), r1)
    ok(a1 == [BAD], f'review 1 quoted what was heard ("after do"): the written line is found ({a1})')
    fixed = lullaby(GOOD)
    a2 = kinds.flagged_lines('song', fixed, r2)
    ok(a2 == [], f'review 2 quoted the hook, the "together" line and the old gag line: the style\'s own lines are never '
                 f'flagged, and the new gag line is not the old one ({a2})')
    ok(kinds.flagged_lines('story', fixed, r1) == [], 'a story has no flagged song lines')
    ok(kinds._repeated(SONG, lullaby('Put them after do and it says duck.'), a1) != [], 'the failed line again, one word changed: refused')
    ok(kinds._repeated(SONG, fixed, a1) == [], 'a new line about the same thing is not a repeat')


# ---------------------------------------------------------------- 4
def plan_song_tests():
    answers, asked = [lullaby('Put them after do and it says duck!'), lullaby(GOOD)], []

    def fake_ask(prompt, **kw):
        asked.append(prompt)
        return copy.deepcopy(answers[min(len(asked), len(answers)) - 1])
    saved = kinds.claude.ask_json
    kinds.claude.ask_json = fake_ask
    try:
        spec, summary, topic = kinds.plan_song('test-20261208-1700', [], style='lullaby', sound='ck')
        ok(len(asked) == 2 and 'spells "dock", not "duck"' in asked[1], 'a wrong "after X" claim goes back to the writer with why')
        ok(GOOD in spec['song']['chunks'][0]['text'], 'the fixed spec is the one planned')
        asked.clear(); answers[:] = [lullaby(BAD), lullaby(BAD), lullaby(BAD)]
        spec, _, _ = kinds.plan_song('test-20261208-1700', [], 'feedback', style='lullaby', sound='ck', retry={'avoid': [BAD]})
        ok(len(asked) == 3 and all('the last review failed for phonics' in p for p in asked[1:]),
           'a line the last review failed is sent back on every fix-up (two fix-ups, then the render decides)')
        ok(all(p.rstrip().endswith('feedback') or 'feedback\n\n' in p for p in asked), 'the retry note is in every prompt')
    finally:
        kinds.claude.ask_json = saved


# ---------------------------------------------------------------- 5
def daily_tests():
    saved = (daily.ROOT, daily.kinds.plan, daily.render, daily.review, sys.argv)
    tmp = Path(tempfile.mkdtemp())
    (tmp / 'data' / 'reels').mkdir(parents=True)
    calls, renders = [], []
    try:
        daily.ROOT = str(tmp)

        # a story the layout check holds twice
        def plan(kind, sid, hist, feedback=None, retry=None):
            calls.append((feedback, retry))
            return {'kind': kind, 'n': len(calls)}, 'a story', {'fact': 'ng', 'format': 'riddle' if len(calls) == 1 else 'race'}

        def render(kind, spec_path, odir):
            renders.append(sorted(os.listdir(odir)))
            json.dump({'warnings': ['shot 1 (riddle) at 9.85 s: the tick [697, 552, 979, 834] runs outside the safe area'],
                       'checks': {'layout_ok': False}}, open(os.path.join(odir, 'report.json'), 'w'))
            open(os.path.join(odir, 'stale-take.mp3'), 'w').write('x')
            return 4, ['prepared ...', 'held: the layout check failed (report.json lists why); --no-hold renders anyway']
        daily.kinds.plan, daily.render = plan, render
        sys.argv = ['daily.py', '--id', 'test-20261208-1930', '--kind', 'story']
        daily.main()
        ok(renders[1] == ['spec.json'], f'the second attempt renders into a clean directory ({renders[1]})')
        fb, retry = calls[1]
        ok('the tick' in fb and 'exit 4' in fb, 'the writer hears the engine\'s reasons, not just "exit 4"')
        ok(retry['render'] == 4 and retry['topic']['format'] == 'riddle', 'the retry knows which format the layout check held')
        rec = json.loads((tmp / 'data' / 'reels' / 'test-20261208-1930.json').read_text())
        ok('the tick' in ' '.join(rec['attempts'][0]['reasons']), 'the record keeps the reasons')

        # a song the review holds for a phonics line
        calls.clear(); renders.clear()
        v = copy.deepcopy(RECORD['attempts'][0]['review'])
        v['pass_final'] = False

        def plan_song(kind, sid, hist, feedback=None, retry=None):
            calls.append((feedback, retry))
            return lullaby(BAD if len(calls) == 1 else GOOD), 'a song', {'sound': 'ck', 'gag': 'hands', 'format': 'lullaby'}

        def render_song(kind, spec_path, odir):
            renders.append(sorted(os.listdir(odir)))
            os.makedirs(os.path.join(odir, 'work'), exist_ok=True)
            open(os.path.join(odir, 'work', 'song.untrimmed.mp3'), 'w').write('x')
            json.dump({'transcript': [{'text': 'Put them after do and it says duck.'}], 'checks': {}}, open(os.path.join(odir, 'report.json'), 'w'))
            return 0, []
        daily.kinds.plan, daily.render, daily.review = plan_song, render_song, lambda kind, summary, odir: copy.deepcopy(v)
        sys.argv = ['daily.py', '--id', 'test-20261208-1700', '--kind', 'song']
        daily.main()
        ok(renders[1] == ['spec.json'], f'the song\'s second attempt does not find the first take ({renders[1]})')
        fb, retry = calls[1]
        ok(BAD in fb and 'after do' in fb, 'the writer sees what it wrote and what the singer was heard singing')
        ok('Problems:' in fb and 'Fixes the reviewer asked for:' in fb, 'and the reviewer\'s problems and fixes')
        ok(retry['avoid'] == [BAD] and 'never sing them again' in fb, 'and the line the review failed for phonics')
    finally:
        daily.ROOT, daily.kinds.plan, daily.render, daily.review, sys.argv = saved
        shutil.rmtree(tmp, ignore_errors=True)
    ok(kinds.why_stopped(['edit.json ...', 'bad spec:', '  line 2: no such prop', '  shot 1: bad cue']) ==
       ['bad spec:', 'line 2: no such prop', 'shot 1: bad cue'], 'why_stopped keeps a "bad spec" block')


if __name__ == '__main__':
    phonics_tests(); take_tests(); flagged_tests(); plan_song_tests(); daily_tests()
    print(f'\n{len(FAILS)} failed' if FAILS else '\nall passed')
    sys.exit(1 if FAILS else 0)
