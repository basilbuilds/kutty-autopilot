"""Plans each kind of video. plan(kind, slot_id, history, feedback) -> (spec, summary, topic)

game   planned in code from the app's own data: a rotation of sounds (the held sounds first: they play best), two
       rounds, the right word starts with the sound by the app's sound breakdown, the others share no letters with it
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


def _least_recent(order, sound_of, hist, kind, field, sid):
    """the day's sound: the one in `order` (the rotation from today's place) whose sound this kind used longest ago,
    never-used first, ties in rotation order. A counted rotation alone repeated sounds once slots were filled outside
    it (Bazi's approved songs and stories, 2026-12-01: the planner would have made an ee song the day after the ee
    beach song). A ready slot later in the calendar counts as recent, so the planner does not make it twice."""
    last = {}
    for h in hist:
        t = h.get('topic') if isinstance(h.get('topic'), dict) else {}
        if h.get('kind') == kind and h.get('id') != sid and t.get(field):
            last[t[field]] = max(_day(h['id']), last.get(t[field], dt.date.min))
    return min(order, key=lambda o: last.get(sound_of(o), dt.date.min))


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


def why_stopped(lines):
    """what an engine's output says about why it stopped: its "bad spec:" or "bad cues:" block (the problems are on the
    lines under it), else its lines that say why ("held: ...", "heard as ...", "checks failed: ...", "no clean song
    take"), else its last line"""
    lines = [l.rstrip() for l in lines if l.strip()]
    for k in range(len(lines) - 1, -1, -1):
        if re.match(r'^\s*bad (spec|cues)\b', lines[k]):
            return [l.strip() for l in lines[k:]][:12]
    why = [l.strip() for l in lines if re.search(r'^\s*(held|heard as|no clean)|checks failed|^failed: ', l)]
    return why[-6:] or lines[-1:]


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


def _song_styles():
    s = importlib.util.spec_from_file_location('song_styles', os.path.join(ROOT, 'engines', 'song', 'styles.py'))
    m = importlib.util.module_from_spec(s)
    s.loader.exec_module(m)
    return m


def _song_style(sid, hist, sound, styles):
    """the day's song style (Bazi 2026-11-30: "generate different style of songs"): by the slot's day, never the
    style of the day before, none again within 4 days, and never the style this sound had last time
    (engines/song/styles.py pick). Songs from before the styles had the clap-along's music and look."""
    recent = [(_day(h['id']), (h.get('topic') or {}).get('sound'), (h.get('topic') or {}).get('format') or 'clap')
              for h in hist if h.get('kind') == 'song' and h.get('id') != sid]
    return styles.pick(_day(sid), sound, recent)


def plan_song(sid, hist, feedback=None, style=None, sound=None, retry=None):
    """style and sound are for tests only (the daily run picks both). retry: the slot's attempt before this one
    (daily.py): lines its review failed for phonics ("avoid") must not be sung again"""
    song = _engine('song')
    styles = _song_styles()
    exs = [json.load(open(p)) for p in sorted(glob.glob(os.path.join(ROOT, 'engines', 'song', 'examples', '*.json')))]
    # only the gags' examples (not the style examples), and only sounds with at least 3 words whose picture names
    # them (qu has one today: squid)
    exs = [e for e in exs if e.get('sound') and not e.get('style') and len(_song_words(song, e)) >= 3]
    i = len([h for h in _past(hist, 'song', 1000) if h.get('id') != sid]) % len(exs)
    ex = dict(next(e for e in exs if e['sound'] == sound) if sound else
              _least_recent(exs[i:] + exs[:i], lambda e: e['sound'], hist, 'song', 'sound', sid))
    ex.pop('song_file', None); ex.pop('stt_file', None)
    snd, sid_ = ex['sound'], ex.get('soundId', ex['sound'])
    style = style or _song_style(sid, hist, snd, styles)
    st = styles.STYLES[style]
    ex = styles.restyle(ex, style)
    words = _song_words(song, ex)
    prompt = _fill(claude.read('prompts/write_song.md'), {
        'topic': f"{snd} ({SOUNDS[sid_]['intro_en']})", 'example': json.dumps(ex, ensure_ascii=False),
        'style': f"{style}, {st['name']}: {st['look']}", 'nwords': f"{st['words'][0]} to {st['words'][1]}",
        'chorus': st['chorus'] + (f' (then the line "{st["tail"]}")' if st.get('tail') else '') + (', one word a line' if st['per_line'] == 1 else ', two words a line'),
        'outro': st['outro'],
        'words': json.dumps(words, ensure_ascii=False), 'engine': claude.read('engines/song/README.md')[:9000],
        'recent': _recent(hist, 'song'), 'rules': claude.read('brand/rules.md'), 'feedback': feedback or ''})
    avoid = (retry or {}).get('avoid') or []
    def styled(sp):
        # the music is the style: its chunks' styles are set here, whatever came back, and the chorus is given time
        # for every line Claude wrote (the music model drops lines it has no time for)
        return styles.fit(sp, style)
    spec = styled(claude.ask_json(prompt))
    # the engine's own rules (words whose picture names them, the hook line, cue phrases in the lyrics, true spelling
    # claims) and the lines the last review failed: two fix-ups, each checked again
    for attempt in range(3):
        errs = song.check_spec(spec) + _style_errors(spec, st) + _repeated(song, spec, avoid)
        if not errs or attempt == 2:
            break
        print('song spec problems:', *errs, sep='\n  ')
        spec = styled(claude.ask_json(prompt + '\n\nYour spec broke these rules, fix them and return the whole spec again:\n- ' + '\n- '.join(errs)))
    spec.pop('song_file', None); spec.pop('stt_file', None)
    _validate('song', spec)
    words = ', '.join(w['w'] if isinstance(w, dict) else str(w) for w in spec.get('words', []))
    return spec, f"Sound song for {snd} ({st['name']}, gag {spec.get('gag')}): two letters sing their sound, then {words}.", \
        {'sound': snd, 'gag': spec.get('gag'), 'format': style}


def _words_of(text):
    return re.findall(r"[a-z]+", text.lower())


def _similar(a, b):
    """how alike two lines are (0 to 1), word by word; a short line is matched against the best stretch of a longer one
    (the reviewer quotes part of a line, or what speech-to-text heard: "after do" for "after du" is 0.875, a new line
    about the same thing, "Put them at the end, and it says duck!", 0.7)"""
    import difflib
    wa, wb = _words_of(a), _words_of(b)
    if not wa or not wb:
        return 0.0
    if len(wa) > len(wb):
        wa, wb = wb, wa
    return max(difflib.SequenceMatcher(None, wa, wb[k:k + len(wa)]).ratio() for k in range(len(wb) - len(wa) + 1))


QUOTED = re.compile(r'"([^"]+)"|\u201c([^\u201d]+)\u201d|\u2018([^\u2019]+)\u2019|(?<![A-Za-z])\'([^\']+?)\'(?![A-Za-z])')
FIXED_CUES = ('title', 'together', 'recap', 'outro')   # the style's own lines: the hook, the "together" line, the outro


def flagged_lines(kind, spec, verdict):
    """the song's own lines (not the hook, the "together" line or the outro, which every song of the style sings) that
    the review quoted in a phonics problem: the written line, matched to what the reviewer quoted (it reads what
    speech-to-text heard, "after do" for "after du"). The next attempt may not sing them again (2026-12-08: the ck
    song failed twice on the same line)."""
    if kind != 'song' or not spec.get('song'):
        return []
    song = _engine('song')
    lines = song.lyric_lines(spec)
    try:
        lyr, at, _ = song.cuesmod.locate(spec)
        fixed = {lyr[at[c][0]]['line'] for c in FIXED_CUES if c in at}
    except (KeyError, TypeError, AttributeError, IndexError):
        fixed = set()
    if lines:
        fixed.add(len(lines) - 1)   # the outro's line
    out = []
    for p in verdict.get('problems') or []:
        if not re.search(r'phonic', p, re.I):
            continue
        for m in QUOTED.finditer(p):
            q = next(g for g in m.groups() if g)
            if len(_words_of(q)) < 3:
                continue
            best = max(range(len(lines)), key=lambda k: _similar(q, lines[k]), default=None)
            if best is not None and best not in fixed and _similar(q, lines[best]) >= 0.75 and lines[best] not in out:
                out.append(lines[best])
    return out


def _same_line(a, b):
    """the same line again, word for word or nearly ("after do" for "after du", a word added): 0.8 or more of the words
    in order. A new line about the same thing ("Put them at the end, and it says duck!") is 0.7."""
    import difflib
    return difflib.SequenceMatcher(None, _words_of(a), _words_of(b)).ratio() >= 0.8


def _repeated(song, spec, avoid):
    """lines of the new spec that sing a line the last review failed for phonics again"""
    errs = []
    for ln in song.lyric_lines(spec):
        for a in avoid:
            if _same_line(ln, a):
                errs.append(f'"{ln}" is the line the last review failed for phonics ("{a}"): write a new line, whole words and a true claim')
    return errs


def _style_errors(spec, st):
    """the style's own shape: its number of words and its three chunks"""
    errs = []
    lo, hi = st['words']
    if not lo <= len(spec.get('words', [])) <= hi:
        errs.append(f'this style sings {lo} to {hi} words')
    if len((spec.get('song') or {}).get('chunks') or []) != 3:
        errs.append('keep the three chunks of the example (verse, chorus, outro)')
    return errs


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
        out |= {p['word']} if t == 'app_lesson' and p.get('word') else set(kw[:1])
    if t == 'end_card' and p.get('set') not in (None, 'home'):
        out.add(prop_word.get(p.get('prop', 'sheep')))
    # the formats' own shots (engines/story/src/formats.js)
    if t in ('riddle', 'mystery'):
        out.add(p.get('word'))
    for key in ('items', 'racers'):
        for it in p.get(key) or []:
            if isinstance(it, dict):
                out |= {_prop_word(it.get('prop'), prop_word), it.get('word')}
    for key in ('from', 'to'):
        if isinstance(p.get(key), dict):
            out |= {_prop_word(p[key].get('prop'), prop_word), p[key].get('word')}
    return {w for w in out if w}


# the shots that can carry the hook headline (they frame what they are about below it): the first shot is one of these
HOOK_SHOTS = {'prop_in_world', 'riddle', 'hunt', 'magic', 'race', 'mystery'}
_REVEAL = {'hunt', 'race', 'mystery', 'magic', 'riddle'}   # shots that end on their payoff (engines/story make.py REVEAL_SHOTS)
PEOPLE_SHOTS = {'face_react', 'show_card', 'two_shot'}   # the templates that draw Amma, Papa or Ammu (none since 2026-12-11)
# first shots that show more than the hook's one subject (the three hidden things, two racers, the word before and after)
MULTI_SHOTS = {'hunt', 'magic', 'race'}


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


def _lesson_word(spec):
    """the app screen's word card shows a word the story says (Bazi 2026-11-30: the screen showed "insect" in a story
    about fish and ship): the lesson's own keyword when the story names one, else the first story word with the sound
    that a line names. A writer's own choice stays when the story says it."""
    lines = spec.get('lines') or []
    said = ' '.join(l.get('show', '') for l in lines)
    named = [t.lower() for t in re.findall(r'[A-Za-z]+', said)]
    for sh in spec.get('shots') or []:
        if sh.get('template') != 'app_lesson':
            continue
        p = sh.setdefault('params', {})
        snd = p.get('sound')
        if snd not in SOUNDS:
            continue
        if p.get('word') in named and p.get('word') in STORY_WORDS:
            continue
        kw = [k for k in SOUNDS[snd]['kw'] if k in STORY_WORDS and k in named]
        own = [w for w in named if w in STORY_WORDS and _has_sound(STORY_WORDS[w], snd)]
        pick = (kw or own or [None])[0]
        if pick:
            p['word'] = pick
        else:
            p.pop('word', None)


CARD_MAX = 50   # letters a caption card may have: two rows of the caption band (index.html); longer ones took three


def _chunks(words):
    """the engine's own card split (story.js): up to 3 words or 24 letters a card, a new card after ! ? : or a full stop"""
    out, cur = [], []
    for w in words:
        t = ' '.join(cur + [w])
        if cur and (len(cur) >= 3 or len(t) > 24):
            out.append(' '.join(cur)); cur = []
        cur.append(w)
        if re.search(r'[!?:]$|[^.]\.$', w) or (w.endswith(',') and len(cur) >= 2):
            out.append(' '.join(cur)); cur = []
    out += [' '.join(cur)] if cur else []
    for j in range(1, len(out)):   # a lone word never stands on a card of its own after a full card
        a, b = out[j - 1].split(), out[j].split()
        if len(b) == 1 and len(a) >= 3 and not re.search(r'[!?:.,…]$', a[-1]):
            out[j - 1], out[j] = ' '.join(a[:-1]), a[-1] + ' ' + out[j]
    return out


def fix_story(spec):
    """what code can fix by itself: em dashes; both teachers on one caption card (split, a still shows one alone)"""
    for l in spec.get('lines', []):
        for k in ('say', 'show'):
            if isinstance(l.get(k), str):
                l[k] = re.sub(r'\s*\u2014\s*', ', ', l[k])
        # a line naming both teachers gets its cards here: the teachers on one card, the rest split as the engine does
        # (left to the engine, "Naina | Teacher-ഉം" could be cut apart, or the whole line made one three-row card)
        ws = (l.get('show') or '').split()
        hit = [i for i, w in enumerate(ws) if re.search(r'Naina|Arun|നൈന|അരുൺ', w)]
        if len(hit) >= 2 and (not l.get('cards') or any(len(c) > CARD_MAX for c in l['cards'])):
            i0, i1 = hit[0], hit[-1]
            while i1 + 1 < len(ws) and re.match(r'^(Teacher|Sir|ടീച്ചർ|സാർ)', ws[i1 + 1]):
                i1 += 1
            if i1 + 1 < len(ws) and re.match(r'^(മലയാളത്തിലും|ഇംഗ്ലീഷിലും|in|and)$', ws[i1 + 1]):
                i1 += 1
            l['cards'] = _chunks(ws[:i0]) + [' '.join(ws[i0:i1 + 1])] + _chunks(ws[i1 + 1:])
        cards = l.get('cards')
        if cards:
            hit = [i for i, c in enumerate(cards) if re.search(r'Naina|Arun|നൈന|അരുൺ', c)]
            if len(hit) >= 2 and hit[-1] > hit[0]:
                l['cards'] = cards[:hit[0]] + [' '.join(cards[hit[0]:hit[-1] + 1])] + cards[hit[-1] + 1:]
    _lesson_word(spec)
    # the payoff breathes: a reveal shot's last find (the hunt's third thing, the race's winner, the riddle's answer) came
    # 0.9 s before the cut in the hunt test of 2026-12-11; the line it is said in gets a 0.7 s pause after it
    shots = spec.get('shots') or []
    if shots and isinstance(shots[0], dict) and shots[0].get('template') in _REVEAL:
        p0 = shots[0].get('params') or {}
        cues = [p0.get(k) for k in ('reveal_at', 'win_at', 'swap_at')] + [(it or {}).get('at') for it in p0.get('items') or []]
        idx = [n for n in (_cue_line(c)[0] for c in cues if c) if n is not None]
        lines = spec.get('lines') or []
        if idx and max(idx) < len(lines) - 1:
            l = lines[max(idx)]
            if isinstance(l, dict) and float(l.get('gap') or 0) < 0.7:
                l['gap'] = 0.7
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
    # no people (Bazi 2026-12-11): every story of 8 to 10 Dec was held for the 3D people (half-shut eyes, a head on the
    # body like a helmet, stiff tube arms, smeared clothes; visuals 4 to 5). The approved octopus riddle had none: the
    # things, animals, picture cards and the app screen tell the story, and the narrator and Ammu speak over them.
    # The night porch (dark, its pillar cut a card on 10 Dec) is only for the Christmas story with the star lantern.
    for j, sh in enumerate(shots):
        t, p = sh.get('template'), sh.get('params') or {}
        if t in PEOPLE_SHOTS or (t == 'end_card' and p.get('set', 'home') == 'home'):
            err.append(f'shot {j} ({t}{" at home" if t == "end_card" else ""}) shows people, and stories have no people: '
                       'use prop_in_world (a prop can wave or tilt its head), compare_props, payoff, end_card outdoors or '
                       'the format\'s own shot, and let the narrator or Ammu\'s voice say the line over it')
        if p.get('set') == 'porch' and not p.get('festive'):
            err.append(f'shot {j} ({t}) is on the porch: the porch is only for the Christmas story (festive true); use the '
                       'garden, the sea or the night garden')
    for i, l in enumerate(lines):
        if l.get('who') not in (None, 'narr', 'ammu'):
            err.append(f'line {i} is spoken by {l.get("who")}: with no people on screen only the narrator ("narr") and '
                       'Ammu ("ammu", heard as a voice) speak')
    # every caption card fits two rows of the caption band
    for i, l in enumerate(lines):
        for c in l.get('cards') or []:
            if len(c) > CARD_MAX:
                err.append(f'line {i}: the caption card "{c}" is too long for two rows ({len(c)} letters, {CARD_MAX} at most): shorten the line or split it into cards (both teachers stay on one card)')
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
    # "ai ഉള്ള മൂന്നെണ്ണം എവിടെ?!" (the hunt test of 2026-12-11): a parent reads a bare "ai" as AI, next to the platforms'
    # AI label. The hook asks about the things without the sound's letters (the counter and the voice give the sound)
    if re.search(r'(?<![A-Za-z])[Aa][Ii](?![A-Za-z])', hook_text):
        err.append('the hook writes "ai", which a parent reads as "AI": ask without the letters ("മൂന്നെണ്ണം എവിടെ?!", "ഇത് ആരാ?!")')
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
    t0 = shots[0].get('template') if shots else None
    if shots and t0 not in HOOK_SHOTS:
        err.append(f'the first shot is {t0}: make it prop_in_world or the format\'s own shot (the hook headline covers the top of the frame, where the faces of the home shots and the cards of compare_props are)')
    # the lines the first shot plays over (the formats' first shots run over several lines)
    first_said = set().union(*(named[i] for i in (cover[0] or range(1)) if i < len(named))) if named and cover else set()
    if shots:
        miss = hook_named - shown[0]
        if miss:
            err.append(f'the hook names {", ".join(sorted(miss))} but the first shot does not show it: the first shot must show what the hook is about (shot 0 shows {", ".join(sorted(shown[0])) or "no prop or card"})')
        elif not (hook_named | first_said) & shown[0] and shown[0]:
            err.append(f'the first shot shows {", ".join(sorted(shown[0]))}, which neither the hook nor its lines name: the hook and the first picture must be about the same thing')
    # the hook's picture is one of the story's own words: for a, the cat (a inside, k first) was the hook, and a parent
    # heard "a... a..." over it as the cat's sound (test-20261127-2236, both attempts). A race or a magic letter shows the
    # story's one other word beside it (the other racer, the word before the change): one of its words must fit.
    if shots and shown[0]:
        off = sorted(w for w in shown[0] if w in STORY_WORDS and not _fits(STORY_WORDS[w], sound))
        if off and t0 in MULTI_SHOTS and [w for w in shown[0] if w in STORY_WORDS and _fits(STORY_WORDS[w], sound)]:
            off = []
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
            unsaid = kw - set().union(*named) if named else kw
            if unsaid:
                err.append(f'shot {j} (app_lesson) shows the word {", ".join(sorted(unsaid))} on its word card, but no line says it: give params.word a word the story says')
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


# ---------------------------------------------------------------- story formats (Bazi 2026-11-30: "every day the same
# type of story: an animal, a kid, its sound. Bring different types of stories every day"). Each format is a different
# shape: what the viewer sees and does, who acts, where and when. plan_story picks the day's format from the slot's day
# (a fixed daily rotation from FORMAT_DAY0), skipping a format the day's sound cannot carry and any format used in the
# 4 days before, and records it in the topic (topic["format"]). The writer gets the format's own shape and shot list
# (FORMAT_SHAPES) and its own example spec (engines/story/examples/<format>.json).
FORMAT_DAY0 = dt.date(2026, 12, 1)
FORMAT_ORDER = ['riddle', 'hunt', 'race', 'mixup', 'mystery', 'magic', 'bedtime']
FORMAT_NAMES = {'riddle': 'Riddle: what is it?', 'hunt': 'Treasure hunt', 'race': 'Race', 'mixup': 'Mix-up comedy',
                'mystery': 'Mystery: who left these prints?', 'magic': 'Magic letter', 'bedtime': 'Bedtime under the moon',
                'festival': 'Christmas season'}
FESTIVE_WORDS = ['star', 'bell', 'cake', 'candle', 'gift', 'tree']   # the app's Christmas season words
WALKERS = {'sheep', 'cat', 'dog', 'cow', 'duck', 'hen', 'elephant', 'ant', 'pig', 'parrot', 'rabbit', 'zebra'}   # leave paw prints


def _festive_season(day):
    """the app's Christmas season, 15 December to 5 January"""
    return (day.month == 12 and day.day >= 15) or (day.month == 1 and day.day <= 5)


def _pictured(snd):
    """the story words with the sound whose picture a child names at a glance (the quiz's list, or a 3D prop)"""
    props = set(_engine('story').PROP_WORD.values())
    return [w for w in STORY_WORDS if _fits(STORY_WORDS[w], snd) and (w in QUIZ_OK or w in props)]


def _props_for(snd):
    """the 3D props whose word is one of the story's words"""
    pw = _engine('story').PROP_WORD
    return sorted(p for p, w in pw.items() if w in STORY_WORDS and _fits(STORY_WORDS[w], snd))


def _one_letter(a, b):
    if a == b or abs(len(a) - len(b)) > 1:
        return False
    if len(a) == len(b):
        return sum(x != y for x, y in zip(a, b)) == 1
    if len(a) > len(b):
        a, b = b, a
    return any(b[:i] + b[i + 1:] == a for i in range(len(b)))


def _magic_pairs(snd):
    """(from, to): one letter changes a pictured word without the sound into a pictured story word (hat -> cat)"""
    props = set(_engine('story').PROP_WORD.values())
    pic = {w for w in STORY_WORDS if w in QUIZ_OK or w in props}
    to = _pictured(snd)
    return sorted((a, b) for b in to for a in pic if len(a) >= 3 and not _has_sound(STORY_WORDS[a], snd) and _one_letter(a, b))


def format_fits(fmt, snd, day=None):
    """None when the day's sound can carry the format, else why not"""
    if fmt == 'hunt' and len(_pictured(snd)) < 3:
        return 'fewer than three pictured words with the sound'
    if fmt == 'magic' and not _magic_pairs(snd):
        return 'no one-letter word pair'
    if fmt == 'mystery' and not (set(_props_for(snd)) & WALKERS):
        return 'no animal prop with the sound that walks'
    if fmt == 'race' and not [p for p in _props_for(snd) if p != 'coconut_tree']:
        return 'no 3D prop with the sound'
    if fmt == 'festival' and not (day and _festive_season(day) and [w for w in FESTIVE_WORDS if w in STORY_WORDS and _fits(STORY_WORDS[w], snd)]):
        return 'not the Christmas season, or no Christmas word with the sound'
    if not _pictured(snd) and not _props_for(snd):
        return 'no pictured word with the sound'
    return None


def story_format(sid, hist, snd, skip=()):
    """the day's format: the rotation's format for the slot's day, or the next one in the rotation that the sound can
    carry and that no story in the 4 days before used (so two days in a row never share one, and none comes back
    within 4 days). In the Christmas season the festival story comes first whenever it can. skip: formats this slot
    already tried and could not lay out (the next one is picked the same way; 'mixup' fits every sound)."""
    day = _day(sid)
    recent, last = set(), {}
    for h in hist:
        if h.get('kind') != 'story' or h.get('id') == sid or not isinstance(h.get('topic'), dict) or not h['topic'].get('format'):
            continue
        d = (day - _day(h['id'])).days
        if d >= 1:
            last[h['topic']['format']] = min(d, last.get(h['topic']['format'], 999))
            if d <= 4:
                recent.add(h['topic']['format'])
    i = (day - FORMAT_DAY0).days % len(FORMAT_ORDER)
    order = FORMAT_ORDER[i:] + FORMAT_ORDER[:i]
    if _festive_season(day):
        order = ['festival'] + order
    order = [f for f in order if f not in skip]
    for f in order:
        if f not in recent and not format_fits(f, snd, day):
            return f
    # every format the sound can carry was used in the last 4 days (a sound with few pictured words): the one used
    # longest ago, never yesterday's when another fits
    fits = [f for f in order if not format_fits(f, snd, day)]
    if fits:
        return max(fits, key=lambda f: (last.get(f, 999) > 1, last.get(f, 999)))
    return 'mixup'


FORMAT_SHAPES = {
    'riddle': """RIDDLE: WHAT IS IT? The narrator asks a riddle about a thing shown as a dark silhouette with a question mark;
two clues, the first is the sound itself; Ammu guesses; the thing lights up in its own colours and its word card pops up.
Lines (6 or 7): L0 the narrator asks "ഇത് ആരാണ്?" or "ഇത് എന്താണ്?" (the hook headline asks the same: "ഇത് ആരാ?!").
L1 the first clue is the sound on its own ("ഇതിന്റെ ശബ്ദം: ഓ... ഓ..."). L2 a picture clue in a few words, true to the
app's picture (what it looks like: colour, shape, legs, where it lives). L3 Ammu guesses the word, happy ("octopus!").
L4 the app line. L5 Ammu or the narrator says the sound and the word again ("ഓ... octopus!"). L6 the ask.
Shots: riddle (first shot, the hook over it; params prop = the answer's 3D prop (or "card:<word>" when it has none), word, mark, clue_at = [the cue of L1, the
cue of L2], reveal_at = the answer word in L3) covering L0 to L3 (after the reveal the thing is in colour with its card); app_lesson at L4; prop_in_world (the same
prop, its own set, camera hero, wave on its word) at L5, under the end card. No people: Ammu is a voice. The riddle is told about the thing (third person): the thing never speaks.""",
    'hunt': """TREASURE HUNT. Ammu finds three things that have the sound, hidden in bushes in the garden, one by one: each
jumps out on its word and a counter at the top fills.
Lines (6 or 7): L0 Ammu starts the hunt ("നിധി വേട്ട! ഈ ശബ്ദമുള്ള മൂന്ന് സാധനങ്ങൾ എവിടെ?") and the hook asks
"മൂന്നെണ്ണം എവിടെ?!" (it names none of the three). L1 the sound on its own ("ഓ... ഓ..."). L2 "ഒന്ന്: <word 1>!" L3
"രണ്ട്: <word 2>!" L4 "മൂന്ന്: <word 3>!" (each line names its thing in English in show). L5 the app line. L6 the ask.
Shots: hunt (first shot; params sound, set garden or night, items: three {prop, word, mark, at}, each "at" the
cue of its word in L2, L3, L4) covering L0 to L4; app_lesson at L5; under the end card at L6 a prop_in_world of one of the
three (camera wide). Use 3D props where the topic lists them, picture cards ("card:<word>") for the rest.""",
    'race': """RACE. Two things race toward us down the garden path (or across the sea); the one whose word has the sound
wins a trophy. Exactly one racer's word has the sound; the other is the story's one other word.
Lines (5 or 6): L0 the narrator announces the race ("bus-ഉം van-ഉം തമ്മിൽ ഓട്ടമത്സരം!"), the hook asks
"ആര് ജയിക്കും?!". L1 the sound on its own and the rule ("ബ്... ബ്... ഈ ശബ്ദമുള്ളത് ജയിക്കും!"). L2 the winner: "<word>
ജയിച്ചു! ബ്... <word>!" L3 Ammu cheers (a short line, her voice). L4 the app line. L5 the ask.
Shots: race (first shot; params set garden, or sea for things that float, racers: [{prop, word, mark}, {prop, word}],
winner = the index of the racer with the sound, go_at = L0 a little after its start ("L0~0.3"), win_at = the cue of
"ജയിച്ചു!" in L2) covering L0 to L3 (the trophy over the winner while Ammu cheers); app_lesson at L4;
prop_in_world of the winner (camera hero) at L5 under the end card. Racers are 3D props (vehicles race on the path, ships
and boats and fish on the sea).""",
    'mixup': """MIX-UP COMEDY. One wrong sound changes the word and something funny happens: Ammu asks for one thing with the
wrong sound (or sees the wrong thing) and the other turns up; the right sound fixes it.
Lines (6 or 7): L0 Ammu says the mixed-up word over the funny picture (the hook names that picture). L1 the sound on its
own, clearly (the narrator). L2 the two words side by side: the wrong one turns into the right one on its word
(compare_props morph). L3 Ammu says "അയ്യോ!" or laughs (one short line, her voice). L4 the app line. L5 Ammu says it
right ("ഷ്... ship!"). L6 the ask.
Shots: prop_in_world (the hook picture, set garden or sea) at L0; compare_props (left = the wrong thing, right = the
right one, morph_at on the right word, the cards on their words, set garden or sea) at L1 or L2, running on through L3;
app_lesson at L4; payoff or prop_in_world with the right thing at L5. One mix-up word only.""",
    'mystery': """MYSTERY: WHO LEFT THESE PRINTS? Paw prints cross the garden to a bush; Ammu is the detective; the sound is
the clue; who left them peeks over the bush, then hops out and its card pops up.
Lines (5 or 6): L0 Ammu: "അമ്മേ! ഈ കാൽപ്പാടുകൾ ആരുടേതാ?" and the hook asks "ആരുടെ കാൽപ്പാടുകൾ?!" (it names no
animal). L1 a sound from behind the bush, the sound on its own ("ഡ്... ഡ്...") as the clue. L2 the reveal: Ammu names it
("dog! ഡ്... dog!"). L3 Ammu, one short happy line (or skip it). L4 the app line. L5 the ask.
Shots: mystery (first shot; params prop = an animal prop that walks, word, mark, set garden or night, prints_at = "L0~0.2",
peek_at = the cue of L1, reveal_at = the animal's word in L2) covering L0 to L3 (the animal out
in front with its card); app_lesson at L4; prop_in_world (the same animal, camera hero, wave on its word) at L5.""",
    'magic': """MAGIC LETTER. A magic letter flies into a word card: one letter changes, so the word and the thing change too
(hat becomes cat). The new letter is today's sound. The first word is the story's one other word.
Lines (6 or 7): L0 Ammu or the narrator names the first thing ("ഒരു hat!"), the hook asks "ഒരക്ഷരം മാറിയാൽ?!". L1 the
magic letter comes: the sound on its own ("ക്... ക്... ഒരു മാജിക് അക്ഷരം!"). L2 the change: "h പോയി, c വന്നു: cat!"
L3 Ammu laughs ("hat ഇപ്പോൾ cat!"). L4 the app line. L5 Ammu says the sound and the new word ("ക്... cat!"). L6 the ask.
Shots: magic (first shot; params from = {prop, word}, to = {prop, word, mark}, swap_at = the cue of the new word in L2,
letter = the new letter) covering L0 to L3 (the new thing and its card while Ammu laughs); app_lesson at L4;
prop_in_world of the new thing at L5. Use a pair from the list below exactly.""",
    'bedtime': """BEDTIME UNDER THE MOON. A calm night story: the narrator tells it softly at bedtime; the things with the sound are asleep in
the moonlit garden (eyes shut, a little zzz). Slow, soft and warm; no jokes.
Lines (6 or 7): L0 the narrator, softly: who is asleep in the garden (the hook names that sleeping thing:
"<thing> ഉറങ്ങിയോ?!"). L1 the sound on its own, softly ("ഷ്... ഷ്..."). L2 the two sleeping words side by side. L3 Ammu,
sleepy and happy (one short line). L4 the app line. L5 a good-night line with the sound and a word ("ശുഭരാത്രി, sheep!").
L6 the ask.
Shots: prop_in_world (set night, sleep true, the hook picture) covering L0 and L1; compare_props (set night, sleep
true) at L2, running on through L3; app_lesson at L4; end_card (set night, the
prop, sleep true) at L5 under the end card.""",
    'festival': """CHRISTMAS SEASON (the app has a Christmas season, 15 December to 5 January). A warm Christmas evening on
the porch with the star lantern up; one of the app's Christmas words that has the sound is the star of the story.
Lines (6 or 7): L0 Ammu sees the Christmas thing (the hook names it). L1 the sound on its own. L2 two words with the sound
side by side (the Christmas word and one more). L3 Ammu, one short happy line (her voice). L4 the app line. L5 Ammu says the
sound and the Christmas word. L6 the ask.
Shots: prop_in_world (set porch, festive true, the Christmas word as "card:<word>") covering L0 and L1; compare_props
(set porch, festive true) at L2, running on through L3; app_lesson at L4; end_card (set porch, festive true) at L5.
Say nothing about Christmas in the app beyond "Kutty Phonics-ൽ ഒരു Christmas season ഉണ്ട്" if you mention it at all.""",
}


def _format_brief(fmt, snd):
    """the day's format for the writer: its shape and shot list, and the words it can use"""
    out = [f"Today's format: {FORMAT_NAMES[fmt]}.", FORMAT_SHAPES[fmt],
           'No people on screen (Bazi 2026-12-11): never face_react, show_card, two_shot or an end_card at home. The '
           'things, animals, cards and the app screen carry the story; only the narrator ("narr") and Ammu ("ammu", '
           'a voice over the things) speak. A prop can wave or tilt its head on a line.']
    pics, props = _pictured(snd), _props_for(snd)
    out.append(f"Pictured words with the sound: {', '.join(pics) or 'none'}. 3D props for them: {', '.join(props) or 'none (use card:<word>)'}.")
    if fmt == 'magic':
        out.append('One-letter pairs for today (from -> to; use one exactly): ' + '; '.join(f'{a} -> {b}' for a, b in _magic_pairs(snd)[:8])
                   + '. A word without a 3D prop stands as its picture card: "prop": "card:<word>".')
    if fmt == 'mystery':
        out.append(f"Animals that can leave the prints: {', '.join(sorted(set(props) & WALKERS))}.")
    if fmt == 'festival':
        out.append(f"Christmas words with the sound: {', '.join(w for w in FESTIVE_WORDS if w in STORY_WORDS and _fits(STORY_WORDS[w], snd))}.")
    return '\n'.join(out)


# what each format's spec must hold (check_story adds these): the format's own shot, its set
FORMAT_SHOT = {'riddle': 'riddle', 'hunt': 'hunt', 'race': 'race', 'mystery': 'mystery', 'magic': 'magic'}


def check_format(spec, fmt):
    shots = spec.get('shots') or []
    ts = [s.get('template') for s in shots]
    err = []
    if fmt in FORMAT_SHOT and FORMAT_SHOT[fmt] not in ts:
        err.append(f'today\'s format is {FORMAT_NAMES[fmt]}: the story needs a {FORMAT_SHOT[fmt]} shot (see the format above)')
    if fmt in FORMAT_SHOT and ts and ts[0] != FORMAT_SHOT[fmt]:
        err.append(f'today\'s format is {FORMAT_NAMES[fmt]}: the first shot is the {FORMAT_SHOT[fmt]} shot (the hook goes over it)')
    if fmt == 'mixup' and not any(s.get('template') == 'compare_props' and (s.get('params') or {}).get('morph_at') for s in shots):
        err.append('a mix-up story turns the wrong thing into the right one: a compare_props shot with morph_at')
    if fmt == 'bedtime' and not any((s.get('params') or {}).get('set') == 'night' for s in shots):
        err.append('a bedtime story happens at night: use set "night" for the outdoor shots (sleep true)')
    if fmt == 'festival' and not any((s.get('params') or {}).get('festive') for s in shots):
        err.append('the Christmas story is on the porch with the star lantern: set "porch" and festive true')
    if 'app_lesson' not in ts:
        err.append('every story has one app_lesson shot (the app line)')
    return err


LAYOUT_HELP = ('The engine\'s layout check (a dry run of your spec with silent voices) held it for these problems. '
               'A caption that takes 3 rows: give that line shorter "cards" or a shorter line (both teachers stay on one card: '
               '"Naina Teacher മലയാളത്തിലും Arun Sir ഇംഗ്ലീഷിലും" fits two rows). A prop, card or picture outside the safe area '
               'or cut by the frame: use a 3D prop from the library instead of a picture card, or another shot. Text on a '
               'face, a card or a prop: move that line to another shot. Keep everything else that was fine')


def story_layout(spec):
    """the story engine's own layout check of this spec with silent voices (make.py --check-layout: no voice calls, no
    render, seconds): its problems, empty when it passes. The story of 2026-12-08 was voiced and held twice for two layout
    problems the writer never heard about; now they go back to the writer before any credits are spent. When the check
    cannot run here (no browser), it says nothing: the render runs the same check and daily.py passes its reasons on."""
    import subprocess, sys, tempfile
    with tempfile.TemporaryDirectory() as d:
        sp, out = os.path.join(d, 'spec.json'), os.path.join(d, 'out')
        json.dump(spec, open(sp, 'w'), ensure_ascii=False)
        try:
            r = subprocess.run([sys.executable, os.path.join(ROOT, 'engines', 'story', 'make.py'), '--spec', sp, '--out', out,
                                '--check-layout'], cwd=ROOT, capture_output=True, text=True, timeout=900)
        except (OSError, subprocess.TimeoutExpired) as e:
            print(f'story layout check could not run: {e}')
            return []
        rep = os.path.join(out, 'report.json')
        if r.returncode == 4 and os.path.exists(rep):
            return json.load(open(rep)).get('warnings') or ['the layout check failed']
        if r.returncode == 2:   # the engine refused the spec (a cue on no spoken word...): the writer can fix that
            return why_stopped((r.stdout + '\n' + r.stderr).splitlines())
        if r.returncode:
            print(f'story layout check could not run (exit {r.returncode}): {(r.stderr or r.stdout)[-300:]}')
        return []


def _write_story(prompt, sound, fmt, lang):
    """Claude writes the story; code checks it, then the engine's layout check: two chances to fix what they find.
    Returns (spec, rule problems, layout problems)."""
    spec = fix_story(claude.ask_json(prompt)); spec['lang'] = lang
    errs, lay = [], []
    for attempt in range(3):
        errs = check_story(spec, sound) + check_format(spec, fmt)
        lay = [] if errs else story_layout(spec)
        if not errs and not lay:
            break
        if attempt == 2:
            break
        if errs:
            print('story spec problems:', *errs, sep='\n  ')
            ask = 'Your spec broke these story rules. Fix every one and return the whole spec again:\n- ' + '\n- '.join(errs)
        else:
            print('story layout problems:', *lay, sep='\n  ')
            ask = LAYOUT_HELP + '. Return the whole spec again:\n- ' + '\n- '.join(lay)
        spec = fix_story(claude.ask_json(prompt + '\n\n' + ask))
        spec['lang'] = lang
    return spec, errs, lay


def plan_story(sid, hist, feedback=None, retry=None):
    """retry: the slot's attempt before this one (daily.py), {"topic", "render": exit code}: a format whose render the
    layout check held is not tried again for this slot"""
    sounds = [s['id'] for s in SOUNDS.values() if s.get('note_en')]   # the same rotation as before
    k = len([h for h in _past(hist, 'story', 1000) if h.get('id') != sid])   # a remade slot never counts itself
    i = k % len(sounds)   # the next sound each day, so the English and the Malayalam days never tell the same story
    sound = _least_recent(sounds[i:] + sounds[:i], lambda s: s, hist, 'story', 'fact', sid)
    lang = story_lang(sid)
    skip = set()
    if retry and retry.get('render') == 4 and (retry.get('topic') or {}).get('format'):
        skip.add(retry['topic']['format'])
    topic = _story_topic(sound)
    schema = open(os.path.join(ROOT, 'engines', 'story', 'spec.schema.json')).read()
    readme = claude.read('engines/story/README.md')
    readme = readme[:readme.find('## Framing')] if '## Framing' in readme else readme[:24000]   # templates, props and sets
    # the day's format, then (when the writer could not lay it out in three tries) the next one: a different plan
    for n in range(2):
        fmt = story_format(sid, hist, sound, skip)
        ex_path = os.path.join(ROOT, 'engines', 'story', 'examples', f'{fmt}.json')
        if not os.path.exists(ex_path):
            ex_path = os.path.join(ROOT, 'engines', 'story', 'examples', 'cat_kite.json')
        ex = json.load(open(ex_path))
        prompt = _fill(claude.read('prompts/write_story_en.md' if lang == 'en' else 'prompts/write_story.md'), {
            'topic': topic, 'format': _format_brief(fmt, sound), 'engine': readme, 'schema': schema[:16000],
            'example': json.dumps(ex, ensure_ascii=False)[:12000],
            'words': json.dumps([{'w': w['w'], 'emoji': w['emoji'], 'ml': w['ml']} for w in STORY_WORDS.values()], ensure_ascii=False),
            'facts': claude.read('brand/facts.md'), 'rules': claude.read('brand/rules.md'), 'recent': _recent(hist, 'story'),
            'feedback': feedback or ''})
        spec, errs, lay = _write_story(prompt, sound, fmt, lang)
        if not errs and not lay:
            break
        if n == 0 and story_format(sid, hist, sound, skip | {fmt}) != fmt:
            print(f'story: {FORMAT_NAMES[fmt]} could not be laid out or written by the rules in three tries: another format')
            skip.add(fmt)
            continue
        break
    # the rules code can check: the slot fails here instead of after an hour of rendering
    if errs:
        raise RuntimeError('the story spec broke the story rules three times: ' + '; '.join(errs))
    if lay:   # the render holds it again and daily.py's next attempt gets the reasons and another format
        print('story: the layout check still fails; the render will say so:', *lay, sep='\n  ')
    _validate('story', spec)
    hook = spec.get('hook') or spec.get('hook_headline') or ''
    lines = ' / '.join(l.get('show', '') for l in spec.get('lines', []))
    lname = 'English' if lang == 'en' else 'Malayalam'
    return spec, f"3D story for parents ({lname}, {FORMAT_NAMES[fmt]}) about the sound {SOUNDS[sound]['g']}. Hook: {hook}. Lines: {lines}", {'fact': sound, 'lang': lang, 'format': fmt}


def plan(kind, sid, hist, feedback=None, retry=None):
    """retry: what happened to the slot's attempt before this one (daily.py): its topic and spec, and its render exit
    code or its review. The song and the story use it to change what failed; the game is planned the same way again."""
    if kind == 'game':
        return plan_game(sid, hist, feedback)
    return {'song': plan_song, 'story': plan_story}[kind](sid, hist, feedback, retry=retry)
