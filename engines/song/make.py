#!/usr/bin/env python3
"""Makes one Kutty Phonics sound song (engines/README.md contract).

    python3 engines/song/make.py --spec spec.json --out <dir> [--fps 30] [--draft]
    python3 engines/song/make.py --spec spec.json --out <dir> --prepare                 song, cues and stills only
    python3 engines/song/make.py --spec spec.json --out <dir> --part 1 --from 0 --to 8   a part's pictures (needs --prepare)
    python3 engines/song/make.py --join <dir>                                           parts + sound -> video.mp4

The song comes from pipeline/music.py (ElevenLabs Music, heard back with speech-to-text). For tests a spec may give
"song_file" and "stt_file" (an existing take), or "fake_song": true (evenly timed words over a quiet hum, no credits).
Writes <dir>/video.mp4, cover.jpg, report.json, stills/. Exit codes: 0 ok, 2 bad spec, 3 out of music credits,
4 render or check failed.
"""
import argparse, glob, json, os, re, shutil, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
ENGINE = os.path.join(HERE, 'engine')
sys.path.insert(0, HERE)
import cues as cuesmod  # noqa: E402
import styles as stylesmod  # noqa: E402

GAGS = ['shush', 'train', 'shy', 'bell', 'friends', 'hands', 'bee', 'boat', 'rain', 'moon', 'coconut']
# Pictures that name their word at a glance (a 3 year old says this word for it): the only words a song may use
PICTURES = json.load(open(os.path.join(ROOT, 'data', 'picture_words.json')))
CLEAR = set(PICTURES['clear'])
APP_WORDS = {w['w']: w for w in json.load(open(os.path.join(ROOT, 'data', 'words.json')))['words'] if w.get('emoji')}
SAFE = (60, 290, 918, 1600)          # brand/brand.json safe_area: x0, y0, x1, y1
HOOK_BY = 3.05                       # the answer and the gag's things on screen by this time (s)
DEAD_GAP = 2.6                       # the longest stretch allowed with nothing new on screen (s)
FIRST_LINE_WORDS = 9                 # the first sung line, ending with the sound: sung in under 3 s
SUBJECT_BOXES = {'cradle', 'sign', 'umbrella', 'rain-cloud'}   # drawn gag things a burst must not cover (and every gag picture)
WORLDS = ['backwaters', 'munnar', 'kovalam', 'spice', 'pooram', 'vallamkali', 'onam', 'night']
PLACES = ['sea', 'jump', 'sky', 'sand', 'ground']
NEVER = {'shit', 'shits', 'shitty', 'fuck', 'fucking', 'bitch', 'ass', 'damn', 'sex', 'sexy', 'kill', 'dick', 'crap', 'hell', 'piss', 'slut', 'whore'}


def fail(code, msg):
    print(msg, file=sys.stderr)
    sys.exit(code)


def run(cmd, **kw):
    r = subprocess.run(cmd, **kw)
    if r.returncode:
        fail(4, f'failed: {" ".join(cmd[:4])} ... (exit {r.returncode})')
    return r


def has_sound(word, sound_id, grapheme):
    """does the app's own sound breakdown of `word` (data/words.json parts) have this sound?"""
    w = APP_WORDS.get(word)
    if not w or grapheme not in word:
        return False
    ids = {sound_id, *PICTURES.get('same_sound', {}).get(sound_id, [])}
    if w.get('parts'):
        return any(p.split('=')[0] in ids for p in w['parts'].split())
    nots = PICTURES.get('not_the_sound', {})
    return word not in nots.get(sound_id, []) and word not in nots.get(grapheme, [])


def song_words(sound_id, grapheme):
    """the app's words a song for this sound may use: the sound is in them, and their picture names them"""
    return [w for w in APP_WORDS.values() if w['w'] in CLEAR and has_sound(w['w'], sound_id, grapheme)]


def lyric_lines(spec):
    """the sung lines, without [Verse] tags"""
    out = []
    for ch in (spec.get('song') or {}).get('chunks') or []:
        for ln in (ch.get('text') or '').split('\n'):
            ln = re.sub(r'\[[^\]]*\]|\{[^}]*\}', ' ', ln).strip()
            if ln:
                out.append(ln)
    return out


# words in a line that make it a spelling claim ("put them after du and it says duck")
CLAIM = re.compile(r"\b(after|before|put|puts|add|adds|plus|then|says|say|makes|make|spells|becomes|turns)\b", re.I)


def phonics_errors(spec):
    """Spelling claims sung wrong (2026-12-08, the ck song, held twice: "Put them after du and it says duck!" was sung
    and heard as "after do", and do + ck spells dock). A line that names a picture word may not sing a piece of it
    ("du", "so") or spell letters out ("d-u": letter names), and "after X ... <word>" must spell the word: X + the sound's
    letters start it. Sing whole words and what happens instead ("Put them at the end, and it says duck!")."""
    errs = []
    g = (spec.get('sound') or '').replace('_', '').lower()
    if not g:
        return errs
    pics = {x.get('w', '').lower() for x in spec.get('words') or [] if x.get('w')}
    if spec.get('gagWord'):
        pics.add(spec['gagWord'].lower())
    for ln in lyric_lines(spec):
        low = ln.lower()
        toks = re.findall(r"[a-z]+(?:-[a-z]+)*", low)
        named = [w for w in pics if w in toks]
        if not named or not CLAIM.search(low):
            continue
        for w in named:
            i = w.find(g)
            pieces = {p for p in ((w[:i], w[i + len(g):]) if i >= 0 else ()) if len(p) >= 2}
            for t in toks:
                bare = t.replace('-', '')
                if bare != w and (bare in pieces or ('-' in t and bare in w)):
                    errs.append(f'"{ln}": "{t}" is a piece of "{w}", not a word (sung, "du" is heard as "do", and spelled '
                                f'letters are letter names): sing whole words and what happens, for example "Put them at '
                                f'the end, and it says {w}!"')
            for m in re.finditer(r'\bafter\s+([a-z]+(?:-[a-z]+)*)', low):
                x = m.group(1).replace('-', '')
                if x and x[0] == w[0] and len(x) < len(w) and not w.startswith(x + g):
                    errs.append(f'"{ln}": "{x}" + "{g}" spells "{x + g}", not "{w}": a wrong phonics claim; sing what '
                                f'happens instead, for example "Put them at the end, and it says {w}!"')
    return errs


def check_spec(spec):
    errs = []
    for k in ('sound', 'letters', 'gag', 'words', 'cues', 'song'):
        if k not in spec:
            errs.append(f'missing "{k}"')
    if errs:
        return errs
    if spec['gag'] not in GAGS:
        errs.append(f'gag must be one of {GAGS}')
    if spec.get('style', 'clap') not in stylesmod.STYLES:
        errs.append(f'style must be one of {list(stylesmod.STYLES)}')
    if len(spec['letters']) != 2:
        errs.append('two letters')
    w = spec.get('worlds') or {}
    for k in ('intro', 'walk'):
        if w.get(k) and w[k] not in WORLDS:
            errs.append(f'worlds.{k} must be one of {WORLDS}')
    if not 3 <= len(spec['words']) <= 6:
        errs.append('3 to 6 words')
    for x in spec['words']:
        if not os.path.exists(os.path.join(ROOT, 'assets', 'emoji', f"{x.get('emoji')}.webp")):
            errs.append(f'no picture assets/emoji/{x.get("emoji")}.webp for {x.get("w")}')
        if x.get('place', 'ground') not in PLACES:
            errs.append(f'place of {x.get("w")} must be one of {PLACES}')
        wd = x.get('w', '')
        if spec['sound'] not in wd:
            errs.append(f'"{wd}" does not contain "{spec["sound"]}"')
        elif wd not in CLEAR:
            errs.append(f'"{wd}": its picture does not name the word at a glance (only the words in data/picture_words.json "clear")')
        elif not has_sound(wd, spec.get('soundId', spec['sound']), spec['sound']):
            errs.append(f'"{wd}" does not have the {spec["sound"]} sound in the app\'s breakdown of it ({APP_WORDS[wd].get("parts")})')
        elif x.get('emoji') != APP_WORDS[wd]['emoji']:
            errs.append(f'"{wd}" must use the app\'s own picture "{APP_WORDS[wd]["emoji"]}"')
    names = [c[0] for c in spec['cues']]
    for need in ('title', 'answer', 'gagA', 'gagB', 'together', 'recap', 'outro'):
        if need not in names:
            errs.append(f'cue {need} missing' + (': the first line ends with the sound ("S and H, what do they say? Sh!") and the cue "answer" is that sound' if need == 'answer' else ''))
    if not ('mergeSound' in names or 'mergeSh' in names):
        errs.append('cue mergeSound missing')
    if not errs:
        # every cue phrase is sung in the lyrics, in order, and the first line is short and ends with the sound
        try:
            lyr, at, missing = cuesmod.locate(spec)
        except (KeyError, TypeError, AttributeError) as e:
            return errs + [f'song.chunks need a "text" with the lyrics and words need "w" ({e})']
        for n in missing:
            errs.append(f'cue {n}: its phrase is not in the lyrics after the cue before it; write the first sung words of that moment exactly')
        line0 = [t for t in lyr if lyr and t['line'] == lyr[0]['line']]
        if len(line0) > FIRST_LINE_WORDS:
            errs.append(f'the first line has {len(line0)} words; keep it to {FIRST_LINE_WORDS} or fewer, ending with the sound, so the answer is sung within 3 s')
        if 'answer' in at and lyr[at['answer'][0]]['line'] != lyr[0]['line']:
            errs.append('the "answer" cue must be the sound at the end of the first line')
        # every word sung the same way: "<sound>, <sound>, word!"
        snd = spec.get('sing', spec['sound'])
        for x in spec['words']:
            w = cuesmod.norm(x.get('w', ''))
            if not any(t['n'] == w and k >= 2 and all(cuesmod.is_sound(lyr[k - d]['n'], spec) and lyr[k - d]['line'] == t['line'] for d in (1, 2))
                       for k, t in enumerate(lyr)):
                errs.append(f'sing every word the same way, "{snd.capitalize()}, {snd}, {w}!": "{w}" is not sung like that')
        # the verse: whole sentences a child can sing, not stage directions ("Big smile, eee!" was sung as "Big smiley")
        verse = [t for t in lyr if t['chunk'] == 0]
        vlines = sorted({t['line'] for t in verse})
        for ln in vlines[1:-1]:
            ws = [t['text'] for t in verse if t['line'] == ln]
            if len(ws) < 5:
                errs.append(f'"{" ".join(ws)}" is not a sentence to sing; write each verse line as a short sentence of 5 or more words (what the letters do is animated, not sung)')
    errs += phonics_errors(spec)
    lyrics = ' '.join(c['text'] for c in spec['song'].get('chunks', [])).lower()
    for bad in NEVER:
        if re.search(rf'\b{bad}\b', lyrics):
            errs.append(f'lyrics contain "{bad}"')
    snd = spec.get('sing', spec['sound'])
    if re.search(rf'\b{re.escape(snd)}\s+(too|it|to|tea|tick|ten|up|eat)\b', lyrics):
        errs.append(f'"{snd}" right before another word can be heard as something rude; reword it')
    return errs


def prepare(spec, out):
    work = os.path.join(out, 'work')
    os.makedirs(work, exist_ok=True)
    # a new take replaces everything made from the last one: cues.py keeps the untrimmed take to build again from it,
    # and on 2026-12-08 the pipeline's second attempt (new lyrics, the same out dir) was built from the FIRST take, so the
    # reviewer heard the old, wrong line ("Put them after do...") again
    for f in ('song.mp3', 'song.stt.json', 'song.untrimmed.mp3', 'song.stt.untrimmed.json', 'timeline.json'):
        if os.path.exists(os.path.join(work, f)):
            os.remove(os.path.join(work, f))
    json.dump(spec, open(os.path.join(work, 'spec.json'), 'w'), ensure_ascii=False, indent=1)
    if spec.get('song_file'):
        shutil.copy(os.path.expanduser(spec['song_file']), os.path.join(work, 'song.mp3'))
        shutil.copy(os.path.expanduser(spec['stt_file']), os.path.join(work, 'song.stt.json'))
    elif spec.get('fake_song'):
        run(['python3', os.path.join(HERE, 'fake_timeline.py'), os.path.join(work, 'spec.json'), work])
    else:
        plan = {'model_id': spec['song'].get('model_id', 'music_v2_5'), 'chunks': spec['song']['chunks']}
        json.dump(plan, open(os.path.join(work, 'song.plan.json'), 'w'), ensure_ascii=False)
        # up to SONG_TAKES takes (pipeline/daily.py: 3 on a slot's first attempt, 2 on its second); each is heard back
        # and judged against the lyrics, and only a clean one is used (pipeline/music.py judge)
        r = subprocess.run(['python3', os.path.join(ROOT, 'pipeline', 'music.py'), '--plan', os.path.join(work, 'song.plan.json'),
                            '--out', os.path.join(work, 'song.mp3'), '--stt', os.path.join(work, 'song.stt.json'),
                            '--takes', os.environ.get('SONG_TAKES', '3'), '--spec', os.path.join(work, 'spec.json')])
        if r.returncode == 3:
            fail(3, 'out of music credits')
        if r.returncode:
            # what each take got wrong goes into report.json: pipeline/daily.py gives it to the writer for the next attempt
            takes_p = os.path.join(work, 'song.takes.json')
            takes = json.load(open(takes_p)) if os.path.exists(takes_p) else []
            warnings = [f'no clean take in {len(takes)} take(s) of these lyrics (each heard back with speech-to-text):']
            for t in takes:
                warnings.append(f'take {t["take"]}: ' + '; '.join(t['problems']))
            json.dump({'kind': 'song', 'warnings': warnings, 'takes': takes}, open(os.path.join(out, 'report.json'), 'w'),
                      ensure_ascii=False, indent=1)
            fail(4, 'no clean song take: ' + ' | '.join(warnings[1:]))
    tl = cuesmod.build(work)
    return work, tl


def render(work, mp4, fps, frm=None, to=None):
    cmd = ['node', os.path.join(ENGINE, 'render.mjs'), work, 'video', mp4, str(fps)]
    if frm is not None:
        cmd += [str(frm), str(to)]
    run(cmd)


def answer_at(C):
    """when the title card shows the sound (main.js ANSWER): the first line's sound, never after 3 s"""
    a = C.get('answer', C.get('mergeSound', C.get('mergeSh', 3.0)))
    return min(3.0, max(0.9, a if a is not None else 3.0))


def still_moments(tl, spec):
    """the moments the reviewer sees (stills/), each when its picture has settled"""
    C = tl['cues']
    ms = C.get('mergeSound', C.get('mergeSh'))
    ws = [C['word:' + w['w']] for w in spec['words']]
    settle = stylesmod.STYLES[spec.get('style', 'clap')].get('settle', 0.4)
    moments = [('0-hook', min(answer_at(C) + 0.45, 3.0)), ('1-intro', (C['gagA'] + C['gagB']) / 2), ('2-gag', C.get('gagBSound', C.get('gagBSh', C['gagB'] + 0.6)) + 0.35),
               ('3-merge', merge_moment(C, ws))]
    # one still per word, so the reviewer sees every word's card (with two, it reported the others as missing); taken
    # when its card and picture have settled, before the next word's call or card
    nxt = [ws[i + 1] if i + 1 < len(ws) else C['recap'] for i in range(len(ws))]
    moments += [(f'4-word{k + 1}-{w["w"]}', max(t + 0.3, min(t + settle, nxt[k] - 0.4))) for k, (w, t) in enumerate(zip(spec['words'], ws))]
    # the recap cards come in 0.08 s apart: the still once the last one is in, before they go
    last_in = C['recap'] + (len(spec['words']) - 1) * 0.08 + 0.4
    fade = min(C['logo'] - 0.25, C.get('outroScene') or 1e9)
    moments += [('6-recap', min(last_in, fade - 0.1)), ('7-end', min(tl['duration'] - 0.2, C['logo'] + 0.9))]
    return moments


def merge_moment(C, ws):
    """just after the sound is said together, and before the world starts changing for the first word (a take with a
    short break left the cover half way between two worlds)"""
    ms = C.get('mergeSound', C.get('mergeSh'))
    return max(answer_at(C) + 0.45, min(ms + 0.25, min(ws) - 0.8))


def stills(work, out, tl):
    spec = json.load(open(os.path.join(work, 'spec.json')))
    C = tl['cues']
    ms = C.get('mergeSound', C.get('mergeSh'))
    moments = still_moments(tl, spec)
    sd = os.path.join(out, 'stills')
    os.makedirs(sd, exist_ok=True)
    tmp = os.path.join(work, 'stills_raw')
    run(['node', os.path.join(ENGINE, 'render.mjs'), work, 'stills', ','.join(f'{t:.2f}' for _, t in moments), tmp], stdout=subprocess.DEVNULL)
    for name, t in moments:
        shutil.move(os.path.join(tmp, f't_{t:.2f}.png'), os.path.join(sd, f'{name}.png'))
    shutil.rmtree(tmp, ignore_errors=True)
    cover_t = spec.get('coverAt', merge_moment(C, [C['word:' + w['w']] for w in spec['words']]) - 0.05)
    run(['node', os.path.join(ENGINE, 'render.mjs'), work, 'stills', f'{cover_t:.2f}', tmp], stdout=subprocess.DEVNULL)
    run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(tmp, f't_{cover_t:.2f}.png'), '-q:v', '2', os.path.join(out, 'cover.jpg')])
    shutil.rmtree(tmp, ignore_errors=True)


def mix(work, silent, out_mp4, tl, spec):
    C = tl['cues']
    sfx = os.path.join(ROOT, 'assets', 'sfx')
    pops = [(C['title'], 'tap', 0.35)] + [(C['word:' + w['w']], 'tap', 0.3) for w in spec['words']] + [(C['recap'], 'tap', 0.3), (C['logo'], 'drop', 0.35)]
    args = ['ffmpeg', '-y', '-v', 'error', '-i', silent, '-i', os.path.join(work, 'song.mp3')]
    parts = []
    for i, (t, name, vol) in enumerate(pops):
        args += ['-i', os.path.join(sfx, name + '.mp3')]
        ms = int(max(0, t) * 1000)
        parts.append(f'[{i + 2}:a]volume={vol},adelay={ms}|{ms}[p{i}]')
    dur = tl['duration']
    fc = ';'.join(parts) + ';[1:a]' + ''.join(f'[p{i}]' for i in range(len(pops))) + \
        f'amix=inputs={len(pops) + 1}:normalize=0,apad=whole_dur={dur},atrim=0:{dur},afade=t=out:st={dur - 0.6}:d=0.6,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]'
    args += ['-filter_complex', fc, '-map', '0:v', '-map', '[a]', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'medium', '-crf', '17',
             '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart', '-shortest', out_mp4]
    run(args)


def _inside(box, tol=4):
    return box[0] >= SAFE[0] - tol and box[1] >= SAFE[1] - tol and box[2] <= SAFE[2] + tol and box[3] <= SAFE[3] + tol


def _overlap(a, b):
    w, h = min(a[2], b[2]) - max(a[0], b[0]), min(a[3], b[3]) - max(a[1], b[1])
    if w <= 0 or h <= 0:
        return 0.0
    return w * h / max(1, min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1])))


def _hit(a, b, m=6):
    """two boxes overlap by more than m px both ways"""
    return min(a[2], b[2]) - max(a[0], b[0]) > m and min(a[3], b[3]) - max(a[1], b[1]) > m


def _pic_px(i):
    """how big a picture reads: its visible pixels (the emoji's alpha box), or 180 when it is drawn 200 px or more
    (some emoji, like the wing, leave a wide empty margin: drawn at 220 they show 167 px)"""
    vis = max(i['box'][2] - i['box'][0], i['box'][3] - i['box'][1])
    return max(vis, 180) if i.get('drawn', 0) >= 200 else vis


def _label(i):
    return (i.get('text') or i['name'])[:40]


FADING_FX = {'zzz'}   # gag things that fade by design (the sleeping baby's zzz drifts up and fades)


def probe_checks(work, spec=None):
    """What every frame drew (render.mjs probe, 10 a second, plus the stills' moments), checked in code. Each check is
    {"ok": bool, ...}; a failed one holds the video (make.py exits 4 after writing the report)."""
    pr = json.load(open(os.path.join(work, 'probe.json')))
    spec = spec or json.load(open(os.path.join(work, 'spec.json')))
    T = pr['times']
    frames = [f for f in pr['frames'] if not f.get('still')]
    still_frames = [f for f in pr['frames'] if f.get('still')]
    walk, logo = T['walk'], T['logo']
    back = T['outroScene'] + 0.5 if T.get('outroScene') is not None else 1e9
    up, out_props, out_text, overlaps, out_letters, covered = (0.0, ''), [], [], [], [], []
    text_hits, decor_hits, pic_letter = [], [], []
    off_max, off_at, centred_frames = 0.0, '', 0
    seen, events, gag_at, word_px = {}, [0.0], None, {}
    emoji_word = {w.get('emoji'): w['w'] for w in spec.get('words', [])}
    for f in frames:
        t, items = f['t'], f['items']
        vis = [i for i in items if i.get('alpha', 1) >= 0.5]
        shown = [i for i in items if i.get('alpha', 1) >= 0.15]
        for i in items:
            if i.get('img') and i.get('alpha', 1) > 0.05 and i['up'] > up[0]:
                up = (i['up'], f"{i['name']} at {t:.1f} s")
            # a word's picture big in a card counts for the word too
            if i.get('img') and i['role'] == 'card' and i['name'] in emoji_word and i.get('alpha', 1) >= 0.5:
                g = emoji_word[i['name']]; word_px[g] = max(word_px.get(g, 0), _pic_px(i))
        props = [i for i in vis if i['role'] == 'prop']
        for i in props:
            if not _inside(i['box']):
                out_props.append(f"{i['name']} at {t:.1f} s {i['box']}")
            if i.get('img') and (i.get('group') or '').startswith('word:'):
                g = i['group'][5:]; word_px[g] = max(word_px.get(g, 0), _pic_px(i))
        for i in vis:
            if (i['role'] == 'cardbox' or (i['role'] == 'mark' and i.get('box'))) and not _inside(i.get('box')):
                out_text.append(f"{i['name']}{' ' + i['text'] if i.get('text') else ''} at {t:.1f} s {i['box']}")
        # things that may not overlap: props of different groups, and in the gag's world (no walk) props and scenery
        pool = props + ([i for i in vis if i['role'] == 'decor'] if (t < walk or t >= back) else [])
        for a in range(len(pool)):
            for b in range(a + 1, len(pool)):
                x, y = pool[a], pool[b]
                if (x.get('group') and x.get('group') == y.get('group')) or x['role'] == y['role'] == 'decor':
                    continue
                o = _overlap(x['box'], y['box'])
                if o > 0.08:
                    overlaps.append(f"{x['name']} and {y['name']} at {t:.1f} s ({o:.0%})")
        # text (cards, bursts, puffs) never over other text, a picture or a face, at any moment it can be seen
        texts = [i for i in shown if i.get('box') and (i['role'] == 'cardbox' or (i['role'] == 'mark' and (i['name'].startswith('burst:') or i.get('kind') == 'puff')))]
        pics = [i for i in shown if i['role'] == 'prop' and i.get('box')]
        faces = [i for i in shown if i['role'] == 'letter' and i.get('face')]
        for k, a in enumerate(texts):
            for b in texts[k + 1:]:
                if _hit(a['box'], b['box']):
                    text_hits.append(f"{_label(a)} and {_label(b)} at {t:.1f} s")
            for b in pics:
                if _hit(a['box'], b['box']):
                    text_hits.append(f"{_label(a)} over the picture {b['name']} at {t:.1f} s")
            for L in faces:
                if _hit(a['box'], L['face']):
                    text_hits.append(f"{_label(a)} over the face of {L['name']} at {t:.1f} s")
        # a word's picture never behind or over a letter (a head, a raised hand)
        for b in pics:
            if (b.get('group') or '').startswith('word:'):
                for L in [i for i in shown if i['role'] == 'letter']:
                    if any(_hit(b['box'], part) for part in (L.get('parts') or [L['box']])):
                        pic_letter.append(f"{b['name']} and {L['name']} at {t:.1f} s")
        # scenery never behind or over a picture or a card
        for d in [i for i in shown if i['role'] == 'decor' and i.get('box')]:
            for b in pics + [i for i in shown if i['role'] == 'cardbox']:
                if d.get('layer') and b.get('layer') and d['layer'] != b['layer']:
                    continue   # two worlds crossfading
                if _hit(d['box'], b['box'], 4):
                    decor_hits.append(f"{d['name']} and {_label(b)} at {t:.1f} s")
        # bursts never cover a card or the gag's subject (its pictures, the cradle, the sign, the umbrella, the clouds)
        subjects = [i for i in props if i.get('group') == 'gag' and (i.get('img') or i['name'] in SUBJECT_BOXES)]
        for b in vis:
            if b['role'] != 'mark' or not b['name'].startswith('burst:') or not b.get('box'):
                continue
            for o in [i for i in vis if i['role'] == 'cardbox'] + subjects:
                ob = o['box']
                w_, h_ = min(b['box'][2], ob[2]) - max(b['box'][0], ob[0]), min(b['box'][3], ob[3]) - max(b['box'][1], ob[1])
                part = (w_ * h_) / max(1, (ob[2] - ob[0]) * (ob[3] - ob[1])) if w_ > 0 and h_ > 0 else 0
                if part > (0.02 if o['role'] == 'cardbox' else 0.06):
                    covered.append(f"{b['name']} over {o.get('text') or o['name']} at {t:.1f} s ({part:.0%})")
        letters = [i for i in vis if i['role'] == 'letter']
        for L in letters:
            if not L.get('entering') and not _inside(L['box']):
                out_letters.append(f"{L['name']} at {t:.1f} s {L['box']}")
        if len(letters) == 2 and not any(L.get('free') or L.get('entering') or abs(L.get('scale', 1) - 1) > 0.01 for L in letters):
            centred_frames += 1
            off = (min(L['body'][0] for L in letters) + max(L['body'][1] for L in letters)) / 2 - T['CX']
            if abs(off) > off_max:
                off_max, off_at = abs(off), f'{t:.1f} s'
        # something new: a card, a burst, a puff, a world, a pose, a picture that was not there a moment ago
        keys = {i['name'] for i in vis if i['role'] == 'mark'} | {'prop:' + (i.get('group') or '') + ':' + i['name'] for i in props}
        for k in keys:
            if k not in seen or t - seen[k] > 0.35:
                if t > 0:
                    events.append(t)
            seen[k] = t
        if gag_at is None and t < walk and (props or any(i['name'].startswith('gag:') for i in vis if i['role'] == 'mark')):
            gag_at = t
    # the sky and the scenery (2026-12-11): see-through clouds drifting over the sun read as ghosted, oars ran off the
    # frame at x 10 and 1030, a burst sat on the Kovalam lighthouse; render.mjs probes the sun, the clouds and the oars
    # as role "sky"
    sky_hits, oars_out, burst_decor = [], [], []
    for f in frames:
        t, items = f['t'], f['items']
        shown = [i for i in items if i.get('alpha', 1) >= 0.15 and i.get('box')]
        suns = [i for i in shown if i['role'] == 'sky' and i['name'] == 'sun']
        for c in [i for i in shown if i['role'] == 'sky' and i['name'] == 'cloud']:
            for sn in suns:
                # the probe's sun box is its glow (1.6 times the disc): clouds pass under the glow's faint edge by design
                x0, y0, x1, y1 = sn['box']; cx, cy, r = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 / 1.6
                if _hit(c['box'], [cx - r, cy - r, cx + r, cy + r], 0):
                    sky_hits.append(f'a cloud over the sun at {t:.1f} s')
        for o in [i for i in shown if i['role'] == 'sky' and i['name'] == 'oar']:
            if o['box'][0] < 60 or o['box'][2] > 1020:
                oars_out.append(f"oar at {t:.1f} s {[round(v) for v in o['box']]}")
        marks = [i for i in shown if i['role'] == 'mark' and i['name'].startswith('burst:')]
        for b in marks:
            for d in [i for i in shown if i['role'] == 'decor' and i['name'] == 'lighthouse']:
                if _hit(b['box'], d['box']):
                    burst_decor.append(f"{b['name']} over the lighthouse at {t:.1f} s")
    # the stills: every card and word picture in them fully shown (not fading, not mid-pop), and the gag's things
    # (the coconut was a ghosted blob in the 11 Dec still)
    unsettled = []
    for f in still_frames:
        for i in f['items']:
            if i.get('box') and i['role'] == 'prop' and i.get('group') == 'gag' and i['name'] not in FADING_FX \
                    and 0.06 < i.get('alpha', 1) < 0.9:
                unsettled.append(f"the gag's {i['name']} at {f['t']:.2f} s (alpha {i.get('alpha')})")
    for f in still_frames:
        for i in f['items']:
            if not i.get('box') or not (i['role'] == 'cardbox' or (i['role'] == 'prop' and (i.get('group') or '').startswith('word:'))):
                continue
            a = i.get('alpha', 1)
            if 0.06 < a < 0.9 or (i['role'] == 'cardbox' and a >= 0.9 and not 0.97 <= i.get('scale', 1) <= 1.13):
                unsettled.append(f"{_label(i)} at {f['t']:.2f} s (alpha {a}, scale {i.get('scale', 1)})")
    ev = sorted(e for e in set(events) if e <= logo) + [logo]
    gaps = [(b - a, a, b) for a, b in zip(ev, ev[1:])]
    worst = max(gaps) if gaps else (0, 0, 0)
    n = int(os.environ.get('SONG_CHECK_LIST', '4'))   # how many findings a check lists (more for a person debugging)
    few = lambda xs: xs[:n] + ([f'... {len(xs) - n} more'] if len(xs) > n else [])
    small = {w: px for w, px in word_px.items() if px < 180}
    return {
        'hook_by_3s': {'ok': answer_ok(T['answer']) and gag_at is not None and gag_at <= HOOK_BY,
                       'answer_s': T['answer'], 'gag_object_s': gag_at},
        'max_dead_gap_s': {'ok': worst[0] <= DEAD_GAP, 'seconds': round(worst[0], 2), 'from': round(worst[1], 2), 'to': round(worst[2], 2)},
        'no_upscaled_emoji': {'ok': up[0] <= 1.15, 'max_scale': up[0], 'at': up[1]},
        'props_in_safe_area': {'ok': not out_props, 'outside': few(out_props)},
        'props_no_overlap': {'ok': not overlaps, 'overlaps': few(overlaps)},
        'cards_in_safe_area': {'ok': not out_text, 'outside': few(out_text)},
        'letters_in_safe_area': {'ok': not out_letters, 'outside': few(out_letters)},
        'letters_centred': {'ok': centred_frames > 0 and off_max <= 30, 'max_off_px': round(off_max), 'at': off_at, 'frames': centred_frames},
        'word_pictures_big': {'ok': bool(word_px) and not small and len(word_px) >= len(spec.get('words', [])), 'min_px': min(word_px.values()) if word_px else 0, 'small': small},
        'bursts_clear': {'ok': not covered, 'covering': few(covered)},
        'text_clear': {'ok': not text_hits, 'overlaps': few(text_hits)},
        'scenery_clear': {'ok': not decor_hits, 'overlaps': few(decor_hits)},
        'pictures_clear_of_letters': {'ok': not pic_letter, 'overlaps': few(pic_letter)},
        'stills_settled': {'ok': bool(still_frames) and not unsettled, 'unsettled': few(unsettled), 'stills': len(still_frames)},
        'sky_clear': {'ok': not sky_hits, 'overlaps': few(sorted(set(sky_hits)))},
        'oars_in_frame': {'ok': not oars_out, 'outside': few(oars_out)},
        'bursts_clear_of_scenery': {'ok': not burst_decor, 'overlaps': few(burst_decor)},
    }


def answer_ok(a):
    return a is not None and a <= HOOK_BY


def loudness(mp4):
    r = subprocess.run(['ffmpeg', '-nostats', '-i', mp4, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True)
    i = re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr)
    p = re.findall(r'Peak:\s+(-?[\d.]+) dBFS', r.stderr)
    return (float(i[-1]) if i else None), (float(p[-1]) if p else None)


def transcript(tl):
    lines, cur = [], None
    for w in tl['words']:
        if cur and w['start'] - cur['end'] < 0.45:
            cur['text'] += ' ' + w['text']; cur['end'] = w['end']
        else:
            cur = {'who': 'singer', 'text': w['text'], 'start': w['start'], 'end': w['end']}
            lines.append(cur)
    return lines


def finish(out, work, tl, spec, silent, t0):
    video = os.path.join(out, 'video.mp4')
    mix(work, silent, video, tl, spec)
    if not os.path.exists(os.path.join(out, 'cover.jpg')):
        stills(work, out, tl)
    lufs, peak = loudness(video)
    heard = {re.sub(r'[^a-z]', '', w['text'].lower().split('-')[-1]) for w in tl['words']}
    bad = sorted(heard & NEVER)
    dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video], capture_output=True, text=True).stdout.strip())
    checks = {'loudness_lufs': lufs, 'true_peak_db': peak, 'loudness_ok': lufs is not None and abs(lufs + 14) <= 1.5 and peak is not None and peak <= -0.5,
              'banned_words': bad, 'cues_heard': len(tl.get('found', [])), 'cues_guessed': len(tl.get('warnings', [])),
              'song_lead_cut_s': tl.get('lead_cut', 0)}
    warnings = list(tl.get('warnings', []))
    if not checks['loudness_ok']:
        warnings.append(f'loudness {lufs} LUFS, peak {peak}')
    # the picture checks: every frame drawn again without pictures, 10 a second, and what it drew checked in code
    moments = ','.join(f'{t:.2f}' for _, t in still_moments(tl, spec))
    r = subprocess.run(['node', os.path.join(ENGINE, 'render.mjs'), work, 'probe', os.path.join(work, 'probe.json'), '0.1', moments], capture_output=True, text=True)
    if r.returncode:
        checks['picture_checks'] = {'ok': False, 'error': (r.stderr or r.stdout)[-300:]}
    else:
        checks.update(probe_checks(work, spec))
    for k, v in checks.items():
        if isinstance(v, dict) and v.get('ok') is False:
            warnings.append(f'check {k} failed: ' + json.dumps({a: b for a, b in v.items() if a != 'ok'}, ensure_ascii=False))
    voices = ['elevenlabs-music'] if not (spec.get('fake_song') or spec.get('song_file')) else (['test-song'])
    report = {'kind': 'song', 'sound': spec['sound'], 'gag': spec['gag'], 'style': spec.get('style', 'clap'), 'duration': round(dur, 2), 'voices': voices,
              'checks': checks, 'warnings': warnings, 'transcript': transcript(tl), 'cues': tl['cues'],
              'render_seconds': round(time.time() - t0, 1)}
    json.dump(report, open(os.path.join(out, 'report.json'), 'w'), ensure_ascii=False, indent=1)
    if bad:
        fail(4, f'heard as {", ".join(bad)}: not posting')
    # a failed picture check holds the video (the report and the video stay for a person to look at)
    failed = [k for k, v in checks.items() if isinstance(v, dict) and v.get('ok') is False]
    if failed:
        fail(4, f'{video}: checks failed: ' + '; '.join(f'{k} {json.dumps({a: b for a, b in checks[k].items() if a != "ok"}, ensure_ascii=False)}' for k in failed))
    print(f'{video} {dur:.1f}s {lufs} LUFS, {len(warnings)} warning(s)')


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--spec'); a.add_argument('--out')
    a.add_argument('--fps', type=int, default=30); a.add_argument('--draft', action='store_true')
    a.add_argument('--prepare', action='store_true')
    a.add_argument('--part', type=int); a.add_argument('--from', dest='frm', type=float); a.add_argument('--to', type=float)
    a.add_argument('--join')
    o = a.parse_args()
    t0 = time.time()
    if o.join:
        out = o.join; work = os.path.join(out, 'work')
        tl = json.load(open(os.path.join(work, 'timeline.json'))); spec = json.load(open(os.path.join(work, 'spec.json')))
        parts = sorted(glob.glob(os.path.join(out, 'part_*.mp4')), key=lambda p: int(re.findall(r'part_(\d+)', p)[0]))
        lst = os.path.join(work, 'parts.txt')
        open(lst, 'w').write(''.join(f"file '{os.path.abspath(p)}'\n" for p in parts))
        silent = os.path.join(work, 'silent.mp4')
        run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', silent])
        finish(out, work, tl, spec, silent, t0)
        return
    if not o.spec or not o.out:
        fail(2, 'need --spec and --out')
    try:
        spec = json.load(open(o.spec))
    except Exception as e:
        fail(2, f'spec is not JSON: {e}')
    errs = check_spec(spec)
    if errs:
        fail(2, 'bad spec: ' + '; '.join(errs))
    os.makedirs(o.out, exist_ok=True)
    work = os.path.join(o.out, 'work')
    if o.part is not None:
        if not os.path.exists(os.path.join(work, 'timeline.json')):
            fail(4, 'run --prepare first (the song is made once, not per part)')
        render(work, os.path.join(o.out, f'part_{o.part}.mp4'), o.fps, o.frm, o.to)
        return
    work, tl = prepare(spec, o.out)
    for w in tl['warnings']:
        print('warning:', w)
    stills(work, o.out, tl)
    if o.prepare:
        print('prepared', work)
        return
    silent = os.path.join(work, 'silent.mp4')
    fps = 10 if o.draft else o.fps
    render(work, silent, fps)
    finish(o.out, work, tl, spec, silent, t0)


if __name__ == '__main__':
    main()
