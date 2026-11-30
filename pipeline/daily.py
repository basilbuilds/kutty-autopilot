#!/usr/bin/env python3
"""Makes one slot's video: plan, render, review, captions. Posting is a separate step (pipeline/post.py).

    python3 pipeline/daily.py --id 2026-11-28-0800 --kind game      (ids starting with "test-" are test runs)

1. plan     pipeline/kinds.py: the game is planned from the app's own data; the song and the story are written by
            Claude from the engine's spec schema, examples, the facts and the rules
2. render   engines/<kind>/make.py (exit 3 = out of voice or music credits: the slot becomes a game instead)
3. review   Claude looks at every still and the transcript (prompts/critic.md); a failed review gets one rewrite with
            the reviewer's fixes, then the video is held (not posted, an issue is opened)
4. captions Claude writes the four post texts (prompts/captions.md), checked by code
Writes out/<id>/ (video.mp4, cover.jpg, post.json, review.json, record.json, entry.json) and data/reels/<id>.json,
data/history.json (on GitHub, pipeline/save.py commits them on top of the newest main).
Sets the GitHub outputs held (true/false) and kind.
"""
import argparse, json, os, re, subprocess, sys, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import claude, kinds  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BRAND = json.load(open(os.path.join(ROOT, 'brand', 'brand.json')))


def out(name, value):
    print(f'{name}={value}')
    if os.environ.get('GITHUB_OUTPUT'):
        open(os.environ['GITHUB_OUTPUT'], 'a').write(f'{name}={value}\n')


def history():
    p = os.path.join(ROOT, 'data', 'history.json')
    return json.load(open(p)) if os.path.exists(p) else []


def render(kind, spec_path, odir):
    t0 = time.time()
    r = subprocess.run([sys.executable, os.path.join(ROOT, 'engines', kind, 'make.py'), '--spec', spec_path, '--out', odir],
                       cwd=ROOT, timeout=3 * 3600)
    print(f'render {kind}: exit {r.returncode} in {time.time() - t0:.0f} s')
    return r.returncode


def review(kind, summary, odir):
    rep = json.load(open(os.path.join(odir, 'report.json')))
    stills = sorted(os.path.join(odir, 'stills', f) for f in os.listdir(os.path.join(odir, 'stills')) if f.endswith('.png'))
    if len(stills) > 10:   # the reviewer reads at most 10, spread over the video (a song has 10: every word card)
        stills = [stills[round(i * (len(stills) - 1) / 9)] for i in range(10)]
    cover = os.path.join(odir, 'cover.jpg')
    if kind == 'story' and os.path.exists(cover):   # the hook frame: the shot stills are taken after the headline is gone
        stills = [cover] + stills
    prompt = claude.read('prompts/critic.md')
    for k, v in {'kind': kind, 'summary': summary, 'transcript': json.dumps(rep.get('transcript', []), ensure_ascii=False),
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
        rc = render('game', os.path.join(odir, 'spec.json'), odir)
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
    feedback, held, verdict, summary, topic, why = None, True, None, '', None, ''
    attempt = 0
    while attempt < 2:
        attempt += 1
        spec, summary, topic = kinds.plan(kind, sid, hist, feedback)
        spec_path = os.path.join(odir, 'spec.json')
        json.dump(spec, open(spec_path, 'w'), indent=1, ensure_ascii=False)
        rc = render(kind, spec_path, odir)
        if rc == 3:
            # out of voice or music credits: the slot is held and an issue says so. No game stands in any more: one game
            # a day (Bazi 2026-11-29, after the 17:00 song of 2026-11-28 became a second game)
            why = 'out of voice or music credits'
            print(f'{kind}: {why}, the slot is held (no other kind stands in: one game a day)')
            record['attempts'].append({'kind': kind, 'render': 'no credits'})
            summary = summary or f'{kind} not made: {why}'
            break
        if rc != 0:
            record['attempts'].append({'kind': kind, 'topic': topic, 'render': f'exit {rc}'})
            feedback = f'the render failed (exit {rc}); keep to the schema and the examples exactly'
            continue
        verdict = review(kind, summary, odir)
        record['attempts'].append({'kind': kind, 'topic': topic, 'review': verdict})
        json.dump(verdict, open(os.path.join(odir, 'review.json'), 'w'), indent=1, ensure_ascii=False)
        print('review:', json.dumps(verdict, ensure_ascii=False)[:800])
        if verdict['pass_final']:
            held = False
            break
        feedback = 'The reviewer asked for these changes: ' + '; '.join(verdict.get('problems', []) + verdict.get('fixes', []))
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
