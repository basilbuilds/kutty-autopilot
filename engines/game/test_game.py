#!/usr/bin/env python3
"""Tests for the game engine and its planner. No credits: the layout tests use --silent (silence instead of the teacher).

    python3 engines/game/test_game.py            (all, about 2 minutes)
    python3 engines/game/test_game.py --quick    (specs and planning only, a few seconds)

1. every example spec passes check_spec, and check_spec refuses the mistakes it exists for
2. plan_game for 15 days in a row: the formats rotate (never two days running, none back within 4 days), every
   plan passes check_spec, no word comes back within 12 games
3. every example renders a clean layout at 15 moments a second (render.mjs --check-only)
4. the layout check catches what went wrong on 2026-11-30: confetti over the right card, a sound chip still showing
   over the caption, a card cut by the frame; and on 2026-12-06 to 12-08: a cloud behind the headline, the boat cut by
   the frame, a palm behind the caption, a star behind a card
5. the scenery never repeats a card's picture and stays in its bands
"""
import copy, datetime as dt, json, re, subprocess, sys, tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT / 'pipeline'))
import importlib.util  # noqa: E402

spec_ = importlib.util.spec_from_file_location('game_make', HERE / 'make.py')
M = importlib.util.module_from_spec(spec_)
spec_.loader.exec_module(M)
FAILS = []


def ok(cond, what):
    print(('ok   ' if cond else 'FAIL ') + what)
    if not cond:
        FAILS.append(what)


def refuses(spec, what):
    try:
        M.check_spec(spec)
    except M.SpecError as e:
        ok(True, f'refuses {what} ({e})')
        return
    ok(False, f'refuses {what}')


def test_specs():
    exs = sorted((HERE / 'examples').glob('*.json'))
    fmts = set()
    for p in exs:
        s = json.loads(p.read_text())
        try:
            M.check_spec(s)
            ok(True, f'example {p.name}')
        except M.SpecError as e:
            ok(False, f'example {p.name}: {e}')
        fmts.add(s.get('format', 'first_sound'))
    ok(fmts == set(M.FORMATS), f'an example for every format ({", ".join(sorted(fmts))})')
    base = {'kind': 'game', 'lang': 'ml'}
    refuses({**base, 'format': 'first_sound', 'rounds': [{'sound': 's', 'choices': ['ship', 'cat', 'dog'], 'answer': 0}]},
            'a first-sound answer that starts with another sound (ship is sh)')
    refuses({**base, 'format': 'odd_one_out', 'rounds': [{'sound': 's', 'choices': ['sun', 'sock', 'snake', 'star'], 'answer': 0}]},
            'an odd one out that starts with the sound too')
    refuses({**base, 'format': 'odd_one_out', 'rounds': [{'sound': 'c', 'choices': ['cat', 'cow', 'kite', 'sun'], 'answer': 3}]},
            'odd-one-out words that start with the sound but different letters (c and k)')
    refuses({**base, 'format': 'blend', 'rounds': [{'word': 'snake'}]}, 'a blend word with a split vowel (a_e)')
    refuses({**base, 'format': 'which_letter', 'rounds': [{'word': 'cat', 'letters': ['c', 'k', 'm'], 'answer': 0}]},
            'a letter tile that is a right answer too (k for cat)')
    refuses({**base, 'format': 'which_letter', 'rounds': [{'word': 'ship', 'letters': ['sh', 's', 'm'], 'answer': 0}]},
            'a letter tile the word starts with (s for ship)')
    refuses({**base, 'format': 'end_sound', 'rounds': [{'sound': 'n', 'choices': ['sun', 'moon', 'cat'], 'answer': 0}]},
            'an ending-sound wrong answer that ends with the sound too')
    refuses({**base, 'format': 'first_sound', 'rounds': [{'sound': 's', 'choices': ['sun', 'cat', 'dog'], 'answer': 0},
                                                         {'sound': 'm', 'choices': ['moon', 'cat', 'bed'], 'answer': 0}]},
            'a picture used twice in one video')


def test_planning():
    import kinds
    hist = json.loads((ROOT / 'data' / 'history.json').read_text())
    seen = []
    for i in range(1, 16):
        day = dt.date(2026, 11, 30) + dt.timedelta(days=i)
        sid = day.strftime('%Y-%m-%d') + '-0800'
        spec, summary, topic = kinds.plan_game(sid, hist)
        M.check_spec(spec)
        ok(topic.get('format') == spec['format'] and '\u2014' not in summary, f'{sid}: {spec["format"]}, {topic["sounds"]}, {topic["words"]}')
        recent = [h for h in seen[-4:]]
        ok(all(h['topic']['format'] != topic['format'] for h in recent), f'{sid}: {topic["format"]} not in the last 4 days')
        back = set(w for h in seen[-12:] for w in h['topic']['words'])
        ok(not back & set(topic['words']), f'{sid}: no word from the last 12 games ({", ".join(sorted(back & set(topic["words"]))) or "none"})')
        e = {'id': sid, 'kind': 'game', 'topic': topic, 'status': 'made', 'summary': summary}
        hist.append(e)
        seen.append(e)
    ok(len({h['topic']['format'] for h in seen[:5]}) == 5, 'five different formats in five days')


def run_check(spec, out, mutate=None, frm=None, to=None):
    """prepare the page in silent mode, optionally break it, and run the layout check; returns the render report"""
    out.mkdir(parents=True, exist_ok=True)
    p = out / 'spec.json'
    p.write_text(json.dumps(spec, ensure_ascii=False))
    meta, work = M.prepare(p, out, 30, silent=True)
    if mutate:
        html = (work / 'page.html').read_text()
        (work / 'page.html').write_text(mutate(html))
    args = ['node', str(HERE / 'render.mjs'), '--html', str(work / 'page.html'), '--total', str(meta['total']), '--check-only',
            '--report', str(work / 'check.json')]
    if frm is not None:
        args += ['--from', str(frm), '--to', str(to)]
    subprocess.run(args, check=True, capture_output=True)
    return json.loads((work / 'check.json').read_text()), meta


def test_layout(tmp):
    for p in sorted((HERE / 'examples').glob('*.json')):
        rep, meta = run_check(json.loads(p.read_text()), tmp / p.stem)
        ok(not rep['layout_issues'], f'{p.name}: {meta["total"]} s, {rep["checked"]} moments, clean'
           + ('' if not rep['layout_issues'] else ': ' + '; '.join(rep['layout_issues'][:4])))


def test_catches(tmp):
    spec = json.loads((HERE / 'examples' / 'first_sound_ml.json').read_text())
    meta = None
    # the confetti of 2026-11-30: a burst drawn ON TOP of the right card
    rep, meta = run_check(spec, tmp / 'c1', lambda h: h.replace('</style>', '#fx { z-index:9 !important; }</style>', 1))
    rv = next(s for s in meta['scenes'] if s['id'] == 'reveal0')
    rep, _ = run_check(spec, tmp / 'c1', lambda h: h.replace('</style>', '#fx { z-index:9 !important; }</style>', 1),
                       rv['t0'], rv['t0'] + 1.2)
    ok(any('covered' in s for s in rep['layout_issues']), 'catches confetti over the right card: ' + (rep['layout_issues'] or ['nothing'])[0])
    # the ghost chip: a sound chip that stays up while the caption under it comes in
    rep, _ = run_check(spec, tmp / 'c2', lambda h: re.sub(r'(class="chip blk"[^>]*data-out=")[0-9.]+"', r'\g<1>99"', h, count=1),
                       0, meta['scenes'][0]['len'])
    ok(any('overlap' in s and 'caption' in s for s in rep['layout_issues']), 'catches a sound chip over the caption: '
       + (rep['layout_issues'] or ['nothing'])[0])
    # a card pushed off the frame edge
    rep, _ = run_check(spec, tmp / 'c3', lambda h: h.replace('left:192px;top:', 'left:-40px;top:', 1), 0, 3)
    ok(any('cut by the frame' in s for s in rep['layout_issues']), 'catches a card cut by the frame: ' + (rep['layout_issues'] or ['nothing'])[0])
    # the clouds of 2026-12-06 to 12-08: a cloud drifting behind the headline (its lane moved into the title zone)
    rep, _ = run_check(spec, tmp / 'c4', lambda h: h.replace('data-y="62"', 'data-y="380"', 1), 0, 2)
    ok(any('scenery behind: cloud' in s for s in rep['layout_issues']), 'catches a cloud behind the headline: '
       + (rep['layout_issues'] or ['nothing'])[0])
    # the sailboat of 2026-12-08: starting half off the left edge of the frame
    rep, _ = run_check(spec, tmp / 'c5', lambda h: h.replace('data-x0="250"', 'data-x0="-180"', 1), 0, 1)
    ok(any('scenery cut by the frame: boat' in s for s in rep['layout_issues']), 'catches the boat cut by the frame: '
       + (rep['layout_issues'] or ['nothing'])[0])
    # a palm moved up into the voice band, behind the caption (2026-12-08: the caption ran into the palm's fronds)
    rep, _ = run_check(spec, tmp / 'c6', lambda h: re.sub(r'(data-name="palm" style="left:)14px;top:1484px', r'\g<1>150px;top:1440px', h, count=1),
                       0, meta['scenes'][0]['len'])
    ok(any('scenery behind: palm' in s and 'caption' in s for s in rep['layout_issues']), 'catches a palm behind the caption: '
       + (rep['layout_issues'] or ['nothing'])[0])
    # a star of the night sky behind a card
    night = json.loads((HERE / 'examples' / 'end_sound_ml.json').read_text())
    rep, _ = run_check(night, tmp / 'c7', lambda h: re.sub(r'(class="star deco" data-name="star" style=")left:\d+px;top:\d+px',
                                                          r'\g<1>left:400px;top:700px', h, count=1), 1, 2)
    ok(any('scenery behind: star' in s for s in rep['layout_issues']), 'catches a star behind a card: ' + (rep['layout_issues'] or ['nothing'])[0])


def test_scenery():
    """the scenery never repeats a picture the game asks about, and never leaves its bands"""
    plain = M.backdrop('sky', 30, set())
    ok('cloud.webp' in plain and 'sailboat.webp' in plain, 'the backwaters have clouds and a boat')
    shown = M.backdrop('sky', 30, {'cloud', 'sun_with_face'})
    ok('cloud.webp' not in shown and 'sun_with_face' not in shown, 'no cloud in the sky when a card is a cloud, never the sun picture')
    ok('crescent_moon' not in M.backdrop('night', 30, {'crescent_moon'}), 'no moon in the sky when a card is the moon')
    ok('hibiscus' not in M.backdrop('pookalam', 30, set()) and 'white_flower' not in M.backdrop('pookalam', 30, set()),
       'Onam flowers are neither the flower card nor the Japanese stamp flower')
    for theme in ('sky', 'hills', 'sunset', 'night', 'pookalam'):
        tops = [int(y) for y in re.findall(r'data-y="(\d+)"', M.backdrop(theme, 30, set()))]
        ok(all(y < M.SKY_LANE or y > M.FORE - 10 for y in tops), f'{theme}: what drifts stays in the sky lane or the foreground ({tops})')


if __name__ == '__main__':
    test_specs()
    test_planning()
    test_scenery()
    if '--quick' not in sys.argv:
        with tempfile.TemporaryDirectory() as d:
            test_layout(Path(d))
            test_catches(Path(d))
    print(f'\n{len(FAILS)} failed' if FAILS else '\nall passed')
    sys.exit(1 if FAILS else 0)
