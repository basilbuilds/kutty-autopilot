"""The song styles: what makes each day's song clearly different (Bazi 2026-11-30: "generate different style of songs").

A style is the music (genre, tempo, instruments, voice: the composition plan's positive and negative styles), the
song's shape (the chorus pattern and the outro) AND the look (the world, how each word's picture appears, how the
letters move, the scenery). The verse is the same in every style (the hook line, the gag's two lines, "<L1> and <L2>
together say <sound>!"): the hook keeps its 3 second promise and the gag keeps its story.

engines/song/engine/src/styles.js draws each style; this file writes its music and lyrics. plan_song
(pipeline/kinds.py) picks the day's style with pick(); restyle() turns a gag's example spec into that style's
example for Claude to copy; tools/make_examples.py writes one example per style.
"""
import datetime as dt

# The rotation, in order. Each style has:
#   name      what a person calls it
#   look      one line for Claude and the README (what the viewer sees)
#   walk      the world after the gag (the gag keeps its own world first)
#   words     how many picture words (min, max): 4 in every style since 2026-12-11 (a fifth line was dropped by the
#             singer on 10 Dec and a middle one on 11 Dec; 4 lines also make an even 2 by 2 recap)
#   chunks    the verse's ms, the chorus's ms per sung line, the outro's ms. The chorus grows with its lines: the music
#             model drops lines it has no time for (2026-11-30: 5 lines in 11 s lost one; the lullaby at 72 bpm lost three)
#   music     positive and negative styles for the verse; the chorus and outro add theirs ("same singer" first)
#   chorus    the chorus pattern: how each word is sung ({S} the sound capitalised, {s} the sound, {w} the word,
#             {n} the word's number in words, {tag} a short tag Claude writes, one per word)
#   per_line  words per chorus line (2: "Sh, sh, ship! Sh, sh, shell!"; 1: one word a line)
#   tail      an optional last chorus line (no cue; sung after the words)
#   outro     the outro line ({L1} {L2} the letters capitalised); it holds the "recap" and "outro" cue phrases
#   season    (start, end) as (month, day): only in that season (the app's Christmas season, 15 Dec to 5 Jan)
#   settle    seconds after a word is sung until its picture has settled (the reviewer's still is taken then)
STYLES = {
    'clap': dict(
        name='Clap-along pop', walk='kovalam', words=(4, 4), chunks=(10500, 2300, 4500),
        look='upbeat pop: the letters walk and hop through a sunny world past each word in a white circle, clapping hands pop on every word, confetti on the recap',
        music=(["upbeat children's pop song", "Indian English female singer", "sweet clear vocal",
                "a group of children sings along on the chorus", "handclaps on every beat", "ukulele", "glockenspiel",
                "bouncy bass", "120 bpm", "bright and happy", "every word easy to hear", "great production quality",
                "the singer starts on the first beat"],
               ["rap", "autotune", "distorted", "mumbled lyrics", "male vocal", "long instrumental intro", "slow"]),
        chorus_music=(["same singer", "children clap and sing along", "bouncy chorus", "clear diction"], ["rap", "mumbled lyrics"]),
        chorus='{S}, {s}, {w}!', per_line=2, tail='Clap your hands and sing with me!',
        outro='{L1} and {L2} say {s}!'),
    'lullaby': dict(
        # 88 bpm and longer chunks: at 72 bpm in 12 s the music model dropped whole lines, the hook among them
        # (2026-11-30: it began with the third line)
        name='Moonlight lullaby', walk='night', words=(4, 4), chunks=(14000, 3250, 5000), settle=0.7,
        look='a night-time lullaby: moon and stars, the letters sway slowly hand in hand, each word rises in a glowing bubble in the middle of the sky, sleepy eyes at the end',
        music=(["gentle lullaby for small children", "Indian English female singer", "soft warm vocal", "music box",
                "soft piano", "celesta", "88 bpm", "calm and dreamy", "every lyric line sung, in order, clearly",
                "great production quality", "the singer starts on the first beat"],
               ["drums", "loud", "fast", "rap", "autotune", "male vocal", "long instrumental intro", "mumbled lyrics"]),
        chorus_music=(["same singer", "soft and gentle", "music box", "every word sung clearly"], ["drums", "fast", "mumbled lyrics"]),
        chorus='{S}, {s}, {w}, {tag}.', per_line=1, tags=['sleep tight', 'close your eyes', 'stars so bright', 'sweet dreams'],
        outro='Goodnight! {L1} and {L2} say {s}.'),
    'boat': dict(
        name='Vallam kali boat song', walk='vallamkali', words=(4, 4), chunks=(10500, 2500, 4500),
        look='a Kerala boat-race song: the letters ride a snake boat (chundan vallam) down a wide river and paddle on the beat, each word pops up in a white circle, left and right in turn',
        music=(["Kerala boat race song for children", "vanchipattu rowing rhythm", "chenda drum", "handclaps",
                "a lead female singer sings each line and a group of children answers", "108 bpm",
                "joyful festival energy", "clear Indian English vocal", "every word easy to hear",
                "great production quality", "the singer starts on the first beat"],
               ["rap", "autotune", "electronic", "mumbled lyrics", "long instrumental intro", "male vocal"]),
        chorus_music=(["same singer", "the children answer every line", "chenda drum and claps", "clear diction"], ["rap", "mumbled lyrics"]),
        # "Thei, thei, thei" (the boat song's own refrain) came back as "A-A, day": in a phonics song it sounds like
        # the ai sound, and the model lost three words around it (2026-11-30). "Paddle, paddle" has none of the sounds.
        chorus='{S}, {s}, {w}! Paddle, paddle!', per_line=1,
        outro='Paddle home! {L1} and {L2} say {s}!'),
    'chant': dict(
        name='Call and response chant', walk='pooram', words=(4, 4), chunks=(10000, 2600, 4500),
        look='a call-and-response chant on a festival stage: the teacher asks "Who says sh?", the children answer, each word slams into a spotlight in the middle, the letters bounce on the beat',
        music=(["kids call and response chant", "a female teacher calls and a group of children answers",
                "steady hip hop beat for kids", "boom bap drums", "finger snaps", "96 bpm", "spoken-sung, clear and slow",
                "every word easy to hear", "fun and confident", "great production quality",
                "the teacher starts on the first beat"],
               ["fast rap", "mumbled lyrics", "autotune", "distorted", "long instrumental intro", "male vocal"]),
        chorus_music=(["same teacher", "the children answer loudly", "steady beat", "clear diction"], ["fast rap", "mumbled lyrics"]),
        chorus='Who says {s}? {S}, {s}, {w}!', per_line=1,
        outro='{L1} and {L2} say {s}!'),
    'parade': dict(
        name='Marching band', walk='onam', words=(4, 4), chunks=(10000, 2400, 4500),
        look='a festival parade: bunting over the street, the letters march with their knees up, each word passes on a parade rosette with ribbons',
        music=(["children's marching band song", "snare drum", "bass drum", "brass band", "trumpets", "glockenspiel",
                "116 bpm march", "proud and happy", "Indian English female singer", "clear vocal",
                "a group of children sings along on the chorus", "great production quality",
                "the singer starts on the first beat"],
               ["rap", "autotune", "electronic", "mumbled lyrics", "long instrumental intro", "male vocal"]),
        chorus_music=(["same singer", "marching drums", "children sing along", "clear diction"], ["rap", "mumbled lyrics"]),
        chorus='Left, right, {s}, {s}, {w}!', per_line=1,
        outro='March along! {L1} and {L2} say {s}!'),
    'beach': dict(
        name='Kovalam calypso', walk='kovalam', words=(4, 4), chunks=(10500, 2600, 4500),
        look='a sunny calypso on Kovalam beach: the letters put on sunglasses and sway, words ride in on the waves or pop up on the sand',
        music=(["calypso children's song", "steel drums", "ukulele", "shaker", "offbeat reggae rhythm", "100 bpm",
                "sunny and relaxed", "Indian English female singer", "warm clear vocal", "every word easy to hear",
                "great production quality", "the singer starts on the first beat"],
               ["rap", "autotune", "heavy drums", "mumbled lyrics", "long instrumental intro", "male vocal"]),
        chorus_music=(["same singer", "steel drums", "swaying rhythm", "clear diction"], ["rap", "mumbled lyrics"]),
        chorus='{S}, {s}, {w}, {tag}!', per_line=1, tags=['by the sea', 'in the sun', 'on the sand', 'having fun', 'sway with me'],
        outro='Sway along! {L1} and {L2} say {s}!'),
    'count': dict(
        name='Counting song', walk='munnar', words=(4, 4), chunks=(10000, 2600, 4500),
        look='a counting song: each word fills a numbered tile (1, 2, 3...) in a grid above the letters, the letters hop on every number',
        music=(["nursery counting song", "piano", "xylophone", "pizzicato strings", "104 bpm", "playful and clear",
                "Indian English female singer", "sweet clear vocal", "every word easy to hear",
                "great production quality", "the singer starts on the first beat"],
               ["rap", "heavy drums", "autotune", "mumbled lyrics", "long instrumental intro", "male vocal"]),
        chorus_music=(["same singer", "xylophone", "counting along", "clear diction"], ["rap", "mumbled lyrics"]),
        chorus='{S}, {s}, {w}! That is {n}!', per_line=1,
        outro='{L1} and {L2} say {s}!'),
    'carol': dict(
        name='Christmas carol', walk='night', words=(4, 4), chunks=(11000, 2400, 5000), season=((12, 15), (1, 5)), settle=0.6,
        look='a Christmas carol: fairy lights and a paper star lantern at night, each word pops out of a gift box in the middle',
        music=(["Christmas carol for children", "sleigh bells", "celesta", "warm strings",
                "a soft children's choir on the chorus", "96 bpm", "joyful and cosy", "Indian English female singer",
                "clear vocal", "every word easy to hear", "great production quality", "the singer starts on the first beat"],
               ["rap", "autotune", "rock", "mumbled lyrics", "long instrumental intro", "male vocal"]),
        chorus_music=(["same singer", "sleigh bells", "children's choir", "clear diction"], ["rap", "mumbled lyrics"]),
        chorus='{S}, {s}, {w}!', per_line=2, tail='Ring the bells and sing with me!',
        outro='Merry Christmas! {L1} and {L2} say {s}!'),
}
ORDER = ['clap', 'lullaby', 'parade', 'count', 'boat', 'chant', 'beach']   # the daily rotation (carol joins in season)
SEASONAL = ['carol']
NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six']
DAY0 = dt.date(2026, 12, 1)
GAP_DAYS = 4          # a style does not come back within 4 days


def in_season(style, day):
    s = STYLES[style].get('season')
    if not s:
        return True
    (m0, d0), (m1, d1) = s
    md = (day.month, day.day)
    return (m0, d0) <= md or md <= (m1, d1) if (m0, d0) > (m1, d1) else (m0, d0) <= md <= (m1, d1)


def available(day):
    return ORDER + [s for s in SEASONAL if in_season(s, day)]


def pick(day, sound, recent):
    """the day's style. recent: [(date, sound, style)] of past songs (any order). Never the style of the day before,
    none used in the last GAP_DAYS days, and never the style this sound had last time. In season, the carol comes
    first whenever it is allowed (about every fifth day). Otherwise the rotation by day."""
    pool = available(day)
    blocked = {st for d, _, st in recent if st and 0 < (day - d).days <= GAP_DAYS}
    last_same = max(((d, st) for d, snd, st in recent if snd == sound and st and d < day), default=(None, None))[1]
    blocked.add(last_same)
    seasonal = [s for s in SEASONAL if s in pool and s not in blocked]
    if seasonal:
        return seasonal[0]
    k = (day - DAY0).days % len(ORDER)
    for i in range(len(ORDER)):
        s = ORDER[(k + i) % len(ORDER)]
        if s not in blocked:
            return s
    # never with 7 styles (at most 5 are blocked); the least recently used as a last resort
    used = {st: d for d, _, st in sorted(recent, key=lambda r: r[0])}
    return min(ORDER, key=lambda s: used.get(s, dt.date.min))


def chorus_lines(style, words, sing, tags=None):
    """the chorus lyric lines for these words in this style (words: the English words in order)"""
    st = STYLES[style]
    S, s = sing.capitalize(), sing
    tags = tags or st.get('tags') or []
    parts = [st['chorus'].format(S=S, s=s, w=w, n=NUMBERS[i], tag=(tags[i % len(tags)] if tags else ''))
             for i, w in enumerate(words)]
    lines = [' '.join(parts[i:i + st['per_line']]) for i in range(0, len(parts), st['per_line'])]
    if st.get('tail'):
        lines.append(st['tail'])
    return lines


def outro_line(style, l1, l2, sing):
    return STYLES[style]['outro'].format(L1=l1, L2=l2, s=sing)


def chorus_ms(style, lines):
    """the chorus's length for this many sung lines (and a breath at the end)"""
    return int(STYLES[style]['chunks'][1] * lines + 600)


def fit(spec, style):
    """the style's music on a spec's three chunks: its styles, and lengths that fit the lyrics as written"""
    ch = (spec.get('song') or {}).get('chunks') or []
    if len(ch) != 3:
        return spec
    ref = chunks(style, ch[0]['text'], [l for l in ch[1]['text'].split('\n')[1:] if l.strip()], '')
    for c, r in zip(ch, ref):
        c.update({k: r[k] for k in ('positive_styles', 'negative_styles', 'duration_ms')})
    spec['style'] = style
    return spec


def chunks(style, verse_text, chorus, outro):
    st = STYLES[style]
    pos, neg = st['music']
    cpos, cneg = st['chorus_music']
    dv, _, do = st['chunks']
    dc = chorus_ms(style, len(chorus))
    return [
        {'text': verse_text, 'duration_ms': dv, 'positive_styles': list(pos), 'negative_styles': list(neg)},
        {'text': '[Chorus]\n' + '\n'.join(chorus), 'duration_ms': dc, 'positive_styles': list(cpos), 'negative_styles': list(cneg)},
        {'text': '[Outro]\n' + outro, 'duration_ms': do, 'positive_styles': ['same singer', 'soft ending', 'music fades gently'],
         'negative_styles': []},
    ]


def restyle(ex, style):
    """a gag's example spec (examples/<gag>.json) in another style: the same verse, gag, letters and words; the
    style's music, chorus pattern, outro, walk world and cues. Words beyond the style's maximum are dropped."""
    import copy
    st = STYLES[style]
    spec = copy.deepcopy(ex)
    spec['style'] = style
    spec['words'] = spec['words'][:st['words'][1]]
    words = [w['w'] for w in spec['words']]
    l1, l2 = spec['letters'][0]['g'].upper(), spec['letters'][1]['g'].upper()
    sing = spec.get('sing', spec['sound'])
    verse = spec['song']['chunks'][0]['text']
    spec['song']['chunks'] = chunks(style, verse, chorus_lines(style, words, sing), outro_line(style, l1, l2, sing))
    spec.setdefault('worlds', {})['walk'] = st['walk']
    # the cues: the verse's as they were, then each word, then the recap and the outro
    verse_cues = [c for c in spec['cues'] if not c[0].startswith(('word:', 'call:')) and c[0] not in ('end', 'recap', 'outro')]
    word_cues = [[f'word:{w}', w] for w in words]
    spec['cues'] = verse_cues + word_cues + [['recap', f'{l1} and {l2} say'], ['outro', '<S>']]
    spec['name'] = f"{spec['sound']}-{style}"
    return spec
