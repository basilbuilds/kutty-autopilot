#!/usr/bin/env python3
"""A sung song: ElevenLabs Music first, Google Lyria when ElevenLabs is out of credits or down; heard back with
ElevenLabs speech-to-text, or Whisper on the runner when that is out too. Keys: ELEVENLABS_API_KEY, GEMINI_API_KEY
(never printed).

    python3 pipeline/music.py --plan song.json --out song.mp3 --stt song.stt.json [--takes 3] [--spec spec.json]

song.json: {"model_id": "music_v2_5", "chunks": [{"text": "[Verse]\\n...", "duration_ms": 11000,
            "positive_styles": [...], "negative_styles": [...]}, ...]}  (ElevenLabs composition plan; for Lyria the same
            plan becomes a prompt with the styles and the lyrics under timestamps)
Each take is transcribed (word times) and lined up with the lyrics (engines/song/cues.py, given --spec). A take is
used only when it is clean (judge()): every cue line and picture word heard, every letter name of the "O and W"
lines heard, no letter the song does not have ("O-N-W" for "O and W": the 11 Dec song was held for it), no word in
another language ("började" in the 9 Dec march), at most MAX_EXTRA heard words that are not in the lyrics, and no word
children must never hear. Until 2026-12-11 any take without a bad word was used, and every song of 8 to 11 Dec was
held by the review for words the singer garbled or a line it dropped ("owl", "balloon"). Up to --takes takes are made;
the first clean one is used. With none, exit 4 and work/song.takes.json says what each take got wrong (make.py puts
it in report.json, so the writer hears it).
Credits: a take costs about 320 ElevenLabs credits (Dec 2026). The voices of the games and stories need about
VOICE_PER_DAY a day, so a take is made only when the credits left after it still cover them until the monthly reset.
Lyria needs a paid Gemini API tier (the free tier allows 0 songs a day): until then a song out of ElevenLabs credits
exits 3 and the pipeline makes a game instead.
Exit codes: 0 ok, 3 no music engine available (out of credits), 4 no clean take.
"""
import argparse, base64, json, os, re, shutil, string, subprocess, sys, urllib.error, urllib.request

API = 'https://api.elevenlabs.io/v1'
NEVER = {'shit', 'shits', 'shitty', 'fuck', 'fucking', 'bitch', 'ass', 'damn', 'sex', 'sexy', 'kill', 'dick', 'crap', 'hell', 'piss', 'slut', 'whore'}
NEED = 900   # credits for one take and its transcript, with room to spare (a 25 s take cost about 300 on 2026-11-27)
VOICE_PER_DAY = 250   # credits a day the game and story voices need (Dec 2026: 44 to 200 a day), kept until the reset
MAX_EXTRA = 3        # heard words that are in no lyric line (a garbled word, a line sung twice) a clean take may have
# a sound sung as a letter's name is right only where the name is the sound: "Ee" heard as "E", "oh" as "O"; the oo
# song of 10 Dec was sung "O and O, moon" for "Oo, oo, moon", which teaches the letter names instead of the sound
NAME_IS_SOUND = {'ee': 'e', 'oa': 'o', 'ai': 'a', 'ck': 'k', 'oo': 'u', 'c': 'k', 'k': 'k'}
FILLER = {'oh', 'ooh', 'ah', 'aah', 'yeah', 'hey', 'la', 'na', 'mm', 'hmm', 'woo', 'whoa', 'uh', 'yay', 'wow'}
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def key():
    k = os.environ.get('ELEVENLABS_API_KEY')
    if not k:
        raise Unavailable('no ELEVENLABS_API_KEY')
    return k


def account():
    """(credits left, days until the monthly reset); (0, 0) when there is no key or the account cannot be read"""
    import time
    try:
        req = urllib.request.Request(API + '/user/subscription', headers={'xi-api-key': key()})
        d = json.loads(urllib.request.urlopen(req, timeout=30).read())
        reset = d.get('next_character_count_reset_unix') or 0
        return d['character_limit'] - d['character_count'], max(0, (reset - time.time()) / 86400)
    except (Unavailable, urllib.error.URLError, KeyError, ValueError, TypeError):
        return 0, 0


def left():
    """ElevenLabs credits left (0 when there is no key or the account cannot be read)"""
    return account()[0]


def spare():
    """credits a song take may use: what is left after the voices' share until the reset (VOICE_PER_DAY a day)"""
    n, days = account()
    return n - int(VOICE_PER_DAY * days), n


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


def _cues():
    sys.path.insert(0, os.path.join(ROOT, 'engines', 'song'))
    import cues
    return cues


def judge(spec, stt):
    """a take as heard, against the spec's lyrics: (problems, score). Any problem keeps the take out of a video (the
    reviewer reads the same speech-to-text and fails it); the score (fewer problems, more lyric words heard, fewer
    extra words) picks the least bad take for the report."""
    C = _cues()
    spec = dict(spec, song={'chunks': spec['song']['chunks']})
    lyr, heard = C.lyric_tokens(spec), C.heard_tokens(stt)
    # one lyric word heard as two ("Goodnight" as "Good night"): joined before the alignment
    words = {t['n'] for t in lyr}
    k = 0
    while k < len(heard) - 1:
        a, b = heard[k], heard[k + 1]
        if a['n'] + b['n'] in words and a['n'] not in words and b['n'] not in words:
            heard[k:k + 2] = [{'text': a['text'] + b['text'], 'n': a['n'] + b['n'], 'start': a['start'], 'end': b['end']}]
        k += 1
    pairs = C.align(lyr, heard, spec)
    used = {j for j, _, _ in pairs.values()}
    lines = {}
    for t in lyr:
        lines.setdefault(t['line'], []).append(t['text'])
    line_of = lambda i: ' '.join(lines[lyr[i]['line']]).strip(' ,!?.')
    probs = []
    _, at, _ = C.locate(spec)
    for name, phrase in C.plan_of(spec):
        if name not in at:
            continue
        a, b = at[name]
        if name.startswith('word:'):
            # the picture word itself, not only the sound sung before it ("Ow, ow, owl" heard as "Ow, ow, ow")
            w = C.norm(name[5:])
            idx = [i for i in range(a, b + 1) if lyr[i]['n'] == w] or [b]
            if any(i not in pairs for i in idx):
                probs.append(f'the word "{name[5:]}" was not heard (line "{line_of(idx[0])}")')
        elif a not in pairs:
            probs.append(f'the {name} line was not heard ("{line_of(a)}")')
    letters = {l['g'].lower() for l in spec.get('letters') or []}
    ok_name = NAME_IS_SOUND.get(spec.get('sound'), '')
    for i, (j, _, _) in pairs.items():
        raw, got = lyr[i]['text'].strip(string.punctuation), heard[j]['text'].strip(string.punctuation)
        if not (len(raw) == 1 and raw.isupper()) and C.is_sound(lyr[i]['n'], spec) and len(got) == 1 and got.isupper() \
                and got.lower() != ok_name:
            probs.append(f'the sound "{raw}" was sung as the letter name {got} (line "{line_of(i)}", at {heard[j]["start"]:.1f} s)')
    for i, t in enumerate(lyr):
        raw = t['text'].strip(string.punctuation)
        if len(raw) == 1 and raw.isupper() and t['n'] in letters and i not in pairs:
            probs.append(f'the letter {raw} in "{line_of(i)}" was not heard')
    extra = []
    for j, h in enumerate(heard):
        raw = h['text'].strip(string.punctuation + '“”‘’')
        if re.search(r'[^\x00-\x7f]', raw):
            probs.append(f'"{raw}" was heard: not an English word (at {h["start"]:.1f} s)')
            continue
        if len(raw) == 1 and raw.isalpha() and raw.lower() not in ('a', 'i') and raw.lower() not in letters \
                and not C.is_sound(raw.lower(), spec):
            probs.append(f'the letter {raw.upper()} was heard, and the song has no {raw.upper()} (at {h["start"]:.1f} s: '
                         f'"and" sung so fast it is heard as a letter)')
            continue
        if j not in used and h['n'] not in FILLER and not C.is_sound(h['n'], spec):
            extra.append(raw)
    if len(extra) > MAX_EXTRA:
        probs.append(f'{len(extra)} heard words are in no lyric line: {", ".join(extra[:8])}')
    heard_share = len(pairs) / max(1, len(lyr))
    bad = sorted({h['n'] for h in heard} & NEVER)
    if bad:
        probs.insert(0, f'heard as {", ".join(bad)}')
    return probs, (len(probs), -round(heard_share, 3), len(extra))


def make_take(plan, out):
    """one take into out: ElevenLabs Music, or Lyria when ElevenLabs cannot (out of credits or the voices' share)"""
    try:
        room, n = spare()
        if room >= NEED:
            try:
                compose(plan, out)
                return
            except urllib.error.HTTPError as e:
                if e.code not in (401, 402, 403, 429):
                    raise
                raise Unavailable(f'ElevenLabs HTTP {e.code}')
        print(f'ElevenLabs credits kept for the voices ({n} left, {max(0, n - room)} kept for the game and story voices '
              f'until the reset): trying Google Lyria', file=sys.stderr)
        raise Unavailable('ElevenLabs credits')
    except Unavailable as e:
        try:
            lyria(plan, out)
        except Unavailable as g:
            raise Unavailable(f'no music engine: {e}; {g}')


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--plan', required=True); a.add_argument('--out', required=True); a.add_argument('--stt', required=True)
    a.add_argument('--takes', type=int, default=3)
    a.add_argument('--spec', help='the song spec (letters, words, cues): each take is judged against its lyrics')
    o = a.parse_args()
    plan = json.load(open(o.plan))
    spec = json.load(open(o.spec)) if o.spec else None
    base, ext = os.path.splitext(o.out)
    report = []
    for n in range(o.takes):
        mp3, stt_path = f'{base}.take{n + 1}{ext}', f'{os.path.splitext(o.stt)[0]}.take{n + 1}.json'
        try:
            make_take(plan, mp3)
        except Unavailable as e:
            print(e, file=sys.stderr)
            if not report:
                sys.exit(3)
            break   # no credits for another take: the takes made so far are judged below
        except (urllib.error.URLError, RuntimeError, subprocess.CalledProcessError) as e:
            print(f'take {n + 1} failed: {e}', file=sys.stderr)
            continue
        try:
            d = hear(mp3, stt_path)
        except Exception as e:   # noqa: BLE001  (Whisper's install or model download)
            print(f'take {n + 1}: could not hear it back: {e}', file=sys.stderr)
            continue
        print(f'take {n + 1} heard: {d.get("text", "")}')
        if spec:
            probs, score = judge(spec, d)
        else:
            heard = {re.sub(r'[^a-z]', '', w['text'].lower().split('-')[-1]) for w in d.get('words', []) if w.get('type', 'word') == 'word'}
            probs, score = ([f'heard as {", ".join(sorted(heard & NEVER))}'] if heard & NEVER else []), (0,)
        report.append({'take': n + 1, 'heard': d.get('text', ''), 'problems': probs, 'score': list(score)})
        if not probs:
            shutil.copy(mp3, o.out); shutil.copy(stt_path, o.stt)
            print(f'take {n + 1} is clean: used')
            break
        print(f'  take {n + 1} not used:', *probs, sep='\n    ')
    json.dump(report, open(base + '.takes.json', 'w'), ensure_ascii=False, indent=1)
    if report and not report[-1]['problems']:
        sys.exit(0)
    print(f'no clean take in {len(report)} take(s)', file=sys.stderr)
    sys.exit(4)


if __name__ == '__main__':
    main()
