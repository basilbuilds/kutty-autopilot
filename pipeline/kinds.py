"""Plans each kind of video. plan(kind, slot_id, history, feedback) -> (spec, summary, topic)

game   planned in code from the app's own data: a rotation of sounds (the held sounds first: they play best), two
       rounds, the right word starts with the sound by the app's sound breakdown, the others share no letters with it
song   Claude writes it from a gag example of the day's sound (prompts/write_song.md)
story  Claude writes it from the engine's shot templates and props (prompts/write_story.md)
"""
import glob, hashlib, importlib.util, json, os, random

import claude

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORDS = json.load(open(os.path.join(ROOT, 'data', 'words.json')))['words']
SOUNDS = {s['id']: s for s in json.load(open(os.path.join(ROOT, 'data', 'sounds.json')))['sounds']}
WORLDS = ['backwaters', 'munnar', 'kovalam', 'spice', 'pooram', 'vallamkali', 'onam']
# The quiz uses only pictures a 3 year old names with that word at a glance: everyday things, no faces, arrows,
# numbers, colours or scenes (the "night" picture is a city with a moon: two right answers), nothing scary or unwell
# (axe, syringe, pill, bone, fire, clown, cockroach...). Review 2026-11-27.
QUIZ_OK = set('''ant apple bag ball balloon banana bed bee bell bird boat book boot box broom brush bus cake candle cap
car cat chair cheese cherry chick chocolate clock cloud coat coconut coin computer corn cow crab crayon crown cucumber
dog door drum duck egg elephant envelope fan feather fish flag flamingo flower flute fork fox frog gift globe goat grapes
guitar hammer hat hen horse house hut jar jeans jellyfish kangaroo key kite ladder leaf lemon light lion lizard lock mango
milk mirror monkey moon mouse nest nose octopus orange owl ox paintbrush panda parrot pen phone pig plane plug popcorn
purse puzzle rabbit ring robot rock rocket rose school scooter sheep shell ship shirt shoe shop shorts skate slide snail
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


def _past(hist, kind, n):
    return [h for h in hist if h.get('kind') == kind][-n:]


def plan_game(sid, hist, feedback=None):
    games = _past(hist, 'game', 1000)
    k = len(games)
    lang = 'en' if k % 2 == 0 else 'ml'
    rng = _rng(sid)
    used = set()
    for h in games[-12:]:
        used.update((h.get('topic') or {}).get('words', []))
    pics = [w for w in WORDS if w.get('emoji') and w['w'] in QUIZ_OK]
    rounds, words_used = [], []
    for r in range(2):
        snd = GAME_SOUNDS[(2 * k + r) % len(GAME_SOUNDS)]
        g = SOUNDS[snd]['g']
        # the app's own keywords for the sound first (sun, snake, sock...), then its other picture words
        right = [w for w in pics if w['w'] in SOUNDS[snd]['kw'] and _first(w) == snd and w['w'] not in used and w['w'] not in words_used]
        right = right or [w for w in pics if _first(w) == snd and w['w'] not in used and w['w'] not in words_used]
        if not right:
            right = [w for w in pics if _first(w) == snd]
        wrong = [w for w in pics if _first(w) not in (None, snd) and _first(w) not in CONFUSE.get(snd, ()) and g not in w['w'] and w['w'][0] != g[0]
                 and w['w'] not in used and w['w'] not in words_used and len(w['w']) <= 7]
        a = rng.choice(right)
        b, c = rng.sample(wrong, 2)
        choices = [a, b, c]
        rng.shuffle(choices)
        rounds.append({'sound': snd, 'choices': [w['w'] for w in choices], 'answer': choices.index(a)})
        words_used += [w['w'] for w in choices]
    spec = {'kind': 'game', 'lang': lang, 'world': WORLDS[k % len(WORLDS)], 'rounds': rounds}
    _engine('game').check_spec(spec)   # the engine's own rules (right word starts with the sound, the others do not)
    teacher = "Arun Sir's English voice" if lang == 'en' else "Naina Teacher's Malayalam voice"
    summary = f'Sound game ({teacher}): ' + '; '.join(
        f"which one starts with {SOUNDS[r['sound']]['g']}? {', '.join(r['choices'])}: the answer is {r['choices'][r['answer']]}" for r in rounds)
    return spec, summary, {'sounds': [r['sound'] for r in rounds], 'words': words_used, 'lang': lang}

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


def _story_topics():
    return [f"{s['id']} ({s['g']}): {s['note_en']} Keywords: {', '.join(s['kw'])}. Malayalam note: {s['note_ml']}"
            for s in SOUNDS.values() if s.get('note_en')]


def plan_story(sid, hist, feedback=None):
    topics = _story_topics()
    k = len(_past(hist, 'story', 1000))
    topic = topics[k % len(topics)]
    exs = sorted(glob.glob(os.path.join(ROOT, 'engines', 'story', 'examples', '*.json')))
    ex = json.load(open(exs[0])) if exs else {}
    schema = open(os.path.join(ROOT, 'engines', 'story', 'spec.schema.json')).read()
    prompt = _fill(claude.read('prompts/write_story.md'), {
        'topic': topic, 'engine': claude.read('engines/story/README.md')[:14000], 'schema': schema[:10000],
        'example': json.dumps(ex, ensure_ascii=False)[:10000],
        'words': json.dumps([{'w': w['w'], 'emoji': w['emoji'], 'ml': w['ml']} for w in WORDS if w.get('emoji')], ensure_ascii=False),
        'facts': claude.read('brand/facts.md'), 'rules': claude.read('brand/rules.md'), 'recent': _recent(hist, 'story'),
        'feedback': feedback or ''})
    spec = claude.ask_json(prompt)
    _validate('story', spec)
    hook = spec.get('hook') or spec.get('hook_headline') or ''
    lines = ' / '.join(l.get('show', '') for l in spec.get('lines', []))
    return spec, f"3D story for parents. Hook: {hook}. Lines: {lines}", {'fact': topic.split(' ')[0]}


def plan(kind, sid, hist, feedback=None):
    return {'game': plan_game, 'song': plan_song, 'story': plan_story}[kind](sid, hist, feedback)
