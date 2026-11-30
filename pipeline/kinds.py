"""Plans each kind of video. plan(kind, slot_id, history, feedback) -> (spec, summary, topic)

game   planned in code from the app's own data: one of five formats a day (first sound, odd one out, blend, which
       letter, ending sound; never the same two days running), two rounds, every answer true by the app's own sound
       breakdown (data/words.json parts), checked by the engine's check_spec
song   Claude writes it from a gag example of the day's sound (prompts/write_song.md)
story  Claude writes it from the engine's shot templates and props (prompts/write_story.md, write_story_en.md)

Languages (Bazi 2026-11-30: "malayalam posts are getting more views than english, so keep malayalam for now, later we
can mix"): the game (Naina Teacher) and the story are Malayalam every day. On Instagram the Malayalam games had about
2,600 to 2,850 plays and the English ones 149 and 1,808. MIX = True brings back the 2026-11-29 rule (they alternate by
day, the game Malayalam on 2026-11-29). Songs are unchanged.
"""
import datetime as dt, glob, hashlib, importlib.util, json, os, random, re

import claude

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORDS = json.load(open(os.path.join(ROOT, 'data', 'words.json')))['words']
SOUNDS = {s['id']: s for s in json.load(open(os.path.join(ROOT, 'data', 'sounds.json')))['sounds']}
WORLDS = ['backwaters', 'munnar', 'kovalam', 'spice', 'pooram', 'vallamkali', 'onam']
# The quiz uses only pictures a 3 year old names with that word at a glance: everyday things, no faces, arrows,
# numbers, colours or scenes (the "night" picture is a city with a moon: two right answers), nothing scary or unwell
# (axe, syringe, pill, bone, fire, clown, cockroach...). Review 2026-11-27. No picture with letters on it: "shop" (a
# store with a "24 H" sign) left on 2026-11-30, when the cards got bigger and a game asks for letters.
QUIZ_OK = set('''ant apple bag ball balloon banana bed bee bell bird boat book boot box broom brush bus cake candle cap
car cat chair cheese cherry chick chocolate clock cloud coat coconut coin computer corn cow crab crayon crown cucumber
dog door drum duck egg elephant envelope fan feather fish flag flamingo flower flute fork fox frog gift globe goat grapes
guitar hammer hat hen horse house hut jar jeans jellyfish kangaroo key kite ladder leaf lemon light lion lizard lock mango
milk mirror monkey moon mouse nest nose octopus orange owl ox paintbrush panda parrot pen phone pig plane plug popcorn
purse puzzle rabbit ring robot rock rocket rose school scooter sheep shell ship shirt shoe shorts skate slide snail
snake soap sock spoon squid star sun tent thread thumb tiger tomato toolbox train tree tub turtle umbrella unicorn vest
violin watch watermelon whale window worm yarn yoyo zebra'''.split())
# held sounds first (they play best as a quiz sound); the rest join once a person has listened to them
GAME_SOUNDS = ['s', 'm', 'sh', 'n', 'f', 'l', 'v', 'z', 'th']
# sounds small children mix up: never a wrong answer next to its look-alike (m and n, s and sh...)
CONFUSE = {'m': {'n'}, 'n': {'m', 'ng'}, 's': {'sh', 'z', 'c'}, 'sh': {'s', 'ch'}, 'f': {'v', 'th', 'p'}, 'v': {'f', 'w', 'b'},
           'z': {'s'}, 'th': {'f', 't', 'thv'}, 'l': {'r'}}


def _rng(sid, salt=''):
    return random.Random(int(hashlib.sha256((sid + salt).encode()).hexdigest()[:12], 16))


def _first(w):
    if w.get('parts'):
        return w['parts'].split()[0].split('=')[0]
    return w.get('sound') if w.get('sound') and w['w'].startswith(SOUNDS.get(w.get('sound'), {}).get('g', '#')) else None


LANG_DAY0 = dt.date(2026, 11, 29)   # the game is Malayalam and the story English on this day; both alternate daily


def _day(sid):
    """the slot's day from its id (2026-11-29-0800, or test-20261129-0912-r40); today in India for anything else"""
    m = re.search(r'(\d{4})-?(\d{2})-?(\d{2})', sid)
    if m:
        return dt.date(int(m[1]), int(m[2]), int(m[3]))
    return (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=5, minutes=30)).date()


MIX = False   # Bazi 2026-11-30: Malayalam only for now; True alternates the languages by day again


def game_lang(sid):
    if not MIX:
        return 'ml'
    return 'ml' if (_day(sid) - LANG_DAY0).days % 2 == 0 else 'en'


def story_lang(sid):
    if not MIX:
        return 'ml'
    return 'en' if (_day(sid) - LANG_DAY0).days % 2 == 0 else 'ml'


def _past(hist, kind, n):
    return [h for h in hist if h.get('kind') == kind][-n:]


# ---------------------------------------------------------------- the game
# Five formats, one a day in this order (Bazi 2026-11-30: "every day different types of games"). The day picks it, so
# two days running never share a format and a format comes back after five days; a format used within GAME_GAP days
# (a remade or moved slot) is skipped for the next one in the order. 2026-11-30 was a first-sound game.
GAME_FORMATS = ['first_sound', 'odd_one_out', 'blend', 'which_letter', 'end_sound']
GAME_DAY0 = dt.date(2026, 11, 30)
GAME_GAP = 4
# the scenery of each format (engines/game make.py LOOKS has the same defaults), so the feed changes colour day by day
GAME_WORLD = {'first_sound': 'backwaters', 'odd_one_out': 'kovalam', 'blend': 'munnar', 'which_letter': 'onam',
              'end_sound': 'kathakali'}
# sounds per format, in rotation (each format goes on from its own last game): held sounds first, they play best
ODD_SOUNDS = ['s', 'f', 'b', 'sh', 'c', 'p', 'h', 't']
END_SOUNDS = ['n', 's', 'l', 'm', 'g', 't', 'sh', 'd', 'p']
# the plosives and others that the odd one out and the ending sound also use
CONFUSE.update({'b': {'p', 'd', 'v'}, 'p': {'b', 'f'}, 'c': {'g', 'k', 'ck', 'qu'}, 'h': set(), 't': {'d', 'th', 'ch'},
                'd': {'t', 'b', 'thv'}, 'g': {'c', 'k', 'ck'}})
# what a word may NOT end with next to an ending-sound answer (s and z both hiss; m and n hum...)
CONFUSE_END = {'n': {'m', 'ng'}, 'm': {'n', 'ng'}, 's': {'z', 'x', 'sh', 'ce'}, 'l': {'r', 'le'}, 'g': {'k', 'ck', 'c', 'ng'},
               't': {'d', 'ck', 'k'}, 'sh': {'s', 'ch'}, 'd': {'t'}, 'p': {'b'}}
# letter tiles for "which letter": single consonants and the pairs the app teaches. Never two that look alike side by
# side (b d p, m n h, f t), and never a tile that is a right answer too (c and k)
LETTER_TILES = ['s', 'm', 't', 'p', 'n', 'f', 'b', 'd', 'g', 'h', 'l', 'r', 'c', 'j', 'w', 'sh', 'ch']
LOOKALIKE = [{'b', 'd', 'p'}, {'m', 'n', 'h'}, {'f', 't'}, {'s', 'sh'}, {'c', 'ch'}, {'h', 'sh', 'ch'}]
# sounds a blend bead may hold (said on its own from the app's spelling of it)
BLEND_SOUNDS = set('s t p n m d g c k ck r h b f l j w y x z ch sh th a e i o u oo oo2 ee oa ai igh ar'.split())


def _gfmt(h):
    return (h.get('topic') or {}).get('format') or 'first_sound'


def game_formats(sid, games):
    """the formats to try for this slot, the day's own first"""
    day = _day(sid)
    last = {}
    for h in games:
        d = _day(h['id'])
        if d < day:
            last[_gfmt(h)] = max(last.get(_gfmt(h), d), d)
    i = (day - GAME_DAY0).days % len(GAME_FORMATS)
    order = GAME_FORMATS[i:] + GAME_FORMATS[:i]
    fresh = [f for f in order if f not in last or (day - last[f]).days > GAME_GAP]
    return fresh + [f for f in order if f not in fresh]


def _rotation(games, fmt, sounds):
    """where this format's sound rotation goes on from: after the last sound its own last game used"""
    mine = [h for h in games if _gfmt(h) == fmt]
    last = next((h['topic']['sounds'] for h in reversed(mine) if (h.get('topic') or {}).get('sounds')), None)
    if last and last[-1] in sounds:
        return sounds.index(last[-1]) + 1
    return 2 * len(mine)


def _fresh(ws, used):
    """the words not shown in the last 12 games first (the same word two days running looks lazy)"""
    return [w for w in ws if w['w'] not in used] or ws


def _plan_first_sound(rng, games, used, pics, eng):
    rounds, shown = [], []
    start = _rotation(games, 'first_sound', GAME_SOUNDS)
    for r in range(2):
        snd = GAME_SOUNDS[(start + r) % len(GAME_SOUNDS)]
        g = SOUNDS[snd]['g']
        # the app's own keywords for the sound first (sun, snake, sock...), then its other picture words
        right = [w for w in pics if w['w'] in SOUNDS[snd]['kw'] and _first(w) == snd and w['w'] not in used and w['w'] not in shown]
        right = right or [w for w in pics if _first(w) == snd and w['w'] not in used and w['w'] not in shown]
        right = right or [w for w in pics if _first(w) == snd and w['w'] not in shown]
        wrong = [w for w in pics if _first(w) not in (None, snd) and _first(w) not in CONFUSE.get(snd, ()) and g not in w['w']
                 and w['w'][0] != g[0] and w['w'] not in shown and len(w['w']) <= 7]
        wrong = _fresh(wrong, used)
        a = rng.choice(right)
        b, c = rng.sample(wrong, 2)
        choices = [a, b, c]
        rng.shuffle(choices)
        rounds.append({'sound': snd, 'choices': [w['w'] for w in choices], 'answer': choices.index(a)})
        shown += [w['w'] for w in choices]
    say = '; '.join(f"which one starts with {SOUNDS[r['sound']]['g']}? {', '.join(r['choices'])}: the answer is "
                    f"{r['choices'][r['answer']]}" for r in rounds)
    return rounds, shown, [r['sound'] for r in rounds], 'first sound: ' + say


def _plan_odd_one_out(rng, games, used, pics, eng):
    rounds, shown = [], []
    start = _rotation(games, 'odd_one_out', ODD_SOUNDS)
    sounds = []
    for k in range(len(ODD_SOUNDS)):
        if len(rounds) == 2:
            break
        snd = ODD_SOUNDS[(start + k) % len(ODD_SOUNDS)]
        g = SOUNDS[snd]['g']
        # three that start with the sound AND its letters (the reveal labels them all "s"), one that starts with
        # neither its sound, a look-alike sound, nor its first letter
        avoid = {snd} | CONFUSE.get(snd, set())
        if avoid & {'c', 'k', 'ck'}:
            avoid |= {'c', 'k', 'ck'}
        same = [w for w in pics if w.get('parts') and eng.parts(w['w'])[0] == (snd, g) and w['w'] not in shown]
        odd = [w for w in pics if w.get('parts') and _first(w) not in avoid and not w['w'].startswith(g[0])
               and w['w'] not in shown and len(w['w']) <= 7]
        same, odd = _fresh(same, used), _fresh(odd, used)
        if len(same) < 3 or not odd:
            continue
        kw = [w for w in same if w['w'] in SOUNDS[snd]['kw']]
        three = (kw + rng.sample([w for w in same if w not in kw], max(0, 3 - len(kw))))[:3] if len(kw) < 3 else rng.sample(kw, 3)
        one = rng.choice(odd)
        choices = three + [one]
        rng.shuffle(choices)
        rounds.append({'sound': snd, 'choices': [w['w'] for w in choices], 'answer': choices.index(one)})
        shown += [w['w'] for w in choices]
        sounds.append(snd)
    if len(rounds) < 2:
        raise ValueError('odd one out: not enough words for two rounds')
    say = '; '.join(f"three pictures start with {SOUNDS[r['sound']]['g']}, one does not: {', '.join(r['choices'])}: the odd one is "
                    f"{r['choices'][r['answer']]} (it starts with {_first(next(w for w in pics if w['w'] == r['choices'][r['answer']]))})"
                    for r in rounds)
    return rounds, shown, sounds, 'odd one out: ' + say


def _plan_blend(rng, games, used, pics, eng):
    def ok(w):
        ps = eng.parts(w['w'])
        return eng.spelled(w['w']) and 2 <= len(ps) <= 4 and all(s in BLEND_SOUNDS and s in eng.SAY for s, _ in ps)
    cand = [w for w in pics if w.get('parts') and ok(w)]
    # three-sound words with a short vowel blend best (s-u-n, p-i-g), then the others
    cvc = [w for w in cand if len(eng.parts(w['w'])) == 3 and eng.parts(w['w'])[1][0] in ('a', 'e', 'i', 'o', 'u')]
    pool = _fresh(cvc, used)
    if len(pool) < 2:
        pool = _fresh(cand, used)
    a = rng.choice(pool)
    b = rng.choice([w for w in pool if w is not a and _first(w) != _first(a)] or [w for w in cand if w is not a])
    rounds = [{'word': a['w']}, {'word': b['w']}]
    say = '; '.join(f"the teacher says {'... '.join(g for _, g in eng.parts(r['word']))}... sound by sound (beads), then faster; "
                    f"the child says the word; the answer is {r['word']} (the mystery card turns over)" for r in rounds)
    return rounds, [a['w'], b['w']], [_first(a), _first(b)], 'blend it: ' + say


def _plan_which_letter(rng, games, used, pics, eng):
    def ok(w):
        ps = eng.parts(w['w'])
        if not ps:
            return False
        s, g = ps[0]
        return (w['w'].startswith(g) and g in LETTER_TILES and eng.letter_sound(g) and eng.same(eng.letter_sound(g), s)
                and not SOUNDS[s]['vowel'] and s in eng.SAY)
    cand = _fresh([w for w in pics if ok(w) and len(w['w']) <= 6], used)
    rounds, shown = [], []
    for _ in range(2):
        w = rng.choice([x for x in cand if x['w'] not in shown and _first(x) not in [_first(y) for y in pics if y['w'] in shown]] or cand)
        s, g = eng.parts(w['w'])[0]
        bad = {g} | {x for x in LETTER_TILES if eng.same(eng.letter_sound(x), s) or eng.letter_sound(x) in CONFUSE.get(s, ())}
        bad |= {x for grp in LOOKALIKE if g in grp for x in grp}
        bad |= {x for x in LETTER_TILES if x in w['w']}            # no tile that is in the word at all
        other = [x for x in LETTER_TILES if x not in bad]
        b = rng.choice(other)
        c = rng.choice([x for x in other if x != b and not any(x in grp and b in grp for grp in LOOKALIKE)])
        letters = [g, b, c]
        rng.shuffle(letters)
        rounds.append({'word': w['w'], 'letters': letters, 'answer': letters.index(g)})
        shown.append(w['w'])
    say = '; '.join(f"a picture of {r['word']} and the letter tiles {', '.join(r['letters'])}: {r['word']} starts with "
                    f"{r['letters'][r['answer']]}" for r in rounds)
    return rounds, shown, [eng.parts(r['word'])[0][0] for r in rounds], 'which letter: ' + say


def _plan_end_sound(rng, games, used, pics, eng):
    rounds, shown, sounds = [], [], []
    start = _rotation(games, 'end_sound', END_SOUNDS)
    for k in range(len(END_SOUNDS)):
        if len(rounds) == 2:
            break
        snd = END_SOUNDS[(start + k) % len(END_SOUNDS)]
        avoid = {snd} | CONFUSE_END.get(snd, set())
        right = [w for w in pics if w.get('parts') and eng.last_sound(w['w']) == snd and eng.spelled(w['w'])
                 and len(eng.parts(w['w'])) <= 5 and _first(w) != snd and w['w'] not in shown]
        wrong = [w for w in pics if w.get('parts') and eng.last_sound(w['w']) not in avoid and _first(w) not in avoid
                 and not w['w'].endswith(SOUNDS[snd]['g']) and w['w'] not in shown and len(w['w']) <= 7]
        right, wrong = _fresh(right, used), _fresh(wrong, used)
        if not right or len(wrong) < 2:
            continue
        a = rng.choice(right)
        b, c = rng.sample(wrong, 2)
        choices = [a, b, c]
        rng.shuffle(choices)
        rounds.append({'sound': snd, 'choices': [w['w'] for w in choices], 'answer': choices.index(a)})
        shown += [w['w'] for w in choices]
        sounds.append(snd)
    if len(rounds) < 2:
        raise ValueError('ending sound: not enough words for two rounds')
    say = '; '.join(f"which one ends with {SOUNDS[r['sound']]['g']}? {', '.join(r['choices'])}: the answer is "
                    f"{r['choices'][r['answer']]} ({'-'.join(g for _, g in eng.parts(r['choices'][r['answer']]))})" for r in rounds)
    return rounds, shown, sounds, 'ending sound: ' + say


GAME_PLANS = {'first_sound': _plan_first_sound, 'odd_one_out': _plan_odd_one_out, 'blend': _plan_blend,
              'which_letter': _plan_which_letter, 'end_sound': _plan_end_sound}


def plan_game(sid, hist, feedback=None):
    games = [h for h in _past(hist, 'game', 1000) if h['id'] != sid]   # a remade slot never counts itself
    lang = game_lang(sid)   # by day, not by count: a held game counted twice and repeated a language (2026-11-29)
    used = set()
    for h in games[-12:]:
        used.update((h.get('topic') or {}).get('words', []))
    pics = [w for w in WORDS if w.get('emoji') and w['w'] in QUIZ_OK]
    eng = _engine('game')
    errors = []
    for fmt in game_formats(sid, games):
        rng = _rng(sid, fmt)
        try:
            rounds, shown, sounds, say = GAME_PLANS[fmt](rng, games, used, pics, eng)
            spec = {'kind': 'game', 'format': fmt, 'lang': lang, 'world': GAME_WORLD[fmt], 'rounds': rounds}
            eng.check_spec(spec)   # the engine's own rules (the right word starts with the sound, the others do not...)
        except (ValueError, IndexError, eng.SpecError) as e:
            errors.append(f'{fmt}: {e}')
            continue
        teacher = "Arun Sir's English voice" if lang == 'en' else "Naina Teacher's Malayalam voice"
        summary = f'Sound game ({teacher}), {say}'
        return spec, summary, {'format': fmt, 'sounds': sounds, 'words': shown, 'lang': lang}
    raise RuntimeError('no game format could be planned: ' + '; '.join(errors))


def _engine(kind):
    s = importlib.util.spec_from_file_location(f'engine_{kind}', os.path.join(ROOT, 'engines', kind, 'make.py'))
    m = importlib.util.module_from_spec(s)
    s.loader.exec_module(m)
    return m


def _recent(hist, kind, k=6):
    return json.dumps([h.get('summary', '') for h in hist if h.get('kind') == kind][-k:], ensure_ascii=False)


def _song_words(song, ex):
    """the words a song for this example's sound may use: the sound is in them by the app's own breakdown and their
    picture names them at a glance (data/picture_words.json, the same idea as QUIZ_OK); the engine refuses others"""
    return [{'w': w['w'], 'emoji': w['emoji'], 'ml': w['ml']} for w in song.song_words(ex.get('soundId', ex['sound']), ex['sound'])]


def _validate(kind, spec):
    p = os.path.join(ROOT, 'engines', kind, 'spec.schema.json')
    if os.path.exists(p):
        import jsonschema
        jsonschema.validate(spec, json.load(open(p)))


def _fill(template, values):
    for k, v in values.items():
        template = template.replace('{{' + k + '}}', v)
    return template


def plan_song(sid, hist, feedback=None):
    song = _engine('song')
    exs = [json.load(open(p)) for p in sorted(glob.glob(os.path.join(ROOT, 'engines', 'song', 'examples', '*.json')))]
    # only sounds with at least 3 words whose picture names them (qu has one today: squid)
    exs = [e for e in exs if e.get('sound') and len(_song_words(song, e)) >= 3]
    k = len(_past(hist, 'song', 1000))
    ex = dict(exs[k % len(exs)])
    ex.pop('song_file', None); ex.pop('stt_file', None)
    sound, sid_ = ex['sound'], ex.get('soundId', ex['sound'])
    prompt = _fill(claude.read('prompts/write_song.md'), {
        'topic': f"{sound} ({SOUNDS[sid_]['intro_en']})", 'example': json.dumps(ex, ensure_ascii=False),
        'words': json.dumps(_song_words(song, ex), ensure_ascii=False), 'engine': claude.read('engines/song/README.md')[:8000],
        'recent': _recent(hist, 'song'), 'rules': claude.read('brand/rules.md'), 'feedback': feedback or ''})
    spec = claude.ask_json(prompt)
    # the engine's own rules (words whose picture names them, the hook line, cue phrases in the lyrics): one fix-up
    errs = song.check_spec(spec)
    if errs:
        spec = claude.ask_json(prompt + '\n\nYour spec broke these rules of the engine, fix them and return the whole spec again: ' + '; '.join(errs))
    spec.pop('song_file', None); spec.pop('stt_file', None)
    _validate('song', spec)
    words = ', '.join(w['w'] if isinstance(w, dict) else str(w) for w in spec.get('words', []))
    return spec, f"Sound song for {sound} (gag {spec.get('gag')}): two letters sing their sound, then {words}.", {'sound': sound, 'gag': spec.get('gag')}


# ---------------------------------------------------------------- the story
# A story is about ONE sound, and the only phonics it may claim is what the app's lesson for that sound says (the intro
# and tip lines in data/sounds.json, the Malayalam sound bridge on the lesson screen) plus brand/facts.md. The sounds'
# teacher notes (note_en, note_ml) are background only: the reviewer holds a video that says "Malayalam has no such
# sound" or "classrooms say it like ആ", because brand/facts.md does not say it (review of test-20261127-1727).
# words the app teaches but a marketing story never shows: sharp, medical, scary or creepy pictures (an axe card held
# the story test-20261127-2129 at kid_safe 8). The quiz has its own allow list (QUIZ_OK).
STORY_UNSAFE = set('axe injection syringe pill fire clown bone cockroach shark knife scissors needle gun sword skull ghost'.split())
STORY_WORDS = {w['w']: w for w in WORDS if w.get('emoji') and w['w'] not in STORY_UNSAFE}
# claims a story may not make (they are not in brand/facts.md): (pattern on the show and say text, why)
STORY_CLAIMS = [
    (r'മലയാളത്തിൽ[^.!?]*(ഇല്ല|കൃത്യമ)', 'says Malayalam lacks a sound (a language claim not in brand/facts.md)'),
    (r'(?i)\b(not|no)\b[^.!?]*\bin malayalam\b|\bmalayalam (has|does) no', 'says Malayalam lacks a sound (a language claim not in brand/facts.md)'),
    (r'(?i)ക്ലാസ്|സ്കൂൾ|വിദ്യാലയ|അധ്യാപകർ|ടീച്ചർമാർ|\bclass(room)?s?\b|\bschools?\b', 'talks about classrooms, schools or teachers in general (not in brand/facts.md)'),
    (r'(?i)മലയാളികൾ|\bmalayalis?\b|പലരും|മിക്കവരും|കേരള ഇംഗ്ലീഷ്|\bkerala english\b|പതിവ്', 'says how Malayalis or Kerala usually speak (not in brand/facts.md)'),
    (r'(?i)(?<!kutty )\bphonics\b|(?<!കുട്ടി )ഫോണിക്സ', 'a general claim about phonics (only "Kutty Phonics" may be named)'),
    (r'(?i)\bbest\b|ഏറ്റവും മികച്ച|ദിവസം കൊണ്ട്|ഉറപ്പായും|ഗ്യാരണ്ടി', 'a promise or "best" (brand/rules.md)'),
]
_VIRAMA, _CHILLU = '്', {'ൺ': 'ണ', 'ൻ': 'ന', 'ർ': 'ര', 'ൽ': 'ല', 'ൾ': 'ള', 'ൿ': 'ക'}
_PUNCT = '.,!?…:;"“”\'’()-'


# sounds that share a Malayalam bridge but are two English sounds: the app teaches v and w both with വ്, yet
# "v... watermelon!" is wrong
NOT_SAME = [{'v', 'w'}]


def _same(snd):
    """the sounds that count as this one: the same Malayalam bridge (c, k and ck are all ക്; ai and a_e are എയ്), but
    never a NOT_SAME pair"""
    same = {i for i, s in SOUNDS.items() if s['ml'] == SOUNDS[snd]['ml']}
    for pair in NOT_SAME:
        if snd in pair:
            same -= pair - {snd}
    return same


def _has_sound(w, snd):
    """the app's own breakdown first (parts, first sound), then the letters. Sounds with the same Malayalam bridge are
    one sound here (c, k and ck are all ക്: a story that c and k sound the same is one idea)"""
    same = _same(snd)
    if w.get('parts'):
        return bool(same & {p.split('=')[0] for p in w['parts'].split()})
    if w.get('sound'):
        return w['sound'] in same
    return any(SOUNDS[i]['g'].replace('_', '') in w['w'] for i in same)


def _starts(w, snd):
    """does the word start with the sound (the app's breakdown first, then the letters; same-bridge sounds are one)?"""
    same = _same(snd)
    f = _first(w)
    if f:
        return f in same
    return any(w['w'].startswith(SOUNDS[i]['g'].replace('_', '')) for i in same)


def _start_words(snd):
    return [w['w'] for w in STORY_WORDS.values() if _starts(w, snd)]


def _fits(w, snd):
    """the story's words: they START with the sound when at least two safe app words do (a, p, c...; "cat" has a but
    starts with k, and the review fails "a... cat!"); otherwise (ng, ai, ee, i, u...) they have it somewhere"""
    return _starts(w, snd) if len(_start_words(snd)) >= 2 else _has_sound(w, snd)


# a prop or animal said to talk, sing or open its mouth: the engine's props are still pictures (the cat that "said
# something" with its mouth shut held test-20261127-2129 on the hook)
PROP_ACTS = r'(?i)പറയുന്ന|പറഞ്ഞു(?!ത)|പറഞ്ഞത്|വായ തുറ|പാടുന്ന|പാടി|ചോദിക്കുന്ന|ചോദിച്ചു|വിളിക്കുന്ന|\b(says|said|sings|sang|talks|speaks|asks)\b'
FIRST_CLAIM = r'(?i)ആദ്യ\s*ശബ്ദ|ആദ്യത്തെ\s*ശബ്ദ|തുടങ്ങുന്ന|first sound|starts? with'


_SIGN = lambda ch: '\u0d3e' <= ch <= '\u0d4c' or ch in ('\u0d57', _VIRAMA)   # a vowel sign or the virama: inside a syllable


def _ml_named(text, ml):
    """is the Malayalam name in the text, with its case endings (ആന -> ആനയ്ക്ക്, ഉറുമ്പ് -> ഉറുമ്പിന്, ആപ്പിൾ -> ആപ്പിളിൽ),
    and not just the start of another word (ഇല, a leaf, is not in ഇല്ല)?"""
    if not ml or len(ml) < 2:
        return False
    # (stem, what may follow it: the end of the word, then a new syllable, a vowel sign, or anything)
    forms = [(ml, 'new')]
    if ml[-1] == _VIRAMA:
        forms.append((ml[:-1], 'sign'))
    elif ml[-1] in _CHILLU:
        forms.append((ml[:-1] + _CHILLU[ml[-1]], 'sign'))
    elif ml[-1] == '\u0d02':   # anusvara: മരം -> മരത്തിൽ
        forms.append((ml[:-1] + '\u0d24\u0d4d\u0d24', 'any'))
    for tok in text.split():
        tok = tok.strip(_PUNCT)
        for stem, nxt in forms:
            if not tok.startswith(stem):
                continue
            rest = tok[len(stem):]
            if not rest or nxt == 'any' or (nxt == 'sign') == _SIGN(rest[0]):
                return True
    return False


def _named(text, sound, cands):
    """app words with pictures named in a caption: English words (apple, apple-ലെ) and the Malayalam names of cands"""
    snd = SOUNDS[sound]
    found = {t.lower() for t in re.findall(r'[A-Za-z]+', text)} & set(STORY_WORDS)
    found -= {snd['g'].replace('_', '')}
    return found | {w for w in cands if _ml_named(text, STORY_WORDS[w].get('ml'))}


def _cue_line(c):
    """(line, mid) for a cue: the line it is on and whether it falls inside that line (a word, an end, an offset)"""
    if isinstance(c, dict) and 'line' in c:
        return int(c['line']), bool(c.get('word') or c.get('edge') == 'end' or c.get('offset'))
    m = re.match(r'^L(\d+)(@.+?)?(#\d+)?(!end)?(~[+-]?\d*\.?\d+)?$', c) if isinstance(c, str) else None
    return (int(m[1]), bool(m[2] or m[4] or m[5])) if m else (None, False)


def _prop_word(prop, prop_word):
    """the app word a prop shows: its PROP_WORD entry, or the word on a picture-card standee ("card:thumb", or
    "card:thumb:th" with the letters to colour)"""
    if isinstance(prop, str) and prop.startswith('card:'):
        return prop[5:].split(':')[0]
    return prop_word.get(prop) if prop else None


def _shown(shot, sound, prop_word):
    """the app words a shot shows (props and their words, cards, the keyword on the app screen)"""
    t, p = shot.get('template'), shot.get('params') or {}
    out = set()
    for k in ('prop', 'rider', 'vehicle'):
        out.add(_prop_word(p.get(k), prop_word))
    if isinstance(p.get('with'), dict):
        out.add(_prop_word(p['with'].get('prop'), prop_word))
    for side in ('left', 'right'):
        if isinstance(p.get(side), dict):
            out |= {_prop_word(p[side].get('prop'), prop_word), p[side].get('word')}
    if t == 'show_card' or (t == 'two_shot' and p.get('screen') == 'card' and p.get('mode') == 'show'):
        out.add(p.get('word'))
    lesson = t == 'app_lesson' or (t == 'two_shot' and p.get('screen') == 'lesson' and p.get('mode') == 'show')
    if lesson:
        kw = [k for k in SOUNDS.get(p.get('sound') or sound, SOUNDS[sound])['kw'] if k in STORY_WORDS]
        out |= set(kw[:1])
    if t == 'end_card' and p.get('set') not in (None, 'home'):
        out.add(prop_word.get(p.get('prop', 'sheep')))
    return {w for w in out if w}


def _bridge_tok(tok, sound):
    """one word that is only the lesson's Malayalam sound bridge, once or repeated (ആ..., സ്സ്സ്)"""
    ml = SOUNDS[sound]['ml']
    tok = tok.strip(_PUNCT)
    return bool(tok) and len(tok) % len(ml) == 0 and tok == ml * (len(tok) // len(ml))


def _says_sound(say, sound):
    """the sound said on its own: the lesson's Malayalam sound bridge as a word of its own, once or repeated (ആ..., സ്സ്സ്)"""
    ml = SOUNDS[sound]['ml']
    for tok in say.split():
        tok = tok.strip(_PUNCT)
        if tok and len(tok) % len(ml) == 0 and tok == ml * (len(tok) // len(ml)):
            return True
    return False


def fix_story(spec):
    """what code can fix by itself: em dashes; both teachers on one caption card (split, a still shows one alone)"""
    for l in spec.get('lines', []):
        for k in ('say', 'show'):
            if isinstance(l.get(k), str):
                l[k] = re.sub(r'\s*\u2014\s*', ', ', l[k])
        cards = l.get('cards')
        if cards:
            hit = [i for i, c in enumerate(cards) if re.search(r'Naina|Arun|നൈന|അരുൺ', c)]
            if len(hit) >= 2 and hit[-1] > hit[0]:
                l['cards'] = cards[:hit[0]] + [' '.join(cards[hit[0]:hit[-1] + 1])] + cards[hit[-1] + 1:]
    if isinstance(spec.get('hook'), dict):
        h = spec['hook']
        h['lines'] = [re.sub(r'\s*\u2014\s*', ', ', x) for x in h.get('lines', [])]
        if isinstance(h.get('gold'), str):
            h['gold'] = re.sub(r'\s*\u2014\s*', ', ', h['gold'])
    return spec


def check_story(spec, sound):
    """the story rules code can check (prompts/write_story.md says why): a list of problems, empty when fine"""
    prop_word = _engine('story').PROP_WORD
    lines, shots = spec.get('lines') or [], spec.get('shots') or []
    hook = spec.get('hook') or {}
    hook_text = ' '.join((hook.get('lines') or []) + [hook.get('gold') or ''])
    err = []
    # claims and teachers
    for i, l in enumerate(lines):
        text = f"{l.get('show', '')} {l.get('say', '')}"
        for pat, why in STORY_CLAIMS:
            if re.search(pat, text):
                err.append(f'line {i} ("{l.get("show", "")}") {why}: say only what the lesson lines and brand/facts.md say')
        if bool(re.search(r'Naina|നൈന', text)) != bool(re.search(r'Arun|അരുൺ', text)):
            err.append(f'line {i} names one teacher alone: name Naina Teacher and Arun Sir together, or say "the teacher"')
    for pat, why in STORY_CLAIMS:
        if re.search(pat, hook_text):
            err.append(f'the hook {why}')
    # which lines each shot plays over (a shot that starts inside a line shares that line with the shot before)
    starts = [(0, False)] + [_cue_line(s.get('at')) for s in shots[1:]]
    cover = []
    for j, (a, _) in enumerate(starts):
        if a is None:
            cover.append(None); continue
        nxt = next(((b, mid) for b, mid in starts[j + 1:] if b is not None), None)
        cover.append(range(a, (nxt[0] if nxt[1] else nxt[0] - 1) + 1) if nxt else range(a, len(lines)))
    shown = [_shown(s, sound, prop_word) for s in shots]
    cands = set(prop_word.values()) | set().union(*shown) | set(SOUNDS[sound]['kw'])
    cands &= set(STORY_WORDS)
    named = [_named(l.get('show', ''), sound, cands) for l in lines]
    hook_named = _named(hook_text, sound, cands)
    # the first shot: a prop in a set (the hook headline covers the top third of the frame: the faces in the home shots
    # and the word cards of compare_props sit there; prop_in_world stands its prop below the hook), showing the hook's subject
    if shots and shots[0].get('template') != 'prop_in_world':
        err.append(f'the first shot is {shots[0].get("template")}: make it prop_in_world (the hook headline covers the top of the frame, where the faces of the home shots and the cards of compare_props are)')
    if shots:
        miss = hook_named - shown[0]
        if miss:
            err.append(f'the hook names {", ".join(sorted(miss))} but the first shot does not show it: the first shot must show what the hook is about (shot 0 shows {", ".join(sorted(shown[0])) or "no prop or card"})')
        elif not (hook_named | (named[0] if named else set())) & shown[0] and shown[0]:
            err.append(f'the first shot shows {", ".join(sorted(shown[0]))}, which neither the hook nor line 0 names: the hook and the first picture must be about the same thing')
    # the hook's picture is one of the story's own words: for a, the cat (a inside, k first) was the hook, and a parent
    # heard "a... a..." over it as the cat's sound (test-20261127-2236, both attempts)
    if shots and shown[0]:
        off = sorted(w for w in shown[0] if w in STORY_WORDS and not _fits(STORY_WORDS[w], sound))
        if off:
            fit = [w for w in sorted(set(prop_word.values())) if w in STORY_WORDS and _fits(STORY_WORDS[w], sound)]
            alt = (f'the prop {" or ".join(fit)}' if fit else 'a picture card standee')
            alt += f' (or "prop": "card:<word>" for any of: {", ".join(_start_words(sound)[:6]) if len(_start_words(sound)) >= 2 else "the topic words"})'
            err.append(f'the first shot shows {", ".join(off)}, which does not {"start with" if len(_start_words(sound)) >= 2 else "have"} the sound {SOUNDS[sound]["g"]}: the hook picture must be one of the story\'s words; use {alt}')
    snd = SOUNDS[sound]
    # an English story: English words, and the sound itself in lines of its own written as the lesson's Malayalam sound
    # bridge (the game's English voice says the bare sound from that spelling; an English spelling such as "a..." is
    # read as the letter name)
    if spec.get('lang') == 'en':
        mal = re.compile(r'[\u0D00-\u0D7F]')
        for i, l in enumerate(lines):
            say = re.sub(r'\[[^\]]*\]', ' ', l.get('say', ''))
            if mal.search(say) and not all(_bridge_tok(t, sound) for t in say.split() if t.strip(_PUNCT)):
                err.append(f'line {i} ("{l.get("show", "")}") has Malayalam in say beside other words: this story is in English, so say is '
                           f'English, and the sound itself goes in a line of its own with only the sound bridge ("{snd["ml"]}... {snd["ml"]}...", show "{snd["g"]}... {snd["g"]}...")')
            if mal.search(l.get('show', '')):
                err.append(f'line {i}: show has Malayalam letters, but this story is in English: write the caption in English')
        if mal.search(hook_text):
            err.append('the hook has Malayalam letters, but this story is in English: write the hook in English')
    # the sound said on its own early, so a child hears it before the words
    if not any(_says_sound(l.get('say', ''), sound) for l in lines[:2]):
        err.append(f'line 0 or line 1 must say the sound itself on its own, as the app teaches it: "{snd["ml"]}... {snd["ml"]}..." in say (and "{snd["g"]}... {snd["g"]}..." in show)')
    # one idea: the words in the story have the sound (one mix-up or contrast word may be another)
    used = (set().union(*named, hook_named, *shown) if lines else set()) & set(STORY_WORDS)
    by_start = len(_start_words(sound)) >= 2
    first_words = ', '.join(_start_words(sound))
    how = 'start with' if by_start else 'have'
    other = sorted(w for w in used if not _fits(STORY_WORDS[w], sound))
    if len(other) > 1:
        err.append(f'one idea per story: every word shown or named should {how} the sound {snd["g"]} (one mix-up word may not); these do not: {", ".join(other)}')
    # "a... cat!" and "the first sound of all these is a" hold only for words that start with the sound
    g = re.escape(snd['g'].replace('_', ''))
    for i, l in enumerate(lines):
        show = l.get('show', '')
        for wd in re.findall(rf'(?<![A-Za-z]){g}\s*(?:\.{{2,}}|…)\s*([A-Za-z]+)', show):
            wd = wd.lower()
            if wd in STORY_WORDS and not _fits(STORY_WORDS[wd], sound):
                use = first_words if by_start else 'a word that has it'
                err.append(f'line {i} ("{show}") says "{snd["g"]}... {wd}", but {wd} does not {how} the sound {snd["g"]}: use {use}')
        if re.search(FIRST_CLAIM, f"{show} {l.get('say', '')}"):
            if not by_start:
                err.append(f'line {i} ("{show}") says the words start with {snd["g"]}, but no app words start with it: say they have the sound (in ring, king...), never "first sound"')
            else:
                bad = sorted(w for w in (named[i] | (named[i - 1] if i else set())) if not _starts(STORY_WORDS[w], sound))
                if bad:
                    err.append(f'line {i} ("{show}") says these words start with {snd["g"]}, but {", ".join(bad)} do not: name only {first_words}')
    # words the app has but a story never shows (an axe card failed kid_safe)
    risky = (set().union(*shown) if shown else set()) | {t.lower() for l in lines for t in re.findall(r'[A-Za-z]+', l.get('show', ''))}
    risky &= STORY_UNSAFE
    if risky:
        err.append(f'the story shows or names {", ".join(sorted(risky))}: not for a children\'s video (sharp, medical or scary); use {first_words or "another app word"}')
    # props are still pictures: they never talk, sing or open their mouths
    if re.search(PROP_ACTS, hook_text):
        err.append('the hook says a prop or animal talks or does something, but props are still pictures (no mouth moves): make the hook a surprising picture (a prop where it should not be, a giant one, the wrong card)')
    for i, l in enumerate(lines[:3]):
        if hook_named and (named[i] & hook_named) and re.search(PROP_ACTS, f"{l.get('show', '')} {l.get('say', '')}"):
            err.append(f'line {i} ("{l.get("show", "")}") says the {", ".join(sorted(named[i] & hook_named))} talks or does something, but props are still pictures: only Ammu, Amma and the narrator speak')
    # every word named in a line is on screen while it is said (not the ask at the end); hook words were shown already
    for i, l in enumerate(lines[:-1]):
        js = [j for j, c in enumerate(cover) if c is not None and i in c]
        if not js:
            continue
        seen = set().union(*(shown[j] for j in js))
        miss = named[i] - seen - hook_named
        if miss:
            err.append(f'line {i} ("{l.get("show", "")}") names {", ".join(sorted(miss))} but no shot during it shows it: cue a show_card or a prop on that word, or do not name it')
    # every prop or card on screen belongs to the lines it plays over (or is the hook's subject)
    for j, s in enumerate(shots):
        if cover[j] is None:
            continue
        said = set().union(*(named[i] for i in cover[j] if i < len(lines))) | hook_named
        if cover[j] and min(cover[j]) >= len(lines) - 1:   # under the ask at the end: anything the story is about
            said |= set().union(*named)
        t, p = s.get('template'), s.get('params') or {}
        if t == 'app_lesson':
            # the app screen: the line over it points at what is big on it (the sound, its Malayalam bridge, the keyword)
            kw = set(_shown(s, sound, prop_word))
            pts = any(_says_sound(lines[i].get('say', ''), p.get('sound') or sound) or (named[i] & kw)
                      or re.search(rf'(?<![A-Za-z]){re.escape(SOUNDS.get(p.get("sound"), snd)["g"])}(?![A-Za-z])', lines[i].get('show', ''))
                      for i in cover[j] if i < len(lines))
            if not pts:
                err.append(f'shot {j} (app_lesson): the line over it must point at what the screen shows big: the sound ({snd["ml"]}), the letter {snd["g"]} or the word {", ".join(sorted(kw))}')
            continue
        extra = shown[j] - said
        if extra and t != 'end_card':
            err.append(f'shot {j} ({t}) shows {", ".join(sorted(extra))}, which the lines over it do not name: every prop and card must belong to its line')
    return err


def _story_topic(snd):
    s = SOUNDS[snd]
    words = [w for w in STORY_WORDS.values() if _has_sound(w, snd)]
    first = _start_words(snd)
    props = sorted({w for w in _engine('story').PROP_WORD.values()} & {w['w'] for w in words})
    lead = [w for w in props if w in first] if len(first) >= 2 else props
    return '\n'.join([
        f"The sound: {s['g']} ({'a vowel' if s['vowel'] else 'a consonant'}). Its Malayalam sound bridge (on the lesson screen as \"In Malayalam {s['ml']}\"): {s['ml']}.",
        f"The app's lesson says (Naina Teacher, Malayalam): {s['intro_ml']} (English: {s['intro_en']})",
        f"The lesson's mouth tip: {s['tip_ml']} (English: {s['tip_en']})",
        f"The lesson's keywords: {', '.join(k for k in s['kw'] if k in STORY_WORDS)}.",
        (f"App words that START with this sound (the story's words, and the only ones for \"{s['g']}... word!\" and \"first sound\" lines): {', '.join(first)}."
         if len(first) >= 2 else
         f"No app words start with this sound: the story's words HAVE it ({', '.join(w['w'] for w in words[:40])}); never say \"first sound\" or \"starts with\"."),
        f"Other app words with pictures that have this sound somewhere (not for first-sound lines): {', '.join([w['w'] for w in words if w['w'] not in first][:40])}.",
        f"Props for this sound's words: {', '.join(lead) or 'none yet'}."
        + (f" (Props with the sound only inside, never the hook and never a \"{s['g']}... word!\": {', '.join(w for w in props if w not in lead)}.)" if len(lead) < len(props) else '')
        + f" Any of the story's words can also stand in a set as its app picture card: \"prop\": \"card:<word>\" (prop_in_world,"
        + f" compare_props), e.g. card:{(first or [w['w'] for w in words] or ['word'])[0]}. The hook picture (the first shot's prop) is one of"
        + " these props or a card of one of the story's words, never a prop that only has the sound inside.",
        f"Background only, from the app's teacher notes (NEVER say or caption this; it is not in brand/facts.md): {s.get('note_en', '')}",
    ])


def plan_story(sid, hist, feedback=None):
    sounds = [s['id'] for s in SOUNDS.values() if s.get('note_en')]   # the same rotation as before
    k = len(_past(hist, 'story', 1000))
    sound = sounds[k % len(sounds)]   # the next sound each day, so the English and the Malayalam days never tell the same story
    lang = story_lang(sid)
    topic = _story_topic(sound)
    exs = sorted(glob.glob(os.path.join(ROOT, 'engines', 'story', 'examples', '*.json')))
    ex = json.load(open(exs[0])) if exs else {}
    schema = open(os.path.join(ROOT, 'engines', 'story', 'spec.schema.json')).read()
    readme = claude.read('engines/story/README.md')
    readme = readme[:readme.find('## Framing')] if '## Framing' in readme else readme[:16000]   # templates, props and sets
    prompt = _fill(claude.read('prompts/write_story_en.md' if lang == 'en' else 'prompts/write_story.md'), {
        'topic': topic, 'engine': readme, 'schema': schema[:12000],
        'example': json.dumps(ex, ensure_ascii=False)[:10000],
        'words': json.dumps([{'w': w['w'], 'emoji': w['emoji'], 'ml': w['ml']} for w in STORY_WORDS.values()], ensure_ascii=False),
        'facts': claude.read('brand/facts.md'), 'rules': claude.read('brand/rules.md'), 'recent': _recent(hist, 'story'),
        'feedback': feedback or ''})
    spec = fix_story(claude.ask_json(prompt)); spec['lang'] = lang
    # the rules code can check: two chances to fix them, then the slot fails here instead of after an hour of rendering
    for attempt in range(3):
        errs = check_story(spec, sound)
        if not errs:
            break
        if attempt == 2:
            raise RuntimeError('the story spec broke the story rules three times: ' + '; '.join(errs))
        print('story spec problems:', *errs, sep='\n  ')
        spec = fix_story(claude.ask_json(prompt + '\n\nYour spec broke these story rules. Fix every one and return the whole spec again:\n- ' + '\n- '.join(errs)))
        spec['lang'] = lang
    _validate('story', spec)
    hook = spec.get('hook') or spec.get('hook_headline') or ''
    lines = ' / '.join(l.get('show', '') for l in spec.get('lines', []))
    lname = 'English' if lang == 'en' else 'Malayalam'
    return spec, f"3D story for parents ({lname}) about the sound {SOUNDS[sound]['g']}. Hook: {hook}. Lines: {lines}", {'fact': sound, 'lang': lang}


def plan(kind, sid, hist, feedback=None):
    return {'game': plan_game, 'song': plan_song, 'story': plan_story}[kind](sid, hist, feedback)
