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

GAGS = ['shush', 'train', 'shy', 'bell', 'friends', 'hands', 'bee', 'boat', 'rain', 'moon', 'coconut']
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


def check_spec(spec):
    errs = []
    for k in ('sound', 'letters', 'gag', 'words', 'cues', 'song'):
        if k not in spec:
            errs.append(f'missing "{k}"')
    if errs:
        return errs
    if spec['gag'] not in GAGS:
        errs.append(f'gag must be one of {GAGS}')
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
        if spec['sound'] not in x.get('w', ''):
            errs.append(f'"{x.get("w")}" does not contain "{spec["sound"]}"')
    names = [c[0] for c in spec['cues']]
    for need in ('title', 'gagA', 'gagB', 'together', 'recap', 'outro'):
        if need not in names:
            errs.append(f'cue {need} missing')
    if not ('mergeSound' in names or 'mergeSh' in names):
        errs.append('cue mergeSound missing')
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
    json.dump(spec, open(os.path.join(work, 'spec.json'), 'w'), ensure_ascii=False, indent=1)
    if spec.get('song_file'):
        shutil.copy(os.path.expanduser(spec['song_file']), os.path.join(work, 'song.mp3'))
        shutil.copy(os.path.expanduser(spec['stt_file']), os.path.join(work, 'song.stt.json'))
    elif spec.get('fake_song'):
        run(['python3', os.path.join(HERE, 'fake_timeline.py'), os.path.join(work, 'spec.json'), work])
    else:
        plan = {'model_id': spec['song'].get('model_id', 'music_v2_5'), 'chunks': spec['song']['chunks']}
        json.dump(plan, open(os.path.join(work, 'song.plan.json'), 'w'), ensure_ascii=False)
        r = subprocess.run(['python3', os.path.join(ROOT, 'pipeline', 'music.py'), '--plan', os.path.join(work, 'song.plan.json'),
                            '--out', os.path.join(work, 'song.mp3'), '--stt', os.path.join(work, 'song.stt.json'), '--takes', '2'])
        if r.returncode == 3:
            fail(3, 'out of music credits')
        if r.returncode:
            fail(4, 'no clean song take')
    tl = cuesmod.build(work)
    return work, tl


def render(work, mp4, fps, frm=None, to=None):
    cmd = ['node', os.path.join(ENGINE, 'render.mjs'), work, 'video', mp4, str(fps)]
    if frm is not None:
        cmd += [str(frm), str(to)]
    run(cmd)


def stills(work, out, tl):
    C, spec = tl['cues'], json.load(open(os.path.join(work, 'spec.json')))
    ms = C.get('mergeSound', C.get('mergeSh'))
    ws = [C['word:' + w['w']] for w in spec['words']]
    moments = [('1-intro', (C['gagA'] + C['gagB']) / 2), ('2-gag', C.get('gagBSound', C.get('gagBSh', C['gagB'] + 0.6)) + 0.35),
               ('3-merge', ms + 0.25), ('4-walk', ws[0] + 0.35), ('5-words', ws[len(ws) // 2] + 0.35),
               ('6-recap', C['recap'] + 0.7), ('7-end', min(tl['duration'] - 0.2, C['logo'] + 0.9))]
    sd = os.path.join(out, 'stills')
    os.makedirs(sd, exist_ok=True)
    tmp = os.path.join(work, 'stills_raw')
    run(['node', os.path.join(ENGINE, 'render.mjs'), work, 'stills', ','.join(f'{t:.2f}' for _, t in moments), tmp], stdout=subprocess.DEVNULL)
    for name, t in moments:
        shutil.move(os.path.join(tmp, f't_{t:.2f}.png'), os.path.join(sd, f'{name}.png'))
    shutil.rmtree(tmp, ignore_errors=True)
    cover_t = spec.get('coverAt', ms + 0.2)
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
        f'amix=inputs={len(pops) + 1}:normalize=0,atrim=0:{dur},afade=t=out:st={dur - 0.6}:d=0.6,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]'
    args += ['-filter_complex', fc, '-map', '0:v', '-map', '[a]', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'medium', '-crf', '17',
             '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart', '-shortest', out_mp4]
    run(args)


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
              'banned_words': bad, 'cues_heard': len(tl.get('found', [])), 'cues_placed': len(tl.get('warnings', [])),
              'safe_area': 'by layout (cards y 300 to 650, letters y 900 to 1430, badges y 1478 to 1582, x 60 to 918)'}
    warnings = list(tl.get('warnings', []))
    if not checks['loudness_ok']:
        warnings.append(f'loudness {lufs} LUFS, peak {peak}')
    voices = ['elevenlabs-music'] if not (spec.get('fake_song') or spec.get('song_file')) else (['test-song'])
    report = {'kind': 'song', 'sound': spec['sound'], 'gag': spec['gag'], 'duration': round(dur, 2), 'voices': voices,
              'checks': checks, 'warnings': warnings, 'transcript': transcript(tl), 'cues': tl['cues'],
              'render_seconds': round(time.time() - t0, 1)}
    json.dump(report, open(os.path.join(out, 'report.json'), 'w'), ensure_ascii=False, indent=1)
    if bad:
        fail(4, f'heard as {", ".join(bad)}: not posting')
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
