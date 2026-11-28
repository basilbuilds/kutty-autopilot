#!/usr/bin/env python3
"""The sound game: "Which one starts with sss?" A Kutty Phonics phonics quiz, 15 s for one round, about 25 s for two.

    python3 engines/game/make.py --spec spec.json --out <dir> [--fps 30] [--draft]
    python3 engines/game/make.py --spec spec.json --out <dir> --from 0 --to 8 --part 1     (one part, no sound)
    python3 engines/game/make.py --join <dir>                                               (parts + sound -> video.mp4)

For each round: the question on top, three of the app's pictures on cards, the teacher says the sound twice, a 3-2-1
countdown (parents can pause), then the right card lights up with confetti, the teacher says the word, the sound again
and a word of praise. The end card: icon, name, Free to download, both store badges, the APP ask, trademark lines.
Ported from Kutty Phonics' own reel engine (eng_fon marketing/tools: engine.py, kit.py, reels.py "02 guess the sound").

Speech: pipeline/voice.py (teacher_en = Arun Sir for lang en, teacher_ml = Naina Teacher for lang ml). The sound itself
is spoken from the app's own spelling of it (lib/sounds_say.json, from the app's content source), which both voices read
as the pure sound. Every line is cached in <out>/cache by role and text, so a re-render costs no credits.
Music and effects: lib/synth.py (sine-wave kalimba loop, tick, pop, chime, sparkle). Exit codes: engines/README.md.
"""
import argparse, hashlib, json, os, re, shutil, subprocess, sys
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

# how each sound is written on screen: held sounds stretched, as the app's own reels do ("sss")
DISPLAY = {'s': 'sss', 'm': 'mmm', 'n': 'nnn', 'f': 'fff', 'l': 'lll', 'v': 'vvv', 'z': 'zzz', 'sh': 'shhh', 'h': 'hhh',
           'r': 'rrr', 'th': 'th', 'thv': 'th', 'oo2': 'oo', 'ng': 'ng'}
# sounds the app teaches with different ids but which start a word the same way
SAME = [{'c', 'k', 'ck'}]
# how long a sound may last after its start (the app cuts plosives out of a longer take the same way)
MAX_SND = {'burst': 0.34, 'short': 0.45, 'tail': 0.7, 'trim_r': 0.8, 'recorded': 1.1}
WORLD_THEME = {'backwaters': 'sky', 'munnar': 'sky', 'spice': 'sky', 'vallamkali': 'sky', 'kovalam': 'sunset',
               'pooram': 'sunset', 'onam': 'pookalam', 'kathakali': 'night'}
TXT = {
    'en': {'ask': 'Which picture starts with this sound?', 'praise': ['Well done!', 'Great listening!'],
           'head': "Which one starts<br>with <em class='y'>{d}</em>?", 'free': 'Free to download',
           'premium': 'Worlds 1 and 2 free, Premium unlocks the rest'},
    'ml': {'ask': 'ഈ ശബ്ദത്തിൽ തുടങ്ങുന്ന ചിത്രം ഏതാണ്?', 'praise': ['വളരെ നന്നായി!', 'സൂപ്പർ! ശരിയാണ്.'],
           'head': "ഏതാണ് <span class='y'>{d}</span>-ൽ<br>തുടങ്ങുന്നത്?", 'free': 'സൗജന്യമായി ഡൗൺലോഡ് ചെയ്യാം',
           'premium': '1, 2 ലോകങ്ങൾ സൗജന്യം, ബാക്കി Premium-ൽ'},
}
LEGAL = ('Apple and the Apple logo are trademarks of Apple Inc., registered in the U.S. and other countries. '
         'Google Play and the Google Play logo are trademarks of Google LLC.')


class SpecError(Exception):
    pass


class Credits(Exception):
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


# ---------------------------------------------------------------- the spec

def first_sound(w):
    """The sound a word starts with: from its sound breakdown, else the sound it is the keyword for."""
    if w.get('parts'):
        return w['parts'].split()[0].split('=')[0]
    if w.get('sound'):
        return w['sound']
    return None


def same(a, b):
    return a == b or any(a in g and b in g for g in SAME)


def check_spec(spec):
    warn = []
    if spec.get('kind', 'game') != 'game':
        raise SpecError('kind must be "game"')
    lang = spec.get('lang')
    if lang not in ('en', 'ml'):
        raise SpecError('lang must be "en" or "ml"')
    if spec.get('world') and spec['world'] not in WORLD_THEME:
        raise SpecError(f'unknown world {spec["world"]!r} (one of {", ".join(WORLD_THEME)})')
    rounds = spec.get('rounds') or []
    if not 1 <= len(rounds) <= 2:
        raise SpecError('one or two rounds')
    for k, r in enumerate(rounds):
        s = r.get('sound')
        if s not in SOUNDS:
            raise SpecError(f'round {k + 1}: unknown sound {s!r}')
        if '_' in s:
            raise SpecError(f'round {k + 1}: magic-e sounds ({s}) do not start words; pick another sound')
        ch = r.get('choices') or []
        if len(ch) != 3 or len(set(ch)) != 3:
            raise SpecError(f'round {k + 1}: three different words')
        for w in ch:
            if w not in WORDS:
                raise SpecError(f'round {k + 1}: {w!r} is not one of the app\'s words (data/words.json)')
            if not WORDS[w].get('emoji'):
                raise SpecError(f'round {k + 1}: {w!r} has no picture')
        a = r.get('answer')
        if a not in (0, 1, 2):
            raise SpecError(f'round {k + 1}: answer is 0, 1 or 2')
        for i, w in enumerate(ch):
            fs = first_sound(WORDS[w])
            if fs is None:
                g = SOUNDS[s]['g']
                starts = w.startswith(g)
                warn.append(f'round {k + 1}: {w} has no sound breakdown; judged by its spelling')
            else:
                starts = same(fs, s)
            if i == a and not starts:
                raise SpecError(f'round {k + 1}: the right answer {w!r} does not start with the sound {s} (it starts with {fs})')
            if i != a and starts:
                raise SpecError(f'round {k + 1}: {w!r} also starts with the sound {s}; pick another picture')
    return warn


# ---------------------------------------------------------------- voices

class Voices:
    def __init__(self, out, prefer=None):
        self.dir = out / 'cache'
        self.dir.mkdir(parents=True, exist_ok=True)
        # KUTTY_VOICE_CACHE: a folder GitHub keeps between runs (actions/cache). The teachers' ElevenLabs lines are
        # kept there, so a game's repeating lines (the question, "Well done!", each sound, each word) cost credits once
        self.shared = Path(os.environ['KUTTY_VOICE_CACHE']) if os.environ.get('KUTTY_VOICE_CACHE') else None
        if self.shared:
            self.shared.mkdir(parents=True, exist_ok=True)
        self.engines = []
        self.prefer = prefer

    def line(self, role, text, kind='line', pure=None):
        key = hashlib.sha1(f'{role}|{text}|{kind}|{pure}'.encode()).hexdigest()[:14]
        mp3, js = self.dir / f'{key}.mp3', self.dir / f'{key}.json'
        kept = (self.shared / f'{key}.mp3', self.shared / f'{key}.json') if self.shared and self.prefer != 'gemini' else None
        if not (mp3.exists() and js.exists()) and kept and kept[0].exists() and kept[1].exists():
            shutil.copy(kept[0], mp3); shutil.copy(kept[1], js)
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


# ---------------------------------------------------------------- the timeline

def build_timeline(spec, V):
    lang = spec['lang']
    T = TXT[lang]
    role = 'teacher_en' if lang == 'en' else 'teacher_ml'
    scenes = []
    for k, r in enumerate(spec['rounds']):
        s = r['sound']
        d = DISPLAY.get(s, SOUNDS[s]['g'])
        stext, pure = snd_text(s, lang)
        ask = V.line(role, T['ask'])
        snd = V.line(role, stext, 'snd', pure)
        right = r['choices'][r['answer']]
        word = V.line(role, word_text(right, lang).capitalize() + '!')
        word['show'] = right.capitalize() + '!'
        praise = V.line(role, T['praise'][k % 2])
        rev = [('say', word), ('gap', .2), ('snd', snd), ('gap', .25)]
        if lang == 'ml':
            mean = V.line(role, f'എന്നാൽ {WORDS[right]["ml"]}.')
            rev = [('say', word), ('gap', .15), ('say', mean), ('gap', .2), ('snd', snd), ('gap', .25)]
        rev.append(('say', praise))
        head = T['head'].format(d=esc(d))
        scenes.append({'id': f'ask{k}', 'round': k, 'audio': [('snd', snd), ('gap', .3), ('say', ask), ('gap', .25), ('snd', snd)],
                       'lead': .05 if k == 0 else .35, 'hold': .1, 'enter': 'cut' if k == 0 else 'slide', 'keep': True,
                       'head': head, 'sfx': [(0.3, 'pop', .45), (0.45, 'pop', .45), (0.6, 'pop', .45)] + ([(0.02, 'whoosh', .5)] if k else []),
                       'display': d})
        scenes.append({'id': f'count{k}', 'round': k, 'audio': [('gap', 3.0)], 'lead': 0, 'hold': 0, 'enter': 'cut', 'keep': True,
                       'head': head, 'caps': False, 'sfx': [(j + .02, 'tick', .8) for j in range(3)], 'display': d})
        scenes.append({'id': f'reveal{k}', 'round': k, 'audio': rev, 'lead': .1, 'hold': .55, 'enter': 'cut',
                       'head': f"<em class='y'>{esc(right.capitalize())}!</em>", 'size': 'h1',
                       'sfx': [(0, 'chime', .7), (.05, 'sparkle', .35)], 'bursts': [(.05, 540, 800)], 'display': d})
    scenes.append({'id': 'end', 'round': -1, 'audio': [], 'lead': .25, 'hold': 1.6, 'min': 2.8, 'enter': 'fade', 'caps': False,
                   'sfx': [(0.05, 'sparkle', .45), (.6, 'pop', .4)]})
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
    return scenes, round(t + 0.2, 3)


# ---------------------------------------------------------------- captions

def caption_cues(spec, scenes):
    cues = []
    for sc in scenes:
        if not sc.get('caps', True):
            continue
        for (kind, it), a0 in zip(sc['audio'], sc['at']):
            if kind != 'say':
                continue
            shown = (it.get('show') or it['text']).split()
            ws = it['words']
            if len(ws) != len(shown):          # the voice's words do not line up with the caption: spread them
                d = it['dur'] / max(1, len(shown))
                ws = [{'s': i * d, 'e': (i + 1) * d} for i in range(len(shown))]
            t0 = sc['t0'] + a0
            cues.append([[w, round(t0 + x['s'], 3), round(t0 + x['e'], 3)] for w, x in zip(shown, ws)])
    out = []
    for i, c in enumerate(cues):
        a, b = c[0][1] - 0.05, c[-1][2] + 0.15     # off before the sound's speaker chip comes up in the same place
        if i + 1 < len(cues):
            b = min(b, cues[i + 1][0][1] - 0.05)
        out.append({'a': round(a, 3), 'b': round(b, 3), 'w': c})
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
    'sunset': 'linear-gradient(180deg,#FF8A5B 0%,#FFB86B 45%,#FFE3A3 100%)',
    'night': 'linear-gradient(180deg,#1B1446 0%,#3A2A7A 60%,#6B4FB8 100%)',
    'pookalam': 'radial-gradient(90% 60% at 50% 40%,#FFF6D8 0%,#FFE08A 55%,#FFB547 100%)',
}

CSS = (HERE / 'lib' / 'page.css').read_text()
JS = (HERE / 'lib' / 'page.js').read_text()


BOATS = {'ship', 'ferry', 'sailboat', 'canoe', 'speedboat', 'motor_boat', 'passenger_ship'}


def backdrop(theme, boat=True):
    FERRY = pic('sailboat')   # the ferry picture reads as a ship cut in half at this size (review 2026-11-27)
    stars = ''
    if theme == 'night':
        import random
        r = random.Random(4)
        stars = ''.join(f'<div class="star" style="left:{r.randint(20, 1060)}px;top:{r.randint(40, 1200)}px"></div>' for _ in range(60))
    clouds = '' if theme in ('night', 'pookalam') else ''.join('<div class="cloud"></div>' for _ in range(4))
    water = {'sunset': ('#F7A35C', '#E0794A', '#2CA7B8'), 'night': ('#3B2F7F', '#2A2366', '#22306E')}.get(theme, ('#7CCB8A', '#3DBE6C', '#19B4C6'))
    land = f"""<svg id="land" class="abs" viewBox="0 0 1080 560" preserveAspectRatio="none">
<path d="M0 150 C 160 80 300 100 430 130 C 580 165 700 90 860 100 C 980 108 1040 140 1080 126 V560 H0Z" fill="{water[0]}"/>
<path d="M0 210 C 200 160 380 215 560 198 C 760 180 900 152 1080 190 V560 H0Z" fill="{water[1]}"/>
<rect y="260" width="1080" height="300" fill="{water[2]}"/>
<g id="waves" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="5" stroke-linecap="round">
<path d="M60 330 q 26 -9 52 0 t 52 0"/><path d="M380 372 q 26 -9 52 0 t 52 0"/><path d="M700 320 q 26 -9 52 0 t 52 0"/>
<path d="M930 400 q 26 -9 52 0 t 52 0"/><path d="M180 450 q 26 -9 52 0 t 52 0"/><path d="M560 470 q 26 -9 52 0 t 52 0"/>
<path d="M840 500 q 26 -9 52 0 t 52 0"/></g></svg>
<img class="palm" src="{pic('palm_tree')}" style="left:-30px;width:250px">
<img class="palm" src="{pic('palm_tree')}" style="left:120px;width:170px;bottom:330px">
<img class="palm" src="{pic('palm_tree')}" style="right:-20px;width:230px;bottom:316px">
""" + (f'<img id="boat" class="abs" src="{FERRY}">' if boat else '')
    return stars + clouds + land


def A(at, anim='pop', extra=''):
    return f'data-in="{at:.2f}" data-anim="{anim}" {extra}'


def head_html(text, at, size='h2', anim='slam'):
    return (f'<div class="abs chk" style="left:120px;right:120px;top:322px;text-align:center">'
            f'<{size} {A(at, anim)}>{text}</{size}></div>')


def options_html(words, at, right=None, reveal=None):
    out = []
    for k, w in enumerate(words):
        cls = ''
        if reveal is not None:
            cls = f'data-cls="{reveal:.2f}:{"right" if k == right else "dim"}"'
        tick = ''
        if reveal is not None and k == right:
            tick = (f'<svg class="tick" viewBox="0 0 24 24" {A(reveal, "pop")}><circle cx="12" cy="12" r="12" fill="#22B573"/>'
                    f'<path d="M6.5 12.5l3.6 3.6 7.4-8.2" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>')
        out.append(f'<div class="opt" {A(at + k * .15, "pop", cls)}><img src="{pic(WORDS[w]["emoji"])}">{tick}</div>')
    return f'<div class="abs chk" style="left:0;right:0;top:640px;text-align:center;white-space:nowrap">{"".join(out)}</div>'


def countdown_html(at, n=3):
    return (f'<div class="abs chk" style="left:0;right:0;top:1010px;text-align:center"><div class="count" data-from="{at:.2f}" data-n="{n}">'
            f'<svg viewBox="0 0 210 210"><circle cx="105" cy="105" r="95" fill="#fff" stroke="#E8E4F7" stroke-width="16"/>'
            f'<circle class="ring" cx="105" cy="105" r="95" fill="none" stroke="#FFC23C" stroke-width="16" stroke-linecap="round" '
            f'stroke-dasharray="597" stroke-dashoffset="0"/></svg><b></b></div></div>')


def sound_chip(text, ats):
    # a speaker chip each time the sound plays
    return ''.join(f'<div class="abs chk" style="left:0;right:0;top:1010px;text-align:center"><span class="pill" '
                   f'data-in="{a:.2f}" data-anim="pop" data-out="{b:.2f}">'
                   f'<img src="{pic("speaker_high_volume")}" style="width:80px;vertical-align:middle;margin-right:14px">'
                   f'<b style="font-size:64px;font-family:Andika">{esc(text)}</b></span></div>' for a, b in ats)


def end_html(lang, at=0.0):
    T = TXT[lang]
    apple = uri(ROOT / 'assets' / 'badges' / 'app-store.svg')
    play = uri(ROOT / 'assets' / 'badges' / 'google-play.png')
    pill = 'font-size:34px;padding:10px 26px 6px' if lang == 'ml' else 'font-size:46px;padding:12px 34px'
    rows = [
        f'<img src="{uri(ROOT / "assets" / "icon.png")}" style="width:190px;height:190px;border-radius:44px;box-shadow:0 18px 36px rgba(43,35,80,.32)" {A(at, "pop")}>',
        f'<h2 {A(at + .15, "pop")} style="white-space:nowrap">Kutty Phonics</h2>',
        f'<div lang="ml" {A(at + .25, "pop")} style="font:800 54px/1.3 Baloo;color:#fff;paint-order:stroke fill;-webkit-text-stroke:12px #2B2350;margin-top:-18px">കുട്ടി ഫോണിക്സ്</div>',
        f'<span class="pill mango" style="{pill};white-space:nowrap" {A(at + .4)}>{T["free"]}</span>',
        f'<div {A(at + .5, "fade")} style="font:700 {30 if lang == "ml" else 32}px/1.3 {"Baloo" if lang == "ml" else "Andika"};color:#2B2350;'
        f'background:rgba(255,255,255,.88);border-radius:16px;padding:6px 18px;margin-top:-10px;white-space:nowrap">{T["premium"]}</div>',
        # Apple's badge never moves: the pair only fades in
        f'<div style="white-space:nowrap" {A(at + .6, "fade")}><img src="{apple}" style="height:100px;vertical-align:middle;'
        f'margin-right:22px"><img src="{play}" style="height:100px;vertical-align:middle"></div>',
        f'<span class="pill" lang="ml" style="font-size:40px;padding:12px 28px 8px" {A(at + .85)}><span class="app">APP</span> എന്ന് കമന്റ് ചെയ്യൂ</span>',
        f'<div style="font:600 17px/1.3 Baloo;color:#2B2350;background:rgba(255,255,255,.82);border-radius:12px;'
        f'padding:6px 14px;max-width:696px" {A(at + .6, "fade")}>{LEGAL}</div>',
    ]
    return ('<div class="abs chk" style="left:150px;right:150px;top:300px;display:flex;flex-direction:column;align-items:center;'
            'gap:24px;text-align:center">' + ''.join(rows) + '</div>')


def scene_html(spec, sc):
    if sc['id'] == 'end':
        return end_html(spec['lang'])
    r = spec['rounds'][sc['round']]
    if sc['id'].startswith('ask'):
        snd_at = [(sc['at'][i], sc['ends'][i] + .35) for i, (k, _) in enumerate(sc['audio']) if k == 'snd']
        return head_html(sc['head'], -.25) + options_html(r['choices'], .3) + sound_chip(sc['display'], snd_at)
    if sc['id'].startswith('count'):
        return head_html(sc['head'], -9) + options_html(r['choices'], -9) + countdown_html(0, 3)
    return head_html(sc['head'], 0, size='h1') + options_html(r['choices'], -9, right=r['answer'], reveal=0.0)


def page(spec, scenes, total, caps, fps):
    theme = WORLD_THEME.get(spec.get('world') or 'backwaters', 'sky')
    bursts = [[round(sc['t0'] + a, 3), x, y] for sc in scenes for a, x, y in sc.get('bursts', [])]
    data = {'scenes': [{'id': sc['id'], 't0': sc['t0'], 't1': round(sc['t0'] + sc['len'], 3), 'enter': sc['enter'],
                        'keep': sc.get('keep', False)} for sc in scenes],
            'total': total, 'caps': caps, 'fps': fps, 'bursts': bursts, 'safe': SAFE}
    body = ''.join(f'<div class="scene" id="s-{sc["id"]}">{scene_html(spec, sc)}</div>' for sc in scenes)
    return f"""<!doctype html><html lang="{spec['lang']}"><head><meta charset="utf-8"><style>{fonts_css()}{CSS}
body {{ background:{THEMES[theme]}; }}</style></head><body>
{backdrop(theme, boat=not any(WORDS[w]['emoji'] in BOATS for r in spec['rounds'] for w in r['choices']))}
{body}
<div id="cap"><div class="box"></div></div>
<script>const D = {json.dumps(data, ensure_ascii=False)};
{JS}</script></body></html>"""


# ---------------------------------------------------------------- sound

def make_sfx(out):
    d = out / 'cache' / 'sfx'
    d.mkdir(parents=True, exist_ok=True)
    for name, fn in synth.ALL.items():
        p = d / f'{name}.wav'
        if not p.exists():
            fn(str(p))
    loop = d / 'music_loop.wav'
    if not loop.exists():
        synth.music_loop(str(loop))
    return d


def mix(scenes, total, out, wav):
    """Voice on top, effects beside it, the music ducked under the voice; loudness -14 LUFS, true peak under -1.5 dB."""
    sfx = make_sfx(out)
    voice, fx = [], []
    for sc in scenes:
        for (kind, it), a in zip(sc['audio'], sc['at']):
            if kind in ('say', 'snd'):
                voice.append((sc['t0'] + a, it['mp3'], 1.0))
        fx += [(max(sc['t0'] + a, .04), str(sfx / f'{n}.wav'), v) for a, n, v in sc.get('sfx', [])]
    allin = voice + fx
    inputs, parts = [], []
    for k, (at, f, vol) in enumerate(allin):
        inputs += ['-i', f]
        ms = max(0, int(at * 1000))
        parts.append(f'[{k}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={vol},adelay={ms}|{ms}[a{k}]')
    nv, n = len(voice), len(allin)
    inputs += ['-stream_loop', '-1', '-i', str(sfx / 'music_loop.wav')]
    vmix = ''.join(f'[a{k}]' for k in range(nv))
    graph = ';'.join(parts) + f';{vmix}amix=inputs={nv}:normalize=0,apad,atrim=0:{total}[v];[v]asplit=2[v1][vkey]'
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

def render(work, out, total, fps, cover_at, stills, frm=None, to=None, part=None, draft=False, frames=True, extras=True):
    args = ['node', str(HERE / 'render.mjs'), '--html', str(work / 'page.html'), '--total', str(total), '--fps', str(fps),
            '--cover', f'{cover_at:.3f}', '--cover-out', str(out / 'cover.jpg'), '--stills-dir', str(out / 'stills'),
            '--stills', ','.join(f'{t:.3f}:{name}' for name, t in stills) or '-', '--report', str(work / 'render.json')]
    if draft:
        args += ['--draft']
    if not extras:
        args += ['--no-extras']
    if not frames:
        args += ['--no-frames']
    if part is not None:
        args += ['--from', str(frm), '--to', str(to), '--out', str(out / f'part_{part}.mp4')]
    else:
        args += ['--out', str(work / 'video.mp4')]
    r = subprocess.run(args, cwd=str(ROOT))
    if r.returncode != 0:
        raise RuntimeError('render failed')
    return json.loads((work / 'render.json').read_text())


def mux(video, wav, mp4):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(video), '-i', str(wav), '-map', '0:v', '-map', '1:a', '-c:v', 'copy',
                    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-shortest', '-movflags', '+faststart', str(mp4)], check=True)


def stills_of(scenes):
    out = []
    for sc in scenes:
        t = sc['t0'] + (sc['len'] * (.6 if sc['id'] != 'end' else .8))
        out.append((sc['id'], round(t, 3)))
    return out


def prepare(spec_path, out, fps, prefer=None):
    spec = json.loads(Path(spec_path).read_text())
    warns = check_spec(spec)
    out.mkdir(parents=True, exist_ok=True)
    work = out / 'work'
    work.mkdir(exist_ok=True)
    V = Voices(out, prefer)
    scenes, total = build_timeline(spec, V)
    caps = caption_cues(spec, scenes)
    (work / 'page.html').write_text(page(spec, scenes, total, caps, fps))
    wav = work / 'mix.wav'
    mix(scenes, total, out, wav)
    cover_at = min(1.35, scenes[0]['len'] - .2)
    transcript = []
    for sc in scenes:
        for (kind, it), a, b in zip(sc['audio'], sc['at'], sc['ends']):
            if kind in ('say', 'snd'):
                transcript.append({'who': 'Arun Sir' if spec['lang'] == 'en' else 'Naina Teacher',
                                   'text': it.get('show') or it['text'] if kind == 'say' else f"({sc.get('display')}, the sound)",
                                   'start': round(sc['t0'] + a, 3), 'end': round(sc['t0'] + b, 3)})
    meta = {'spec': spec, 'total': total, 'cover_at': cover_at, 'stills': stills_of(scenes), 'warnings': warns,
            'voices': sorted(set(V.engines)), 'transcript': transcript,
            'scenes': [{'id': sc['id'], 't0': sc['t0'], 'len': sc['len']} for sc in scenes]}
    (work / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1))
    return meta, work


def finish(out, work, meta, rinfo):
    wav = work / 'mix.wav'
    mux(work / 'video.mp4', wav, out / 'video.mp4')
    i, tp = loudness(out / 'video.mp4')
    issues = rinfo.get('safe_issues', [])
    report = {'duration': round(dur(out / 'video.mp4'), 3), 'voices': meta['voices'],
              'checks': {'loudness_lufs': i, 'true_peak_db': tp, 'loudness_ok': abs(i + 14) <= 1 and tp <= -1.0,
                         'safe_area_ok': not issues, 'safe_area_issues': issues, 'words_checked': True},
              'warnings': meta['warnings'] + ([] if abs(i + 14) <= 1 and tp <= -1.0 else [f'loudness {i} LUFS, true peak {tp} dB']),
              'transcript': meta['transcript'], 'render_seconds': rinfo.get('seconds')}
    (out / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=1))
    (work / 'video.mp4').unlink(missing_ok=True)
    return report


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--spec'); a.add_argument('--out'); a.add_argument('--fps', type=int, default=30)
    a.add_argument('--draft', action='store_true'); a.add_argument('--prefer', choices=['elevenlabs', 'gemini'])
    a.add_argument('--from', dest='frm', type=float); a.add_argument('--to', type=float); a.add_argument('--part', type=int)
    a.add_argument('--join')
    o = a.parse_args()
    try:
        if o.join:
            out = Path(o.join); work = out / 'work'
            meta = json.loads((work / 'meta.json').read_text())
            parts = sorted(out.glob('part_*.mp4'), key=lambda p: int(p.stem.split('_')[1]))
            (work / 'parts.txt').write_text(''.join(f"file '{p.resolve()}'\n" for p in parts))
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(work / 'parts.txt'), '-c', 'copy',
                            str(work / 'video.mp4')], check=True)
            rinfo = render(work, out, meta['total'], o.fps, meta['cover_at'], meta['stills'], frames=False)
            report = finish(out, work, meta, rinfo)
            for p in parts:
                p.unlink()
        else:
            if not (o.spec and o.out):
                a.error('--spec and --out')
            out = Path(o.out)
            meta, work = prepare(o.spec, out, o.fps, o.prefer)
            if o.part is not None:
                render(work, out, meta['total'], o.fps, meta['cover_at'], [], frm=o.frm, to=o.to, part=o.part, draft=o.draft, extras=False)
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
    except (RuntimeError, subprocess.CalledProcessError) as e:
        print('failed:', e, file=sys.stderr)
        sys.exit(4)


if __name__ == '__main__':
    main()
