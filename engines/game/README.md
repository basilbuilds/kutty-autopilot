# Game engine: the 08:00 sound game, five formats

A phonics sound quiz in the look of the app's own reels (it began as a port of Kutty Phonics' reel engine, "02 guess the
sound"). Every day is a different game (Bazi 2026-11-30: "every day different types of games"), each with its own
question, its own composition, its own world and its own music key and tempo:

| Format | The question (Malayalam / English) | What the viewer sees and does | World, music |
|---|---|---|---|
| `first_sound` | ഏതാണ് sss-ൽ തുടങ്ങുന്നത്? / Which one starts with sss? | three white cards in a pyramid (one over two); pick the picture that starts with the sound | backwaters (blue sky, water, palms), 112 bpm in C |
| `odd_one_out` | ഏതാണ് sss-ൽ തുടങ്ങാത്തത്? / Which one does not start with sss? | four pastel cards in a square; three start with the sound, one does not; at the reveal every card shows its first letters (s s s and f) | kovalam (sunset), 120 bpm in D |
| `blend` | ശബ്ദങ്ങൾ ചേർത്തു പറയൂ! / Blend the sounds! | sound beads (s, u, n: consonants blue, vowels red) light up as the teacher says each sound, then faster; the child says the word; the beads join and the mystery card turns over | munnar (tea hills), 100 bpm in F |
| `which_letter` | ആദ്യത്തെ അക്ഷരം ഏതാണ്? / What is the first letter? | one big picture, three letter tiles; the teacher names the picture; pick its first letter | onam (festival gold), 116 bpm in A |
| `end_sound` | ഏതാണ് sss-ൽ അവസാനിക്കുന്നത്? / Which one ends with sss? | three rows, each word's sounds as dots with the last one ringed; at the reveal the right row spells its sounds (b u s, the last in mango) | kathakali (night, stars), 96 bpm in G |

Every round: the question under a "3 സെക്കൻഡ് ചലഞ്ച്!" / "3-second challenge!" ribbon with a ringing alarm clock (the
countdown is 3 s, so it is true; the held reviews of 6 to 8 Dec found a plain question no hook), the teacher (the sound
itself said from the app's own spelling of it; the odd one out and the blend open on the sound, not on an instruction),
a 3-2-1 countdown with its label beside it ("ഉത്തരം പറയൂ!" / "Say your answer!", in a blend "വാക്ക് പറയൂ!") so a parent can
pause, then the answer lit green with a burst of light rays and confetti from BEHIND its card, the word, its
Malayalam meaning (Malayalam days), the sound (not in a blend or an odd one out, whose cards show it), a word of praise.
Two rounds: about 30 s (a blend about 34 s: every sound is said twice). It closes on the end card, three
groups centred in the safe area: the app (icon, Kutty Phonics, കുട്ടി ഫോണിക്സ്), the offer (Free to download and "Everything free, no ads"
in one mango block, the App Store and Google Play badges), the ask ("APP എന്ന് കമന്റ് ചെയ്യൂ") and the trademark lines
(22 px on white); the end card stays up to the last frame.

## Which game on which day

`plan_game` in pipeline/kinds.py picks the format from the slot's day: the five in the order above, one a day, starting
from 2026-11-30 (a first-sound game). So two days running never share a format and a format comes back after five days.
A format used in the last 4 days (a remade or moved slot) is skipped for the next one in the order, and a format that
cannot be planned (not enough fresh words) gives way to the next. It plans the two rounds from the app's own data
(data/words.json breakdowns, data/sounds.json), with the quiz picture list QUIZ_OK, the look-alike sounds CONFUSE (and
CONFUSE_END for endings, LOOKALIKE for letter shapes), no word from the last 12 games, then runs the engine's
`check_spec`. The topic it records has `format`, `sounds`, `words` and `lang`.

## Run

```sh
npm ci && npx playwright install chromium        # once
python3 engines/game/make.py --spec engines/game/examples/odd_one_out_ml.json --out out/game
python3 engines/game/make.py --spec <spec> --out <dir> --silent --check-only     # layout check only, no credits
python3 engines/game/test_game.py                                               # tests (no credits)
```

Needs ffmpeg, Node 18+, Python 3.9+ (standard library only), and `ELEVENLABS_API_KEY` (or `GEMINI_API_KEY`, the
fallback voice) in the environment. Writes the contract's files (engines/README.md): `video.mp4`, `cover.jpg`,
`report.json`, `stills/` (one PNG per scene). About a minute for a 30 s video on a Mac.

Split rendering (contract): `--from 0 --to 9 --part 1` writes `part_1.mp4` (no sound) and `--join <dir>` joins the
parts with the sound, cover and stills (each part checks its own frames; the join adds their findings). `--draft`
encodes faster at lower quality. `--prefer gemini` tries Gemini first. `--silent` puts silence of about the right
length in place of every line (layout tests only; never posted).

## Spec

`spec.schema.json`; one example per format in `examples/`:

```json
{"kind": "game", "format": "odd_one_out", "lang": "ml", "world": "kovalam",
 "rounds": [{"sound": "s", "choices": ["sun", "sock", "fish", "snake"], "answer": 2},
            {"sound": "b", "choices": ["bus", "hat", "bell", "bag"], "answer": 1}]}
```

- `format`: one of the five (an older spec without it is a `first_sound` game).
- `lang`: `ml` is Naina Teacher (teacher_ml) with Malayalam text, and she adds the word's Malayalam meaning
  ("എന്നാൽ കപ്പൽ."); `en` is Arun Sir (teacher_en) with English text. Malayalam every day for now (kinds.game_lang).
- `world`: the scenery (see the schema); without it, the format's own world.
- Rounds, one or two (no picture twice in one video):
  - `first_sound`: `sound`, three `choices`, `answer`. The right word starts with the sound by its breakdown in
    data/words.json ("ship" starts with sh, not s; c, k and ck count as one sound), the others do not. No magic-e sounds.
  - `odd_one_out`: `sound`, four `choices`, `answer` = the one that does NOT start with the sound. The other three start
    with it AND with the same letters (they are labelled at the reveal, so cat, cow, kite is refused).
  - `blend`: `word`, 2 to 4 sounds that spell it in order (sun = s+u+n; a split vowel such as snake's a_e is refused),
    each sound one the teacher can say on its own (lib/sounds_say.json).
  - `which_letter`: `word`, three `letters` (letters or pairs the app teaches: s, m, sh, ch...), `answer`. The right tile
    is the spelling of the word's first sound; a tile that is also right (k for cat) or that the word starts with (s for
    ship) is refused.
  - `end_sound`: `sound`, three `choices`, `answer`. The right word ends with the sound by its breakdown and spells it
    sound by sound (the reveal shows h ou se); the others do not end with it.
- The ferry that crosses the backwater is left out when a card is a boat (a ship round would show two ships).

## Layout

One layout for every format, inside the brand safe area (brand.json: x 60 to 918, y 290 to 1600), centred on the frame
in a 756 px column (x 162 to 918):

| Zone | Where | What |
|---|---|---|
| top | y 296 to 586 | the challenge ribbon and the question (70 px Malayalam, two lines), then the answer word (132 px, its sound's letters in mango) |
| centre | y 590 to 1390 | the format's cards, centred in the zone (330 px pyramid cards, 316 px square cards, 170 px beads and a 460 px mystery card, a 440 px picture and 200 px tiles, 700 x 232 rows) |
| voice band | y 1410 to 1590 | ONE thing at a time: the caption of the spoken line (48 px, every word in full ink on opaque white, at most two lines: a line a little too long is set up to 16% smaller, a longer one is shown in parts, both measured in the page), the sound chip (speaker and "sss") while the sound plays, or the countdown and its label |

Every card has one radius (44 px) and one shadow. Letters are Andika with its tailed l (OpenType cv39): the plain l read
as a capital I on a tile. Outlined text carries four ink shadows 3 px out (`--plug` in page.css): Chrome's text stroke
left pinholes in the small closed loops of Malayalam letters (ത, ട, ന്ന), which showed the sky through as stray dots. Effects live in a layer under the scenes: the right answer's light
rays and confetti come out from behind its card and can never cover a picture, a word or a face. A wrong card is greyed
and a little smaller (not faded); in the odd one out the three same-sound cards keep their colours with a mango ring.
Each round slides in while the last slides out, 1080 px apart, so they never overlap. Nothing in the voice band comes
up before the one before it is gone (a sound chip still fading out over the caption was the ghost of 2026-11-30).

## Scenery

Each world (`backdrop` in make.py) is drawn in bands so the frame is full without anything behind the game:

| Band | Where | What |
|---|---|---|
| sky lane | y 0 to 282 | a drawn sun (its rays turn) and two clouds drifting slowly in their own lanes and three birds (backwaters, Kovalam, Munnar); the moon and stars (Kathakali night); two strings of bunting (Onam) |
| beside the game | x under 154 and over 926 | small palms (or trees) on the far bank beside the voice band; at night, stars in the strips beside the cards |
| foreground | y 1600 to 1920 | the water with the boat (the sailboat picture without its block of sea, a white wake under it, sailing x 250 to 680 over the whole video, always in the frame), big palms in the near corners, the grass, lotus or marigold flowers |

Every piece has class `deco` and a `data-name`; the ones marked `data-whole` (sun, moon, clouds, birds, boat) must stay
whole in the frame. What drifts moves from `data-x0` to `data-x1` over the whole video. The scenery never repeats a
picture the game asks about: the sun is drawn (the app's sun picture is a quiz word), the clouds, moon, big stars or the
alarm clock are left out when a card shows them, and Munnar's trees become palms when a card is a tree.

## Checks

`report.json` `checks`:

- `loudness_ok`: -14 LUFS, true peak under -1 dB.
- `layout_ok` and `layout_issues`: render.mjs runs `layoutIssues` (lib/page.js) in the page at every second frame, every
  still and the cover. Every element that is read or that the video is about carries class `blk` (data-name says what it
  is). At each moment none of them may overlap another (text on text, text on a card, card on card), be covered by
  anything else (confetti, a stray element: asked of the page with elementFromPoint), be cut by the frame, be outside the
  safe area, or be half visible while nothing is moving (a ghost); inside a card its picture, letters and dots (class
  `sub`) may not overlap. Scenery (class `deco`) may not sit within 8 px of any of them (it lets clicks through, so
  elementFromPoint cannot see it; this is measured by rectangles), and scenery marked `data-whole` may not be cut by the
  frame. Stills and the cover are taken at a settled moment near their time (nothing mid-fade) and
  checked strictly.
- `safe_area_ok` and `safe_area_issues`: the same, at the stills.

A failed layout or safe-area check holds the video: make.py writes the report and exits 4. `test_game.py` proves the
check catches what went wrong on 2026-11-30 (confetti over the right card, a sound chip over the caption) and a card cut
by the frame, and what the held reviews of 2026-12-06 to 12-08 found (a cloud behind the headline, the boat cut by the
frame, a palm behind the caption; and a star behind a card), checks the scenery never repeats a card's picture and stays
in its bands, renders every example's layout clean, and plans 15 days in a row.

## How it sounds

- Every line goes through pipeline/voice.py and is cached in `<out>/cache` by voice and text (and in
  `KUTTY_VOICE_CACHE` between GitHub runs), so re-rendering costs nothing. The sound itself is spoken from the app's own
  spelling of it (`lib/sounds_say.json`, taken from the app's content source: "സ്സ്സ്" for s), which both teachers'
  voices read as the pure sound; words use the app's spelling overrides (`lib/say_word.json`). A new Malayalam game costs
  about 100 to 200 ElevenLabs credits; its repeating lines (each format's question, the praise, the sounds) are paid once.
- Music and effects are made from sine waves in `lib/synth.py` (a kalimba arpeggio loop in each format's key and tempo, a
  woodblock tick, a card pop, a right-answer chime, a sparkle): nothing licensed, nothing to download. The music ducks
  under the voice; the mix is -14 LUFS, true peak under -1.5 dB.
