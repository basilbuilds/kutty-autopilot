#!/usr/bin/env python3
"""A song stand-in for tests: evenly timed "sung" words from a spec's lyrics, and a silent track of the same length.
No credits. Lets every gag be rendered and looked at before a real song exists.

    python3 engines/song/fake_timeline.py <spec.json> <work-dir>     writes song.stt.json and song.mp3 (silence)

Each chunk lasts its duration_ms; its lyric lines share 85 % of it (the rest is the music before the next chunk);
a line's words share the line evenly. Written exactly as the lyric is spelled, so every cue is found.
"""
import json, os, re, subprocess, sys


def lines_of(text):
    out = []
    for ln in text.split('\n'):
        ln = re.sub(r'\[[^\]]*\]|\{[^}]*\}', ' ', ln).strip()
        if ln:
            out.append(ln)
    return out


def main():
    spec = json.load(open(sys.argv[1]))
    work = sys.argv[2]
    os.makedirs(work, exist_ok=True)
    words, t0 = [], 0.25
    for ch in spec['song']['chunks']:
        d = ch['duration_ms'] / 1000
        ls = lines_of(ch['text'])
        if ls:
            per = d * 0.85 / len(ls)
            for i, ln in enumerate(ls):
                ws = ln.split()
                step = per * 0.9 / max(1, len(ws))
                for j, w in enumerate(ws):
                    s = t0 + i * per + j * step
                    words.append({'text': w, 'start': round(s, 3), 'end': round(s + step * 0.8, 3), 'type': 'word'})
        t0 += d
    total = t0 + 1.5
    json.dump({'text': ' '.join(w['text'] for w in words), 'words': words}, open(os.path.join(work, 'song.stt.json'), 'w'))
    # a quiet hum instead of silence, so the loudness and mouth code have something to read
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', f'sine=frequency=220:duration={total:.2f}',
                    '-af', 'volume=0.05', '-ar', '48000', '-ac', '2', '-b:a', '128k', os.path.join(work, 'song.mp3')], check=True)
    print(f'{len(words)} words over {total:.1f}s -> {work}')


if __name__ == '__main__':
    main()
