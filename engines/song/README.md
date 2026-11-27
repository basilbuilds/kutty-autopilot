# Song engine: a letter-friends song for one sound

Two letters come alive in the app's style, a little story (a gag) shows why they make their sound together, they walk
through one of the app's Kerala worlds past 3 to 6 of the app's picture words (each with its Malayalam meaning), a
recap shows every word, and the end card shows the app and the store badges. The song is sung (ElevenLabs Music) and
every cue is timed to the sung words. About 25 seconds, 1080x1920.

```
python3 engines/song/make.py --spec spec.json --out <dir> [--fps 30] [--draft]
```

It keeps the contract in `engines/README.md`: `video.mp4`, `cover.jpg`, `report.json` (with the transcript of what was
sung), `stills/` (intro, gag, merge, walk, words, recap, end). Exit 3 when ElevenLabs has no credits for a song (the
pipeline makes another kind of video instead), 4 when no clean take or render.

## A day's spec

Copy `examples/<gag>.json` for the sound and change only the words (from `data/words.json`: the word, its picture and
its Malayalam meaning), the gag lines of the verse if you like, and their cue phrases. `spec.schema.json` describes
every field. Daily runs never write code.

Lyric rules (also in the schema): never put the sound right before a word it can run into and be heard as something
rude ("sh too" was heard as a swear word); sing the sound before each word ("ch, ch, chair!"); four verse lines; only
the app's own words, each containing the sound.

## The gags

| Gag | Sound | The story (from the app's own lesson line) | Intro world | Walk world |
|---|---|---|---|---|
| `shush` | sh | S hisses, Unni the baby elephant sleeps in a Kerala cradle, H puts a finger on its lips: "shhh!" | backwaters | kovalam |
| `train` | ch | "like a train": a toy train rolls in with H on board, C points, the chimney puffs "ch, ch", H hops off | munnar | onam |
| `shy` | th | "a tongue-out sound, don't be shy": T hides its eyes, H sticks its tongue out, then both do | vallamkali | munnar |
| `bell` | ng | "a ringing sound": N pulls a temple bell's rope, G hums "nnng" with the bell | pooram | onam |
| `friends` | qu | "Q never goes anywhere without his friend U": Q looks around alone, U arrives, a duck waddles by "quack!" | backwaters | kovalam |
| `hands` | ck | "C and K are holding hands... at the end of a word": a sign reads "du_", they hold hands and jump, it reads "duck" | munnar | kovalam |
| `bee` | ee | "a long, happy sound, like a bee in a tree": a bee loops round a tree, both grin "eee" | spice | munnar |
| `boat` | oa | "like a boat on the water": O hops into a canoe, it wobbles, "oh!" | backwaters | kovalam |
| `rain` | ai | "the rain on our roof": rain over a Kerala house, an umbrella over both, "drip drop!" | munnar | kovalam |
| `moon` | oo (long) | "like the moon": at night the moon rises, both look up, "ooo" | night | night |
| `coconut` | ow | "like when you bump your toe": a coconut drops from a palm onto W, "ow!", O helps | kovalam | onam |

Each gag's code is in `engine/src/gags.js` (world, intro, fx, outro), its props in `engine/src/props2.js`. All use the
same cues: title, gagA, gagB, gagBSound, together, merge, mergeSound, the word cues, end (optional), recap, outro.
None copies another creator's gag.

## Adding a gag

1. Pick the sound's line in `data/sounds.json` (`intro_en`) and turn it into a two-beat story.
2. Write it in `engine/src/gags.js` with the shared pieces (`base`, `together`, `singing`, `mergeHop`, `mergeBurst`,
   `outroBase`, `ride`, `hopArc`). `intro` must depend only on t: any frame can be rendered alone.
3. Add its world to `GAG_WORLD`, its name to `GAGS` in `make.py` and to the schema's `gag` enum, and a template to
   `tools/make_examples.py`; run it to write `examples/<gag>.json`.
4. Look at it without credits: copy the example, add `"fake_song": true`, run `make.py ... --prepare` and open `stills/`.

## Testing without credits

- `"fake_song": true`: evenly timed words over a quiet hum (`fake_timeline.py`), every cue found.
- `"song_file"` and `"stt_file"`: an existing take, for example the first sh song in marketing-hq.

## Timing and speed

- `cues.py` matches each cue phrase in the sung words in order. Speech-to-text hears sung letters and sounds loosely, so
  single letters match their spoken names ("see" for C) and `<S>` matches the ways the sound is heard ("chuh").
  A phrase that is not heard is placed between its neighbours and listed in `report.json` warnings.
- Rendering is canvas 2D in headless Chromium: about 0.12 s a frame on a Mac, so about 2 minutes for a 24 s song.
  On a GitHub runner without a GPU expect two to three times that. `--draft` renders 10 frames a second for checks.
- Parts for parallel runners: `--prepare` once (makes the song and the cues), then `--part n --from a --to b` per
  runner (pictures only), then `--join <dir>` (joins the parts, adds the sound, cover, stills and report).
