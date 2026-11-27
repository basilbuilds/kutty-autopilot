# Song engine: a letter-friends song for one sound

Two letters come alive in the app's style, a little story (a gag) shows why they make their sound together, they walk
through one of the app's Kerala worlds past 3 to 6 of the app's picture words (each with its Malayalam meaning), a
recap shows every word, and the end card shows the app and the store badges. The song is sung (ElevenLabs Music) and
every cue is timed to the sung words. About 25 seconds, 1080x1920.

```
python3 engines/song/make.py --spec spec.json --out <dir> [--fps 30] [--draft]
```

It keeps the contract in `engines/README.md`: `video.mp4`, `cover.jpg`, `report.json` (with the transcript of what was
sung and the picture checks below), `stills/` (hook, intro, gag, merge, walk, words, recap, end). Exit 2 for a spec
that breaks a rule below, 3 when ElevenLabs has no credits for a song (the pipeline makes another kind of video
instead), 4 when no clean take or render.

## A day's spec

Copy `examples/<gag>.json` for the sound and change only the words, the gag lines of the verse if you like, and their
cue phrases. `spec.schema.json` describes every field. Daily runs never write code. `make.py` refuses (exit 2):

- **The hook.** The first line is short and ends with the sound: "S and H, what do they say? Sh!" (at most 9 words),
  and the cue `answer` is that sound. The title card shows "s + h = ?" from the first frame and the sound when it is
  sung, never later than 3 s; the gag's things are on screen from the first frame.
- **Words whose picture names them.** Only words in `data/picture_words.json` `clear` (a 3 year old says that word for
  the picture: no colours, numbers, faces, people, arrows or scenes) that have the sound in the app's breakdown
  (`data/words.json` parts), with the app's own picture. The daily plan offers exactly these.
- **Cue phrases in the lyrics.** Every cue phrase is the first sung words of its moment, exactly as written in the
  lyrics, in song order.
- **Lyrics a child can sing.** Every verse line is a natural sentence (5 or more words in the gag lines), never a stage
  direction: the music model sings every word ("Big smile, eee!" came back as "Big smiley"); the gag is animated.
  Every word is sung the same way, "Ee, ee, bee!". Never the sound right before a word it can run into and be heard as
  something rude ("sh too" was heard as a swear word).

## The gags

| Gag | Sound | The story (from the app's own lesson line) | Intro world | Walk world |
|---|---|---|---|---|
| `shush` | sh | Unni the baby elephant sleeps in a cradle hanging from a palm above them; S hisses, H puts a finger on its lips: "shhh!" | backwaters | kovalam |
| `train` | ch | "like a train": a toy train rolls along the hill with H in its car, C points, the chimney puffs "ch, ch", H hops down | munnar | onam |
| `shy` | th | "a tongue-out sound, don't be shy": T hides its eyes from the start, H sticks its tongue out, then both do | vallamkali | munnar |
| `bell` | ng | "a ringing sound": a temple bell hangs over them, N pulls its rope, G hums "nnng" with the bell | pooram | onam |
| `hands` | ck | "C and K are holding hands... at the end of a word": a sign over them reads "du_", they hold hands and jump, it reads "duck" | munnar | kovalam |
| `bee` | ee | "a long, happy sound, like a bee in a tree": a bee pops in and loops round the big tree behind them ("bzz"), both grin "eee" | spice | munnar |
| `boat` | oa | "like a boat on the water": O hops into a canoe, it wobbles, "oh!" | backwaters | kovalam |
| `rain` | ai | "the rain on our roof": rain from two clouds, they look up, an umbrella opens over both, "drip drop!" | munnar | kovalam |
| `moon` | oo (long) | "like the moon": at night the moon rises from behind the hills, both look up, "ooo" | night | night |
| `coconut` | ow | "like when you bump your toe": they dance under a palm, a coconut drops on W ("bonk!"), "ow!", O helps | kovalam | onam |
| `friends` | qu | Q looks around alone, a duck swims by, U arrives, "quack!" (no example: the app has one qu picture that names its word, squid) | backwaters | kovalam |

Each gag's code is in `engine/src/gags.js` (world, intro, fx, outro), its props in `engine/src/props2.js`. None copies
another creator's gag.

## The frame

Top to bottom: the title or word card (y 300 to 650), the gag's things or the word pictures (y 600 to 990), the two
letters standing centred on the frame (feet at y 1430; a pair too wide is drawn a little smaller), the store badges from
the recap on. Everything that matters stays in the safe area (x 60 to 918, y 290 to 1600). Emoji are never drawn bigger
than their own 256 px (`drawImg` caps it); bigger things (palms, the bee's tree, the umbrella) are drawn as shapes.
During the walk each word's picture appears big (220 px) as it is sung: on the water left of the pair (sea, jump) or
right of the pair in a white circle (sky, sand, ground), one per row at a time.

## Checks in report.json

`make.py` draws every frame again without pictures (10 a second, `render.mjs probe`) and checks what was drawn. Each is
`{"ok": true|false, ...}`; the daily review holds a video with a failed one:
`hook_by_3s` (the answer and the gag's things on screen by 3 s), `max_dead_gap_s` (nothing new on screen for at most
2.6 s: a card, a picture, a burst, a puff, a pose), `no_upscaled_emoji`, `props_in_safe_area`, `props_no_overlap`,
`cards_in_safe_area`, `letters_in_safe_area`, `letters_centred` (within 30 px whenever both stand on their spots),
`word_pictures_big` (each word's picture at least 180 px), `bursts_clear` (no burst over a card or the gag's things),
plus `loudness_ok`, `banned_words`, `cues_heard`, and `song_lead_cut_s` (the music cut before the first sung word).

## Testing without credits

- `"fake_song": true`: evenly timed words over a quiet hum (`fake_timeline.py`), every cue found.
- `"song_file"` and `"stt_file"`: an existing take, for example the first sh song in marketing-hq.

## Timing and speed

- An ElevenLabs take opens with 0.5 to 3 s of music before the first sung word: `cues.py` cuts it (0.35 s kept, faded
  in), so the video starts with the singer. The untouched take stays in `work/song.untrimmed.mp3`.
- `cues.py` lines up the lyrics with what speech-to-text heard, word by word, so every lyric word gets a time: heard,
  or placed from its heard neighbours in the same line (right after the word before it). Sung letters and sounds are
  heard loosely: single letters match their spoken names ("E" for "ee"), `<S>` matches the ways the sound is heard
  ("chuh"), a word one letter off counts, two words heard as one ("smiley" for "smile, eee") count, and tags like
  "[buzzing]" are ignored. A cue that was not heard is placed that way and listed in `report.json` warnings.
- The first second moves: a hello hop, the "?" bouncing until the answer. The walk starts in the middle of the music
  break between the sound said together and the first word; an "echo" (a hop and the sound in a burst) fills any
  stretch longer than 2.4 s; the recap cards pop one by one until the gag's world comes back; the end card stays at
  most 2.6 s. Bursts go where a gag's `spot` says, clear of the card and the gag's things (the bee waits on its tree).
- Rendering is canvas 2D in headless Chromium: about 0.12 s a frame on a Mac, so about 2 minutes for a 24 s song.
  On a GitHub runner without a GPU expect two to three times that. `--draft` renders 10 frames a second for checks.
- Parts for parallel runners: `--prepare` once (makes the song and the cues), then `--part n --from a --to b` per
  runner (pictures only), then `--join <dir>` (joins the parts, adds the sound, cover, stills, checks and report).

## Adding a gag

1. Pick the sound's line in `data/sounds.json` (`intro_en`) and turn it into a two-beat story; every gag line needs
   something new on screen (a pose, a puff, a burst, a prop).
2. Write it in `engine/src/gags.js` with the shared pieces (`base`, `together`, `singing`, `mergeHop`, `mergeBurst`,
   `outroBase`, `ride`, `hopArc`). The letters start on `G.apart` (centred) and end on `G.pair`; the gag's things go
   above them, drawn inside `gagProps(...)` so the checks see them. `intro` must depend only on t.
3. Add its world to `GAG_WORLD`, its name to `GAGS` in `make.py` and to the schema's `gag` enum, and a template to
   `tools/make_examples.py`; run it (it checks every example).
4. Look at it without credits: copy the example, add `"fake_song": true`, run `make.py ... --prepare`, open `stills/`
   and the checks in `report.json` after a full render.
