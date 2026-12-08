#!/usr/bin/env python3
"""Writes engines/song/examples/<gag>.json: one complete, valid spec per gag (the templates Claude copies daily).
Words, pictures and Malayalam meanings come from data/words.json; every word must pass make.py's rules (its picture
names it at a glance, data/picture_words.json, and the app's breakdown has the sound). A gag whose sound has fewer
than 3 such words gets no example (qu: only squid), so the daily plan never picks it. Every lyric line is a sentence
a child can sing (what the letters do is animated, never sung as a stage direction), and every word is sung the same
way ("Ee, ee, bee!"). Run again after changing a template below; it checks every example with make.py."""
import importlib.util, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
WORDS = {w['w']: w for w in json.load(open(os.path.join(ROOT, 'data', 'words.json')))['words'] if w['emoji']}
_s = importlib.util.spec_from_file_location('song_make', os.path.join(HERE, '..', 'make.py'))
MAKE = importlib.util.module_from_spec(_s); _s.loader.exec_module(MAKE)
BLUE, RED, MANGO, TEAL, ROYAL, HIB, LEAF = '#2F6BFF', '#FF3D5F', '#FFC23C', '#0FB5AE', '#7B4BFF', '#FF4F70', '#22B573'
STYLE = ["cheerful children's nursery song", "Indian English female singer", "sweet clear vocal",
         "slow enough that every word is easy to hear", "ukulele", "glockenspiel", "soft handclaps", "simple catchy melody",
         "108 bpm", "bright and playful", "great production quality", "the singer starts on the first beat"]
NEG = ["rap", "heavy drums", "autotune", "distorted", "mumbled lyrics", "male vocal", "long instrumental intro"]
G = {
 'shush': dict(sound='sh', sing='sh', letters=[('s', BLUE), ('h', MANGO)], color=BLUE, worlds=('backwaters', 'kovalam'),
   a="S goes sss, sss, all the day!", b="Baby's sleeping... H says shhh!", ca="S goes", cb="H says", cbs="<S>", extra=[['baby', 'Baby']],
   words=[('ship', 'sea'), ('shell', 'sand'), ('shoe', 'sand'), ('sheep', 'sand'), ('fish', 'jump'), ('brush', 'sand')], end="Fish! Brush! Sh at the end!"),
 'train': dict(sound='ch', sing='ch', letters=[('c', ROYAL), ('h', MANGO)], color=BLUE, worlds=('munnar', 'onam'),
   a="C sees a train come down the way!", b="H is the driver: ch, ch, ch!", ca="C sees", cb="H is", cbs="<S>",
   words=[('chair', 'ground'), ('cheese', 'ground'), ('cherry', 'sky'), ('chick', 'ground'), ('chocolate', 'ground'), ('torch', 'ground')]),
 'shy': dict(sound='th', sing='th', letters=[('t', TEAL), ('h', MANGO)], color=BLUE, worlds=('vallamkali', 'munnar'),
   a="T is shy and hides away.", b="H sticks out its tongue: th, th, th!", ca="T is", cb="H sticks", cbs="<S>",
   words=[('thumb', 'ground'), ('thread', 'ground'), ('feather', 'sky'), ('thermometer', 'ground')]),
 'bell': dict(sound='ng', sing='ng', letters=[('n', HIB), ('g', TEAL)], color=BLUE, worlds=('pooram', 'onam'),
   a="N rings the temple bell today!", b="The bell goes ding, G hums ng, ng!", ca="N rings", cb="The bell", cbs="<S>",
   words=[('ring', 'ground'), ('wing', 'sky'), ('mango', 'ground'), ('kangaroo', 'ground'), ('flamingo', 'ground')], end="Ring! Wing! Ng at the end!"),
 'friends': dict(sound='qu', sing='kw', letters=[('q', ROYAL), ('u', RED)], color=BLUE, worlds=('backwaters', 'kovalam'),
   a="Q looks around: where is U today?", b="Here comes U, and the duck says quack!", ca="Q looks", cb="Here comes", cbs="quack",
   words=[('queen', 'ground'), ('question', 'sky'), ('quiet', 'ground'), ('squid', 'sea')]),
 'hands': dict(sound='ck', sing='k', letters=[('c', ROYAL), ('k', LEAF)], color=BLUE, worlds=('munnar', 'kovalam'), gagWord='duck', gagEmoji='duck',
   a="They hold hands at the end of the day.", b="Put them at the end, and it says duck!", ca="They hold", cb="Put them", cbs="duck",
   words=[('sock', 'sand'), ('clock', 'sky'), ('rock', 'sand'), ('lock', 'sand'), ('rocket', 'sky'), ('duck', 'sea')], end="Sock! Duck! Ck at the end!"),
 'bee': dict(sound='ee', sing='ee', letters=[('e', HIB), ('e', MANGO)], color=RED, worlds=('spice', 'munnar'),
   a="A bee is buzzing in the tree all day.", b="We smile so big and sing a long eee!", ca="A bee", cb="We smile", cbs="<S>",
   words=[('bee', 'sky'), ('tree', 'ground'), ('sheep', 'ground'), ('cheese', 'ground')]),
 'boat': dict(sound='oa', sing='oh', letters=[('o', RED), ('a', MANGO)], color=RED, worlds=('backwaters', 'kovalam'),
   a="O hops in a boat and floats away.", b="Wobble, wobble, O says oh!", ca="O hops", cb="Wobble", cbs="says <S>",
   words=[('boat', 'sea'), ('goat', 'sand'), ('coat', 'sand'), ('soap', 'sand'), ('road', 'sand')]),
 'rain': dict(sound='ai', sing='ay', letters=[('a', RED), ('i', TEAL)], color=RED, worlds=('munnar', 'kovalam'),
   a="Here comes the rain, a rainy day!", b="Drip, drop, the rain on our roof says ay!", ca="Here comes", cb="Drip", cbs="<S>",
   words=[('rain', 'sky'), ('snail', 'sand'), ('train', 'sand'), ('chain', 'sand'), ('paintbrush', 'sand')]),
 'moon': dict(sound='oo', sing='oo', id='oo2', letters=[('o', RED), ('o', ROYAL)], color=RED, worlds=('night', 'night'),
   a="Look up high, the moon is on its way!", b="Round and bright, we say ooo!", ca="Look up", cb="Round", cbs="<S>",
   words=[('moon', 'sky'), ('spoon', 'ground'), ('boot', 'ground'), ('broom', 'ground'), ('balloon', 'sky'), ('scooter', 'ground')]),
 'coconut': dict(sound='ow', sing='ow', letters=[('o', RED), ('w', TEAL)], color=RED, worlds=('kovalam', 'onam'),
   a="Under the palm they like to play.", b="Bonk! A coconut! W says ow!", ca="Under", cb="Bonk", cbs="<S>",
   words=[('cow', 'ground'), ('owl', 'sky'), ('crown', 'ground'), ('flower', 'ground')]),
}
os.makedirs(os.path.join(HERE, '..', 'examples'), exist_ok=True)
bad = 0
for gag, g in G.items():
    L1, L2 = g['letters'][0][0].upper(), g['letters'][1][0].upper()
    S = g['sing']
    ok = [w['w'] for w in MAKE.song_words(g.get('id', g['sound']), g['sound'])]
    ws = [(w, p) for w, p in g['words'] if w in ok]
    out = os.path.join(HERE, '..', 'examples', f'{gag}.json')
    if len(ws) < 3:
        print(f'{gag}: no example, only {len(ok)} word(s) for {g["sound"]} with a picture that names it ({", ".join(ok)})')
        if os.path.exists(out):
            os.remove(out)
        continue
    for w, _ in ws:
        assert w in WORDS, (gag, w)
    lines = []
    pairs = [f"{S.capitalize()}, {S}, {w}!" for w, _ in ws]
    for i in range(0, len(pairs), 2):
        lines.append(' '.join(pairs[i:i + 2]))
    chorus = '[Chorus]\n' + '\n'.join(lines) + ('\n' + g['end'] if g.get('end') else '')
    cues = [['title', f'{L1} and {L2}'], ['answer', '<S>'], ['gagA', g['ca']]] + g.get('extra', []) + [['gagB', g['cb']], ['gagBSound', g['cbs']],
            ['together', f'{L1} and {L2} together'], ['merge', 'say'], ['mergeSound', '<S>']] + \
           [[f'word:{w}', w] for w, _ in ws] + ([['end', 'end']] if g.get('end') else []) + [['recap', f'{L1} and {L2} say'], ['outro', '<S>']]
    spec = {
        'kind': 'song', 'name': f'{g["sound"]}-song', 'sound': g['sound'], 'soundId': g.get('id', g['sound']), 'sing': S,
        'soundColor': g['color'], 'letters': [{'g': l, 'color': c} for l, c in g['letters']], 'gag': gag,
        'worlds': {'intro': g['worlds'][0], 'walk': g['worlds'][1]}, 'returnToIntro': True,
        'words': [{'w': w, 'ml': WORDS[w]['ml'], 'emoji': WORDS[w]['emoji'], 'place': p} for w, p in ws],
        'cues': cues, 'cueOverrides': {},
        'song': {'model_id': 'music_v2_5', 'chunks': [
            {'text': f"[Verse]\n{L1} and {L2}, what do they say? {S.capitalize()}!\n{g['a']}\n{g['b']}\n{L1} and {L2} together say {S}!", 'duration_ms': 11000,
             'positive_styles': STYLE, 'negative_styles': NEG},
            {'text': chorus, 'duration_ms': 9000 if len(ws) >= 5 else 8000, 'positive_styles': ['same singer', 'bouncy chorus', 'handclaps on the beat', 'clear diction'],
             'negative_styles': ['rap', 'mumbled lyrics']},
            {'text': f"[Outro]\n{L1} and {L2} say {S}!", 'duration_ms': 5000, 'positive_styles': ['soft ending', 'music fades gently'], 'negative_styles': []}]},
    }
    for k in ('gagWord', 'gagEmoji'):
        if g.get(k): spec[k] = g[k]
    errs = MAKE.check_spec(spec)
    if errs:
        bad += 1
        print(f'{gag}: BAD EXAMPLE: ' + '; '.join(errs))
    json.dump(spec, open(out, 'w'), ensure_ascii=False, indent=1)
    print(gag, g['sound'], len(ws), 'words')
# one example per song style (engines/song/styles.py), each on a different gag, so every style has a spec that renders:
# examples/style-<style>.json (the daily plan restyles the day's gag example; these are for tests and the README)
sys.path.insert(0, os.path.join(HERE, '..'))
import styles  # noqa: E402
STYLE_GAG = {'clap': 'shush', 'lullaby': 'moon', 'boat': 'boat', 'chant': 'train', 'parade': 'coconut', 'beach': 'bee',
             'count': 'rain', 'carol': 'bell'}
assert set(STYLE_GAG) == set(styles.STYLES), 'every style needs an example'
for style, gag in STYLE_GAG.items():
    ex = json.load(open(os.path.join(HERE, '..', 'examples', f'{gag}.json')))
    spec = styles.restyle(ex, style)
    errs = MAKE.check_spec(spec)
    lo, hi = styles.STYLES[style]['words']
    if not lo <= len(spec['words']) <= hi:
        errs.append(f'{len(spec["words"])} words, the style sings {lo} to {hi}')
    if errs:
        bad += 1
        print(f'style {style}: BAD EXAMPLE: ' + '; '.join(errs))
    json.dump(spec, open(os.path.join(HERE, '..', 'examples', f'style-{style}.json'), 'w'), ensure_ascii=False, indent=1)
    print('style', style, gag, spec['sound'], len(spec['words']), 'words')
sys.exit(1 if bad else 0)
