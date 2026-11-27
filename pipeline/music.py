#!/usr/bin/env python3
"""A sung song: ElevenLabs Music first, Google Lyria when ElevenLabs is out of credits or down; heard back with
ElevenLabs speech-to-text, or Whisper on the runner when that is out too. Keys: ELEVENLABS_API_KEY, GEMINI_API_KEY
(never printed).

    python3 pipeline/music.py --plan song.json --out song.mp3 --stt song.stt.json [--takes 2]

song.json: {"model_id": "music_v2_5", "chunks": [{"text": "[Verse]\\n...", "duration_ms": 11000,
            "positive_styles": [...], "negative_styles": [...]}, ...]}  (ElevenLabs composition plan; for Lyria the same
            plan becomes a prompt with the styles and the lyrics under timestamps)
Each take is transcribed (word times). A take containing a word children must never hear is thrown away and another
is made (up to --takes). Prints what was heard and the lyric words that were not.
Lyria needs a paid Gemini API tier (the free tier allows 0 songs a day): until then a song out of ElevenLabs credits
exits 3 and the pipeline makes a game instead.
Exit codes: 0 ok, 3 no music engine available (out of credits), 4 no clean take.
"""
import argparse, base64, json, os, re, string, subprocess, sys, urllib.error, urllib.request

API = 'https://api.elevenlabs.io/v1'
NEVER = {'shit', 'shits', 'shitty', 'fuck', 'fucking', 'bitch', 'ass', 'damn', 'sex', 'sexy', 'kill', 'dick', 'crap', 'hell', 'piss', 'slut', 'whore'}
NEED = 900   # credits for one take and its transcript, with room to spare (a 25 s take cost about 300 on 2026-11-27)


def key():
    k = os.environ.get('ELEVENLABS_API_KEY')
    if not k:
        raise Unavailable('no ELEVENLABS_API_KEY')
    return k


def left():
    """ElevenLabs credits left (0 when there is no key or the account cannot be read)"""
    try:
        req = urllib.request.Request(API + '/user/subscription', headers={'xi-api-key': key()})
        d = json.loads(urllib.request.urlopen(req, timeout=30).read())
        return d['character_limit'] - d['character_count']
    except (Unavailable, urllib.error.URLError, KeyError, ValueError):
        return 0


def compose(plan, out):
    body = json.dumps({'model_id': plan.get('model_id', 'music_v2_5'), 'composition_plan': {'chunks': plan['chunks']}}).encode()
    req = urllib.request.Request(API + '/music?output_format=mp3_48000_192', data=body, method='POST',
                                 headers={'xi-api-key': key(), 'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=600) as r:
        open(out, 'wb').write(r.read())


LYRIA = 'https://generativelanguage.googleapis.com/v1beta/interactions'
LYRIA_CLIP, LYRIA_SONG = 'lyria-3-clip-preview', 'lyria-3.5'   # the clip is always 30 s; the song model is longer


class Unavailable(Exception):
    """this engine cannot make a song now (no key, out of credits, the free tier, the service down)"""


def lyria_prompt(plan):
    """the composition plan as a Lyria prompt: the sound of the song, then the lyrics under timestamps"""
    pos = []
    for c in plan['chunks']:
        pos += [x for x in c.get('positive_styles', []) if x not in pos]
    neg = []
    for c in plan['chunks']:
        neg += [x for x in c.get('negative_styles', []) if x not in neg]
    parts, t = [], 0
    for c in plan['chunks']:
        d = c.get('duration_ms', 10000) / 1000
        tag = re.match(r'\s*\[([^\]]+)\]', c['text'])
        words = re.sub(r'\[[^\]]*\]', '', c['text']).strip()
        parts.append(f"[{int(t // 60)}:{int(t % 60):02d} - {int((t + d) // 60)}:{int((t + d) % 60):02d}] {tag.group(1) if tag else 'Section'}:\n{words}")
        t += d
    total = round(t)
    return (f"A {total}-second children's song for 3 to 6 year olds. One warm, clear voice sings every word slowly and "
            f"clearly in English, so a small child can sing along. {', '.join(pos)}."
            + (f" Avoid: {', '.join(neg)}." if neg else '')
            + "\n\nSing exactly these lyrics, every word, in this order (the letter sounds are sung as written):\n\n"
            + '\n\n'.join(parts)), total


def lyria(plan, out):
    k = os.environ.get('GEMINI_API_KEY')
    if not k:
        raise Unavailable('no GEMINI_API_KEY')
    prompt, total = lyria_prompt(plan)
    body = json.dumps({'model': LYRIA_CLIP if total <= 28 else LYRIA_SONG, 'input': prompt}).encode()
    req = urllib.request.Request(LYRIA, data=body, method='POST', headers={
        'Content-Type': 'application/json', 'Api-Revision': '2026-05-20', 'x-goog-api-key': k})
    try:
        d = json.loads(urllib.request.urlopen(req, timeout=600).read())
    except urllib.error.HTTPError as e:
        msg = e.read()[:400].decode('utf-8', 'replace')
        if e.code in (401, 403, 429):
            raise Unavailable(f'Lyria HTTP {e.code}: {msg}')   # "limit: 0 requests per day on Free Tier" is a 429
        raise RuntimeError(f'Lyria HTTP {e.code}: {msg}')
    audio = [c for st in d.get('steps', []) if st.get('type') == 'model_output'
             for c in st.get('content', []) if c.get('type') == 'audio' and c.get('data')]
    if not audio:
        raise RuntimeError('Lyria returned no audio')
    raw = out + '.lyria'
    open(raw, 'wb').write(base64.b64decode(audio[-1]['data']))
    # the clip runs to 30 s: keep the song plus a short tail, faded (the plan's length + 1.5 s)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-t', f'{total + 1.5:.2f}', '-af',
                    f'afade=t=out:st={total + 0.7:.2f}:d=0.8', '-c:a', 'libmp3lame', '-b:a', '192k', out], check=True)
    os.remove(raw)
    print(f'Lyria ({LYRIA_CLIP if total <= 28 else LYRIA_SONG}) made the take', file=sys.stderr)


def whisper(mp3, out):
    """word times without ElevenLabs: faster-whisper on the runner (installed on first use), in scribe's format"""
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'faster-whisper==1.1.1'], check=True)
        from faster_whisper import WhisperModel
    model = WhisperModel('small.en', device='cpu', compute_type='int8')
    segs, _ = model.transcribe(mp3, language='en', word_timestamps=True, vad_filter=False)
    words, text = [], []
    for sg in segs:
        text.append(sg.text.strip())
        for w in sg.words or []:
            words.append({'text': w.word.strip(), 'start': round(w.start, 3), 'end': round(w.end, 3), 'type': 'word'})
    d = {'text': ' '.join(text), 'words': words, 'engine': 'whisper'}
    json.dump(d, open(out, 'w'), ensure_ascii=False)
    return d


def hear(mp3, out):
    """ElevenLabs speech-to-text, or Whisper when ElevenLabs cannot (out of credits, no key, down)"""
    try:
        if not os.environ.get('ELEVENLABS_API_KEY'):
            raise RuntimeError('no ELEVENLABS_API_KEY')
        return stt(mp3, out)
    except (RuntimeError, urllib.error.URLError) as e:
        print(f'speech-to-text: {e}; using Whisper', file=sys.stderr)
        return whisper(mp3, out)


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
            credits = left()
            if credits >= NEED:
                try:
                    compose(plan, o.out)
                except urllib.error.HTTPError as e:
                    if e.code not in (401, 402, 403, 429):
                        raise
                    raise Unavailable(f'ElevenLabs HTTP {e.code}')
            else:
                print(f'ElevenLabs credits too low for a song ({credits} left): trying Google Lyria', file=sys.stderr)
                raise Unavailable('ElevenLabs credits')
        except Unavailable as e:
            try:
                lyria(plan, o.out)
            except Unavailable as g:
                print(f'no music engine: {e}; {g}', file=sys.stderr)
                sys.exit(3)
            except (RuntimeError, urllib.error.URLError, subprocess.CalledProcessError) as g:
                print(f'take {n + 1} failed: {g}', file=sys.stderr)
                continue
        except (urllib.error.URLError, RuntimeError) as e:
            print(f'take {n + 1} failed: {e}', file=sys.stderr)
            continue
        try:
            d = hear(o.out, o.stt)
        except Exception as e:   # noqa: BLE001  (Whisper's install or model download)
            print(f'take {n + 1}: could not hear it back: {e}', file=sys.stderr)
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
