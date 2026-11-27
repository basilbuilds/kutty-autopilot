# Game engine: "Which one starts with sss?"

A phonics sound quiz in the look of the app's own reels (it is a port of Kutty Phonics' reel engine, "02 guess the
sound"): the question on top, three of the app's pictures on cards, the teacher says the sound twice, a 3-2-1
countdown so a parent can pause, then the right card lights up green with confetti, the teacher says the word, the
sound again and a word of praise. It closes on the end card: icon, Kutty Phonics / കുട്ടി ഫോണിക്സ്, Free to
download, the App Store and Google Play badges, "APP എന്ന് കമന്റ് ചെയ്യൂ" and the trademark lines.
One round is about 15 s, two rounds about 25 s.

## Run

```sh
npm ci && npx playwright install chromium        # once
python3 engines/game/make.py --spec engines/game/examples/s_m_en.json --out out/game
```

Needs ffmpeg, Node 18+, Python 3.9+ (standard library only), and `ELEVENLABS_API_KEY` (or `GEMINI_API_KEY`, the
fallback voice) in the environment. Writes the contract's files (engines/README.md): `video.mp4`, `cover.jpg`,
`report.json`, `stills/` (one PNG per beat). Takes about 35 s for one round and 50 s for two on a Mac.

Split rendering (contract): `--from 0 --to 9 --part 1` writes `part_1.mp4` (no sound) and `--join <dir>` joins the
parts with the sound, cover and stills. `--draft` encodes faster at lower quality. `--prefer gemini` tries Gemini first.

## Spec

`spec.schema.json`; examples in `examples/`:

```json
{"kind": "game", "lang": "en", "world": "backwaters",
 "rounds": [{"sound": "s", "choices": ["tiger", "snake", "apple"], "answer": 1},
            {"sound": "m", "choices": ["moon", "fish", "cat"], "answer": 0}]}
```

- `lang`: `en` is Arun Sir (teacher_en) with English text; `ml` is Naina Teacher (teacher_ml) with Malayalam text,
  and she adds the word's Malayalam meaning ("എന്നാൽ കപ്പൽ.").
- `sound`: an id from data/sounds.json. make.py refuses the magic-e sounds, a right answer that does not start with
  the sound (judged by the word's sound breakdown, so "ship" does not start with s, and c, k and ck count as one
  sound) and a wrong answer that does. Held sounds (s, m, n, f, l, v, z, sh) sound best; the plosives (t, p, k, b,
  d, g) are cut to a short burst as the app does.
- `choices`: word ids from data/words.json that have a picture.
- `world`: the scenery colour (see the schema). The ferry that crosses the backwater is left out when one of the
  cards is a boat (a ship round would otherwise show two ships).

Captions follow each spoken line word by word (the word being said lit in mango) and step aside before the speaker
chip that shows the sound ("sss") comes up in the same place.

## How it sounds

- Every line goes through pipeline/voice.py and is cached in `<out>/cache` by voice and text, so re-rendering costs
  nothing. The sound itself is spoken from the app's own spelling of it (`lib/sounds_say.json`, taken from the app's
  content source: "സ്സ്സ്" for s), which both teachers' voices read as the pure sound; words use the app's spelling
  overrides (`lib/say_word.json`). An English two-round video costs about 100 ElevenLabs credits the first time, a
  Malayalam one-round video about 40.
- Music and effects are made from sine waves in `lib/synth.py` (a kalimba arpeggio loop at 112 bpm, a woodblock tick,
  a card pop, a right-answer chime, a sparkle): nothing licensed, nothing to download. The music ducks under the voice;
  the mix is -14 LUFS, true peak under -1.5 dB.

## Checks it reports

`report.json` `checks`: loudness and true peak of the final file, and `safe_area_ok` with any element that pokes out of
the safe area (brand.json: y 290 to 1600, x 60 to 918) at each still's moment, measured in the page itself.
