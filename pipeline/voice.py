#!/usr/bin/env python3
"""One line of speech for a Kutty Phonics video: ElevenLabs first, Google Gemini TTS when ElevenLabs is out of
credits or down. Keys come from the environment (GitHub Secrets): ELEVENLABS_API_KEY, GEMINI_API_KEY. Never printed.

    python3 pipeline/voice.py --role narr_ml --text "..." --out line.mp3 [--align line.words.json] [--tag curious]

Roles (who speaks):
    narr_ml     story narrator, Malayalam        ElevenLabs "Aadhira"           Gemini "Kore"
    ammu        Ammu, the child, Malayalam       ElevenLabs "Gudiya"            Gemini "Leda"
    narr_en     story narrator, English          the same voice as narr_ml, speaking English (the English story days)
    ammu_en     Ammu, the child, English         the same voice as ammu, speaking English
    teacher_ml  Naina Teacher, Malayalam         ElevenLabs "Samitha"           Gemini "Aoede" (not her voice)
    teacher_en  Arun Sir, English                ElevenLabs "Sid"               Gemini "Charon" (not his voice)
Writes the audio and, with --align, the words with their start and end in seconds:
    {"engine": "elevenlabs" | "gemini", "words": [{"w": "...", "s": 0.12, "e": 0.48}, ...], "duration": 1.9}
ElevenLabs gives real word times; Gemini gives none, so they are spread over the line by word length.
Exit code 0 ok, 2 bad input, 4 both engines failed.
"""
import argparse, base64, json, os, struct, subprocess, sys, tempfile, time, urllib.error, urllib.request

ROLES = {
    'narr_ml': {'el': 'QddF6FE7j4ZjMcrHQ2BK', 'lang': 'ml', 'stab': 0.45, 'g': 'Kore'},
    'ammu': {'el': 'e3FEEanj39p8QCSMe8iV', 'lang': 'ml', 'stab': 0.4, 'g': 'Leda'},
    'narr_en': {'el': 'QddF6FE7j4ZjMcrHQ2BK', 'lang': 'en', 'stab': 0.45, 'g': 'Kore'},
    'ammu_en': {'el': 'e3FEEanj39p8QCSMe8iV', 'lang': 'en', 'stab': 0.4, 'g': 'Leda'},
    'teacher_ml': {'el': 'OPggdAvz9vtogYnK5Ge4', 'lang': 'ml', 'stab': 0.5, 'g': 'Aoede'},
    'teacher_en': {'el': '0muxiGNHAVvmM1qWRtyV', 'lang': 'en', 'stab': 0.5, 'g': 'Charon'},
}
EL = 'https://api.elevenlabs.io'
GM = 'https://generativelanguage.googleapis.com/v1beta/interactions'
# Google's free tier counts requests per day PER MODEL (10 for gemini-3.8-flash-tts), every line of a video is one request,
# and Pizazoo's own reels share this key: on 2026-12-22 the first model was used up and a game was held. So when a model's
# day is over the next one speaks, with the same voice name. All four read Malayalam and English lines correctly
# (transcribed 2026-12-22). Only the 3.8 models take a speaking style.
GM_MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts']
GM_SPENT = os.path.join(tempfile.gettempdir(), 'kutty-gemini-spent.json')   # models found used up in this run


class Fail(Exception):
    pass


def _http(url, body, headers, timeout=240):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', **headers})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        raise Fail(f'HTTP {e.code} {e.read()[:300]!r}') from None
    except urllib.error.URLError as e:
        raise Fail(f'network {e}') from None


def el_credits_left():
    """credits left on the ElevenLabs plan, or None when the balance cannot be read. A network hiccup used to return 0,
    which looked like "credits low" and held a slot with exit 3 (2026-11-30, twice in one evening): it now retries, and
    an unknown balance lets the line be tried (a real out-of-credits answer from the speech call still falls back)."""
    key = os.environ.get('ELEVENLABS_API_KEY')
    if not key:
        return 0
    req = urllib.request.Request(EL + '/v1/user/subscription', headers={'xi-api-key': key})
    for wait in (0, 3, 10):
        time.sleep(wait)
        try:
            d = json.loads(urllib.request.urlopen(req, timeout=30).read())
            return d['character_limit'] - d['character_count']
        except Exception:
            continue
    return None


def words_from_alignment(al):
    out, cur, s, e, tag = [], '', None, None, False
    for ch, a, b in zip(al['characters'], al['character_start_times_seconds'], al['character_end_times_seconds']):
        if ch == '[':
            tag = True
        if tag:
            if ch == ']':
                tag = False
            continue
        if ch.isspace():
            if cur.strip():
                out.append({'w': cur, 's': round(s, 3), 'e': round(e, 3)})
            cur, s = '', None
            continue
        if s is None:
            s = a
        cur += ch
        e = b
    if cur.strip():
        out.append({'w': cur, 's': round(s, 3), 'e': round(e, 3)})
    return out


def elevenlabs(role, text, out, tag):
    key = os.environ.get('ELEVENLABS_API_KEY')
    if not key:
        raise Fail('no ELEVENLABS_API_KEY')
    r = ROLES[role]
    need = int(len(text) * 1.2) + 50
    left = el_credits_left()
    if left is not None and left < need:
        raise Fail(f'ElevenLabs credits low ({left} left, about {need} needed)')
    say = f'[{tag}] {text}' if tag else text
    d = _http(f'{EL}/v1/text-to-speech/{r["el"]}/with-timestamps?output_format=mp3_44100_128',
              {'text': say, 'model_id': 'eleven_v4', 'language_code': r['lang'],
               'voice_settings': {'stability': r['stab'], 'similarity_boost': 0.8}}, {'xi-api-key': key})
    open(out, 'wb').write(base64.b64decode(d['audio_base64']))
    al = d.get('alignment') or d.get('normalized_alignment')
    return {'engine': 'elevenlabs', 'words': words_from_alignment(al) if al else []}


def _gemini_request(text, style, voice, key):
    """The line from the first Gemini voice model that still has requests left today."""
    try:
        spent = set(json.load(open(GM_SPENT)))
    except (OSError, ValueError):
        spent = set()
    last = None
    for model in [m for m in GM_MODELS if m not in spent] or GM_MODELS[-1:]:
        content = {'type': 'text', 'text': text}
        if model.startswith('gemini-3.8'):
            content['annotations'] = [{'type': 'speech_metadata', 'style': style}]
        body = {'model': model, 'input': [{'type': 'user_input', 'content': [content]}], 'response_format': {'type': 'audio'},
                'generation_config': {'speech_config': [{'voice': voice}]}}
        for wait in (0, 25):   # a per-minute limit passes by itself; a per-day one does not
            time.sleep(wait)
            try:
                return _http(GM, body, {'x-goog-api-key': key})
            except Fail as e:
                last = e
                if 'HTTP 429' not in str(e):
                    raise
                if 'per day' in str(e):
                    break
        spent.add(model)
        with open(GM_SPENT, 'w') as f:
            json.dump(sorted(spent), f)
        print(f'gemini: {model} is used up for today, trying the next voice model', file=sys.stderr)
    raise last


def gemini(role, text, out, tag):
    key = os.environ.get('GEMINI_API_KEY')
    if not key:
        raise Fail('no GEMINI_API_KEY')
    r = ROLES[role]
    style = {'ml': 'warm, clear Malayalam (Kerala accent)', 'en': 'clear Indian English, a friendly teacher'}[r['lang']]
    if role == 'ammu':
        style = 'a cheerful little girl from Kerala, speaking Malayalam'
    if tag:
        style += f', {tag}'
    d = _gemini_request(text, style, r['g'], key)
    data = None
    for st in d.get('steps', []):
        if st.get('type') == 'model_output':
            for c in st.get('content', []):
                if c.get('type') == 'audio':
                    data = c.get('data')
    if not data:
        raise Fail('Gemini returned no audio')
    raw = base64.b64decode(data)
    wav = out.rsplit('.', 1)[0] + '.gemini.wav'
    if raw[:4] != b'RIFF':   # bare 24 kHz mono 16-bit PCM: give it a WAV header
        raw = b'RIFF' + struct.pack('<I', 36 + len(raw)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 1, 24000, 48000, 2, 16) + b'data' + struct.pack('<I', len(raw)) + raw
    open(wav, 'wb').write(raw)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-ar', '44100', '-b:a', '128k', out], check=True)
    os.remove(wav)
    return {'engine': 'gemini', 'words': []}


def duration(path):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], capture_output=True, text=True)
    return float(r.stdout.strip() or 0)


def spread(text, dur):
    """Word times for an engine that gives none: the line's words over its length, by letters."""
    ws = [w for w in text.split() if not (w.startswith('[') and w.endswith(']'))]
    total = sum(len(w) + 1 for w in ws) or 1
    t, out = 0.08, []
    span = max(0.3, dur - 0.16)
    for w in ws:
        d = span * (len(w) + 1) / total
        out.append({'w': w, 's': round(t, 3), 'e': round(t + d * 0.9, 3)})
        t += d
    return out


def speak(role, text, out, align=None, tag=None, prefer=None):
    errors = []
    order = ['gemini', 'elevenlabs'] if prefer == 'gemini' else ['elevenlabs', 'gemini']
    for engine in order:
        try:
            res = (elevenlabs if engine == 'elevenlabs' else gemini)(role, text, out, tag)
            res['duration'] = round(duration(out), 3)
            if not res['words']:
                res['words'] = spread(text, res['duration'])
            if align:
                json.dump(res, open(align, 'w'), ensure_ascii=False)
            return res
        except Fail as e:
            errors.append(f'{engine}: {e}')
    raise Fail('; '.join(errors))


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--role', required=True, choices=sorted(ROLES))
    a.add_argument('--text', required=True)
    a.add_argument('--out', required=True)
    a.add_argument('--align')
    a.add_argument('--tag')
    a.add_argument('--prefer', choices=['elevenlabs', 'gemini'])
    o = a.parse_args()
    try:
        res = speak(o.role, o.text, o.out, o.align, o.tag, o.prefer)
        print(f"{res['engine']} {res['duration']}s {o.out}")
    except Fail as e:
        print('voice failed:', e, file=sys.stderr)
        sys.exit(4)


if __name__ == '__main__':
    main()
