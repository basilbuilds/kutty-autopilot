#!/usr/bin/env python3
"""Makes one slot's video: plan, render, review, captions. Posting is a separate step (pipeline/post.py).

    python3 pipeline/daily.py --id 2026-11-28-0800 --kind game      (ids starting with "test-" are test runs)

1. plan     pipeline/kinds.py: the game is planned from the app's own data; the song and the story are written by
            Claude from the engine's spec schema, examples, the facts and the rules
2. render   engines/<kind>/make.py (exit 3 = out of voice or music credits: the slot is held). A song gets up to 3 sung
            takes (2 on the second attempt), each heard back and judged against its lyrics (pipeline/music.py judge);
            with no clean take the engine stops (exit 4) and the next attempt's writer hears what each take got wrong
3. review   Claude looks at every still and the transcript (prompts/critic.md); a failed review gets one rewrite with
            the reviewer's problems and fixes, the last lyrics or lines and what was heard sung, then the video is held
            (not posted, an issue is opened). A render the engine refused or held gets one rewrite with the engine's
            reasons (report.json warnings, or its last words). Every attempt renders into a clean out/<id>/: the song's
            second attempt of 2026-12-08 reused the first attempt's take (engines/song kept it in out/<id>/work/) and
            the reviewer heard the old, wrong lyric again.
4. captions Claude writes the four post texts (prompts/captions.md), checked by code
Writes out/<id>/ (video.mp4, cover.jpg, post.json, review.json, record.json, entry.json) and data/reels/<id>.json,
data/history.json (on GitHub, pipeline/save.py commits them on top of the newest main).
Sets the GitHub outputs held (true/false) and kind.
"""
import argparse, collections, json, os, re, shutil, subprocess, sys, threading, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import claude, kinds, voice  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BRAND = json.load(open(os.path.join(ROOT, 'brand', 'brand.json')))
SONG_CREDITS = 2600   # one song: up to 3 takes of about 320, on top of what music.py keeps back for the voices


def out(name, value):
    print(f'{name}={value}')
    if os.environ.get('GITHUB_OUTPUT'):
        open(os.environ['GITHUB_OUTPUT'], 'a').write(f'{name}={value}\n')


def history():
    p = os.path.join(ROOT, 'data', 'history.json')
    return json.load(open(p)) if os.path.exists(p) else []


def stand_in(kind, sid):
    """True when a sound game may take this song slot: only on days up to brand.json song_stand_in_until (Bazi
    2026-12-23: a second game instead of an empty song slot until ElevenLabs resets on 28 December). Any other day keeps
    the rule of one game a day, and the slot is held."""
    until = BRAND.get('song_stand_in_until', '')
    day = time.strftime('%Y-%m-%d', time.gmtime(time.time() + 19800)) if sid.startswith('test-') else sid[:10]
    return kind == 'song' and bool(until) and day <= until


def render(kind, spec_path, odir):
    """runs the engine; its output goes to the log as it comes. Returns (exit code, its last 40 lines)."""
    t0 = time.time()
    p = subprocess.Popen([sys.executable, os.path.join(ROOT, 'engines', kind, 'make.py'), '--spec', spec_path, '--out', odir],
                         cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors='replace')
    timer = threading.Timer(3 * 3600, p.kill)
    timer.start()
    tail = collections.deque(maxlen=40)
    try:
        for line in p.stdout:
            print(line, end='', flush=True)
            tail.append(line.rstrip('\n'))
        p.wait()
    finally:
        timer.cancel()
    print(f'render {kind}: exit {p.returncode} in {time.time() - t0:.0f} s')
    return p.returncode, list(tail)


def render_reasons(rc, odir, tail):
    """why the engine stopped: report.json's warnings when it wrote them (the story's layout check, the song's picture
    checks), else what its output says (kinds.why_stopped)"""
    rp = os.path.join(odir, 'report.json')
    if rc == 4 and os.path.exists(rp):
        try:
            w = json.load(open(rp)).get('warnings') or []
        except (OSError, ValueError):
            w = []
        if w:
            return w
    return kinds.why_stopped(tail)


def render_feedback(rc, reasons):
    out = (f'Your last spec was stopped by the engine (exit {rc}) before it became a video. The engine said:\n- '
           + '\n- '.join(reasons) + '\nFix each of these, keep everything that was fine, and keep to the schema and the examples exactly.')
    if any('no clean take' in r for r in reasons):
        out += ('\nThe singer could not sing your lyrics clearly in any take (each take was heard back with speech-to-text). '
                'Choose other picture words from the list for any word that was not heard, keep each chorus line exactly in the '
                "style's pattern, and keep the verse lines short and plain; the code checks the next takes the same way.")
    return out


def review_feedback(kind, spec, verdict, transcript, avoid=()):
    """what the writer needs to fix a held video: the reviewer's problems and fixes, what it wrote, and (a song) what the
    singer was heard singing, which is what the reviewer read"""
    out = ['The reviewer held your last video. Fix every problem your spec controls (a song: the lyrics, the words and the '
           'cues; a story: the lines, the cards, the shots and the props); the engine draws the rest, so leave the look alone.']
    if kind == 'song':
        chunks = (spec.get('song') or {}).get('chunks') or []
        out.append('Your last lyrics: ' + ' / '.join(c.get('text', '').replace('\n', ' / ') for c in chunks))
        if transcript:
            out.append('What the singer was heard singing (speech-to-text; the reviewer reads this): '
                       + ' / '.join(t.get('text', '') for t in transcript))
    elif kind == 'story':
        out.append('Your last lines: ' + ' / '.join(l.get('show', '') for l in spec.get('lines') or []))
    out.append('Problems:\n- ' + '\n- '.join(verdict.get('problems') or ['(none listed)']))
    if verdict.get('fixes'):
        out.append('Fixes the reviewer asked for:\n- ' + '\n- '.join(verdict['fixes']))
    if avoid:
        out.append('These lines failed the phonics review: never sing them again, reworded or not; write a new line that '
                   'makes a true claim with whole words:\n- ' + '\n- '.join(avoid))
    return '\n'.join(out)


def review(kind, summary, odir):
    rep = json.load(open(os.path.join(odir, 'report.json')))
    stills = sorted(os.path.join(odir, 'stills', f) for f in os.listdir(os.path.join(odir, 'stills')) if f.endswith('.png'))
    if len(stills) > 10:   # the reviewer reads at most 10, spread over the video (a song has 10: every word card)
        stills = [stills[round(i * (len(stills) - 1) / 9)] for i in range(10)]
    cover = os.path.join(odir, 'cover.jpg')
    if kind == 'story' and os.path.exists(cover):   # the hook frame: the shot stills are taken after the headline is gone
        stills = [cover] + stills
    prompt = claude.read('prompts/critic.md')
    # frames of the videos Bazi approved (brand/reference/<kind>-*.jpg): the reviewer's bar for visuals. Without them the
    # reviewer scored the approved look itself 6 to 7 of 10 and held every song and story of 8 to 11 Dec (2026-12-11)
    import glob
    refs = sorted(glob.glob(os.path.join(ROOT, 'brand', 'reference', f'{kind}-*.jpg')))
    for k, v in {'kind': kind, 'summary': summary, 'references': '\n' + '\n'.join(refs) if refs else '(none)', 'transcript': json.dumps(rep.get('transcript', []), ensure_ascii=False),
                 'report': json.dumps({k: rep.get(k) for k in ('duration', 'voices', 'checks', 'warnings')}, ensure_ascii=False),
                 'stills': '\n'.join(stills), 'facts': claude.read('brand/facts.md'), 'rules': claude.read('brand/rules.md')}.items():
        prompt = prompt.replace('{{' + k + '}}', str(v))
    v = claude.ask_json(prompt, read=True)
    s = v.get('scores', {})
    # Bazi 2026-11-30 ("feels very unprofessional and AI mess"): visuals 8, hook and clarity 7 (they were 6)
    ok = bool(v.get('pass')) and s.get('kid_safe', 0) >= 9 and s.get('phonics', 0) >= 8 and s.get('brand', 0) >= 8 and \
        s.get('visuals', 0) >= 8 and all(s.get(k, 0) >= 7 for k in ('hook', 'clarity'))
    # code checks the engine already ran count too
    # only a real failure: False, 'fail' or {"ok": false}. Counts and seconds are information, and 0 is good there
    # (`val in (False, 'fail')` matched 0 == False and held a passing song for cues_guessed 0 and song_lead_cut_s 0.0)
    bad = [k for k, val in (rep.get('checks') or {}).items() if val is False or val == 'fail' or (isinstance(val, dict) and val.get('ok') is False)]
    if bad:
        ok = False
        v.setdefault('problems', []).append('engine checks failed: ' + ', '.join(bad))
    v['pass_final'] = ok
    return v


def captions(kind, summary, odir):
    rep = json.load(open(os.path.join(odir, 'report.json')))
    prompt = claude.read('prompts/captions.md')
    for k, val in {'kind': kind, 'summary': summary, 'transcript': ' / '.join(t.get('text', '') for t in rep.get('transcript', [])),
                   'facts': claude.read('brand/facts.md'), 'rules': claude.read('brand/rules.md'), 'ask': BRAND['ask']['instagram']}.items():
        prompt = prompt.replace('{{' + k + '}}', str(val))
    for attempt in range(2):
        p = claude.ask_json(prompt)
        problems = lint(p)
        if not problems:
            break
        prompt += '\n\nYour last answer broke these rules, fix them: ' + '; '.join(problems)
    else:
        raise RuntimeError('captions broke the rules twice: ' + '; '.join(problems))
    p['made_for_kids'] = BRAND['made_for_kids'][kind]
    return p


def lint(p):
    probs = []
    for k in ('instagram', 'facebook', 'threads', 'youtube_title', 'youtube_description'):
        if not isinstance(p.get(k), str) or not p[k].strip():
            probs.append(f'{k} missing')
    if probs:
        return probs
    allt = ' '.join(p[k] for k in ('instagram', 'facebook', 'threads', 'youtube_title', 'youtube_description'))
    if '—' in allt:
        probs.append('an em dash')
    if not p['instagram'].startswith(BRAND['ask']['instagram'][:20]):
        probs.append('instagram must start with the APP ask line')
    if 'kuttyphonics.com/get?s=facebook' not in p['facebook']:
        probs.append('facebook needs the get?s=facebook link')
    if 'kuttyphonics.com/get?s=threads' not in p['threads'] or len(p['threads']) > 495:
        probs.append('threads needs the get?s=threads link and must stay under 495 characters')
    if len(p['youtube_title']) > 95:
        probs.append('youtube_title too long')
    if 'id6826593608' not in p['youtube_description'] or 'com.pizazoo.kuttyphonics' not in p['youtube_description']:
        probs.append('youtube_description needs both store links')
    for t in (p['instagram'], p['youtube_description']):
        naina, arun = 'Naina' in t or 'നൈന' in t, 'Arun' in t or 'അരുൺ' in t
        if naina != arun:
            probs.append('one teacher named alone')
    if re.search(r'\bbest\b', allt, re.I):
        probs.append('the word "best"')
    return probs


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--id', required=True); a.add_argument('--kind', required=True, choices=['game', 'song', 'story'])
    a.add_argument('--render-only', action='store_true', help='plan and render only (a game, no Claude): tests the runner')
    o = a.parse_args()
    if o.render_only:
        odir = os.path.join(ROOT, 'out', o.id); os.makedirs(odir, exist_ok=True)
        spec, summary, topic = kinds.plan('game', o.id, history())
        json.dump(spec, open(os.path.join(odir, 'spec.json'), 'w'), indent=1, ensure_ascii=False)
        rc, _ = render('game', os.path.join(odir, 'spec.json'), odir)
        print(summary); out('held', 'true'); out('kind', 'game')
        sys.exit(rc)
    if not os.environ.get('CLAUDE_CODE_OAUTH_TOKEN') and os.environ.get('GITHUB_ACTIONS'):
        sys.exit('CLAUDE_CODE_OAUTH_TOKEN is not set: run `claude setup-token` and add it as a repository secret')
    sid, kind = o.id, o.kind
    test = sid.startswith('test-')
    odir = os.path.join(ROOT, 'out', sid)
    os.makedirs(odir, exist_ok=True)
    hist = history()
    record = {'id': sid, 'kind': kind, 'started': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'attempts': []}
    feedback, retry, held, verdict, summary, topic, why = None, None, True, None, '', None, ''
    attempt = 0
    if stand_in(kind, sid):
        left = voice.el_credits_left()
        if left is not None and left < SONG_CREDITS:   # do not have a song written that cannot be sung
            print(f'song: {left} ElevenLabs credits, about {SONG_CREDITS} needed; a second sound game takes this slot')
            record['stood_in_for'], kind = kind, 'game'
    while attempt < 2:
        attempt += 1
        spec, summary, topic = kinds.plan(kind, sid, hist, feedback, retry)
        # song takes (pipeline/music.py, about 320 ElevenLabs credits each): 3 on the first attempt, 2 on the second;
        # each take is heard back and only a clean one becomes the video
        os.environ['SONG_TAKES'] = '3' if attempt == 1 else '2'
        # a clean directory for every attempt: nothing of the last one (a song take, a timeline, a report) is reused
        shutil.rmtree(odir, ignore_errors=True)
        os.makedirs(odir, exist_ok=True)
        spec_path = os.path.join(odir, 'spec.json')
        json.dump(spec, open(spec_path, 'w'), indent=1, ensure_ascii=False)
        rc, tail = render(kind, spec_path, odir)
        if rc == 3:
            # out of voice or music credits: the slot is held and an issue says so. No game stands in any more: one game
            # a day (Bazi 2026-11-29, after the 17:00 song of 2026-11-28 became a second game)
            if stand_in(kind, sid):
                print('song: out of music credits, a second sound game takes this slot')
                record['attempts'].append({'kind': kind, 'render': 'no credits'})
                record['stood_in_for'], kind = kind, 'game'
                feedback, retry, attempt = None, None, 0
                continue
            why = 'out of voice or music credits'
            print(f'{kind}: {why}, the slot is held (no other kind stands in: one game a day)')
            record['attempts'].append({'kind': kind, 'render': 'no credits'})
            summary = summary or f'{kind} not made: {why}'
            break
        if rc != 0:
            # the engine's own reasons go back to the writer (2026-12-08: "the render failed (exit 4)" alone brought the
            # same story, with the same two layout problems, a second time)
            reasons = render_reasons(rc, odir, tail)
            record['attempts'].append({'kind': kind, 'topic': topic, 'render': f'exit {rc}', 'reasons': reasons})
            feedback = render_feedback(rc, reasons)
            retry = {'topic': topic, 'spec': spec, 'render': rc, 'reasons': reasons}
            continue
        verdict = review(kind, summary, odir)
        record['attempts'].append({'kind': kind, 'topic': topic, 'review': verdict})
        json.dump(verdict, open(os.path.join(odir, 'review.json'), 'w'), indent=1, ensure_ascii=False)
        print('review:', json.dumps(verdict, ensure_ascii=False)[:800])
        if verdict['pass_final']:
            held = False
            break
        transcript = json.load(open(os.path.join(odir, 'report.json'))).get('transcript') or []
        avoid = kinds.flagged_lines(kind, spec, verdict)
        feedback = review_feedback(kind, spec, verdict, transcript, avoid)
        retry = {'topic': topic, 'spec': spec, 'review': verdict, 'avoid': avoid}
    if not held:
        post = captions(kind, summary, odir)
        json.dump(post, open(os.path.join(odir, 'post.json'), 'w'), indent=1, ensure_ascii=False)
        record['post'] = post
    record.update({'kind': kind, 'topic': topic, 'summary': summary, 'held': held, 'claude_usage': claude.LOG,
                   'finished': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())})
    # out/<id>/record.json and entry.json are what pipeline/save.py applies on top of the newest main; data/ is
    # written too, for runs on a Mac
    json.dump(record, open(os.path.join(odir, 'record.json'), 'w'), indent=1, ensure_ascii=False)
    os.makedirs(os.path.join(ROOT, 'data', 'reels'), exist_ok=True)
    json.dump(record, open(os.path.join(ROOT, 'data', 'reels', f'{sid}.json'), 'w'), indent=1, ensure_ascii=False)
    if not test:
        entry = {'id': sid, 'kind': kind, 'topic': topic, 'status': 'held' if held else 'made', 'summary': summary}
        json.dump(entry, open(os.path.join(odir, 'entry.json'), 'w'), indent=1, ensure_ascii=False)
        hist.append(entry)
        json.dump(hist, open(os.path.join(ROOT, 'data', 'history.json'), 'w'), indent=1, ensure_ascii=False)
    out('held', 'true' if held else 'false')
    out('kind', kind)
    out('why', why)


if __name__ == '__main__':
    main()
