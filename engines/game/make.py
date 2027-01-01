#!/usr/bin/env python3
"""The sound game: a Kutty Phonics phonics quiz in five formats, about 25 to 30 s with two rounds.

    python3 engines/game/make.py --spec spec.json --out <dir> [--fps 30] [--draft]
    python3 engines/game/make.py --spec spec.json --out <dir> --check-only                  (layout check, no video)
    python3 engines/game/make.py --spec spec.json --out <dir> --from 0 --to 8 --part 1     (one part, no sound)
    python3 engines/game/make.py --join <dir>                                               (parts + sound -> video.mp4)

Formats (spec "format", README.md shows each one):
    first_sound    which picture starts with the sound? three cards in a pyramid
    odd_one_out    three pictures start with the sound, one does not: which one? four pastel cards in a square
    blend          the teacher says a word sound by sound, beads light up; the child says the word; the beads join
                   and the mystery card turns over
    which_letter   one big picture, three letter tiles: which letter does it start with?
    end_sound      which picture ends with the sound? three rows, each word's sounds as dots, the last one ringed
Every round: the question on top, the teacher, a 3-2-1 countdown (parents can pause), the answer lit green with a burst
of confetti and light from BEHIND its card, the word, its Malayalam meaning, the sound, a word of praise. Then the end
card: icon, name, Free to download, both store badges, the APP ask, trademark lines.

One layout for every format (README.md "Layout"): the top zone holds the question, the centre zone the cards, and the
voice band at a fixed place holds one thing at a time (the caption, the sound chip or the countdown). render.mjs checks
it in the page at many moments while it draws (page.js layoutIssues): overlaps, covered or half-visible elements,
anything cut by the frame or outside the safe area. A failed check holds the video (exit 4).

Speech: pipeline/voice.py (teacher_en = Arun Sir for lang en, teacher_ml = Naina Teacher for lang ml). The sound itself
is spoken from the app's own spelling of it (lib/sounds_say.json, from the app's content source), which both voices read
as the pure sound. Every line is cached in <out>/cache by role and text, so a re-render costs no credits.
Music and effects: lib/synth.py (sine-wave kalimba loop in each format's key and tempo, tick, pop, chime, sparkle).
Exit codes: engines/README.md. Ported from Kutty Phonics' own reel engine (eng_fon marketing/tools: "02 guess the sound").
"""
import argparse, hashlib, json, os, shutil, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE / 'lib'))
import synth  # noqa: E402

W, H = 1080, 1920
BRAND = json.loads((ROOT / 'brand' / 'brand.json').read_text())
SAFE = BRAND['safe_area']
WORDS = {w['w']: w for w in json.loads((ROOT / 'data' / 'words.json').read_text())['words']}
SOUNDS = {s['id']: s for s in json.loads((ROOT / 'data' / 'sounds.json').read_text())['sounds']}
SAY = json.loads((HERE / 'lib' / 'sounds_say.json').read_text())
SAY_WORD = json.loads((HERE / 'lib' / 'say_word.json').read_text())

FORMATS = ('first_sound', 'odd_one_out', 'blend', 'which_letter', 'end_sound')
# each format's own look and sound, so the feed does not look or sound the same two days running: the world when the
# spec names none, the music's tempo (bpm) and key (semitones above C major)
LOOKS = {'first_sound': {'world': 'backwaters', 'bpm': 112, 'key': 0},
         'odd_one_out': {'world': 'kovalam', 'bpm': 120, 'key': 2},
         'blend': {'world': 'munnar', 'bpm': 100, 'key': 5},
         'which_letter': {'world': 'onam', 'bpm': 116, 'key': -3},
         'end_sound': {'world': 'kathakali', 'bpm': 96, 'key': 7}}
# how each sound is written on screen: held sounds stretched, as the app's own reels do ("sss")
DISPLAY = {'s': 'sss', 'm': 'mmm', 'n': 'nnn', 'f': 'fff', 'l': 'lll', 'v': 'vvv', 'z': 'zzz', 'sh': 'shhh', 'h': 'hhh',
           'r': 'rrr', 'th': 'th', 'thv': 'th', 'oo2': 'oo', 'ng': 'ng'}
# sounds the app teaches with different ids but which start a word the same way
SAME = [{'c', 'k', 'ck'}]
# how long a sound may last after its start (the app cuts plosives out of a longer take the same way)
MAX_SND = {'burst': 0.34, 'short': 0.45, 'tail': 0.7, 'trim_r': 0.8, 'recorded': 1.1}
WORLD_THEME = {'backwaters': 'sky', 'spice': 'sky', 'vallamkali': 'sky', 'munnar': 'hills', 'kovalam': 'sunset',
               'pooram': 'sunset', 'onam': 'pookalam', 'kathakali': 'night'}
TXT = {
    'en': {'praise': ['Well done!', 'Great listening!'], 'mean': None, 'free': 'Free to download',
           'dare': '3-second challenge!', 'say_it': 'Say your answer!', 'say_word': 'Say the word!',
           'all_free': 'Everything free, no ads',
           'first_sound': {'head': 'Which one starts<br>with {d}?', 'ask': ['Which picture starts with this sound?']},
           'odd_one_out': {'head': 'Which one does not<br>start with {d}?',
                           'ask': ['Three of them start with this sound.', 'One is different. Which one?']},
           'blend': {'head': 'Blend the<br>sounds!', 'ask': ['Put these sounds together. What word is it?'], 'fast': 'Now faster!'},
           'which_letter': {'head': 'What is the<br>first letter?', 'ask': ['Which letter does it start with?']},
           'end_sound': {'head': 'Which one ends<br>with {d}?', 'ask': ['Which picture ends with this sound?']}},
    'ml': {'praise': ['വളരെ നന്നായി!', 'സൂപ്പർ! ശരിയാണ്.'], 'mean': 'എന്നാൽ {ml}.', 'free': 'സൗജന്യമായി ഡൗൺലോഡ് ചെയ്യാം',
           'dare': '3 സെക്കൻഡ് ചലഞ്ച്!', 'say_it': 'ഉത്തരം പറയൂ!', 'say_word': 'വാക്ക് പറയൂ!',
           'all_free': 'എല്ലാം സൗജന്യം, പരസ്യങ്ങളില്ല',
           'first_sound': {'head': 'ഏതാണ് {d}-ൽ<br>തുടങ്ങുന്നത്?', 'ask': ['ഈ ശബ്ദത്തിൽ തുടങ്ങുന്ന ചിത്രം ഏതാണ്?']},
           'odd_one_out': {'head': 'ഏതാണ് {d}-ൽ<br>തുടങ്ങാത്തത്?',
                           'ask': ['മൂന്നെണ്ണം ഈ ശബ്ദത്തിൽ തുടങ്ങുന്നു.', 'ഒരെണ്ണം മാത്രം വേറെയാണ്. ഏതാണത്?']},
           'blend': {'head': 'ശബ്ദങ്ങൾ<br>ചേർത്തു പറയൂ!', 'ask': ['ഈ ശബ്ദങ്ങൾ ചേർത്തു പറഞ്ഞാൽ ഏത് വാക്കാണ്?'], 'fast': 'ഇനി വേഗത്തിൽ!'},
           'which_letter': {'head': 'ആദ്യത്തെ അക്ഷരം<br>ഏതാണ്?', 'ask': ['ഇത് ഏത് അക്ഷരത്തിലാണ് തുടങ്ങുന്നത്?']},
           'end_sound': {'head': 'ഏതാണ് {d}-ൽ<br>അവസാനിക്കുന്നത്?', 'ask': ['ഈ ശബ്ദത്തിൽ അവസാനിക്കുന്ന ചിത്രം ഏതാണ്?']}},
}
LEGAL = ('Apple and the Apple logo are trademarks of Apple Inc., registered in the U.S. and other countries. '
         'Google Play and the Google Play logo are trademarks of Google LLC.')


class SpecError(Exception):
    pass


class Credits(Exception):
    pass


class CheckFailed(Exception):
    pass


def esc(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def uri(p):
    return Path(p).resolve().as_uri()


def pic(slug):
    return uri(ROOT / 'assets' / 'emoji' / f'{slug}.webp')


def dur(p):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(p)],
                       capture_output=True, text=True)
    return float(r.stdout.strip() or 0)


# ---------------------------------------------------------------- the app's words, by its own sound breakdown

def parts(w):
    """[(sound, spelling)] from the word's breakdown in data/words.json ("m oo2=oo n" -> m/m, oo2/oo, n/n); [] if none"""
    out = []
    for p in (WORDS[w].get('parts') or '').split():
        s, _, g = p.partition('=')
        out.append((s, g or SOUNDS.get(s, {}).get('g', s)))
    return out


def first_sound(w):
    """The sound a word starts with: from its sound breakdown, else the sound it is the keyword for."""
    w = WORDS[w] if isinstance(w, str) else w
    if w.get('parts'):
        return w['parts'].split()[0].split('=')[0]
    if w.get('sound'):
        return w['sound']
    return None


def last_sound(w):
    ps = parts(w)
    return ps[-1][0] if ps else None


def spelled(w):
    """does the word split into its sounds' spellings, in order (sun = s+u+n; not snake, whose a_e is split)?"""
    ps = parts(w)
    return bool(ps) and ''.join(g for _, g in ps) == w and not any('_' in g for _, g in ps)


def same(a, b):
    return a == b or any(a in g and b in g for g in SAME)


def letter_sound(letters):
    """the sound id a letter tile stands for (s, sh, c...), or None"""
    return next((i for i, s in SOUNDS.items() if s['g'] == letters and '_' not in i and i not in ('oo2', 'thv')), None)


def has_pic(w):
    return w in WORDS and WORDS[w].get('emoji')


# ---------------------------------------------------------------- the spec

def _sound_ok(k, s):
    if s not in SOUNDS:
        raise SpecError(f'round {k + 1}: unknown sound {s!r}')
    if '_' in s:
        raise SpecError(f'round {k + 1}: magic-e sounds ({s}) do not start or end words on their own; pick another sound')
    if s not in SAY:
        raise SpecError(f'round {k + 1}: no recorded spelling for the sound {s} (lib/sounds_say.json)')


def _choices(k, r, n):
    ch = r.get('choices') or []
    if len(ch) != n or len(set(ch)) != n:
        raise SpecError(f'round {k + 1}: {n} different words')
    for w in ch:
        if w not in WORDS:
            raise SpecError(f"round {k + 1}: {w!r} is not one of the app's words (data/words.json)")
        if not WORDS[w].get('emoji'):
            raise SpecError(f'round {k + 1}: {w!r} has no picture')
    if r.get('answer') not in range(n):
        raise SpecError(f'round {k + 1}: answer is 0 to {n - 1}')
    return ch, r['answer']


def _starts(k, w, s, warn):
    fs = first_sound(w)
    if fs is None:
        warn.append(f'round {k + 1}: {w} has no sound breakdown; judged by its spelling')
        return w.startswith(SOUNDS[s]['g']), None
    return same(fs, s), fs


def check_first_sound(k, r, warn):
    s = r.get('sound')
    _sound_ok(k, s)
    ch, a = _choices(k, r, 3)
    for i, w in enumerate(ch):
        starts, fs = _starts(k, w, s, warn)
        if i == a and not starts:
            raise SpecError(f'round {k + 1}: the right answer {w!r} does not start with the sound {s} (it starts with {fs})')
        if i != a and starts:
            raise SpecError(f'round {k + 1}: {w!r} also starts with the sound {s}; pick another picture')


def check_odd_one_out(k, r, warn):
    s = r.get('sound')
    _sound_ok(k, s)
    ch, a = _choices(k, r, 4)
    for i, w in enumerate(ch):
        if not parts(w):
            raise SpecError(f'round {k + 1}: {w!r} has no sound breakdown (the reveal shows each first sound)')
        starts = same(first_sound(w), s)
        if i == a and starts:
            raise SpecError(f'round {k + 1}: the odd one {w!r} starts with the sound {s} too; pick a word that does not')
        if i != a and not starts:
            raise SpecError(f'round {k + 1}: {w!r} does not start with the sound {s} (it starts with {first_sound(w)}); three words must')
    firsts = {parts(w)[0][1] for i, w in enumerate(ch) if i != a}
    if len(firsts) != 1:
        raise SpecError(f'round {k + 1}: the three words that start with {s} must start with the same letters (they show '
                        f'{", ".join(sorted(firsts))} at the reveal)')


def check_blend(k, r, warn):
    w = r.get('word')
    if not has_pic(w):
        raise SpecError(f"round {k + 1}: {w!r} is not one of the app's words with a picture")
    ps = parts(w)
    if not 2 <= len(ps) <= 4:
        raise SpecError(f'round {k + 1}: blend a word of 2 to 4 sounds ({w} has {len(ps) or "no"} sounds in its breakdown)')
    if not spelled(w):
        raise SpecError(f'round {k + 1}: {w} does not split into its sounds in order (a split vowel such as a_e cannot be a bead)')
    for s, _ in ps:
        if s not in SAY or '_' in s:
            raise SpecError(f'round {k + 1}: the sound {s} in {w} has no recorded spelling to say on its own')


def check_which_letter(k, r, warn):
    w = r.get('word')
    if not has_pic(w):
        raise SpecError(f"round {k + 1}: {w!r} is not one of the app's words with a picture")
    ps = parts(w)
    if not ps or not w.startswith(ps[0][1]) or '_' in ps[0][0]:
        raise SpecError(f'round {k + 1}: {w} must start with the spelling of its first sound (the app\'s breakdown)')
    s, g = ps[0]
    lt = r.get('letters') or []
    if len(lt) != 3 or len(set(lt)) != 3:
        raise SpecError(f'round {k + 1}: three different letter tiles')
    a = r.get('answer')
    if a not in (0, 1, 2):
        raise SpecError(f'round {k + 1}: answer is 0, 1 or 2')
    if lt[a] != g:
        raise SpecError(f'round {k + 1}: the right tile must be {g!r} ({w} starts with {g})')
    if letter_sound(g) is None or not same(letter_sound(g), s):
        raise SpecError(f'round {k + 1}: {w} starts with the sound {s}, which no letter tile spells on its own')
    for i, x in enumerate(lt):
        ls = letter_sound(x)
        if ls is None:
            raise SpecError(f'round {k + 1}: {x!r} is not a letter or letter pair the app teaches')
        if i != a and (same(ls, s) or w.startswith(x)):
            raise SpecError(f'round {k + 1}: the tile {x!r} is also a right answer for {w}; pick another letter')


def check_end_sound(k, r, warn):
    s = r.get('sound')
    _sound_ok(k, s)
    ch, a = _choices(k, r, 3)
    for i, w in enumerate(ch):
        if not parts(w):
            raise SpecError(f'round {k + 1}: {w!r} has no sound breakdown (the row shows its sounds)')
        ends = same(last_sound(w), s)
        if i == a and not ends:
            raise SpecError(f'round {k + 1}: the right answer {w!r} does not end with the sound {s} (it ends with {last_sound(w)})')
        if i != a and ends:
            raise SpecError(f'round {k + 1}: {w!r} also ends with the sound {s}; pick another picture')
    if not spelled(ch[a]):
        raise SpecError(f'round {k + 1}: {ch[a]} does not split into its sounds in order (the reveal spells it sound by sound)')
    if len(parts(ch[a])) > 5:
        raise SpecError(f'round {k + 1}: {ch[a]} has too many sounds for its row')


CHECKS = {'first_sound': check_first_sound, 'odd_one_out': check_odd_one_out, 'blend': check_blend,
          'which_letter': check_which_letter, 'end_sound': check_end_sound}


def check_spec(spec):
    warn = []
    if spec.get('kind', 'game') != 'game':
        raise SpecError('kind must be "game"')
    lang = spec.get('lang')
    if lang not in ('en', 'ml'):
        raise SpecError('lang must be "en" or "ml"')
    fmt = spec.get('format', 'first_sound')
    if fmt not in FORMATS:
        raise SpecError(f'unknown format {fmt!r} (one of {", ".join(FORMATS)})')
    if spec.get('world') and spec['world'] not in WORLD_THEME:
        raise SpecError(f'unknown world {spec["world"]!r} (one of {", ".join(WORLD_THEME)})')
    rounds = spec.get('rounds') or []
    if not 1 <= len(rounds) <= 2:
        raise SpecError('one or two rounds')
    shown = []
    for k, r in enumerate(rounds):
        CHECKS[fmt](k, r, warn)
        shown += r.get('choices') or [r.get('word')]
    if len(set(shown)) != len(shown):
        raise SpecError('a picture is used twice in one video')
    return warn


# ---------------------------------------------------------------- voices

class Voices:
    def __init__(self, out, prefer=None, silent=False):
        # silent: a layout test (--silent) with silence of about the right length for every line; never posted
        self.silent = silent
        self.dir = out / ('cache-silent' if silent else 'cache')
        self.dir.mkdir(parents=True, exist_ok=True)
        # KUTTY_VOICE_CACHE: a folder GitHub keeps between runs (actions/cache). The teachers' ElevenLabs lines are
        # kept there, so a game's repeating lines (the question, "Well done!", each sound, each word) cost credits once
        self.shared = Path(os.environ['KUTTY_VOICE_CACHE']) if os.environ.get('KUTTY_VOICE_CACHE') else None
        if self.shared:
            self.shared.mkdir(parents=True, exist_ok=True)
        self.engines = []
        self.prefer = prefer
        self.new_chars = 0

    def line(self, role, text, kind='line', pure=None):
        key = hashlib.sha1(f'{role}|{text}|{kind}|{pure}'.encode()).hexdigest()[:14]
        mp3, js = self.dir / f'{key}.mp3', self.dir / f'{key}.json'
        kept = (self.shared / f'{key}.mp3', self.shared / f'{key}.json') if self.shared and self.prefer != 'gemini' else None
        if not (mp3.exists() and js.exists()) and kept and kept[0].exists() and kept[1].exists():
            shutil.copy(kept[0], mp3); shutil.copy(kept[1], js)
        if self.silent and not (mp3.exists() and js.exists()):
            n = len(text.split())
            d = (0.34 if pure in ('burst', 'short') else 0.7) if kind == 'snd' else max(0.5, 0.072 * len(text))
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono', '-t', f'{d:.3f}',
                            '-b:a', '64k', str(mp3)], check=True)
            js.write_text(json.dumps({'engine': 'silent', 'words': [{'w': w, 's': round(i * d / n, 3), 'e': round((i + 1) * d / n, 3)}
                                                                     for i, w in enumerate(text.split())]}, ensure_ascii=False))
        if not (mp3.exists() and js.exists()):
            raw = self.dir / f'{key}.raw.mp3'
            cmd = [sys.executable, str(ROOT / 'pipeline' / 'voice.py'), '--role', role, '--text', text, '--out', str(raw),
                   '--align', str(js)]
            if self.prefer:
                cmd += ['--prefer', self.prefer]
            r = subprocess.run(cmd, capture_output=True, text=True)
            if r.returncode != 0:
                msg = (r.stderr or r.stdout).strip()
                if 'credits' in msg or 'no ELEVENLABS' in msg:
                    raise Credits(f'{text!r}: {msg}')
                raise RuntimeError(f'voice failed for {text!r}: {msg}')
            self.trim(raw, mp3, js, kind, pure)
            raw.unlink()
            self.new_chars += len(text)
            if kept and json.loads(js.read_text()).get('engine') == 'elevenlabs':   # never keep a fallback voice
                shutil.copy(mp3, kept[0]); shutil.copy(js, kept[1])
        d = json.loads(js.read_text())
        self.engines.append(d.get('engine', '?'))
        return {'mp3': str(mp3), 'dur': dur(mp3), 'words': d.get('words', []), 'text': text, 'role': role}

    def trim(self, raw, mp3, js, kind, pure):
        """Silence off both ends (and a sound cut to its proper length); the word times move with it."""
        r = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(raw), '-ac', '1', '-ar', '16000', '-f', 's16le', '-'],
                           capture_output=True, check=True)
        import array
        a = array.array('h', r.stdout)
        win = 320
        lv = [max(abs(x) for x in a[i:i + win]) if a[i:i + win] else 0 for i in range(0, len(a), win)]
        loud = [k for k, v in enumerate(lv) if v > 32768 * 0.02]
        start = max(0, (loud[0] if loud else 0) * win / 16000 - 0.03)
        end = ((loud[-1] + 1) * win / 16000 + 0.08) if loud else len(a) / 16000
        if kind == 'snd' and pure in MAX_SND:
            end = min(end, start + 0.03 + MAX_SND[pure])
        length = max(0.15, end - start)
        fade = 0.05 if kind == 'snd' else 0.03
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{start:.3f}', '-t', f'{length:.3f}', '-i', str(raw),
                        '-af', f'afade=t=in:d=0.01,afade=t=out:st={max(0, length - fade):.3f}:d={fade}', '-ar', '48000',
                        '-ac', '1', '-b:a', '192k', str(mp3)], check=True)
        d = json.loads(js.read_text())
        d['words'] = [{'w': w['w'], 's': round(max(0, w['s'] - start), 3), 'e': round(max(0.05, min(length, w['e'] - start)), 3)}
                      for w in d.get('words', [])]
        js.write_text(json.dumps(d, ensure_ascii=False))


def snd_text(sound, lang):
    d = SAY[sound]
    return d.get(f'say_{lang}', d['say']), d.get('pure')


def word_text(w, lang):
    o = SAY_WORD.get(w, {})
    return o.get(lang, w)


# ---------------------------------------------------------------- layout (px on 1080x1920, README.md "Layout")
# every format uses the same three zones inside the brand safe area (x 60 to 918, y 290 to 1600), centred on the frame
# in a 756 px column (162 to 918): the title zone, the centre zone, the voice band. Nothing the video is about leaves them.
COL = (162, 918)
TITLE = (300, 560)
MID = (590, 1390)
BAND = (1410, 1590)


def _centre(total):
    return MID[0] + (MID[1] - MID[0] - total) // 2


def boxes(fmt, r):
    """(x, y, w, h) of every card in the centre zone, in the order of the round's choices (tiles after the picture)"""
    if fmt == 'first_sound':            # a pyramid: one card over two, 330 px
        s, g = 330, 36
        y = _centre(2 * s + g)
        return [(540 - s // 2, y, s, s), (540 - g // 2 - s, y + s + g, s, s), (540 + g // 2, y + s + g, s, s)]
    if fmt == 'odd_one_out':            # a square of four pastel cards, 316 px
        s, g = 316, 40
        y = _centre(2 * s + g)
        x = 540 - s - g // 2
        return [(x, y, s, s), (x + s + g, y, s, s), (x, y + s + g, s, s), (x + s + g, y + s + g, s, s)]
    if fmt == 'blend':                  # the beads in a row, the mystery card under them
        n, c = len(parts(r['word'])), 460
        d, g = (170, 36) if n <= 3 else (150, 30)
        y = _centre(d + 70 + c)
        x = 540 - (n * d + (n - 1) * g) // 2
        return [(x + i * (d + g), y, d, d) for i in range(n)] + [(540 - c // 2, y + d + 70, c, c)]
    if fmt == 'which_letter':           # one big picture, three tiles under it
        c, t, g = 440, 200, 38
        y = _centre(c + 60 + t)
        x = 540 - (3 * t + 2 * g) // 2
        return [(540 - c // 2, y, c, c)] + [(x + i * (t + g), y + c + 60, t, t) for i in range(3)]
    if fmt == 'end_sound':              # three rows, 700 x 232 (720 poked out of the safe area while it popped)
        w, h, g = 700, 232, 24
        y = _centre(3 * h + 2 * g)
        return [(540 - w // 2, y + i * (h + g), w, h) for i in range(3)]
    raise ValueError(fmt)


def A(at, anim='pop', extra=''):
    return f'data-in="{at:.2f}" data-anim="{anim}" {extra}'


def sty(b):
    x, y, w, h = b
    return f'left:{x}px;top:{y}px;width:{w}px;height:{h}px'


def title_html(text, at, size='h2', anim='up', name='title'):
    return f'<div class="wrap title"><{size} class="blk" data-name="{name}" {A(at, anim)}>{text}</{size}></div>'


def ask_title(text, dare, at, clock=True):
    """the question, with the challenge over it: a ringing alarm clock and "3-second challenge!" (the countdown is 3 s,
    so it is true). Held reviews 2026-12-06 to 12-08: a plain question on the cover gave nobody a reason to stay."""
    # no clock when a card is the app's clock picture (the ribbon never repeats a picture the game asks about)
    clock = f'<span class="clock"><img src="{pic("alarm_clock")}"></span>' if clock else ''
    return (f'<div class="wrap ask"><div class="dare blk" data-name="challenge" {A(at, "pop")}>{clock}<span>{esc(dare)}</span></div>'
            f'<h2 class="blk" data-name="title" {A(at, "up")}>{text}</h2></div>')


def word_title(w, mark):
    """the answer word for the top zone, its first or last sound's letters (or all of it) in mango"""
    ps = parts(w)
    word = w
    hi = None
    if mark == 'all':
        hi = (0, len(w))
    elif mark == 'first' and ps and w.startswith(ps[0][1]):
        hi = (0, len(ps[0][1]))
    elif mark == 'first' and not ps and first_sound(w) in SOUNDS and w.startswith(SOUNDS[first_sound(w)]['g']):
        hi = (0, len(SOUNDS[first_sound(w)]['g']))      # a word without a breakdown (mango): its keyword sound
    elif mark == 'last' and ps and w.endswith(ps[-1][1]):
        hi = (len(w) - len(ps[-1][1]), len(w))
    shown = word[0].upper() + word[1:]
    if hi:
        a, b = hi
        shown = esc(shown[:a]) + f"<span class='y'>{esc(shown[a:b])}</span>" + esc(shown[b:])
    else:
        shown = esc(shown)
    return f"<span class='w'>{shown}!</span>"


def pic_html(w, size, extra=''):
    return f'<img class="pic sub" src="{pic(WORDS[w]["emoji"])}" style="width:{size}px;height:{size}px" {extra}>'


TICK = ('<svg class="tick" viewBox="0 0 24 24" {a}><circle cx="12" cy="12" r="12" fill="#22B573"/>'
        '<path d="M6.5 12.5l3.6 3.6 7.4-8.2" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>')


def card_html(b, inner, name, at, cls='', reveal=None, right=False, anim='pop', other='dim'):
    state = ''
    if reveal is not None:
        state = f'data-cls="{reveal:.2f}:{"right" if right else other}"'
    tick = TICK.format(a=A(reveal + .1, 'pop')) if reveal is not None and right else ''
    return f'<div class="card blk {cls}" data-name="{name}" style="{sty(b)}" {A(at, anim, state)}>{inner}{tick}</div>'


def chip_html(text, a, b):
    return (f'<div class="band"><div class="chip blk" data-name="sound chip {esc(text)}" data-in="{a:.2f}" data-anim="pop" '
            f'data-out="{b:.2f}"><img src="{pic("speaker_high_volume")}"><b>{esc(text)}</b></div></div>')


def countdown_html(at, label, n=3):
    """the 3-2-1 ring and what it is for, side by side in the voice band (review 2026-12-07: a grey ring alone did not
    say it was the child's turn)"""
    return (f'<div class="band"><div class="count blk" data-name="countdown" data-from="{at:.2f}" data-n="{n}">'
            f'<svg viewBox="0 0 170 170"><circle cx="85" cy="85" r="76" fill="#fff" stroke="#FFE7A6" stroke-width="14"/>'
            f'<circle class="ring" cx="85" cy="85" r="76" fill="none" stroke="#FF9F1C" stroke-width="14" stroke-linecap="round" '
            f'stroke-dasharray="477.5" stroke-dashoffset="0"/></svg><b></b></div>'
            f'<div class="turn blk" data-name="countdown label" data-from="{at:.2f}" data-n="{n}">{esc(label)}</div></div>')


def end_html(lang, at=0.0):
    """The end card, in three groups centred in the safe area: the app (icon and both names), the offer (free to
    download, everything free and no ads (from app 1.0.9, January 2027), both stores' badges), the ask and the trademark lines. Held reviews 2026-12-06 to
    12-08: it sat low with an empty top, eight separate pieces looked busy and the trademark lines were too small."""
    T = TXT[lang]
    apple = uri(ROOT / 'assets' / 'badges' / 'app-store.svg')
    play = uri(ROOT / 'assets' / 'badges' / 'google-play.png')
    ml = lang == 'ml'
    brand = (
        f'<img class="blk" data-name="end: icon" src="{uri(ROOT / "assets" / "icon.png")}" style="width:270px;height:270px;'
        f'border-radius:62px;box-shadow:0 20px 40px rgba(43,35,80,.3)" {A(at, "pop")}>'
        f'<h2 class="blk" data-name="end: name" {A(at + .15, "pop")} style="white-space:nowrap;font-size:110px;line-height:1.05;'
        f'margin-top:40px">Kutty Phonics</h2>'
        f'<h2 class="blk" data-name="end: name ml" lang="ml" {A(at + .25, "pop")} style="font-size:66px;line-height:1.3;margin-top:34px;'
        f'-webkit-text-stroke-width:14px">കുട്ടി ഫോണിക്സ്</h2>')
    # free to download and everything free are one offer, so they are one piece
    offer = (f'<div class="offer blk" data-name="end: offer" {A(at + .4)}><b>{T["free"]}</b>'
             f'<span>{T["all_free"]}</span></div>'
             # Apple's badge never moves: the pair only fades in
             f'<div class="blk" data-name="end: store badges" style="white-space:nowrap;margin-top:34px" {A(at + .6, "fade")}>'
             f'<img src="{apple}" style="height:110px;vertical-align:middle;margin-right:22px">'
             f'<img src="{play}" style="height:110px;vertical-align:middle"></div>')
    ask = (f'<span class="pill blk" data-name="end: APP ask" lang="ml" style="font-size:44px;padding:12px 32px 8px" {A(at + .85)}>'
           f'<span class="app">APP</span> എന്ന് കമന്റ് ചെയ്യൂ</span>'
           f'<div class="legal blk" data-name="end: trademarks" {A(at + .6, "fade")}>{LEGAL}</div>')
    return (f'<div class="endcol"><div class="grp">{brand}</div><div class="grp">{offer}</div>'
            f'<div class="grp" style="gap:22px">{ask}</div></div>')


# ---------------------------------------------------------------- the formats: what is said and what is shown

def display(s):
    return DISPLAY.get(s, SOUNDS[s]['g'])


def head(fmt, lang, r):
    d = f"<span class='snd'>{esc(display(r['sound']))}</span>" if r.get('sound') else ''
    return TXT[lang][fmt]['head'].format(d=d)


def build_round(spec, k, r, V):
    """the three scenes of a round (ask, count, reveal): what is said, and a function that draws each one"""
    lang, fmt = spec['lang'], spec.get('format', 'first_sound')
    T, F = TXT[lang], TXT[lang][spec.get('format', 'first_sound')]
    role = 'teacher_en' if lang == 'en' else 'teacher_ml'
    say = lambda text: V.line(role, text)

    def snd(s):
        text, pure = snd_text(s, lang)
        return V.line(role, text, 'snd', pure)

    def word(w):
        it = say(word_text(w, lang).capitalize() + '!')
        it['show'] = w.capitalize() + '!'
        return it

    def meaning(w):
        return [('say', say(T['mean'].format(ml=WORDS[w]['ml']))), ('gap', .2)] if T['mean'] else []

    praise = ('say', say(T['praise'][k % 2]))
    right = (r.get('choices') or [None])[r.get('answer', 0)] if r.get('choices') else r.get('word')
    if fmt == 'first_sound':
        S = snd(r['sound'])
        ask = [('snd', S), ('gap', .3), ('say', say(F['ask'][0])), ('gap', .25), ('snd', S)]
        rev = [('say', word(right)), ('gap', .15)] + meaning(right) + [('snd', S), ('gap', .25), praise]
    elif fmt == 'odd_one_out':
        S = snd(r['sound'])
        # the sound comes first, so the first second is the sound and not an instruction (review 2026-12-06: "play
        # the sound clip first so the child hears b straight away")
        ask = [('snd', S), ('gap', .3), ('say', say(F['ask'][0])), ('gap', .2), ('say', say(F['ask'][1]))]
        if k:      # the second round: the sound and "one is different, which one?" (the first round said the rest)
            ask = [('snd', S), ('gap', .3), ('say', say(F['ask'][1]))]
        # the letters on the cards show why (s s s and f): a spoken "the other three: sss" made it 35 s long
        rev = [('say', word(right)), ('gap', .15)] + meaning(right) + [('gap', .1), praise]
    elif fmt == 'blend':
        ps = parts(r['word'])
        each = [snd(s) for s, _ in ps]
        # the sounds one by one, then faster so they run together. The first round opens on the sounds themselves and
        # asks its question after them (review 2026-12-07: a 3 s instruction first was no hook); the second round
        # goes straight to the sounds
        ask = []
        for i, it in enumerate(each):
            ask += [('bead', dict(it, bead=i)), ('gap', .32)]
        ask += [('gap', .05), ('say', say(F['ask'][0])), ('gap', .3), ('say', say(F['fast'])), ('gap', .3)] if not k else [('gap', .25)]
        for i, it in enumerate(each):
            ask += [('bead', dict(it, bead=i)), ('gap', .1)]
        ask = ask[:-1]
        rev = [('say', word(right)), ('gap', .15)] + meaning(right) + [('gap', .1), praise]
    elif fmt == 'which_letter':
        S = snd(parts(r['word'])[0][0])
        ask = [('say', word(right)), ('gap', .3), ('say', say(F['ask'][0])), ('gap', .3), ('say', word(right))]
        rev = [('snd', S), ('gap', .2), ('say', word(right)), ('gap', .15)] + meaning(right) + [('gap', .05), praise]
    elif fmt == 'end_sound':
        S = snd(r['sound'])
        ask = [('snd', S), ('gap', .3), ('say', say(F['ask'][0])), ('gap', .25), ('snd', S)]
        rev = [('say', word(right)), ('gap', .15)] + meaning(right) + [('snd', S), ('gap', .25), praise]
    first = k == 0
    last = k == len(spec['rounds']) - 1
    return [
        # a round that slides in starts talking once its cards are in (the beads of a blend light with their sounds)
        # a blend's first sound waits for its beads to pop in (the bead hops as its sound plays)
        {'id': f'ask{k}', 'round': k, 'phase': 'ask', 'audio': ask, 'lead': (.8 if fmt == 'blend' else .05) if first else (.85 if fmt == 'blend' else .45), 'hold': .35,
         'enter': 'cut' if first else 'slide', 'keep': True, 'sfx': [(0.02, 'whoosh', .5)] if not first else []},
        {'id': f'count{k}', 'round': k, 'phase': 'count', 'audio': [('gap', 3.0)], 'lead': 0, 'hold': 0, 'enter': 'cut',
         'keep': True, 'sfx': [(j + .02, 'tick', .8) for j in range(3)]},
        {'id': f'reveal{k}', 'round': k, 'phase': 'reveal', 'audio': rev, 'lead': .15, 'hold': .6 if last else .45,
         'enter': 'cut', 'keep': not last, 'sfx': [(0, 'chime', .7), (.05, 'sparkle', .35)]},
    ]


def centre_html(spec, sc, r, local):
    """the centre zone of one scene; local(t) turns a time in the video into a time in the scene"""
    fmt = spec.get('format', 'first_sound')
    phase = sc['phase']
    bx = boxes(fmt, r)
    pop0 = .3 if sc['round'] == 0 else .5        # a round that slides in first slides, then its cards pop
    if phase == 'ask':
        at = lambda i: pop0 + i * .14
    else:
        at = lambda i: -9
    rev = 0.0 if phase == 'reveal' else None
    out = []
    if fmt in ('first_sound', 'odd_one_out', 'end_sound'):
        ch, a = r['choices'], r['answer']
        for i, w in enumerate(ch):
            name = f'card {w}'
            if fmt == 'first_sound':
                inner = pic_html(w, 236)
                cls = ''
            elif fmt == 'odd_one_out':
                g = parts(w)[0][1]
                # the picture moves up first, then its first letters pop in under it (never over it)
                lab_at = sc.get('labels_at', 0) if i != a else .35
                inner = (f'<img class="pic sub" src="{pic(WORDS[w]["emoji"])}" style="width:226px;height:226px" '
                         + (f'data-in="-9" data-anim="none" data-lift="{lab_at:.2f}"' if phase == 'reveal' else '') + '>')
                if phase == 'reveal':
                    inner += f'<div class="lab"><b class="sub" {A(lab_at + .3, "pop")}>{esc(g)}</b></div>'
                cls = f'p{i % 4}'
            else:
                ps = parts(w)
                dots = ''.join(f'<i class="dot{" end" if j == len(ps) - 1 else ""}"></i>' for j in range(len(ps)))
                inner = pic_html(w, 176)
                if phase == 'reveal' and i == a:
                    segs = ''.join(f'<b class="seg{" end" if j == len(ps) - 1 else ""}">{esc(g)}</b>' for j, (_, g) in enumerate(ps))
                    inner += (f'<div class="track sub" data-in="-9" data-anim="none" data-out=".05">{dots}</div>'
                              f'<div class="track sub" {A(.28, "pop")}>{segs}</div>')
                else:
                    inner += f'<div class="track sub">{dots}</div>'
                cls = 'row'
            out.append(card_html(bx[i], inner, name, at(i), cls, rev, i == a, other='same' if fmt == 'odd_one_out' else 'dim'))
    elif fmt == 'blend':
        ps = parts(r['word'])
        n = len(ps)
        beads = bx[:n]
        d = beads[0][2]
        merged = d * n + 6 * (n - 1)
        x0 = 540 - merged // 2
        for i, (s, g) in enumerate(ps):
            lit = ','.join(f'{local(a):.2f}-{local(b):.2f}' for a, b in sc.get('lit', {}).get(i, []))
            extra = (f'data-lit="{lit}"' if lit else '') + (f' data-merge="0.05:{x0 + i * (d + 6) - beads[i][0]}"' if phase == 'reveal' else '')
            vc = 'v' if SOUNDS[s]['vowel'] else 'c'
            out.append(f'<div class="bead blk {vc}" data-name="bead {esc(g)}" style="{sty(beads[i])}" {A(at(i), "pop", extra)}>{esc(g)}</div>')
        w = r['word']
        card = bx[n]
        flip = 'data-flip="0.05"' if phase == 'reveal' else ''
        front = '<div class="front sub" style="display:flex"><span class="q">?</span></div>'
        back_ = f'<div class="back sub" style="display:none">{pic_html(w, 330)}</div>'
        if phase == 'reveal':
            inner = front + back_
        else:
            inner = front
        state = f'data-cls="0.30:right"' if phase == 'reveal' else ''
        tick = TICK.format(a=A(.5, 'pop')) if phase == 'reveal' else ''
        out.append(f'<div class="card blk mystery" data-name="mystery card {w}" style="{sty(card)}" '
                   f'{A(pop0 + n * .14 if phase == "ask" else -9, "pop", state + " " + flip)}>{inner}{tick}</div>')
    elif fmt == 'which_letter':
        w = r['word']
        out.append(card_html(bx[0], pic_html(w, 330), f'picture {w}', pop0 if phase == 'ask' else -9))
        first_say = sc.get('ask_at', 1.0)
        for i, x in enumerate(r['letters']):
            vc = 'v' if SOUNDS[letter_sound(x)]['vowel'] else 'c'
            state = f'data-cls="0.00:{"right" if i == r["answer"] else "dim"}"' if phase == 'reveal' else ''
            tick = ''     # a tick in the corner sat on the letter: the right tile turns green instead
            t_in = (first_say + i * .14) if phase == 'ask' else -9
            out.append(f'<div class="card tile blk {vc}" data-name="tile {esc(x)}" style="{sty(bx[1 + i])}" {A(t_in, "pop", state)}>'
                       f'<span class="sub">{esc(x)}</span>{tick}</div>')
    return ''.join(out)


def scene_html(spec, sc, band):
    if sc['id'] == 'end':
        return end_html(spec['lang'])
    fmt = spec.get('format', 'first_sound')
    lang = spec['lang']
    r = spec['rounds'][sc['round']]
    local = lambda t: t - sc['t0']
    html = ''
    if sc['phase'] == 'reveal':
        right = r['choices'][r['answer']] if r.get('choices') else r['word']
        mark = {'first_sound': 'first', 'odd_one_out': 'first', 'blend': 'all', 'which_letter': 'first', 'end_sound': 'last'}[fmt]
        html += title_html(word_title(right, mark), 0, size='h1', name='answer word')
    else:
        shown = {WORDS[w]['emoji'] for q in spec['rounds'] for w in (q.get('choices') or [q.get('word')])}
        html += ask_title(head(fmt, lang, r), TXT[lang]['dare'], -.25 if sc['round'] == 0 and sc['phase'] == 'ask' else -9,
                          clock='alarm_clock' not in shown)
    html += centre_html(spec, sc, r, local)
    for e in band:
        if e['kind'] == 'chip' and e['scene'] is sc:
            html += chip_html(e['text'], local(e['a']), local(e['b']))
        if e['kind'] == 'count' and e['scene'] is sc:
            html += countdown_html(0, TXT[lang]['say_word' if fmt == 'blend' else 'say_it'], 3)
    return html


# ---------------------------------------------------------------- the timeline

def build_timeline(spec, V):
    scenes = []
    for k, r in enumerate(spec['rounds']):
        scenes += build_round(spec, k, r, V)
    # the end card stays up to the last frame (a reel loops: it ends on the card, not on a fade)
    scenes.append({'id': 'end', 'round': -1, 'phase': 'end', 'audio': [], 'lead': .25, 'hold': 1.6, 'min': 2.8, 'enter': 'fade', 'keep': True,
                   'caps': False, 'sfx': [(0.05, 'sparkle', .45), (.6, 'pop', .4)]})
    t = 0.0
    for sc in scenes:
        at, ends, u = [], [], sc['lead']
        for kind, it in sc['audio']:
            at.append(round(u, 3))
            u += it if kind == 'gap' else it['dur']
            ends.append(round(u, 3))
        sc['at'], sc['ends'] = at, ends
        sc['t0'] = round(t, 3)
        sc['len'] = round(max(u + sc['hold'], sc.get('min', 0)), 3)
        t += sc['len']
    for sc in scenes:
        # moments the drawing needs: the beads' sounds, when the tiles come in, when the reveal labels pop
        lit = {}
        for (kind, it), a, b in zip(sc['audio'], sc['at'], sc['ends']):
            if kind == 'bead':
                lit.setdefault(it['bead'], []).append((sc['t0'] + a, sc['t0'] + b + .08))
        sc['lit'] = lit
        says = [a for (kind, _), a in zip(sc['audio'], sc['at']) if kind == 'say']
        if sc.get('phase') == 'ask' and len(says) >= 2:
            sc['ask_at'] = says[1]
        if sc.get('phase') == 'reveal':
            sc['labels_at'] = says[1] if len(says) > 1 else .9     # odd one out: the letters pop as the meaning is said
        sfx = list(sc.get('sfx', []))
        if sc.get('phase') == 'ask':
            n = 1 if spec.get('format') == 'which_letter' else len(boxes(spec.get('format', 'first_sound'), spec['rounds'][sc['round']]))
            p0 = .3 if sc['round'] == 0 else .5
            sfx += [(p0 + i * .14, 'pop', .4) for i in range(n)]
            if spec.get('format') == 'which_letter':
                sfx += [(sc['ask_at'] + i * .14, 'pop', .4) for i in range(3)]
        if sc.get('phase') == 'reveal' and spec.get('format') == 'odd_one_out':
            sfx += [(sc['labels_at'] + i * .05, 'pop', .35) for i in range(3)]
        sc['sfx'] = sfx
    return scenes, round(t + 0.2, 3)


def band_plan(spec, scenes):
    """The voice band shows one thing at a time: a caption (a spoken line), the sound chip (the sound playing) or the
    countdown. Each one is gone (its fade-out over) before the next comes up: a chip still fading out over the caption
    under it was the ghost of 2026-11-30."""
    ev = []
    for sc in scenes:
        for (kind, it), a, e in zip(sc['audio'], sc['at'], sc['ends']):
            A_, E_ = sc['t0'] + a, sc['t0'] + e
            if kind == 'say' and sc.get('caps', True):
                ev.append({'kind': 'cap', 'a': A_ - .05, 'b': E_ + .15, 'scene': sc, 'it': it})
            if kind == 'snd':
                ev.append({'kind': 'chip', 'a': A_, 'b': E_ + .35, 'scene': sc, 'text': display(sc_sound(spec, sc))})
        if sc.get('phase') == 'count':
            ev.append({'kind': 'count', 'a': sc['t0'], 'b': sc['t0'] + 3, 'scene': sc})
    ev.sort(key=lambda e: e['a'])
    for j, e in enumerate(ev):
        nxt = ev[j + 1]['a'] if j + 1 < len(ev) else 1e9
        end = e['scene']['t0'] + e['scene']['len']
        if e['kind'] == 'cap':
            e['b'] = min(e['b'], nxt - .05)
        if e['kind'] == 'chip':
            e['b'] = min(e['b'], nxt - .27, end - .24)     # its fade-out (.2 s) is over before the next thing comes up
    return ev


def sc_sound(spec, sc):
    r = spec['rounds'][sc['round']]
    if spec.get('format') == 'which_letter':
        return parts(r['word'])[0][0]
    return r['sound']


def caption_cues(band):
    out = []
    for e in band:
        if e['kind'] != 'cap':
            continue
        it = e['it']
        shown = (it.get('show') or it['text']).split()
        ws = it['words']
        if len(ws) != len(shown):          # the voice's words do not line up with the caption: spread them
            d = it['dur'] / max(1, len(shown))
            ws = [{'s': i * d, 'e': (i + 1) * d} for i in range(len(shown))]
        t0 = e['a'] + .05
        # a line too long for two lines in the band is split in the page, where it is measured (page.js capParts)
        out.append({'a': round(e['a'], 3), 'b': round(e['b'], 3),
                    'w': [[esc(w), round(t0 + x['s'], 3), round(t0 + x['e'], 3)] for w, x in zip(shown, ws)]})
    return out


# ---------------------------------------------------------------- the page

def fonts_css():
    F = lambda n: uri(ROOT / 'assets' / 'fonts' / n)
    return f"""
@font-face {{ font-family: Baloo; src: url({F('BalooChettan2-800.ttf')}); font-weight: 800; }}
@font-face {{ font-family: Baloo; src: url({F('BalooChettan2-700.ttf')}); font-weight: 700; }}
@font-face {{ font-family: Baloo; src: url({F('BalooChettan2-600.ttf')}); font-weight: 600; }}
@font-face {{ font-family: Andika; src: url({F('Andika-Bold.ttf')}); font-weight: 700; }}"""


THEMES = {
    'sky': 'linear-gradient(180deg,#5CCBFF 0%,#BDEFFF 62%,#E9FAFF 100%)',
    'hills': 'linear-gradient(180deg,#7FD6FF 0%,#C9F1FF 55%,#F2FCFF 100%)',
    'sunset': 'linear-gradient(180deg,#FF8A5B 0%,#FFB86B 45%,#FFE3A3 100%)',
    'night': 'linear-gradient(180deg,#1B1446 0%,#3A2A7A 60%,#6B4FB8 100%)',
    'pookalam': 'radial-gradient(90% 60% at 50% 40%,#FFF6D8 0%,#FFE08A 55%,#FFB547 100%)',
}
RAY = {'sky': '#FFFFFF', 'hills': '#FFFFFF', 'sunset': '#FFF4C2', 'night': '#FFD66B', 'pookalam': '#FFFFFF'}

CSS = (HERE / 'lib' / 'page.css').read_text()
JS = (HERE / 'lib' / 'page.js').read_text()

BOATS = {'ship', 'ferry', 'sailboat', 'canoe', 'speedboat', 'motor_boat', 'passenger_ship'}


# ---------------------------------------------------------------- the scenery
# The frame in bands (README.md "Scenery"): the sky lane over the safe area (y 0 to 282: the sun or moon, clouds, birds,
# bunting), the game in the safe area (nothing drawn behind its text, cards or caption), and the foreground under the
# voice band (y 1600 to 1920: the water, a boat, big palms, the grass). Every piece of scenery has class "deco": the
# layout check fails a frame where one sits behind anything that is read or a card (page.js layoutIssues), and one
# marked data-whole (sun, moon, clouds, birds, boat) may never be cut by the frame. Held reviews 2026-12-06 to 12-08:
# clouds drifted behind the headline, the cards and the beads; the sailboat started half off the frame with a blue
# block under it; the caption ran into a palm; the top and bottom of the frame were empty.
SKY_LANE = 282              # sky scenery stays above this line (the title zone starts at 300)
FORE = 1600                 # foreground scenery stays under this line (the voice band ends at 1590)
# each emoji's drawn part in its 256 px picture (x0, y0, x1, y1): a piece of scenery is exactly as big as what it shows,
# so the check measures the picture and not its empty margins
EMO_BOX = {'cloud': (16, 55, 240, 200), 'crescent_moon': (29, 39, 239, 240), 'palm_tree': (32, 16, 224, 240),
           'deciduous_tree': (36, 15, 220, 240), 'glowing_star': (18, 22, 239, 240), 'lotus': (16, 30, 240, 240),
           'sunflower': (41, 16, 216, 241), 'blossom': (39, 18, 218, 241),
           'sailboat': (16, 16, 240, 193)}   # the sailboat without its block of sea


def sprite(slug, w, x, y, name, cls='', whole=False, move=None, extra_style=''):
    """an emoji as a piece of scenery, w px wide (its drawn part), its top left at x, y. move=(x_end, bob px): it
    drifts to x_end over the video and bobs"""
    x0, y0, x1, y1 = EMO_BOX[slug]
    k = w / (x1 - x0)
    h = round((y1 - y0) * k)
    bg = (f'background:url({pic(slug)}) {-x0 * k:.1f}px {-y0 * k:.1f}px/{256 * k:.1f}px {256 * k:.1f}px no-repeat;'
          f'width:{w}px;height:{h}px')
    data = f'data-name="{name}"' + (' data-whole="1"' if whole else '')
    if move:
        data += f' data-x0="{x}" data-x1="{move[0]}" data-y="{y}" data-bob="{move[1]}"'
        return f'<div class="deco {cls}" {data} style="{bg};{extra_style}"></div>'
    return f'<div class="deco {cls}" {data} style="left:{x}px;top:{y}px;{bg};{extra_style}"></div>'


def birds(x0, x1, y, ink='#2B2350'):
    """three birds flying in a loose V, drifting from x0 to x1"""
    one = (f'<svg width="54" height="24" viewBox="0 0 54 24"><path d="M3 19 Q15 3 27 15 Q39 3 51 19" fill="none" '
           f'stroke="{ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>')
    flock = (f'<i class="wing" style="left:0;top:22px">{one}</i><i class="wing" style="left:66px;top:0;transform:scale(.8)">{one}</i>'
             f'<i class="wing" style="left:122px;top:30px;transform:scale(.7)">{one}</i>')
    return (f'<div class="deco birds" data-name="birds" data-whole="1" data-x0="{x0}" data-x1="{x1}" data-y="{y}" '
            f'data-bob="5" style="width:172px;height:58px;opacity:.7">{flock}</div>')


def bunting(y, colors, sag=70):
    """Onam: a string of little flags across the top of the frame, sagging in the middle"""
    flags, n = [], 15
    for i in range(n):
        u = (i + .5) / n
        x = -20 + u * 1120
        yy = y + 4 * sag * u * (1 - u)
        flags.append(f'<path d="M{x - 26:.0f} {yy:.0f} L{x + 26:.0f} {yy + 2:.0f} L{x:.0f} {yy + 58:.0f} Z" fill="{colors[i % len(colors)]}"/>')
    return (f'<svg class="deco bunting" data-name="bunting" style="left:0;top:0" width="1080" height="{y + sag + 64}" '
            f'viewBox="0 0 1080 {y + sag + 64}"><path d="M-20 {y} Q540 {y + 2 * sag} 1100 {y}" fill="none" stroke="#7A4A1E" '
            f'stroke-width="4"/>{"".join(flags)}</svg>')


def sun_svg(x, y, d=176):
    """the sun, drawn (the app's sun picture is a quiz word, so the sky never shows that picture): its rays turn"""
    rays = ''.join(f'<rect x="-9" y="-{d // 2 - 2}" width="18" height="{d // 2 - 62}" rx="9" transform="rotate({k * 30})"/>' for k in range(12))
    return (f'<svg class="deco sun" data-name="sun" data-whole="1" style="left:{x}px;top:{y}px" width="{d}" height="{d}" '
            f'viewBox="-{d // 2} -{d // 2} {d} {d}"><defs><radialGradient id="sung"><stop offset="0" stop-color="#FFF6C4"/>'
            f'<stop offset=".6" stop-color="#FFD54F"/><stop offset="1" stop-color="#FFB627"/></radialGradient></defs>'
            f'<g class="rays" fill="#FFC23C">{rays}</g><circle r="54" fill="url(#sung)" stroke="#FFB020" stroke-width="4"/></svg>')


def backdrop(theme, total, shown=(), boat=True):
    """shown: the emoji on this video's cards. The scenery never repeats a picture the game asks about (a sun in the
    sky over a sun card, a cloud over a cloud card), so those pieces are left out."""
    deco = []
    stars = ''
    if theme == 'night':
        # stars only where the sky is clear: the sky lane and the strips beside the game (never behind text or a card)
        import random
        r = random.Random(4)
        pts = [(r.randint(24, 1050), r.randint(24, SKY_LANE - 16)) for _ in range(34)]
        pts += [(r.choice([r.randint(16, 136), r.randint(944, 1060)]), r.randint(320, 1320)) for _ in range(22)]
        pts = [(x, y) for x, y in pts if not (820 < x < 1040 and y < 250)]       # not on the moon
        stars = ''.join(f'<div class="star deco" data-name="star" style="left:{x}px;top:{y}px"></div>' for x, y in pts)
        if 'crescent_moon' not in shown:
            deco.append(sprite('crescent_moon', 150, 850, 66, 'moon', whole=True))
        if 'glowing_star' not in shown:
            deco.append(sprite('glowing_star', 62, 120, 120, 'big star', whole=True))
            deco.append(sprite('glowing_star', 46, 560, 70, 'big star', whole=True))
    elif theme == 'pookalam':
        deco.append(bunting(22, ['#FF4F70', '#FFC23C', '#22B573', '#2F6BFF', '#FF8A3D', '#7B4BFF']))
        deco.append(bunting(118, ['#FFC23C', '#FF4F70', '#7B4BFF', '#22B573', '#FF8A3D', '#48B6FF'], sag=56))
    else:
        # the sun in the corner of the sky lane (not over a sun card: sun_with_face, sunflower), two clouds drifting
        # slowly in their own lanes, birds
        if not any('sun' in s for s in shown):
            deco.append(sun_svg(60, 64))
        if 'cloud' not in shown:
            deco.append(sprite('cloud', 196, 300, 62, 'cloud', whole=True, move=(470, 4)))
            deco.append(sprite('cloud', 160, 690, 150, 'cloud', whole=True, move=(860, 3)))
        deco.append(birds(330, 470, 196, ink='#2B2350' if theme != 'sunset' else '#6B2E2E'))
    sky = stars + ''.join(deco)
    if theme == 'hills':
        # Munnar: tea hills in rows, no water (and so no boat); trees beside the voice band and in the near corners
        rows = ''.join(f'<path d="M-20 {y} C 260 {y - 40} 560 {y + 26} 1100 {y - 18}"/>' for y in (300, 340, 380))
        land = f"""<svg id="hills" viewBox="0 0 1080 560" preserveAspectRatio="none">
<path d="M0 120 C 170 50 330 70 470 120 C 640 180 800 70 1080 104 V560 H0Z" fill="#A7DDA3"/>
<path d="M0 230 C 220 170 420 236 610 220 C 800 204 940 176 1080 214 V560 H0Z" fill="#62BE6C"/>
<g fill="none" stroke="#3E9E52" stroke-width="12" stroke-linecap="round" stroke-opacity=".75">{rows}</g>
<path d="M0 420 C 260 384 600 440 1080 402 V560 H0Z" fill="#3FA458"/>
<path d="M0 470 C 300 450 700 490 1080 462 V560 H0Z" fill="#2F8F4A"/></svg>"""
        t = 'palm_tree' if 'deciduous_tree' in shown else 'deciduous_tree'
        trees = (sprite(t, 120, 14, 1450, 'tree', cls='palm') + sprite(t, 120, 946, 1440, 'tree', cls='palm')
                 + sprite(t, 230, -30, 1640, 'tree', cls='palm') + sprite(t, 210, 890, 1660, 'tree', cls='palm'))
        return sky + land + trees
    water = {'sunset': ('#F7A35C', '#E0794A', '#2CA7B8'), 'night': ('#3B2F7F', '#2A2366', '#22306E')}.get(theme, ('#7CCB8A', '#3DBE6C', '#19B4C6'))
    grass = {'night': ('#2E5B4A', '#24493B'), 'sunset': ('#4FAF6A', '#3C9457')}.get(theme, ('#4CC274', '#36A85E'))
    land = f"""<svg id="land" viewBox="0 0 1080 560" preserveAspectRatio="none">
<path d="M0 150 C 160 80 300 100 430 130 C 580 165 700 90 860 100 C 980 108 1040 140 1080 126 V560 H0Z" fill="{water[0]}"/>
<path d="M0 210 C 200 160 380 215 560 198 C 760 180 900 152 1080 190 V560 H0Z" fill="{water[1]}"/>
<rect y="260" width="1080" height="300" fill="{water[2]}"/>
<g id="waves" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="5" stroke-linecap="round">
<path d="M330 318 q 26 -9 52 0 t 52 0"/><path d="M640 334 q 26 -9 52 0 t 52 0"/><path d="M460 400 q 26 -9 52 0 t 52 0"/>
<path d="M300 452 q 26 -9 52 0 t 52 0"/><path d="M700 428 q 26 -9 52 0 t 52 0"/></g>
<path d="M0 494 C 180 470 330 500 540 488 C 760 476 900 470 1080 486 V560 H0Z" fill="{grass[0]}"/>
<path d="M0 524 C 240 510 520 530 1080 516 V560 H0Z" fill="{grass[1]}"/></svg>"""
    # small palms on the far bank beside the voice band (never under the caption), big ones in the near corners
    palms = (sprite('palm_tree', 118, 14, 1484, 'palm', cls='palm') + sprite('palm_tree', 118, 948, 1478, 'palm', cls='palm')
             + sprite('palm_tree', 250, -46, 1626, 'palm', cls='palm') + sprite('palm_tree', 236, 884, 1640, 'palm', cls='palm flip'))
    flowers = ''
    if theme == 'pookalam':
        # marigold-yellow flowers as in a pookalam (not the hibiscus: it is the app's "flower" picture)
        flowers = (sprite('sunflower', 62, 300, 1836, 'flower') + sprite('blossom', 56, 400, 1852, 'flower')
                   + sprite('sunflower', 58, 704, 1842, 'flower') + sprite('blossom', 52, 612, 1856, 'flower'))
    elif theme == 'sky':
        flowers = sprite('lotus', 74, 300, 1790, 'lotus') + sprite('lotus', 60, 700, 1808, 'lotus')
    # the boat sails between the near palms, all of it in the frame, its hull on the water with a wake under it
    ship = ''
    if boat:
        bw = 150
        hull = sprite('sailboat', bw, 0, 0, 'boat hull', extra_style='position:absolute').replace('class="deco ', 'class="')
        hull = hull.replace('data-name="boat hull" ', '')
        ship = (f'<div class="deco" id="boat" data-name="boat" data-whole="1" data-x0="250" data-x1="{1080 - 250 - bw}" '
                f'data-y="1652" data-bob="4" style="width:{bw}px;height:{round(177 * bw / 224) + 10}px">{hull}'
                f'<svg class="wake" viewBox="0 0 150 16" width="{bw}" height="16"><path d="M8 6 q 34 10 67 2 q 33 -8 67 2" fill="none" '
                f'stroke="#fff" stroke-opacity=".8" stroke-width="5" stroke-linecap="round"/></svg></div>')
    return sky + land + ship + flowers + palms


def bursts(spec, scenes, theme):
    out = []
    fmt = spec.get('format', 'first_sound')
    for sc in scenes:
        if sc.get('phase') != 'reveal':
            continue
        r = spec['rounds'][sc['round']]
        bx = boxes(fmt, r)
        if fmt == 'blend':
            b = bx[-1]
        elif fmt == 'which_letter':
            b = bx[1 + r['answer']]
        else:
            b = bx[r['answer']]
        x, y, w, h = b
        out.append({'at': round(sc['t0'] + .05, 3), 'x': x + w / 2, 'y': y + h / 2, 'w': w, 'h': h,
                    'until': round(sc['t0'] + sc['len'], 3), 'ray': RAY[theme]})
    return out


def page(spec, scenes, total, band, fps):
    fmt = spec.get('format', 'first_sound')
    theme = WORLD_THEME.get(spec.get('world') or LOOKS[fmt]['world'], 'sky')
    words = [w for r in spec['rounds'] for w in (r.get('choices') or [r.get('word')])]
    data = {'scenes': [{'id': sc['id'], 't0': sc['t0'], 't1': round(sc['t0'] + sc['len'], 3), 'enter': sc['enter'],
                        'keep': sc.get('keep', False)} for sc in scenes],
            'total': total, 'caps': caption_cues(band), 'fps': fps, 'fx': bursts(spec, scenes, theme), 'safe': SAFE}
    body = ''.join(f'<div class="scene" id="s-{sc["id"]}">{scene_html(spec, sc, band)}</div>' for sc in scenes)
    return f"""<!doctype html><html lang="{spec['lang']}"><head><meta charset="utf-8"><style>{fonts_css()}{CSS}
body {{ background:{THEMES[theme]}; }}</style></head><body>
{backdrop(theme, total, {WORDS[w]['emoji'] for w in words}, boat=not any(WORDS[w]['emoji'] in BOATS for w in words))}
<div id="fx"></div>
{body}
<div id="cap"><div class="box"></div></div>
<script>const D = {json.dumps(data, ensure_ascii=False)};
{JS}</script></body></html>"""


# ---------------------------------------------------------------- sound

def make_sfx(out, look):
    d = out / 'cache' / 'sfx'
    d.mkdir(parents=True, exist_ok=True)
    for name, fn in synth.ALL.items():
        p = d / f'{name}.wav'
        if not p.exists():
            fn(str(p))
    loop = d / f'music_{look["bpm"]}_{look["key"]}.wav'
    if not loop.exists():
        synth.music_loop(str(loop), look['bpm'], look['key'])
    return d, loop


def mix(spec, scenes, total, out, wav):
    """Voice on top, effects beside it, the music ducked under the voice; loudness -14 LUFS, true peak under -1.5 dB."""
    sfx, loop = make_sfx(out, LOOKS[spec.get('format', 'first_sound')])
    voice, fx = [], []
    for sc in scenes:
        for (kind, it), a in zip(sc['audio'], sc['at']):
            if kind in ('say', 'snd', 'bead'):
                voice.append((sc['t0'] + a, it['mp3'], 1.0))
        fx += [(max(sc['t0'] + a, .04), str(sfx / f'{n}.wav'), v) for a, n, v in sc.get('sfx', [])]
    allin = voice + fx
    inputs, parts_ = [], []
    for k, (at, f, vol) in enumerate(allin):
        inputs += ['-i', f]
        ms = max(0, int(at * 1000))
        parts_.append(f'[{k}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={vol},adelay={ms}|{ms}[a{k}]')
    nv, n = len(voice), len(allin)
    inputs += ['-stream_loop', '-1', '-i', str(loop)]
    vmix = ''.join(f'[a{k}]' for k in range(nv))
    graph = ';'.join(parts_) + f';{vmix}amix=inputs={nv}:normalize=0,apad,atrim=0:{total}[v];[v]asplit=2[v1][vkey]'
    fmix = ''.join(f'[a{k}]' for k in range(nv, n))
    graph += f';{fmix}amix=inputs={n - nv}:normalize=0,apad,atrim=0:{total}[fx]'
    graph += (f';[{n}:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:{total},volume=0.26,'
              f'afade=t=in:d=0.4,afade=t=out:st={max(0, total - 1.2)}:d=1.2[m]'
              f';[m][vkey]sidechaincompress=threshold=0.03:ratio=7:attack=20:release=380:makeup=1[md]'
              f';[v1][fx][md]amix=inputs=3:normalize=0,afade=t=in:d=0.015[pre]')
    raw = wav.with_suffix('.raw.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *inputs, '-filter_complex', graph, '-map', '[pre]', '-ar', '48000', str(raw)], check=True)
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', str(raw), '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'],
                       capture_output=True, text=True)
    m = json.loads(r.stderr[r.stderr.rindex('{'):r.stderr.rindex('}') + 1])
    ln = (f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}"
          f":measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
    lim = ',aresample=192000,alimiter=limit=0.78:attack=2:release=60:level=disabled,aresample=48000'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(raw), '-af', ln + lim, '-ar', '48000', str(wav)], check=True)
    for _ in range(2):
        level, _tp = loudness(wav)
        if abs(level + 14) <= .4:
            break
        tmp = wav.with_suffix('.gain.wav')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(wav), '-af', f'volume={-14 - level:.2f}dB' + lim, '-ar', '48000', str(tmp)], check=True)
        tmp.replace(wav)
    raw.unlink()


def loudness(path):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(path), '-af', 'ebur128=peak=true', '-f', 'null', '-'],
                       capture_output=True, text=True)
    s = r.stderr[r.stderr.rindex('Summary:'):]
    i = float(s.split('I:')[1].split('LUFS')[0])
    tp = float(s.split('Peak:')[1].split('dBFS')[0])
    return i, tp


# ---------------------------------------------------------------- frames

def render(work, out, total, fps, cover_at, stills, frm=None, to=None, part=None, draft=False, frames=True, extras=True,
           check_only=False, report=None):
    args = ['node', str(HERE / 'render.mjs'), '--html', str(work / 'page.html'), '--total', str(total), '--fps', str(fps),
            '--cover', f'{cover_at:.3f}', '--cover-out', str(out / 'cover.jpg'), '--stills-dir', str(out / 'stills'),
            '--stills', ','.join(f'{t:.3f}:{name}' for name, t in stills) or '-', '--report', str(report or work / 'render.json')]
    if draft:
        args += ['--draft']
    if not extras:
        args += ['--no-extras']
    if not frames:
        args += ['--no-frames']
    if check_only:
        args += ['--check-only']
    if part is not None:
        args += ['--from', str(frm), '--to', str(to), '--out', str(out / f'part_{part}.mp4')]
    else:
        args += ['--out', str(work / 'video.mp4')]
    r = subprocess.run(args, cwd=str(ROOT))
    if r.returncode != 0:
        raise RuntimeError('render failed')
    return json.loads(Path(report or work / 'render.json').read_text())


def mux(video, wav, mp4):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(video), '-i', str(wav), '-map', '0:v', '-map', '1:a', '-c:v', 'copy',
                    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-shortest', '-movflags', '+faststart', str(mp4)], check=True)


def stills_of(scenes, band):
    """one still per scene, at a moment where nothing is coming in or going out: inside a caption or a chip that is fully
    up (the reviewer reads these), or the middle of the countdown"""
    out = []
    for sc in scenes:
        t0, t1 = sc['t0'], sc['t0'] + sc['len']
        if sc['id'] == 'end':
            out.append((sc['id'], round(t0 + sc['len'] * .8, 3)))
            continue
        if sc.get('phase') == 'count':
            # the first round's countdown at 3, the second's at 2: two stills both at 2 read as a stuck timer (12-08)
            out.append((sc['id'], round(t0 + (.55 if sc['round'] == 0 else 1.55), 3)))
            continue
        mid = t0 + sc['len'] * .6
        held = [(max(e['a'] + .5, t0 + .8), e['b'] - .3) for e in band if e['scene'] is sc and e['kind'] in ('cap', 'chip')]
        if not held and sc.get('lit'):
            # a blend round with no spoken line: the middle bead lit with its sound, not a row of idle beads
            a, b = sc['lit'][len(sc['lit']) // 2][0]
            out.append((sc['id'], round((a + b) / 2, 3)))
            continue
        held = [(a, b) for a, b in held if b > a]
        if held:
            a, b = min(held, key=lambda ab: 0 if ab[0] <= mid <= ab[1] else min(abs(ab[0] - mid), abs(ab[1] - mid)))
            mid = min(max(mid, a), b)
        out.append((sc['id'], round(mid, 3)))
    return out


def transcript_of(spec, scenes):
    who = 'Arun Sir' if spec['lang'] == 'en' else 'Naina Teacher'
    out = []
    for sc in scenes:
        for (kind, it), a, b in zip(sc['audio'], sc['at'], sc['ends']):
            if kind == 'say':
                text = it.get('show') or it['text']
            elif kind == 'snd':
                text = f"({display(sc_sound(spec, sc))}, the sound)"
            elif kind == 'bead':
                g = parts(spec['rounds'][sc['round']]['word'])[it['bead']][1]
                text = f'({g}, the sound)'
            else:
                continue
            out.append({'who': who, 'text': text, 'start': round(sc['t0'] + a, 3), 'end': round(sc['t0'] + b, 3)})
    return out


def prepare(spec_path, out, fps, prefer=None, silent=False):
    spec = json.loads(Path(spec_path).read_text())
    warns = check_spec(spec)
    out.mkdir(parents=True, exist_ok=True)
    work = out / 'work'
    work.mkdir(exist_ok=True)
    V = Voices(out, prefer, silent)
    scenes, total = build_timeline(spec, V)
    band = band_plan(spec, scenes)
    (work / 'page.html').write_text(page(spec, scenes, total, band, fps))
    wav = work / 'mix.wav'
    mix(spec, scenes, total, out, wav)
    # the cover: the first round's question with every card in, and a caption or the sound chip fully up
    s0 = scenes[0]
    fmt = spec.get('format', 'first_sound')
    n = len(boxes(fmt, spec['rounds'][0]))
    ready = ((s0.get('ask_at', .3) + 2 * .14) if fmt == 'which_letter' else (.3 + (n - 1) * .14)) + .6
    held = [(max(e['a'] + .45, ready), e['b'] - .3) for e in band if e['scene'] is s0 and e['kind'] in ('cap', 'chip')]
    held = [(a, b) for a, b in held if b > a]
    cover_at = held[0][0] if held else max(1.35, ready)
    meta = {'spec': spec, 'total': total, 'cover_at': round(cover_at, 3), 'stills': stills_of(scenes, band), 'warnings': warns,
            'voices': sorted(set(V.engines)), 'transcript': transcript_of(spec, scenes), 'new_voice_chars': V.new_chars,
            'scenes': [{'id': sc['id'], 't0': sc['t0'], 'len': sc['len']} for sc in scenes]}
    (work / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1))
    return meta, work


def finish(out, work, meta, rinfo, extra_issues=()):
    wav = work / 'mix.wav'
    mux(work / 'video.mp4', wav, out / 'video.mp4')
    i, tp = loudness(out / 'video.mp4')
    issues = rinfo.get('safe_issues', [])
    layout = list(rinfo.get('layout_issues', [])) + list(extra_issues)
    report = {'duration': round(dur(out / 'video.mp4'), 3), 'voices': meta['voices'], 'format': meta['spec'].get('format', 'first_sound'),
              'checks': {'loudness_lufs': i, 'true_peak_db': tp, 'loudness_ok': abs(i + 14) <= 1 and tp <= -1.0,
                         'safe_area_ok': not issues, 'safe_area_issues': issues,
                         'layout_ok': not layout, 'layout_issues': layout[:40], 'layout_moments_checked': rinfo.get('checked'),
                         'words_checked': True},
              'warnings': meta['warnings'] + ([] if abs(i + 14) <= 1 and tp <= -1.0 else [f'loudness {i} LUFS, true peak {tp} dB']),
              'transcript': meta['transcript'], 'render_seconds': rinfo.get('seconds')}
    (out / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=1))
    (work / 'video.mp4').unlink(missing_ok=True)
    if issues or layout:
        raise CheckFailed('layout check failed (report.json checks.layout_issues): ' + '; '.join((issues + layout)[:6]))
    return report


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--spec'); a.add_argument('--out'); a.add_argument('--fps', type=int, default=30)
    a.add_argument('--draft', action='store_true'); a.add_argument('--prefer', choices=['elevenlabs', 'gemini'])
    a.add_argument('--from', dest='frm', type=float); a.add_argument('--to', type=float); a.add_argument('--part', type=int)
    a.add_argument('--join'); a.add_argument('--check-only', action='store_true')
    a.add_argument('--silent', action='store_true', help='layout tests only: silence instead of the teacher (no credits)')
    o = a.parse_args()
    try:
        if o.join:
            out = Path(o.join); work = out / 'work'
            meta = json.loads((work / 'meta.json').read_text())
            parts_ = sorted(out.glob('part_*.mp4'), key=lambda p: int(p.stem.split('_')[1]))
            (work / 'parts.txt').write_text(''.join(f"file '{p.resolve()}'\n" for p in parts_))
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(work / 'parts.txt'), '-c', 'copy',
                            str(work / 'video.mp4')], check=True)
            rinfo = render(work, out, meta['total'], o.fps, meta['cover_at'], meta['stills'], frames=False)
            extra = []
            for p in sorted(work.glob('part_*.json')):     # each part checked its own frames
                pr = json.loads(p.read_text())
                extra += pr.get('layout_issues', [])
                rinfo['checked'] = rinfo.get('checked', 0) + pr.get('checked', 0)
            report = finish(out, work, meta, rinfo, extra)
            for p in parts_:
                p.unlink()
        else:
            if not (o.spec and o.out):
                a.error('--spec and --out')
            out = Path(o.out)
            meta, work = prepare(o.spec, out, o.fps, o.prefer, o.silent)
            if o.check_only:
                rinfo = render(work, out, meta['total'], o.fps, meta['cover_at'], meta['stills'], check_only=True)
                print(json.dumps({'total': meta['total'], 'new_voice_chars': meta['new_voice_chars'], 'checked': rinfo['checked'],
                                  'layout_count': rinfo['layout_count'], 'layout_issues': rinfo['layout_issues'][:30]}, ensure_ascii=False, indent=1))
                sys.exit(4 if rinfo['layout_issues'] else 0)
            if o.part is not None:
                render(work, out, meta['total'], o.fps, meta['cover_at'], [], frm=o.frm, to=o.to, part=o.part, draft=o.draft,
                       extras=False, report=work / f'part_{o.part}.json')
                print(f'part {o.part} written')
                return
            rinfo = render(work, out, meta['total'], o.fps, meta['cover_at'], meta['stills'], draft=o.draft)
            report = finish(out, work, meta, rinfo)
        print(json.dumps({k: report[k] for k in ('duration', 'voices', 'checks', 'warnings')}, ensure_ascii=False))
    except SpecError as e:
        print('bad spec:', e, file=sys.stderr)
        sys.exit(2)
    except Credits as e:
        print('out of voice credits:', e, file=sys.stderr)
        sys.exit(3)
    except CheckFailed as e:
        print('held:', e, file=sys.stderr)
        sys.exit(4)
    except (RuntimeError, subprocess.CalledProcessError) as e:
        print('failed:', e, file=sys.stderr)
        sys.exit(4)


if __name__ == '__main__':
    main()
