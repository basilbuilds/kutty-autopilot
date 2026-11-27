#!/usr/bin/env python3
"""The 3D story engine: a spec in, a finished 9:16 story out (engines/README.md has the contract).

    python3 engines/story/make.py --spec spec.json --out DIR             everything: video.mp4, cover.jpg, report.json, stills/
    python3 engines/story/make.py --spec spec.json --out DIR --prepare   voices, timeline and mix only (then render parts)
    python3 engines/story/make.py --spec spec.json --out DIR --from 0 --to 6 --part 1    one part, DIR/part_1.mp4 (no sound)
    python3 engines/story/make.py --join DIR                             joins DIR/part_*.mp4, adds the sound, cover, stills, report
Options: --fps 30, --draft (15 fps, lite rendering), --silent (no voice calls: word times guessed from the text, no
speech in the sound; for layout checks), --stills-only (stills and cover, no video).

The spec (engines/story/spec.schema.json, examples/): lines (who, say, show, tag), a hook headline, and shots (a template
and its parameters, timed by cues on the spoken words). Voices go through pipeline/voice.py (ElevenLabs, Gemini fallback)
and are cached in build/voice-cache by role, tag and text, so a story is never paid for twice. A line may also bring its
own take ("audio": path to an mp3 with a .words.json beside it). Exit codes: 0 ok, 2 bad spec (or a cue that does not land
on a spoken word), 3 out of voice credits, 4 render or check failed. README.md lists every template, prop and set.
"""
import argparse, array, glob, hashlib, json, math, os, re, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SR = 48000
ROLE = {'ammu': 'ammu', 'narr': 'narr_ml', 'amma': 'narr_ml', 'papa': 'narr_ml'}
TEMPLATES = {'prop_in_world', 'face_react', 'show_card', 'compare_props', 'app_lesson', 'two_shot', 'payoff', 'end_card'}
PROPS = {'sheep', 'ship', 'cat', 'dog', 'cow', 'duck', 'hen', 'fish', 'elephant', 'ball', 'kite', 'mango', 'coconut_tree', 'umbrella', 'boat', 'bus'}
NEED = {'prop_in_world': ['prop'], 'face_react': ['who'], 'show_card': ['word'], 'compare_props': ['left', 'right'], 'app_lesson': ['sound'],
        'two_shot': [], 'payoff': ['vehicle'], 'end_card': []}
# the sets each template can use (home = the Kerala home at dusk; show_card, app_lesson and two_shot are always at home)
SETS = {'prop_in_world': {'sea', 'garden', 'porch'}, 'face_react': {'home', 'garden', 'porch'}, 'compare_props': {'sea', 'garden', 'porch'},
        'payoff': {'sea', 'garden', 'porch'}, 'end_card': {'home', 'sea', 'garden', 'porch'}}
MOODS = {'puzzled', 'surprised', 'happy', 'proud', 'thinking', 'listening', 'worried'}
CUE_RE = re.compile(r'^L(\d+)(?:@(.+?))?(?:#(\d+))?(!end)?(?:~([+-]?\d*\.?\d+))?$')


def app_data():
    words = {w['w'] for w in json.load(open(os.path.join(ROOT, 'data', 'words.json')))['words']}
    sounds = {s['id'] for s in json.load(open(os.path.join(ROOT, 'data', 'sounds.json')))['sounds']}
    return words, sounds


def die(code, msg):
    print(msg, file=sys.stderr)
    sys.exit(code)


def run(cmd, **kw):
    r = subprocess.run(cmd, **kw)
    if r.returncode != 0:
        die(4, f'failed: {" ".join(map(str, cmd[:4]))} ...')
    return r


# ---------------------------------------------------------------- the spec
def check_spec(spec):
    err = []
    if spec.get('kind', 'story') != 'story': err.append('kind must be "story"')
    lines = spec.get('lines') or []
    if not lines: err.append('no lines')
    for i, l in enumerate(lines):
        if l.get('who') not in ROLE: err.append(f'line {i}: who must be one of {sorted(ROLE)}')
        if not (l.get('show') or '').strip(): err.append(f'line {i}: no show text')
        if not l.get('audio') and not (l.get('say') or '').strip(): err.append(f'line {i}: no say text')
        if l.get('cards') and sum(len(c.split()) for c in l['cards']) != len(l['show'].split()): err.append(f'line {i}: cards do not add up to the show words')
        if '\u2014' in l.get('show', '') + l.get('say', ''): err.append(f'line {i}: em dash')
    shots = spec.get('shots') or []
    if not shots: err.append('no shots')
    words, sounds = app_data()
    for j, s in enumerate(shots):
        t = s.get('template')
        if t not in TEMPLATES: err.append(f'shot {j}: unknown template {t!r}'); continue
        p = s.get('params') or {}
        for k in NEED[t]:
            if k not in p: err.append(f'shot {j} ({t}): needs params.{k}')
        for k in ('prop', 'rider'):
            if k in p and p[k] not in PROPS: err.append(f'shot {j}: unknown prop {p[k]!r}')
        if t == 'payoff' and p.get('vehicle') not in (None, 'ship', 'boat', 'bus'): err.append(f'shot {j}: vehicle must be ship, boat or bus')
        if isinstance(p.get('with'), dict) and p['with'].get('prop') not in PROPS: err.append(f'shot {j}: unknown with.prop {p["with"].get("prop")!r}')
        for side in ('left', 'right'):
            if side in p and p[side].get('prop') not in PROPS: err.append(f'shot {j}: unknown prop {p[side].get("prop")!r}')
        if 'set' in p and p['set'] not in SETS.get(t, set()): err.append(f'shot {j} ({t}): set must be one of {sorted(SETS.get(t, ["home"]))}')
        if t == 'face_react':
            if p.get('who') not in ('amma', 'papa', 'ammu'): err.append(f'shot {j}: who must be amma, papa or ammu')
            if p.get('mood', 'happy') not in MOODS: err.append(f'shot {j}: mood must be one of {sorted(MOODS)}')
            if p.get('phone') not in (None, False, 'up', 'chest'): err.append(f'shot {j}: phone must be "up" or "chest"')
        if 'sound' in p and p['sound'] not in sounds: err.append(f'shot {j}: no sound {p["sound"]!r} in data/sounds.json')
        if (t == 'show_card' or p.get('screen') == 'card') and p.get('word') not in words: err.append(f'shot {j}: card word {p.get("word")!r} is not an app word (data/words.json)')
        if t == 'two_shot' and p.get('mode', 'each') not in ('down', 'show', 'each'): err.append(f'shot {j}: mode must be down, show or each')
        if j and 'at' not in s: err.append(f'shot {j}: no "at" cue')
    if spec.get('hook') and '\u2014' in ' '.join(spec['hook'].get('lines', []) + [spec['hook'].get('gold', '')]): err.append('hook: em dash')
    try:   # the JSON Schema, when jsonschema is installed
        import jsonschema
        jsonschema.validate(spec, json.load(open(os.path.join(HERE, 'spec.schema.json'))))
    except ImportError:
        pass
    except Exception as e:
        err.append(f'schema: {str(e).splitlines()[0]}')
    if err:
        die(2, 'bad spec:\n  ' + '\n  '.join(err))


def check_cues(spec, tl):
    """Every cue must land on a line and word that is spoken (story.js resolves them the same way); exit 2 if not."""
    bare = lambda s: re.sub(r'[.,!?…:;"“”\'’()]', '', (s or '').lower())
    err = []

    def one(c, where):
        if isinstance(c, dict) and 'line' in c:
            line, word, n = c['line'], c.get('word'), c.get('n', 0)
        elif isinstance(c, str) and re.match(r'^L\d+', c):
            m = CUE_RE.match(c)
            if not m: err.append(f'{where}: bad cue {c!r}'); return
            line, word, n = int(m[1]), m[2], int(m[3]) - 1 if m[3] else 0
        else:
            return
        if line >= len(tl['lines']): err.append(f'{where}: cue {c!r}: no line {line}'); return
        if word:
            ws = tl['lines'][line]['words']
            hits = [w for w in ws if bare(w['w']) == bare(word) or bare(w['say']) == bare(word)]
            if len(hits) <= n: err.append(f'{where}: cue {c!r}: no word "{word}" in line {line} ({" ".join(w["w"] for w in ws)})')

    def walk(v, where):
        if isinstance(v, dict) and 'line' not in v:
            for k, x in v.items(): walk(x, f'{where}.{k}')
        elif isinstance(v, list):
            for k, x in enumerate(v): walk(x, f'{where}[{k}]')
        else:
            one(v, where)
    for j, s in enumerate(spec['shots']):
        one(s.get('at'), f'shot {j} at'); walk(s.get('params') or {}, f'shot {j} params')
    for k in ('cover_at', 'end_at'): one(spec.get(k), k)
    if spec.get('hook'): one(spec['hook'].get('until'), 'hook.until')
    for k, x in enumerate(spec.get('sfx') or []): one(x[0], f'sfx[{k}]')
    if err:
        die(2, 'bad cues:\n  ' + '\n  '.join(err))


# ---------------------------------------------------------------- voices
def take_for(spec, i, line, silent, spec_dir):
    """(mp3 path or None, words json) for line i."""
    if line.get('audio'):
        a = line['audio']
        a = a if os.path.isabs(a) else (os.path.join(ROOT, a) if os.path.exists(os.path.join(ROOT, a)) else os.path.join(spec_dir, a))
        return a, json.load(open(re.sub(r'\.(mp3|wav|m4a)$', '.words.json', a)))
    say = line['say']
    if silent:
        words = [w for w in say.split() if not (w.startswith('[') and w.endswith(']'))]
        t, out = 0.1, []
        for w in words:
            d = 0.09 * (len(w) + 2)
            out.append({'w': w, 's': round(t, 3), 'e': round(t + d * 0.9, 3)}); t += d
        return None, {'engine': 'none', 'words': out, 'duration': round(t + 0.15, 3)}
    role = ROLE[line['who']]
    tag = line.get('tag')
    h = hashlib.sha1(f'{role}|{tag}|{say}'.encode()).hexdigest()[:16]
    cache = os.path.join(ROOT, 'build', 'voice-cache'); os.makedirs(cache, exist_ok=True)
    mp3, js = os.path.join(cache, h + '.mp3'), os.path.join(cache, h + '.json')
    if not (os.path.exists(mp3) and os.path.exists(js)):
        cmd = [sys.executable, os.path.join(ROOT, 'pipeline', 'voice.py'), '--role', role, '--text', say, '--out', mp3, '--align', js]
        if tag: cmd += ['--tag', tag]
        r = subprocess.run(cmd)
        if r.returncode != 0:
            for f in (mp3, js):
                if os.path.exists(f): os.remove(f)
            die(3, f'line {i}: no voice (pipeline/voice.py exit {r.returncode})')
    return mp3, json.load(open(js))


def load_pcm(path, tempo=1.0):
    cmd = ['ffmpeg', '-v', 'error', '-i', path] + (['-af', f'atempo={tempo}'] if tempo != 1.0 else []) + ['-f', 's16le', '-ac', '1', '-ar', str(SR), '-']
    return array.array('h', subprocess.run(cmd, capture_output=True, check=True).stdout)


def map_words(spoken, show):
    """Caption words onto the spoken words' times: one to one when the counts match, otherwise spread by position."""
    if len(spoken) == len(show):
        return [(s, sp) for s, sp in zip(show, spoken)]
    out = []
    for k, w in enumerate(show):
        a = spoken[min(len(spoken) - 1, int(k * len(spoken) / len(show)))]
        b = spoken[min(len(spoken) - 1, int((k + 1) * len(spoken) / len(show) - 1e-9))]
        out.append((w, {'w': a['w'], 's': a['s'], 'e': b['e']}))
    return out


def compose(spec, out, silent, spec_dir):
    tempo = {'narr': 1.06, **(spec.get('tempo') or {})}
    full = array.array('h'); t = 0.05; full.extend([0] * int(t * SR))
    lines, voices, warn = [], [], []
    for i, l in enumerate(spec['lines']):
        mp3, al = take_for(spec, i, l, silent, spec_dir)
        voices.append(al.get('engine', 'none'))
        tp = tempo.get(l['who'], 1.0)
        if mp3:
            a = load_pcm(mp3, tp)
            w = int(0.02 * SR)
            lvl = [math.sqrt(sum(x * x for x in a[j:j + w]) / w) for j in range(0, max(1, len(a) - w), w)]
            loud = [j for j, v in enumerate(lvl) if 20 * math.log10(v / 32768 + 1e-9) > -48] or [0, len(lvl) - 1]
            a0 = max(0, loud[0] * w - int(0.04 * SR)); a1 = min(len(a), (loud[-1] + 1) * w + int(0.09 * SR))
            seg = a[a0:a1]
        else:
            a0, seg = 0, array.array('h', [0] * int(al['duration'] * SR))
        spoken = [{'w': x['w'], 's': x['s'] / tp, 'e': x['e'] / tp} for x in al['words']]
        show = l['show'].split()
        if len(spoken) != len(show): warn.append(f'line {i}: {len(spoken)} spoken words, {len(show)} caption words (spread by position)')
        off = t - a0 / SR
        words = [{'w': cw, 'say': sp['w'], 's': round(sp['s'] + off, 3), 'e': round(sp['e'] + off, 3)} for cw, sp in map_words(spoken, show)]
        lines.append({'i': i, 'who': l['who'], 'show': l['show'], 'start': round(t, 3), 'end': round(t + len(seg) / SR, 3), 'words': words})
        full.extend(seg); t += len(seg) / SR
        gap = l.get('gap', spec.get('gap', 0.22)) if i < len(spec['lines']) - 1 else 0
        full.extend([0] * int(gap * SR)); t += gap
    tail = spec.get('tail', 1.0); full.extend([0] * int(tail * SR)); t += tail
    run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', os.path.join(out, 'vo.wav')], input=full.tobytes())
    fps, hop = 30, SR // 30
    n = int(t * fps) + 1
    lips = {who: [0.0] * n for who in {l['who'] for l in lines}}
    for f in range(n):
        s = full[f * hop:(f + 1) * hop]
        if not s: continue
        v = math.sqrt(sum(x * x for x in s) / len(s)) / 32768
        for L in lines:
            if L['start'] <= f / fps <= L['end']: lips[L['who']][f] = round(min(1.0, v * 7), 3)
    tl = {'duration': round(t, 3), 'lines': lines, 'lips': lips, 'lips_fps': fps, 'spec': spec}
    json.dump(tl, open(os.path.join(out, 'timeline.json'), 'w'), ensure_ascii=False)
    return tl, voices, warn


# ---------------------------------------------------------------- render, mix, join
def node(out, *args, lite=False):
    env = dict(os.environ)
    if lite: env['LITE'] = '1'
    run(['node', os.path.join(HERE, 'render.mjs'), out, *map(str, args)], env=env)


def mix(spec, out, edit, dur):
    bed = spec.get('bed') or os.path.join(HERE, 'assets', 'bed.mp3')
    bed = bed if os.path.isabs(bed) else os.path.join(ROOT, bed)
    args = ['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(out, 'vo.wav')]
    chains, labels, k = ['[0:a]aresample=48000,pan=stereo|c0=c0|c1=c0[v]'], ['[v]'], 1
    if os.path.exists(bed):
        args += ['-stream_loop', '-1', '-i', bed]
        chains.append(f'[{k}:a]aresample=48000,atrim=0:{dur},volume=-19.6dB,afade=t=in:d=0.6,afade=t=out:st={max(0, dur - 1.2)}:d=1.2[b]'); labels.append('[b]'); k += 1
    for j, (t, name, gain) in enumerate(edit['SFX']):
        f = os.path.join(ROOT, 'assets', 'sfx', f'{name}.mp3')
        if not os.path.exists(f): continue
        args += ['-i', f]; ms = int(max(0, t) * 1000)
        chains.append(f'[{k}:a]aresample=48000,volume={gain},adelay={ms}|{ms}[s{j}]'); labels.append(f'[s{j}]'); k += 1
    chains.append(f'{"".join(labels)}amix=inputs={len(labels)}:normalize=0,atrim=0:{dur},loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]')
    run(args + ['-filter_complex', ';'.join(chains), '-map', '[a]', '-ac', '2', '-ar', '48000', os.path.join(out, 'mix.wav')])


def loudness(mp4):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', mp4, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True)
    i = re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr); p = re.findall(r'Peak:\s+(-?[\d.]+) dBFS', r.stderr)
    return (float(i[-1]) if i else None), (float(p[-1]) if p else None)


STILL_DIFF_MAX = 14   # mean grey-level difference (0-255) at 72x128 between a still and the video frame; other shots differ by far more


def gray_small(src, t=None):
    cmd = ['ffmpeg', '-v', 'error'] + (['-ss', f'{t:.4f}'] if t is not None else []) + ['-i', src, '-frames:v', '1', '-vf', 'scale=72:128:flags=area,format=gray', '-f', 'rawvideo', '-']
    return subprocess.run(cmd, capture_output=True, check=True).stdout


def frame_diff(png, mp4, t):
    a, b = gray_small(png), gray_small(mp4, t)
    if len(a) != len(b) or not a: return 255.0
    return round(sum(abs(x - y) for x, y in zip(a, b)) / len(a), 1)


def finish(out, fps, draft, stills_only=False):
    tl = json.load(open(os.path.join(out, 'timeline.json'))); spec = tl['spec']; edit = json.load(open(os.path.join(out, 'edit.json')))
    meta = json.load(open(os.path.join(out, 'meta.json'))) if os.path.exists(os.path.join(out, 'meta.json')) else {}
    dur = tl['duration']
    # stills: one per shot at its middle (on a video frame), and the cover (the hook frame, no caption). The folder is
    # emptied first: the pipeline's second attempt renders into the same folder, and the first attempt's stills (other
    # shot names) were left beside the new ones, so the reviewer judged a mix of two different stories.
    sd = os.path.join(out, 'stills')
    shutil.rmtree(sd, ignore_errors=True); os.makedirs(sd)
    # exactly frame n's time (n / fps, the same double the video renders), so a still is that very frame
    mids = [round((s['start'] + min(s['end'], dur)) / 2 * fps) / fps for s in edit['SHOTS']]
    node(out, 'stills', ','.join(map(repr, mids)), sd, lite=draft)
    made = json.load(open(os.path.join(sd, 'stills.json'))); os.remove(os.path.join(sd, 'stills.json'))
    if len(made) != len(mids): die(4, f'stills: asked for {len(mids)}, got {len(made)}')
    stills, wrong = [], []
    for n, (m, got) in enumerate(zip(mids, made)):
        name = f'shot_{n + 1:02d}_{edit["SHOTS"][n]["template"]}.png'
        os.replace(os.path.join(sd, got['file']), os.path.join(sd, name))
        stills.append({'file': f'stills/{name}', 't': round(m, 3), 'frame': round(m * fps), 'shot': n + 1, 'template': edit['SHOTS'][n]['template']})
        if got['shot'] != n: wrong.append(f'{name} drew shot {got["shot"] + 1} (a shot too short to hold a still?)')
    cd = os.path.join(out, 'cover-still')
    node(out, 'stills', f'{edit["COVER_T"]:.2f}', cd, 'nocap', 'hook', lite=draft)
    run(['ffmpeg', '-v', 'error', '-y', '-i', glob.glob(os.path.join(cd, '*.png'))[0], '-vf', 'scale=1080:1920:flags=lanczos', '-q:v', '2', os.path.join(out, 'cover.jpg')])
    shutil.rmtree(cd)
    report = {'duration': dur, 'voices': meta.get('voices', []), 'checks': {'stills_shots_ok': not wrong}, 'warnings': meta.get('warnings', []) + wrong,
              'transcript': [{'who': L['who'], 'text': L['show'], 'start': L['start'], 'end': L['end']} for L in tl['lines']],
              'shots': edit['SHOTS'], 'stills': stills}
    if not stills_only:
        parts = sorted(glob.glob(os.path.join(out, 'part_*.mp4')), key=lambda p: int(re.findall(r'part_(\d+)', p)[0]))
        if not parts: die(4, 'no parts to join')
        lst = os.path.join(out, 'parts.txt'); open(lst, 'w').write(''.join(f"file '{os.path.abspath(p)}'\n" for p in parts))
        silent = os.path.join(out, 'silent.mp4')
        run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', silent])
        run(['ffmpeg', '-v', 'error', '-y', '-i', silent, '-i', os.path.join(out, 'mix.wav'), '-map', '0:v', '-map', '1:a',
             '-vf', 'scale=1080:1920:flags=lanczos,format=yuv420p', '-r', str(fps),
             '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'medium', '-b:v', '12M', '-maxrate', '14M', '-bufsize', '24M',
             '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart', '-shortest', os.path.join(out, 'video.mp4')])
        for p in parts + [lst, silent]: os.remove(p)
        lufs, peak = loudness(os.path.join(out, 'video.mp4'))
        r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration:stream=width,height', '-of', 'json', os.path.join(out, 'video.mp4')], capture_output=True, text=True)
        pr = json.loads(r.stdout)
        report['checks'].update({'loudness_lufs': lufs, 'true_peak_db': peak, 'loudness_ok': lufs is not None and abs(lufs + 14) <= 1.0 and (peak or 0) <= -1.0,
                                 'size': [pr['streams'][0]['width'], pr['streams'][0]['height']], 'video_seconds': round(float(pr['format']['duration']), 2),
                                 'safe_area': 'captions, hook and end card are fixed inside y 290-1600, x 60-918 (index.html); faces framed by the templates'})
        if not report['checks']['loudness_ok']: report['warnings'].append(f'loudness {lufs} LUFS, peak {peak} dB')
        # every still must be the frame the video shows at that time (the reviewer judges the video by them)
        for s in stills:
            s['video_diff'] = frame_diff(os.path.join(out, s['file']), os.path.join(out, 'video.mp4'), (s['frame'] + 0.25) / fps)
        bad = [f'{s["file"]} differs from the video at {s["t"]} s (mean difference {s["video_diff"]})' for s in stills if s['video_diff'] > STILL_DIFF_MAX]
        report['checks']['stills_match_video'] = not bad
        report['warnings'] += bad
    json.dump(report, open(os.path.join(out, 'report.json'), 'w'), ensure_ascii=False, indent=1)
    print(f'done: {out}/video.mp4 ({dur:.1f} s)' if not stills_only else f'stills in {sd}')


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--spec'); a.add_argument('--out'); a.add_argument('--fps', type=int, default=30)
    a.add_argument('--draft', action='store_true'); a.add_argument('--silent', action='store_true')
    a.add_argument('--prepare', action='store_true'); a.add_argument('--stills-only', action='store_true')
    a.add_argument('--from', dest='frm', type=float); a.add_argument('--to', type=float); a.add_argument('--part', type=int)
    a.add_argument('--join')
    o = a.parse_args()
    fps = 15 if o.draft else o.fps
    if o.join:
        out = os.path.abspath(o.join)
        meta = json.load(open(os.path.join(out, 'meta.json')))
        finish(out, meta.get('fps', fps), o.draft or meta.get('draft', False))
        return
    if not (o.spec and o.out): die(2, 'needs --spec and --out (or --join DIR)')
    out = os.path.abspath(o.out); os.makedirs(out, exist_ok=True)
    spec = json.load(open(o.spec))
    check_spec(spec)
    if not os.path.exists(os.path.join(out, 'timeline.json')) or o.prepare or o.part is None:
        tl, voices, warn = compose(spec, out, o.silent, os.path.dirname(os.path.abspath(o.spec)))
        check_cues(spec, tl)
        node(out, 'dump', lite=o.draft)
        edit = json.load(open(os.path.join(out, 'edit.json')))
        mix(spec, out, edit, tl['duration'])
        json.dump({'voices': voices, 'warnings': warn, 'fps': fps, 'draft': o.draft, 'silent': o.silent}, open(os.path.join(out, 'meta.json'), 'w'))
        print(f'prepared {out}: {tl["duration"]:.1f} s, {len(edit["SHOTS"])} shots, voices {sorted(set(voices))}')
        for w in warn: print('  warning:', w)
    if o.prepare:
        return
    if o.stills_only:
        finish(out, fps, o.draft, stills_only=True); return
    if o.part is not None:
        node(out, 'video', os.path.join(out, f'part_{o.part}.mp4'), fps, o.frm or 0, o.to if o.to is not None else 9999, lite=o.draft)
        return
    node(out, 'video', os.path.join(out, 'part_1.mp4'), fps, 0, 9999, lite=o.draft)
    finish(out, fps, o.draft)


if __name__ == '__main__':
    main()
