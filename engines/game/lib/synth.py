"""Music and sound effects for the game, made from sine waves (pure Python, no samples, no licence to worry about).

    music_loop(path, bpm, key)   four bars of a bright kalimba arpeggio over a soft bass, loops seamlessly; each game
                                 format has its own tempo and key (make.py LOOKS), so the days do not sound the same
    tick(path)            a woodblock tick for the countdown
    pop(path)             a soft rising blip when a card appears
    chime(path)           the "right answer" bell arpeggio
    sparkle(path)         a high glitter for the end card
    whoosh(path)          a short airy sweep between rounds
"""
import array, math, wave

SR = 48000


def _write(path, samples):
    peak = max(1e-9, max(abs(s) for s in samples))
    g = 0.89 / peak if peak > 0.89 else 1.0
    a = array.array('h', (int(max(-1.0, min(1.0, s * g)) * 32767) for s in samples))
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(a.tobytes())


def _note(buf, start, freq, amp, decay, partials=((1, 1.0), (2, 0.32), (3, 0.12), (4.02, 0.05)), attack=0.004):
    n0 = int(start * SR)
    n = min(len(buf) - n0, int(decay * 6 * SR))
    tw = 2 * math.pi / SR
    for i in range(max(0, n)):
        t = i / SR
        env = (t / attack if t < attack else 1.0) * math.exp(-t / decay)
        if env < 1e-4 and t > attack:
            break
        s = 0.0
        for h, a in partials:
            s += a * math.sin(tw * freq * h * i)
        buf[n0 + i] += amp * env * s


def _noise(buf, start, amp, decay, seed=1, length=0.2, hp=True):
    n0 = int(start * SR); n = min(len(buf) - n0, int(length * SR))
    x, prev = seed, 0.0
    for i in range(max(0, n)):
        x = (x * 1103515245 + 12345) & 0x7FFFFFFF
        v = x / 0x7FFFFFFF * 2 - 1
        out = v - prev if hp else v
        prev = v
        buf[n0 + i] += amp * out * math.exp(-i / SR / decay)


def hz(semis_from_a4):
    return 440.0 * 2 ** (semis_from_a4 / 12)


# C major: C5 is 3 semitones above A4
NOTE = {'C': -9, 'D': -7, 'E': -5, 'F': -4, 'G': -2, 'A': 0, 'B': 2}


def n(name, octave, key=0):
    return hz(NOTE[name] + 12 * (octave - 4) + key)


def music_loop(path, bpm=112, key=0):
    """key: semitones above C major (2 = D major, 5 = F major...)"""
    beat = 60.0 / bpm
    bars = [('C', 'E', 'G'), ('G', 'B', 'D'), ('A', 'C', 'E'), ('F', 'A', 'C')]
    length = beat * 4 * len(bars)
    buf = [0.0] * int(length * SR + SR)
    for b, (r, th, fi) in enumerate(bars):
        t0 = b * 4 * beat
        octs = {r: 5, th: 5, fi: 5}
        # the third and fifth sit above the root
        seq = [(r, 5), (th, 5 if NOTE[th] > NOTE[r] else 6), (fi, 5 if NOTE[fi] > NOTE[r] else 6), (r, 6),
               (fi, 5 if NOTE[fi] > NOTE[r] else 6), (th, 5 if NOTE[th] > NOTE[r] else 6), (r, 6), (th, 6 if NOTE[th] > NOTE[r] else 7)]
        for k, (nm, o) in enumerate(seq):
            _note(buf, t0 + k * beat / 2, n(nm, o, key), 0.16 if k % 2 == 0 else 0.11, 0.32)
        _note(buf, t0, n(r, 3, key), 0.30, 0.7, partials=((1, 1.0), (2, 0.25)))
        _note(buf, t0 + 2 * beat, n(fi, 3, key) if NOTE[fi] < NOTE[r] else n(fi, 2, key), 0.22, 0.6, partials=((1, 1.0), (2, 0.2)))
        for k in range(4):
            _noise(buf, t0 + (k + 0.5) * beat, 0.035, 0.025, seed=b * 7 + k + 1, length=0.08)
    # fold the ring-out past the loop point back to the start, so the loop is seamless
    L = int(length * SR)
    for i in range(L, len(buf)):
        buf[i - L] += buf[i]
    _write(path, buf[:L])
    return length


def tick(path):
    buf = [0.0] * int(0.15 * SR)
    _note(buf, 0, 1650, 0.6, 0.018, partials=((1, 1.0), (1.47, 0.5), (2.6, 0.2)), attack=0.0008)
    _write(path, buf)


def pop(path):
    buf = [0.0] * int(0.18 * SR)
    ph = 0.0
    for i in range(int(0.12 * SR)):
        t = i / SR
        f = 380 + 900 * (t / 0.12)
        ph += 2 * math.pi * f / SR
        buf[i] = 0.5 * math.sin(ph) * math.exp(-t / 0.04) * min(1, t / 0.003)
    _write(path, buf)


def chime(path):
    buf = [0.0] * int(1.6 * SR)
    for k, (nm, o) in enumerate([('C', 6), ('E', 6), ('G', 6), ('C', 7)]):
        _note(buf, k * 0.075, n(nm, o), 0.28, 0.45, partials=((1, 1.0), (2.76, 0.18), (5.4, 0.05)))
    _write(path, buf)


def sparkle(path):
    buf = [0.0] * int(1.4 * SR)
    seq = [('G', 6), ('C', 7), ('E', 7), ('G', 7), ('C', 8), ('E', 7), ('G', 7), ('C', 8)]
    for k, (nm, o) in enumerate(seq):
        _note(buf, k * 0.06, n(nm, o), 0.14, 0.28, partials=((1, 1.0), (3.1, 0.12)))
    _write(path, buf)


def whoosh(path):
    buf = [0.0] * int(0.45 * SR)
    x, lp = 7, 0.0
    for i in range(len(buf)):
        t = i / SR
        x = (x * 1103515245 + 12345) & 0x7FFFFFFF
        v = x / 0x7FFFFFFF * 2 - 1
        a = 0.02 + 0.5 * (t / 0.45)          # the filter opens as it goes
        lp += a * (v - lp)
        env = math.sin(math.pi * t / 0.45) ** 2
        buf[i] = 0.5 * lp * env
    _write(path, buf)


ALL = {'tick': tick, 'pop': pop, 'chime': chime, 'sparkle': sparkle, 'whoosh': whoosh}
