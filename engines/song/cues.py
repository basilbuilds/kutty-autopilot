#!/usr/bin/env python3
"""Finds every cue of a song in its sung words and writes the timeline the renderer draws from.

    python3 engines/song/cues.py <work-dir>        reads spec.json, song.stt.json, song.mp3; writes timeline.json

spec "cues" is a list of [name, phrase] in song order, and every phrase is a run of words of the lyrics
(spec.song.chunks), found there one after another. The lyrics are lined up with what speech-to-text heard (a
word-by-word alignment that allows for words it missed or misheard), so every lyric word gets a time: the time it was
heard, or for a word that was not heard, a time from its heard neighbours in the same line (just after the word before
it or just before the word after it, at the song's own pace). A cue's time is the time of its first word; a cue whose
first word was not heard is listed in the warnings with where it was placed.

Speech-to-text hears sung letters and sounds loosely ("C" as "see", "ch" as "chuh"), so single letters match their
names and the sound (written <S> in a phrase, or spelled as the spec's "sing") matches any way the sound is heard.

The song starts just before its first sung word: the music an ElevenLabs take opens with is cut (trim_lead), so the
video's first second already has the singer. The timeline also sets what the song does not: the walk starts in the
middle of the music break between the sound said together and the first word, "echo" beats (a hop with the sound) fill any stretch of more than 2.4 s with nothing new,
and the video ends at most 2.6 s after the end card appears.
"""
import array, json, math, os, re, statistics, subprocess, sys

LETTER = {
    'a': {'a', 'eh', 'ay', 'hey', 'ah'}, 'b': {'b', 'be', 'bee'}, 'c': {'c', 'see', 'sea', 'si', 'cee'},
    'd': {'d', 'dee', 'the'}, 'e': {'e', 'ee', 'he', 'eee'}, 'g': {'g', 'gee', 'ji', 'jee'},
    'h': {'h', 'aitch', 'haitch', 'edge', 'age', 'each'}, 'i': {'i', 'eye', 'aye', 'hi'},
    'k': {'k', 'kay', 'okay', 'cay', 'que'}, 'n': {'n', 'en', 'and', 'in', 'an'}, 'o': {'o', 'oh', 'owe'},
    'q': {'q', 'cue', 'queue', 'kyu', 'que'}, 's': {'s', 'es', 'ess', 'yes'}, 't': {'t', 'tea', 'tee', 'ti'},
    'u': {'u', 'you', 'yu', 'ooh'}, 'w': {'w', 'double', 'doubleu', 'doubleyou'},
}
SOUND = {
    'sh': r's+h+|sh+|shush|shhh+', 'ch': r'c+h+|chuh|choo|chu|chi', 'th': r't+h+|thuh|the',
    'ng': r'n+g+|ing|ang|ung|nng+', 'qu': r'kw[a-z]*|qu[a-z]*|quack', 'ck': r'k+|ck|kuh|cuh|kk+',
    'ee': r'e+|ey|i+', 'oa': r'o+h*|oa+', 'ai': r'a+y+|ai+|eh|aye|a+', 'oo': r'o+h*|u+|ooh+', 'ow': r'o+w+|ouch|aow',
}
GAP_MAX = 2.4        # a stretch longer than this with nothing new gets an echo beat
END_HOLD = 2.6       # the end card stays at most this long


def norm(tok):
    return re.sub(r"[^a-z]", '', re.sub(r"['’]s\b", '', tok.lower()))


def is_sound(tok, spec):
    pat = spec.get('soundPattern') or SOUND.get(spec['sound']) or re.escape(spec['sound'])
    sung = norm(spec.get('sing', spec['sound']))
    return bool(tok) and (bool(re.fullmatch(pat, tok)) or tok == sung or tok == spec['sound'])


def tok_match(want, got, spec):
    """want: a cue or lyric word (normed, or '<s>' for the sound); got: a heard or lyric word (normed)"""
    if not got:
        return False
    # the sound: <S>, the spec's spelling, or a short spelling of it in an old phrase ("shh"), never a word ("queen")
    if want == '<s>' or want in (norm(spec.get('sing', spec['sound'])), spec['sound']) or (len(want) <= 4 and is_sound(want, spec)):
        if is_sound(got, spec):
            return True
        if want == '<s>':
            return False
    if want == got:
        return True
    if len(want) == 1 and want in LETTER:
        return got in LETTER[want]
    return False


def lyric_tokens(spec):
    """every sung word of the lyrics: {text, n (normed), chunk, line}"""
    out, line = [], 0
    for ci, ch in enumerate(spec['song']['chunks']):
        for ln in ch['text'].split('\n'):
            ln = re.sub(r'\[[^\]]*\]|\{[^}]*\}', ' ', ln).strip()
            if not ln:
                continue
            for w in ln.split():
                for part in [p for p in w.split('-') if norm(p)]:
                    out.append({'text': part, 'n': norm(part), 'chunk': ci, 'line': line})
            line += 1
    return out


def heard_tokens(stt):
    """what speech-to-text heard: words only (no "[buzzing]", "(cheerful music)" or other tags), hyphenated words
    ("Sh-sh-ship") split into their parts over the word's time"""
    out = []
    for w in stt['words']:
        if w.get('type', 'word') != 'word':
            continue
        text = re.sub(r'\[[^\]]*\]|\([^)]*\)', ' ', w['text'])
        if re.search(r'[\[\]()]', text):     # a piece of a tag split over two words ("[cheerful", "music]")
            continue
        parts = [p for p in re.split(r'[-\s]+', text) if norm(p)]
        if not parts:
            continue
        d = (w['end'] - w['start']) / len(parts)
        for k, p in enumerate(parts):
            out.append({'text': p, 'n': norm(p), 'start': w['start'] + k * d, 'end': w['start'] + (k + 1) * d})
    return out


def _same(a, b, spec):
    return tok_match(a, b, spec) or tok_match(b, a, spec)


def _near(a, b):
    """one letter added, dropped or changed in a word of 3 or more letters ("smiley" for "smile", "bzz" for "buzz")"""
    if min(len(a), len(b)) < 3 or abs(len(a) - len(b)) > 1 or a == b:
        return False
    if len(a) == len(b):
        return sum(x != y for x, y in zip(a, b)) == 1
    s, l = (a, b) if len(a) < len(b) else (b, a)
    return any(l[:k] + l[k + 1:] == s for k in range(len(l)))


def _onset_dropped(a, b, spec):
    """a sung word heard without its first consonants: "bee" heard as "E", "tree" as "ee" (the ee song of 2026-11-27
    heard "Ee, ee, bee!" as "E, E, E", so the bee card was timed by a guess); only when what is left is the sound"""
    rest = re.sub(r'^[^aeiou]+', '', a)
    return len(a) >= 3 and rest != a and bool(rest) and is_sound(b, spec) and (rest == b or is_sound(rest, spec))


def align(lyr, heard, spec):
    """the best word-by-word match of the lyrics to the heard words, in order. Returns {lyric index: (heard index,
    part, parts)}: a heard word can stand for two lyric words sung together ("smiley" for "smile, eee", "Eee" for
    "ee, ee"). Missed and extra words are allowed. The same word counts more than a loose match (a letter's name, the
    sound heard as "chuh", one letter off), so the sung "E" of "E and E together" is matched as itself and not as the
    "eee" before it; a word heard more than 2 s after the word before it in the same line is not taken as that word."""
    n, m = len(lyr), len(heard)
    def w(a, b):
        if a == b:
            return 3 if len(a) > 2 else 2
        if _same(a, b, spec) or _near(a, b):
            return 1.5
        return 1 if _onset_dropped(a, b, spec) else 0
    def merged(i, j):   # lyric i and i + 1 heard as the one word j
        if i + 1 >= n or lyr[i]['line'] != lyr[i + 1]['line']:
            return 0
        a, b, h = lyr[i]['n'], lyr[i + 1]['n'], heard[j]['n']
        if is_sound(a, spec) and is_sound(b, spec) and is_sound(h, spec):
            return 2.5
        if len(a) >= 3 and h.startswith(a) and len(h) > len(a) and (is_sound(b, spec) or b.startswith(h[len(a):])):
            return 2.5
        return 0
    base = [[w(lyr[i]['n'], heard[j]['n']) for j in range(m)] for i in range(n)]
    mrg = [[merged(i, j) for j in range(m)] for i in range(n)]
    score = [[0.0] * (m + 1) for _ in range(n + 2)]
    move = [[None] * (m + 1) for _ in range(n + 2)]
    for i in range(n - 1, -1, -1):
        for j in range(m - 1, -1, -1):
            # on a tie: a match first (the earliest sung word takes the heard word), then skipping a lyric word
            opts = [(score[i + 1][j + 1] + base[i][j], 'M') if base[i][j] else None,
                    (score[i + 2][j + 1] + mrg[i][j], '2') if mrg[i][j] else None,
                    (score[i + 1][j], 'L'), (score[i][j + 1], 'H')]
            best, mv = max((o for o in opts if o), key=lambda o: o[0])
            score[i][j], move[i][j] = best, mv
    pairs, i, j = {}, 0, 0
    while i < n and j < m:
        mv = move[i][j]
        if mv == 'M':
            pairs[i] = (j, 0, 1); i += 1; j += 1
        elif mv == '2':
            pairs[i] = (j, 0, 2); pairs[i + 1] = (j, 1, 2); i += 2; j += 1
        elif mv == 'H':
            j += 1
        else:
            i += 1
    for i in sorted(pairs):
        if i - 1 in pairs and lyr[i - 1]['line'] == lyr[i]['line'] and heard[pairs[i][0]]['start'] - heard[pairs[i - 1][0]]['end'] > 2.0:
            del pairs[i]
    return pairs


def time_lyrics(lyr, heard, pairs):
    """a start and end for every lyric word: heard, or worked out from its neighbours (see the module doc)"""
    starts = sorted({heard[j]['start'] for j, _, _ in pairs.values()})
    steps = [b - a for a, b in zip(starts, starts[1:]) if 0.05 < b - a < 1.0]
    pace = min(0.6, max(0.2, statistics.median(steps))) if steps else 0.35
    for i, tok in enumerate(lyr):
        if i in pairs:
            j, k, parts = pairs[i]
            h = heard[j]; d = (h['end'] - h['start']) / parts
            tok.update(start=h['start'] + k * d, end=h['start'] + (k + 1) * d, heard=True)
    for i, tok in enumerate(lyr):
        if tok.get('heard'):
            continue
        p = next((k for k in range(i - 1, -1, -1) if lyr[k].get('heard')), None)
        q = next((k for k in range(i + 1, len(lyr)) if lyr[k].get('heard')), None)
        lo = lyr[p]['end'] + 0.05 if p is not None else 0.1
        hi = lyr[q]['start'] - 0.05 if q is not None else None
        same_p = p is not None and lyr[p]['chunk'] == tok['chunk']
        same_q = q is not None and lyr[q]['chunk'] == tok['chunk']
        if p is not None and (lyr[p]['line'] == tok['line'] or (same_p and not (q is not None and lyr[q]['line'] == tok['line']))):
            # sung right after the word before it (a new line after a short breath)
            t = lo + (i - p - 1) * pace + (0 if lyr[p]['line'] == tok['line'] else 0.25)
        elif q is not None and (lyr[q]['line'] == tok['line'] or same_q):
            t = hi - (q - i) * pace + 0.05          # sung right before the word after it
        elif hi is not None:
            t = lo + (hi - lo) * (i - (p if p is not None else -1)) / (q - (p if p is not None else -1))
        else:
            t = lo + (i - p) * pace
        if hi is not None:
            t = min(t, hi - 0.05 * (q - i))
        t = max(t, lo if p is not None else 0.1)
        tok.update(start=round(t, 3), end=round(t + pace * 0.8, 3), heard=False, after=lyr[p]['text'] if p is not None else None)
    return pace


def find_phrase(lyr, phrase, start, spec):
    want = [norm(x) if x != '<S>' else '<s>' for x in phrase.split() if norm(x) or x == '<S>']
    if not want:
        return None
    for i in range(start, len(lyr) - len(want) + 1):
        if all(tok_match(want[k], lyr[i + k]['n'], spec) for k in range(len(want))):
            return i, i + len(want) - 1
    return None


def plan_of(spec):
    """the cue plan in song order; word cues the spec did not list go after the listed ones"""
    plan = [list(c) for c in (spec.get('cues') or [])]
    names = {c[0] for c in plan}
    for w in spec['words']:
        if 'word:' + w['w'] not in names:
            plan.append(['word:' + w['w'], w['w']])
    return plan


def locate(spec):
    """where every cue phrase is in the lyrics: {name: (first word, last word)}, and the names not found"""
    lyr, pos, at, missing = lyric_tokens(spec), 0, {}, []
    for name, phrase in plan_of(spec):
        hit = find_phrase(lyr, phrase, pos, spec)
        if hit is None:
            missing.append(name)
            continue
        at[name] = hit
        pos = hit[1] + 1
    return lyr, at, missing


def song_env(path, fps=30):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', '16000', '-f', 's16le', '-'],
                         capture_output=True, check=True).stdout
    a = array.array('h', raw)
    hop = 16000 // fps
    rms = []
    for i in range(0, len(a), hop):
        s = a[i:i + hop]
        rms.append(math.sqrt(sum(x * x for x in s) / max(1, len(s))) if len(s) else 0.0)
    srt = sorted(rms)
    ref = srt[int(len(srt) * 0.95)] if srt else 1.0
    ref = ref or 1.0
    env = [round(min(1.0, r / ref), 3) for r in rms]
    db = [20 * math.log10(r / 32768 + 1e-9) for r in rms]
    end = max((i for i, d in enumerate(db) if d > -45), default=len(db) - 1) / fps
    return env, end, len(a) / 16000


def song_beats(path):
    """the song's beat: a regular grid of times (s) at its tempo, lined up with its strongest onsets, for the styles
    that move on the beat (clap, bounce, row, sway). [] when the song has no clear beat (a test hum); main.js then
    uses a grid at the tempo the style asked for."""
    try:
        import numpy as np
    except ImportError:
        return []
    sr, hop, n = 22050, 256, 1024
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(sr), '-f', 's16le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    if len(x) < sr * 4:
        return []
    frames = np.lib.stride_tricks.sliding_window_view(x, n)[::hop] * np.hanning(n)
    mag = np.log1p(20 * np.abs(np.fft.rfft(frames, axis=1)))
    flux = np.maximum(0, np.diff(mag, axis=0)).sum(axis=1)
    flux = flux - np.convolve(flux, np.ones(16) / 16, mode='same')      # onsets above the local level
    flux = np.maximum(flux, 0)
    if flux.std() < 1e-6:
        return []
    fps = sr / hop
    ac = np.correlate(flux, flux, mode='full')[len(flux) - 1:]
    lo, hi = int(fps * 60 / 160), int(fps * 60 / 66)
    lag = lo + int(np.argmax(ac[lo:hi]))
    if ac[lag] < 0.12 * ac[0]:
        return []
    # prefer the beat in 80 to 150 bpm (a half or double lag that is nearly as strong)
    for cand in (lag // 2, lag * 2):
        if lo <= cand < hi and ac[cand] > 0.8 * ac[lag] and 80 <= 60 * fps / cand <= 150 and not 80 <= 60 * fps / lag <= 150:
            lag = cand
    period = lag / fps
    phases = np.arange(lag)
    score = [flux[p::lag].sum() for p in phases]
    p0 = int(phases[int(np.argmax(score))]) / fps
    dur = len(x) / sr
    return [round(p0 + k * period, 3) for k in range(int((dur - p0) / period) + 1)]


LEAD_KEEP = 0.35     # music kept before the first sung word
LEAD_FADE = 0.15     # and faded in


def trim_lead(work, spec):
    """ElevenLabs takes start with music before the first sung word (0.6 to 3 s on 2026-11-27), which leaves the
    video's first seconds silent. Start the song LEAD_KEEP s before the first sung word (faded in) and move every heard
    word to match. Never cuts a heard word. The untouched take is kept as song.untrimmed.mp3 and
    song.stt.untrimmed.json, so building again starts from it. Returns the seconds cut."""
    mp3, sttp = os.path.join(work, 'song.mp3'), os.path.join(work, 'song.stt.json')
    raw_mp3, raw_stt = os.path.join(work, 'song.untrimmed.mp3'), os.path.join(work, 'song.stt.untrimmed.json')
    if not os.path.exists(raw_mp3):
        os.replace(mp3, raw_mp3); os.replace(sttp, raw_stt)
    stt = json.load(open(raw_stt))
    heard, lyr = heard_tokens(stt), lyric_tokens(spec)
    first = None
    if lyr and heard:
        time_lyrics(lyr, heard, align(lyr, heard, spec))
        first = min(lyr[0]['start'], heard[0]['start'])
    elif heard:
        first = heard[0]['start']
    cut = max(0.0, (first or 0) - LEAD_KEEP)
    # and any silence the take opens with (the music itself starts late), never past the first word
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-t', '4', '-i', raw_mp3, '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], capture_output=True).stdout
    a = array.array('h', raw)
    loud = next((i / 8000 for i in range(0, len(a), 80) if max(abs(x) for x in a[i:i + 80]) > 330), 0.0)   # about -40 dB
    if first is not None:
        cut = max(cut, min(loud - 0.02, first - 0.1))
    cut = round(max(0.0, cut), 2)
    if cut < 0.2:
        cut = 0.0
        subprocess.run(['cp', raw_mp3, mp3], check=True)
        json.dump(stt, open(sttp, 'w'))
        return cut
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{cut:.3f}', '-i', raw_mp3, '-af', f'afade=t=in:st=0:d={LEAD_FADE}',
                    '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '48000', mp3], check=True)
    words = []
    for w in stt.get('words', []):
        if w.get('end', 0) - cut <= 0:
            continue
        w = dict(w); w['start'] = round(max(0.0, w['start'] - cut), 3); w['end'] = round(w['end'] - cut, 3)
        words.append(w)
    json.dump(dict(stt, words=words, lead_cut=cut), open(sttp, 'w'))
    return cut


def build(work):
    spec = json.load(open(os.path.join(work, 'spec.json')))
    cut = trim_lead(work, spec)
    stt = json.load(open(os.path.join(work, 'song.stt.json')))
    heard = heard_tokens(stt)
    lyr, at, missing = locate(spec)
    time_lyrics(lyr, heard, align(lyr, heard, spec))
    plan = plan_of(spec)
    over = spec.get('cueOverrides', {})
    cues, ends, warnings, found = {}, {}, [], []
    for name, phrase in plan:
        if name not in at:
            warnings.append(f'cue {name!r}: "{phrase}" is not in the lyrics; placed between its neighbours')
            continue
        a, b = at[name]
        cues[name], ends[name] = round(lyr[a]['start'], 3), round(lyr[b]['end'], 3)
        if lyr[a].get('heard'):
            found.append(name)
        else:
            after = f' after "{lyr[a]["after"]}"' if lyr[a].get('after') else ''
            warnings.append(f'cue {name!r}: "{phrase}" not heard; placed at {cues[name]:.2f} s{after} (from the words around it)')
    # a word the singer sang twice (a take that repeats a line): its card comes the first time it is heard, not the
    # second (2026-11-30: "road" sung at 14.2 s and again at 16.4 s; the goat card stayed up through the first one)
    order0 = [n for n, _ in plan]
    for k, name in enumerate(order0):
        if not name.startswith('word:') or name not in cues:
            continue
        prev = max([cues[n] for n in order0[:k] if n in cues] or [0.0])
        w = norm(name[5:])
        early = [h['start'] for h in heard if h['n'] == w and prev + 0.05 < h['start'] < cues[name] - 0.3]
        if early:
            cues[name] = round(min(early), 3)
    for name, v in over.items():
        cues[name] = float(v)
        if name not in found:
            found.append(name)
    env, sound_end, length = song_env(os.path.join(work, 'song.mp3'))
    words = [{'text': h['text'], 'start': round(h['start'], 3), 'end': round(h['end'], 3)} for h in heard]
    last_end = max((w['end'] for w in words), default=length)
    # a phrase missing from the lyrics (an old or broken spec): evenly between its neighbours, in plan order
    order = [n for n, _ in plan]
    for i, n in enumerate(order):
        if n in cues:
            continue
        prev = next(((j, cues[order[j]]) for j in range(i - 1, -1, -1) if order[j] in cues), (-1, 0.2))
        nxt = next(((j, cues[order[j]]) for j in range(i + 1, len(order)) if order[j] in cues), (len(order), last_end))
        cues[n] = round(prev[1] + (nxt[1] - prev[1]) * (i - prev[0]) / (nxt[0] - prev[0]), 3)
    if 'recap' not in cues:
        raise SystemExit('no recap cue')
    first_word = min(cues['word:' + w['w']] for w in spec['words'])
    msound = cues.get('mergeSound', cues.get('mergeSh'))
    merge_end = ends.get('mergeSound', ends.get('mergeSh', (msound if msound is not None else first_word - 3) + 0.5))
    # the walk: in the middle of the music break, so the burst, the new world and the sound card share it
    if 'walk' in over:
        cues['walk'] = float(over['walk'])
    else:
        mid = (merge_end + first_word - 1.0) / 2
        walk = max(merge_end + 0.4, min(mid, first_word - 1.5))
        if walk > first_word - 0.8:
            walk = max(merge_end + 0.2, first_word - 0.8)
        cues['walk'] = round(walk, 3)
    cues.setdefault('logo', over.get('logo', round(max(cues.get('outro', last_end) + 0.7, last_end + 0.4), 3)))
    if spec.get('returnToIntro', True):
        # back to the gag's world as the recap ends, so the recap cards never sit over the gag's things
        cues.setdefault('outroScene', over.get('outroScene', round(max(cues['recap'] + 1.15, cues['logo'] - 0.6), 3)))
    # the end card stays at least 1.8 s even when the take ends sooner: the video runs on past the music (make.py mix pads
    # the sound with quiet). The test song of 2026-12-11 ended 0.33 s after the end card came in, capped by the take's
    # length, so the app and the store badges were barely on screen and the end still caught the card fading in
    duration = round(max(cues['logo'] + 1.8, min(sound_end + 0.3, length, cues['logo'] + END_HOLD)), 2)
    # echo beats: something new at least every GAP_MAX seconds from the answer to the end card
    # (the outro line shows nothing new while the walk's world is still up: the gag's pose comes back with its world)
    # ("merge", the sung "say" before the sound, shows nothing either: the card pulses on the sound itself)
    quiet = {'merge'} | ({'outro'} if 'outroScene' in cues and cues.get('outro', 0) < cues['outroScene'] + 0.25 else set())
    beats = {0.0, cues['logo']} | {v for k, v in cues.items() if v <= cues['logo'] and k not in quiet}
    if cues['walk'] + 1.0 < first_word - 0.3:
        beats.add(cues['walk'] + 1.0)        # the sound card
    # the recap cards pop one after another across the time until the gag's world comes back (main.js)
    n = len(spec['words'])
    recap_step = 0.08      # main.js: the recap cards come in one after another, 0.08 s apart, and stay together
    beats |= {round(cues['recap'] + k * recap_step, 3) for k in range(n)}
    beats = sorted(beats)
    start = min(cues.get('answer', 3.0), 3.0)
    echoes = []
    for a, b in zip(beats, beats[1:]):
        if b - a > GAP_MAX and b > start:
            a = max(a, start)
            k = math.ceil((b - a) / (GAP_MAX - 0.2)) - 1
            echoes += [round(a + (b - a) * j / (k + 1), 3) for j in range(1, k + 1)]
    # every cue must be in order and inside the song
    seq = [cues[n] for n in order if n in cues]
    if any(b < a - 0.05 for a, b in zip(seq, seq[1:])):
        warnings.append('cues out of order: ' + ', '.join(f'{n}={cues[n]}' for n in order))
    beats = [] if spec.get('fake_song') else song_beats(os.path.join(work, 'song.mp3'))
    out = {'cues': cues, 'words': words, 'env': env, 'duration': duration, 'warnings': warnings, 'found': found, 'lead_cut': cut, 'beats': beats,
           'echoes': echoes, 'recapStep': recap_step, 'lyrics': [{k: t.get(k) for k in ('text', 'start', 'end', 'heard')} for t in lyr]}
    json.dump(out, open(os.path.join(work, 'timeline.json'), 'w'))
    return out


if __name__ == '__main__':
    tl = build(sys.argv[1])
    for k, v in sorted(tl['cues'].items(), key=lambda kv: kv[1]):
        print(f'{v:7.2f}  {k}')
    for w in tl['warnings']:
        print('warning:', w)
    print('echoes', tl['echoes'], 'lead cut', tl['lead_cut'])
    print('duration', tl['duration'])
