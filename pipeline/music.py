#!/usr/bin/env python3
"""A sung song from ElevenLabs Music, heard back with ElevenLabs speech-to-text. Key: ELEVENLABS_API_KEY (never printed).

    python3 pipeline/music.py --plan song.json --out song.mp3 --stt song.stt.json [--takes 2]

song.json: {"model_id": "music_v2_5", "chunks": [{"text": "[Verse]\\n...", "duration_ms": 11000,
            "positive_styles": [...], "negative_styles": [...]}, ...]}  (ElevenLabs composition plan)
Each take is transcribed (scribe_v1, word times). A take containing a word children must never hear is thrown away
and another is made (up to --takes). Prints what was heard and the lyric words that were not.
Exit codes: 0 ok, 3 not enough credits (the pipeline makes another kind of video instead), 4 no clean take.
"""
import argparse, json, os, re, string, subprocess, sys, urllib.error, urllib.request

API = 'https://api.elevenlabs.io/v1'
NEVER = {'shit', 'shits', 'shitty', 'fuck', 'fucking', 'bitch', 'ass', 'damn', 'sex', 'sexy', 'kill', 'dick', 'crap', 'hell', 'piss', 'slut', 'whore'}
NEED = 900   # credits for one take and its transcript, with room to spare (a 25 s take cost about 300 on 2026-11-27)


def key():
    k = os.environ.get('ELEVENLABS_API_KEY')
    if not k:
        print('no ELEVENLABS_API_KEY', file=sys.stderr)
        sys.exit(3)
    return k


def left():
    req = urllib.request.Request(API + '/user/subscription', headers={'xi-api-key': key()})
    d = json.loads(urllib.request.urlopen(req, timeout=30).read())
    return d['character_limit'] - d['character_count']


def compose(plan, out):
    body = json.dumps({'model_id': plan.get('model_id', 'music_v2_5'), 'composition_plan': {'chunks': plan['chunks']}}).encode()
    req = urllib.request.Request(API + '/music?output_format=mp3_48000_192', data=body, method='POST',
                                 headers={'xi-api-key': key(), 'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=600) as r:
        open(out, 'wb').write(r.read())


def stt(mp3, out):
    r = subprocess.run(['curl', '-s', '-X', 'POST', API + '/speech-to-text', '-H', f'xi-api-key: {key()}',
                        '-F', 'model_id=scribe_v1', '-F', f'file=@{mp3}', '-F', 'timestamps_granularity=word',
                        '-F', 'language_code=en', '-o', out, '-w', '%{http_code}'], capture_output=True, text=True)
    if r.stdout.strip() != '200':
        raise RuntimeError(f'speech-to-text HTTP {r.stdout.strip()}')
    return json.load(open(out))


def lyric_words(plan):
    ws = []
    for c in plan['chunks']:
        t = re.sub(r'\[[^\]]*\]|\{[^}]*\}', ' ', c['text'])
        ws += [w.strip(string.punctuation).lower() for w in t.split()]
    return [w for w in ws if w]


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--plan', required=True); a.add_argument('--out', required=True); a.add_argument('--stt', required=True)
    a.add_argument('--takes', type=int, default=2)
    o = a.parse_args()
    plan = json.load(open(o.plan))
    for n in range(o.takes):
        try:
            if left() < NEED:
                print(f'ElevenLabs credits too low for a song ({left()} left)', file=sys.stderr)
                sys.exit(3)
            compose(plan, o.out)
            d = stt(o.out, o.stt)
        except (urllib.error.URLError, RuntimeError) as e:
            print(f'take {n + 1} failed: {e}', file=sys.stderr)
            continue
        words = [w for w in d.get('words', []) if w.get('type', 'word') == 'word']
        heard = {re.sub(r'[^a-z]', '', w['text'].lower().split('-')[-1]) for w in words}
        bad = sorted(heard & NEVER)
        print(f'take {n + 1} heard: {d.get("text", "")}')
        missing = sorted({w for w in lyric_words(plan) if re.sub(r'[^a-z]', '', w) not in heard and not re.fullmatch(r's+h*|s+', w)})
        if missing:
            print('  not heard (sung words are often misheard):', ', '.join(missing))
        if bad:
            print(f'  thrown away: heard as {", ".join(bad)}', file=sys.stderr)
            continue
        sys.exit(0)
    sys.exit(4)


if __name__ == '__main__':
    main()
