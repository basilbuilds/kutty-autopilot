#!/usr/bin/env python3
"""Finds every cue of a song in its sung words and writes the timeline the renderer draws from.

    python3 engines/song/cues.py <work-dir>        reads spec.json, song.stt.json, song.mp3; writes timeline.json

spec "cues" is a list of [name, phrase] in song order. A phrase is matched word by word against what speech-to-text
heard, one cue after another. Speech-to-text hears sung letters and sounds loosely ("C" as "see", "ch" as "chuh"),
so single letters match their names and the token <S> (or the sound itself) matches any way the sound is heard.
A phrase that is not found is placed between its neighbours and reported as a warning; the title, the first word
and the recap must be found or placed, or the script stops (exit 4).
"""
import array, json, math, os, re, subprocess, sys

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


def norm(tok):
    t = re.sub(r"[^a-z\-']", '', tok.lower())
    if '-' in t:
        t = t.split('-')[-1]
    return t.replace("'", '')


def is_sound(tok, spec):
    pat = spec.get('soundPattern') or SOUND.get(spec['sound']) or re.escape(spec['sound'])
    sung = spec.get('sing', spec['sound'])
    return bool(re.fullmatch(pat, tok)) or tok == norm(sung) or tok == spec['sound']


def tok_match(want, got, spec):
    if want == '<s>' or want == norm(spec.get('sing', spec['sound'])) or want == spec['sound']:
        return is_sound(got, spec)
    if len(want) == 1 and want in LETTER:
        return got in LETTER[want]
    return want == got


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


def build(work):
    spec = json.load(open(os.path.join(work, 'spec.json')))
    stt = json.load(open(os.path.join(work, 'song.stt.json')))
    words = [w for w in stt['words'] if w.get('type', 'word') == 'word']
    toks = [norm(w['text']) for w in words]
    plan = list(spec.get('cues') or [])
    names = {c[0] for c in plan}
    for w in spec['words']:   # word cues not listed go after the last listed one, in the spec's order
        if 'word:' + w['w'] not in names:
            plan.append(['word:' + w['w'], w['w']])
    over = spec.get('cueOverrides', {})
    cues, ends, warnings, idx = {}, {}, [], 0
    found = []
    for name, phrase in plan:
        if name in over:
            cues[name] = float(over[name]); found.append(name); continue
        want = [norm(x) if x != '<S>' else '<s>' for x in phrase.split()]
        hit = None
        for i in range(idx, len(toks) - len(want) + 1):
            if all(tok_match(want[j], toks[i + j], spec) for j in range(len(want))):
                hit = i
                break
        if hit is None:
            warnings.append(f'cue {name!r}: "{phrase}" not heard; placed between its neighbours')
            continue
        cues[name] = round(words[hit]['start'], 3)
        ends[name] = round(words[hit + len(want) - 1]['end'], 3)
        idx = hit + len(want)
        found.append(name)
    env, sound_end, length = song_env(os.path.join(work, 'song.mp3'))
    last_end = max((w['end'] for w in words), default=length)
    # place the missing cues evenly between the found ones around them (in plan order)
    order = [n for n, _ in plan]
    for i, n in enumerate(order):
        if n in cues:
            continue
        prev = next(((j, cues[order[j]]) for j in range(i - 1, -1, -1) if order[j] in cues), (-1, 0.2))
        nxt = next(((j, cues[order[j]]) for j in range(i + 1, len(order)) if order[j] in cues), (len(order), last_end))
        cues[n] = round(prev[1] + (nxt[1] - prev[1]) * (i - prev[0]) / (nxt[0] - prev[0]), 3)
    first_word = min(cues['word:' + w['w']] for w in spec['words'])
    merge_end = ends.get('mergeSound', ends.get('mergeSh', ends.get('merge', cues.get('mergeSound', cues.get('mergeSh', first_word - 3)) + 0.5)))
    cues.setdefault('walk', over.get('walk', round(min(merge_end + 0.35, first_word - 2.2), 3)))
    if 'recap' not in cues:
        raise SystemExit('no recap cue')
    if spec.get('returnToIntro', True):
        cues.setdefault('outroScene', over.get('outroScene', round(cues['recap'] + 1.15, 3)))
    cues.setdefault('logo', over.get('logo', round(max(cues.get('outro', last_end) + 0.7, last_end + 0.4), 3)))
    duration = round(min(length, max(sound_end + 0.3, cues['logo'] + 1.8)), 2)
    # every cue must be in order and inside the song
    seq = [cues[n] for n in order if n in cues]
    if any(b < a - 0.05 for a, b in zip(seq, seq[1:])):
        warnings.append('cues out of order: ' + ', '.join(f'{n}={cues[n]}' for n in order))
    out = {'cues': cues, 'words': [{'text': w['text'], 'start': round(w['start'], 3), 'end': round(w['end'], 3)} for w in words],
           'env': env, 'duration': duration, 'warnings': warnings, 'found': found}
    json.dump(out, open(os.path.join(work, 'timeline.json'), 'w'))
    return out


if __name__ == '__main__':
    tl = build(sys.argv[1])
    for k, v in sorted(tl['cues'].items(), key=lambda kv: kv[1]):
        print(f'{v:7.2f}  {k}')
    for w in tl['warnings']:
        print('warning:', w)
    print('duration', tl['duration'])
