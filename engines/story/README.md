# engines/story: 3D stories for parents

A 15 to 35 s, 9:16 story about one sound with a curious hook, in a different format every day (a riddle, a treasure
hunt, a race, a mix-up, a mystery, a magic letter, a bedtime story; see "Story formats"): toy-like props and picture
cards on the sea or in a Kerala courtyard by day or night (the porch only at Christmas), the Kutty Phonics lesson as an
app screen, and the end card. The narrator tells it and Ammu's voice joins in.

**No people since 2026-12-11.** Every daily story of 8 to 10 December was held by the review for the 3D people (half-shut
eyes, a head on the body like a helmet with no neck, stiff tube arms, smeared clothes: visuals 4 to 5 of 10), while the
approved octopus riddle had none. The templates that draw people (face_react, show_card, two_shot, and end_card at home)
stay in the engine for old specs and the samples, but pipeline/kinds.py `check_story` refuses them, refuses lines by
Amma or Papa (only `narr` and `ammu`, heard as a voice over the things, speak) and keeps the dark porch for the Christmas
story (its pillar cut a card on 10 December). The examples follow this. The daily run writes only a spec (JSON): lines, a hook and a list
of shots built from the templates below. No code per story.

```
python3 engines/story/make.py --spec spec.json --out DIR             everything: video.mp4, cover.jpg, report.json, stills/
python3 engines/story/make.py --spec spec.json --out DIR --prepare   voices, timeline and sound only
python3 engines/story/make.py --spec spec.json --out DIR --from 0 --to 6 --part 1    one part: DIR/part_1.mp4, no sound
python3 engines/story/make.py --join DIR                             joins DIR/part_*.mp4, adds the sound, cover, stills, report
```

Options: `--fps 30` (default), `--draft` (15 fps, lite rendering), `--no-hold` (render even when the layout check fails), `--silent` (no voice calls: word times guessed from
the text, no speech; for layout checks at 0 credits), `--stills-only` (stills and cover, no video), `--keep-timeline`
(re-render DIR from its own timeline.json, e.g. a GitHub run's out dir after an engine change: the takes' timing is
kept, no voice calls, a silent sound track when DIR has no vo.wav; the spec must have the same lines).

Exit codes (engines/README.md): 0 ok, 2 bad spec or a cue that does not land on a spoken word, 3 no voice (out of
credits on both ElevenLabs and Gemini), 4 render failed or the layout check held the video (before the render).

Outputs in DIR: `video.mp4` (1080x1920, 30 fps, H.264 High, 12 Mb/s, AAC 192k 48 kHz stereo, -14 LUFS within 1 dB,
true peak under -1 dB), `cover.jpg` (the hook frame without a caption, 1080x1920), `stills/shot_NN_<template>.png` (the middle
of every shot, on a video frame), `report.json` (duration, voices, checks, warnings, transcript, shots, stills). Working files: `timeline.json`,
`edit.json`, `vo.wav`, `mix.wav`, `meta.json`.

Try it at 0 credits:

```
python3 engines/story/make.py --spec engines/story/examples/sheep_sea.json --out out/sheep    # its own takes
python3 engines/story/make.py --spec engines/story/examples/cat_kite.json --out out/cat --stills-only --silent
```

## How a story is made

1. `make.py` checks the spec (`spec.schema.json`, plus the props, sets, moods, sounds and words it names).
2. Every line gets a take from `pipeline/voice.py` (ElevenLabs first, Gemini when ElevenLabs is out), cached in
   `build/voice-cache/` by a hash of role, tag and text, so a story is never paid for twice. A line can bring its own
   take instead (`"audio"`: an mp3 with a `.words.json` beside it, as in `examples/sheep_sea.json`).
3. The takes are trimmed (silence under -48 dB, keeping 40 ms before and 90 ms after), the narrator is sped up 1.06x,
   and they are laid end to end with a 0.22 s gap (per line `gap`, spec `gap`) and a 1 s tail. The word times from the
   alignment give the caption cards and the cues; the loudness per 1/30 s per speaker moves the mouths (lip sync).
4. Every cue is checked against the spoken words (exit 2 with the line's words if one misses).
5. `render.mjs` opens `index.html` in headless Chromium (Playwright), builds the shots from the templates, and the
   sound is mixed: the voice, an optional music bed, the app's tap and drop sounds on the card cues, then loudness
   normalised to -14 LUFS.
6. Frames (720x1280) are piped to ffmpeg; the join scales them to 1080x1920 and adds the sound.
7. The stills: the `stills/` folder is emptied, one still per shot at its middle (snapped to a video frame), named after
   its shot; a shot that ends on its payoff (hunt, race, mystery, magic, riddle) gets its still 0.3 s before its end, so
   the reviewer sees the finds, the winner or the reveal (2026-12-11; kinds.py leaves a 0.7 s pause after the line of
   the last find, so the payoff stays on screen long enough and has settled in the still). The video render saves those frames and the cover as it goes (video-stills/), so no second page builds
   every shot again; `--stills-only` renders them on a page of their own. Two checks guard them, because the reviewer judges the video by its stills:
   `stills_shots_ok` (the page drew the shot it was asked for) and `stills_match_video` (each still is the frame the
   video shows at that time: a mean grey difference under 14 at 72x128; the same frame scores about 0 to 2, another
   shot 40 or more). Either one false holds the video.

### Voices

| `who` | voice role (pipeline/voice.py) | face |
|---|---|---|
| `narr` | `narr_ml` (ElevenLabs "Aadhira", Gemini "Kore") | none, the storyteller |
| `ammu` | `ammu` (ElevenLabs, Gemini "Leda") | Ammu's mouth moves |
| `amma` | `narr_ml` | Amma's mouth moves |
| `papa` | `narr_ml` | Papa's mouth moves |

Amma and Papa have no voices of their own yet: they speak with the narrator's voice, so a story reads best when Amma
or Papa says one short line and the narrator carries the rest. There is no male Malayalam voice for Papa.

### Captions

Each line's caption is its `show` text, shown as short cards timed to the spoken words: by default whole phrases (up to
3 words or 24 letters a card, a new card after ! ? : or a full stop, after a comma that ends two words or more and after
the sound said on its own, never between Naina Teacher, Arun Sir or Kutty Phonics, and a lone last word joins the card
before it), or exactly the split in `cards` (the cards together must be the `show`
words). Give `cards` only to keep a longer phrase together; never cut a phrase in half ("രണ്ടിന്റെയും ആദ്യ" | "ശബ്ദം
ഒന്ന്" read as two broken pieces). `show` should have the same number of words as `say` (without `[tags]`); when it
does not, the words are spread by position and the report warns.

Since 2026-11-30 every caption sits in ONE band for the whole story: a white card with ink letters (the game's look),
its top always at y 1368 of 1920, inside y 1360 to 1560 (one or two rows, never three: long cards get smaller words,
46 down to 38 px on the 720 page, 69 to 57 px of 1080, then two rows down to 30 px, 45 of 1080: 32 px until the band
narrowed from 540 to 504 px on 2026-12-01, when the app line's card "Naina Teacher മലയാളത്തിലും Arun Sir ഇംഗ്ലീഷിലും"
took three rows and held the story of 2026-12-08). Ammu's lines are on a mango card.
Every template frames what it is about above the band, so a caption never covers a face, a card or a prop (the layout
check below holds a video where one does).

### Hook, cover and end card

- `hook`: up to two white rows (`lines`) and one big mango row (`gold`) on a solid ink plate (a soft dark band over a
  busy set read as muddy: Bazi 2026-11-30), its top at y 290 of 1920, from the start until just before line 1 (or
  `hook.until`). The gold row shrinks to stay one row inside the plate, but a short one (about 12 letters) reads best:
  "ആടോ?!", "വള്ളത്തിലോ?!". The first shot frames its prop below the plate.
- `cover_at`: the cover frame (default: a little before the hook goes). The cover is that frame with the hook and no
  caption. The hook starts at y 290 of 1920, so the cover reads in the 4:5 crop of its middle.
- `end_at`: when the end card comes in (default: the last line). As large as the game's end card: the story blurs and
  dims behind a cream panel (x 96 to 882, y 354 to about 1400) with the app icon, "Kutty Phonics" and "കുട്ടി
  ഫോണിക്സ്", "free to download" and "everything free, no ads", the App Store and Google Play badges (assets/badges, never
  redrawn), the ask "APP എന്ന് കമന്റ് ചെയ്യൂ" and the trademark lines. Captions step aside while it shows, so the last
  line should be the ask itself.

## Cues

Every time in a spec is a cue on the spoken words, so nothing moves when a voice reads a little faster or slower:

| cue | means |
|---|---|
| `"L3"` | line 3 starts (lines count from 0) |
| `"L3!end"` | line 3 ends |
| `"L3@ship-ലെ"` | that caption word in line 3 starts (the `show` word, or the spoken `say` word; punctuation is ignored) |
| `"L3@i#2"` | the second "i" in line 3 |
| `"L3@നീട്ടി!end"` | that word ends |
| `"L3@ee~0.2"`, `"L3~-0.3"` | 0.2 s after, 0.3 s before |
| `12.5` | seconds from the start (for tests; a daily spec should use words) |
| `{"line": 3, "word": "ee", "n": 0, "edge": "end", "offset": 0.2}` | the long form |

A shot starts at its `at` cue minus `lead` (default 0.1 s; the first shot starts at 0) and lasts until the next shot.
Every parameter that is a cue (wave, left_card_at, morph_at...) is resolved the same way.

## Templates

`set` values: `home` (the Kerala home in a warm evening light: the cot, the window, the door, the lamp), `sea` (the
sunny sea with waves, a beach and palms), `garden` (a sunny Kerala courtyard: grass, a red-earth path, a laterite wall,
the corner of a white tiled-roof house, coconut palms, a hibiscus bush), `night` (the same courtyard under the moon),
`porch` (the Kerala porch at night, the kit's set; `festive: true` hangs the Christmas star lantern).

### prop_in_world

A prop in a set: bobbing on the sea in a pink swim ring (things that float sit on the water by themselves) or standing
on the ground. It blinks, looks around, and can wave and tilt its head. The hook shot of every story: as the first shot
it stands its prop below the hook headline's last row (measured once the fonts are in) and above the caption.

| param | values | default |
|---|---|---|
| `prop` | any prop, or a card standee `card:<word>` (required) | |
| `set` | `sea`, `garden`, `porch` | `sea` |
| `camera` | `hero` (the prop fills the middle), `close` (bigger, may run past the sides), `wide` (small, lots of set) | `hero` |
| `ring` | true or false: the swim ring on the sea | on for props that do not float |
| `side` | 1 or -1: which way it turns and which side the camera is on | 1 |
| `turn` | its yaw toward the camera, radians | the prop's own (`turn`) or 0.28 |
| `look` | [x, y], -1 to 1: where its eyes look | a little aside |
| `wave` | cue: it raises a paw (or a wing) and waves | none (with a kite in `with`: the paw is up holding the string) |
| `tilt` | true: the head tilts in the first second (a puzzled look) | false |
| `with` | `{prop, offset: [x, y, z], scale, string}`: a second prop beside it, e.g. a kite on a string from the paw (`string` defaults to true only for a kite; anything else just stands beside it) | none |

### face_react

A close face with a mood; the mouth moves when that person speaks. At home: Amma (or Papa) in the doorway with Ammu
on the cot looking at them, or Ammu on the cot, optionally with the phone showing the lesson. In the garden or on the
porch: the person stands facing us, head and shoulders, the head framed by measure (`HEAD_REGION`).

| param | values | default |
|---|---|---|
| `who` | `amma`, `papa`, `ammu` (required) | |
| `mood` | `puzzled`, `surprised`, `happy`, `proud`, `thinking`, `listening`, `worried` | `happy` |
| `set` | `home`, `garden`, `porch` | `home` |
| `phone` | Ammu at home only: `up` (looking at it, the screen toward us) or `chest` (lowered, smiling at us) | none |
| `sound` | with `phone`: the lesson on the screen (an id in data/sounds.json) | the first sound |

### show_card

Amma holds the tablet up in front of her with a picture card (the app's picture, the word with letters coloured, the
Malayalam meaning), under her face and beside Ammu's; only Amma touches it (Ammu's hands stay in her lap, so no arms
cross); both faces in the frame. Always at home.

| param | values | default |
|---|---|---|
| `word` | an app word (data/words.json), required: its picture and meaning come from the app | |
| `mark` | the letters to colour (red for vowels, blue for consonants), e.g. `"i"`, `"ee"`, `"a_e"` | none |

### compare_props

Two props side by side with a word card above each: the cards pop in on their cues (with a tap), the left card's
marked letters pulse, the right card's stretch (a long sound), and the left prop can turn into the right one and back
(with a poof and a drop sound). The heart of most stories: "ship" and "sheep", "cat" and "kite". Each prop is sized to
about 0.6 m by its height or its width, whichever is bigger (vehicles a little longer), and a long word gets smaller
letters on its card, so both props and both cards stay in the frame.

| param | values | default |
|---|---|---|
| `left`, `right` | `{prop, word, mark}` (required): the prop (or a card standee `card:<word>`), the card's word, the letters to colour | |
| `set` | `sea`, `garden`, `porch` | `sea` |
| `left_card_at`, `right_card_at` | cues: the cards pop in | 0.3 s and 1.2 s into the shot |
| `pulse_at` | cue: the left marked letters pulse once (a short sound) | none |
| `stretch_from`, `stretch_to` | cues: the right marked letters stretch (a long sound), then ease back | none |
| `morph_at`, `morph_back` | cues: the left prop turns into the right one, and back | none |

### app_lesson

The Kutty Phonics lesson for any sound in data/sounds.json (48 sounds, from `s` to `u_e`) as a flat app screen
(src/kutty.js `appLesson`), not a 3D phone: world 1's scenery, the lesson's game bar, the letter card in the vowel or
consonant colour, "In Malayalam" with the sound bridge, a word card (the app's picture, the word with the sound's
letters coloured by the app's own breakdown, its Malayalam meaning) and both teachers with their names. One fixed
layout above the caption band (bar y 340, letter y 572, pill y 800, word card y 884 to 1094, teachers y 1110 to 1320);
every piece pops in within 0.5 s of the shot's start and stays whole. (The old close-up of Ammu's phone was a stretched
screen with empty space, the pill still faded at the start, the captions on the word card, the teacher cut off and a
keyword the story never said: Bazi 2026-11-30.) The line over this shot points at the letter, the sound or the word
card ("ഈ ആ", the letter, the word).

| param | values | default |
|---|---|---|
| `sound` | an id in data/sounds.json (required), e.g. `ee`, `sh`, `c`, `a_e` | |
| `word` | the word card: an app word with the sound that the story SAYS (pipeline/kinds.py fills it in: the lesson's own keyword when the story names one, else the story's first word with the sound) | the lesson's first keyword |
| `view` | kept for old specs (`close`, `phone`): both draw the same screen | |

### two_shot

Amma and Ammu together on the cot with the tablet. At home.

| param | values | default |
|---|---|---|
| `mode` | `down` (both look down at the tablet in Amma's lap), `show` (held up to us as in show_card), `each` (they look at each other) | `each` |
| `screen` | `map` (the app's worlds map), `lesson` (the lesson for `sound`), `card` (the card for `word`, `mark`); seen in `show`, only its glow in the others | `map` |
| `sound`, `word`, `mark` | as in app_lesson and show_card | |
| `sit_in` | `down` mode: Amma sits down at the start | false |
| `end` | the end card's shot: both smile at us, heads up, both whole faces above the card | false |

### payoff

The payoff: a vehicle moving through a set with a prop riding on it, waving at us. The ship and the boat sail on the
sea; the bus, the van and the train drive along the garden path (make.py refuses one on the sea). Often the last shot,
under the end card.

| param | values | default |
|---|---|---|
| `vehicle` | `ship`, `boat` (on the sea), `bus`, `van`, `train` (on the ground) (required) | |
| `set` | `sea`, `garden`, `porch` | `sea` (`garden` for the bus, the van and the train) |
| `rider` | any prop | none |
| `wave` | false: the rider does not wave | waves |
| `direction` | 1 (left to right) or -1 | 1 |

### end_card

A calm shot under the end card: at home the two of them on the cot smiling at us (two_shot `end`), or a
prop in a set seen wide. (Any template can sit under the end card: `end_at` decides when the card comes in.)

| param | values | default |
|---|---|---|
| `set` | `home`, `sea`, `garden`, `porch` | `home` |
| `prop` | outdoors: the prop | `sheep` |
| `ring` | outdoors on the sea: the swim ring | as prop_in_world |

### The story formats' own shots (src/formats.js)

Each frames what it is about by measure above the caption band, and can be the first shot (it stands below the hook).

**riddle**: a thing as a dark silhouette with a question mark; the mark bounces on each clue; on the reveal its colours
come back with a puff, a tick takes the mark's place and its word card pops up.

| param | values | default |
|---|---|---|
| `prop` | the answer: a 3D prop, or `card:<word>` (required) | |
| `word`, `mark` | its card's word and the letters to colour (required: `word`) | |
| `set` | `garden`, `sea`, `porch`, `night` | `garden` |
| `clue_at` | cues: the question mark bounces | none |
| `reveal_at` | cue: the reveal (required) | |

**hunt**: three bushes in a triangle; each thing jumps out of its bush on its cue (the bush steps aside with a puff) and
its card pops up; a counter at the top (the sound's letter and three slots that fill with the things' pictures, no
words) shows from the shot's start, or once the hook has gone.

| param | values | default |
|---|---|---|
| `sound` | the story's sound (required: the counter's letter) | |
| `items` | three `{prop, word, mark, at}` (required): back left, back right, front | |
| `set` | `garden`, `night` | `garden` |
| `hud` | false: no counter | true |

**magic**: a word card over a thing; a mango letter tile with the new letter waits beside it with a magic wand, then on
`swap_at` flies into the card: the card shows the new word (its new letters stretch once) and the thing puffs into the
new one.

| param | values | default |
|---|---|---|
| `from` | `{prop, word}`: the word before (required) | |
| `to` | `{prop, word, mark}`: the word after, with the sound (required) | |
| `swap_at` | cue: the letter flies in (required) | |
| `letter` | the new letter(s) | the marked letters of `to.word` |
| `set` | `garden`, `sea`, `porch`, `night` | `garden` |

**race**: two things race toward us down the garden path (or across the sea), from far (small, high in the frame) to a
finish tape between two chequered flags in front; the winner gets there on `win_at`, the other a little later; their
cards pop up at the finish and a trophy over the winner.

| param | values | default |
|---|---|---|
| `racers` | two `{prop, word, mark}` (required): left lane, right lane | |
| `winner` | 0 or 1 | 0 |
| `go_at`, `win_at` | cues: the start, the winner at the finish (required: `win_at`) | 0.6 s into the shot |
| `set` | `garden` (land things), `sea` (ships, boats, fish, things that float) | `garden` |

**mystery**: the app's paw prints appear one by one across the garden toward a big bush, a magnifying glass over them;
who left them peeks over the bush, then hops out in front and its card pops up.

| param | values | default |
|---|---|---|
| `prop` | an animal that walks (required): sheep, cat, dog, cow, duck, hen, elephant, ant, pig, parrot, rabbit, zebra | |
| `word`, `mark` | its card (required: `word`) | |
| `prints_at`, `peek_at`, `reveal_at` | cues (required: `reveal_at`) | |
| `set` | `garden`, `night` | `garden` |

### Night, sleep and the Christmas porch

- `set: "night"` (prop_in_world, compare_props, face_react outdoors, riddle, hunt, magic, mystery, end_card): the
  courtyard on a moonlit night: a deep blue sky, a big soft moon, stars, cool moonlight, a warm glow from the house.
- `sleep: true` (prop_in_world, compare_props, end_card outdoors): the props' eyes shut, a little zzz rises over the
  head (bedtime stories).
- `festive: true` (any outdoor shot on the porch): a Christmas star lantern and a string of coloured lights hang by the
  door, in the frame (the app's Christmas season runs 15 December to 5 January).

## Props

All procedural (no model files), toy-like, the same size scale, each with eyes that blink and look (the animals and
the fruit), and the same shape for the templates: `{ id, root, h, w, d, turn, kind, floats, ringY, ringMesh, ringW,
seat, set() }` (src/library.js). Animals and things get a swim ring for the sea; vehicles carry a rider at their
`seat`. No prop has a light of its own. Since 2026-11-28 there is a prop for a word that starts with most story
sounds (a: apple, ant; p: pig, parrot; o: octopus, orange; r: rabbit, rocket; v: van, violin; w: watermelon, whale; z:
zebra; ai: snail, train; ee: bee), so the hook's picture starts with the sound: a story about a with a cat hook made
parents hear "a..." as the cat's sound. pipeline/kinds.py offers the writer the props whose word starts with the sound
(make.py `PROP_WORD`, the same list as here).

| prop | app word | kind | on the sea | notes |
|---|---|---|---|---|
| `sheep` | sheep | animal | ring | from the sheep-sea sample: fluffy wool, waves a hoof |
| `ship` | ship | vehicle | floats | from the sample: white ship, red hull, blue windows, a flag; a rider on deck |
| `cat` | cat | animal | ring | orange with a white chest, whiskers, a curled tail |
| `dog` | dog | animal | ring | brown, floppy ears, a wagging tail, a pink tongue |
| `cow` | cow | animal | ring | white with black patches, horns, a red collar and a bell |
| `duck` | duck | animal | floats | yellow, orange bill, flaps a wing |
| `hen` | hen | animal | ring | white, red comb and wattle, brown tail feathers, flaps a wing |
| `fish` | fish | animal | floats | orange with blue bands, side eyes, a swishing tail (shown side on) |
| `elephant` | elephant | animal | ring | grey baby elephant like Unni, pink ears, a curled trunk, a gold forehead ornament |
| `ball` | ball | thing | floats | striped beach ball that turns |
| `kite` | kite | thing | ring | four-colour kite with a bow tail; flies on a string with `with` |
| `mango` | mango | thing | floats | ripe red-orange mango with a leaf |
| `coconut_tree` | coconut | tree | no ring | a tall palm with swaying fronds and coconuts (also in the garden set) |
| `umbrella` | umbrella | thing | ring | an eight-colour umbrella that turns |
| `boat` | boat | vehicle | floats | a Kerala vallam: long wooden canoe, raised ends, yellow rims, two planks |
| `bus` | bus | vehicle | no | a toy bus (no brand): red and cream, windows, turning wheels; a rider on the roof |
| `apple` | apple | thing | floats | a shiny red apple with a stem and a leaf, eyes on its front |
| `ant` | ant | animal | ring | a toy ant shown side on: big head with the eyes, feelers, six short legs, dark purple like the app's ant |
| `pig` | pig | animal | ring | pink, a round snout, folded ears, a curly tail |
| `parrot` | parrot | animal | ring | a green Kerala parakeet: red hooked beak, dark neck ring, long tail, flaps a wing |
| `octopus` | octopus | animal | floats | lilac, eight arms curling on the ground, waves an arm |
| `orange` | orange | thing | floats | a dimpled orange with a leaf, eyes on its front |
| `rabbit` | rabbit | animal | ring | white, long pink-lined ears, big feet, a cotton tail |
| `rocket` | rocket | thing | ring | a toy rocket on three red fins, a red nose and band, a round window |
| `van` | van | vehicle | no | a toy van (no brand): teal and cream, windows, turning wheels; a rider on the roof |
| `violin` | violin | thing | ring | a varnished violin standing on its end: f-holes, strings, the scroll |
| `watermelon` | watermelon | thing | floats | a big slice (as the app's picture): red with seeds, a white band, green rind, eyes on the red |
| `whale` | whale | animal | floats | a round blue whale, pale belly, flukes, a little fountain from its blowhole (shown a little side on) |
| `zebra` | zebra | animal | ring | white with black stripes, a striped mane, a tail tuft |
| `snail` | snail | animal | ring | soft yellow, eyes on stalks, a brown spiral shell (shown side on) |
| `train` | train | vehicle | no | a toy steam engine (no face, no brand): red boiler, blue cab, puffing chimney, turning wheels; a rider on the cab |
| `bee` | bee | animal | ring | a round striped bee that hovers, see-through wings that flutter, feelers, no sting |
| `card:<word>` | that word | thing | ring | a picture-card standee: the app's card for any app word with a picture (data/words.json), the picture, the word and the Malayalam meaning as show_card draws it, on a thick board with two feet; `card:thumb:th` colours th. For sounds no prop shows (th, thv, ng, oi). It never blinks or waves |

## Sets

| set | light | used by | what is in it |
|---|---|---|---|
| `home` | dusk, warm lamp | face_react, show_card, app_lesson, two_shot, end_card | the kit's Kerala room: the cot with a blanket, the barred window with palms outside, the door with Amma or Papa, a lamp (two_shot, show_card) |
| `sea` | sunny day | prop_in_world, compare_props, payoff, end_card | blue water with moving waves and ripples, a beach with palms on the horizon, soft clouds |
| `garden` | late morning sun | prop_in_world, face_react, compare_props, payoff, end_card | grass, a red-earth path, a low laterite wall, a white house corner with a tiled roof, four coconut palms, a hibiscus bush |
| `porch` | night, porch light | prop_in_world, face_react, compare_props, payoff, end_card | the kit's Kerala porch: the raised floor, the door, the porch light |

## Framing and the safe area

Everything the video is about stays inside the safe area in brand/brand.json (y 290 to 1600, x 60 to 918 of 1080x1920)
in three zones: the hook plate at the top (from y 290), the picture in the middle, the caption band at y 1360 to 1560.
Every composition is centred on the frame's middle (x 540 of 1080) in the games' column, x 162 to 918 (2026-12-01; the
30 Nov layout centred on the safe area's middle, x 489, and Bazi saw it as "more to left").

Framing is measured, not guessed (templates.js `fitView`): a template hands over what the shot is about (the props, the
cards, the vehicle at both ends of its run, a person's head) and the camera is placed so their real outline (mesh
vertices, not boxes) fills a region of the frame: `REGION` x 96 to 882, y 330 to 1330 (from the hook plate's bottom
under the hook), `HEAD_REGION` for a close face (head and shoulders: a waist-up shot showed the stiff arms). So a long
boat, a tall tree and two props with their cards all stay whole and clear of the captions. The people wear full sleeves
and soft matte skin and the home is lit warmer (2026-11-30: bare capsule arms read as a wooden mannequin, the faces
were dim); they work best as head-and-shoulders close-ups and as a small part of a wider shot, so the story formats
let props, cards and sets carry the story.

Checks (report.json; any false holds the video):

- `layout_ok`: `render.mjs dump` poses the story every 0.2 s and just inside every shot's start and end (about 150
  moments for 30 s, no rendering) and records every text box (the caption, the hook plate, the end card's panel, each
  piece of the app screen) with its opacity, every face and every prop, card and vehicle a shot is about (templates
  tag them `userData.subject`). `make.py layout_check` fails when a text box leaves the safe area, a caption leaves its
  band, two text boxes overlap, text covers more than 1% of a face or 3% of a prop or card, a prop or card is cut by
  the frame's edge or runs more than 36 px past the safe area, or anything is half faded after its own fade is over.
  The end card's panel and blur cover the frame on purpose and are exempt. This runs right after the prepare step:
  a failure holds the video there (exit 4, report.json lists every problem with its first time) before the long
  render; `--no-hold` renders anyway for looking at it. `--check-layout` runs this check alone with silent voices (a few
  seconds, no credits, nothing rendered): pipeline/kinds.py runs it on every story the writer sends and hands its
  problems back to the writer before any voice is made (2026-12-08: a story was voiced and held twice for the same two
  layout problems). `python3 engines/story/test_story.py` checks the examples and the held story with it.
- `faces_in_frame`, `faces_in_safe_area`: every person's head (the face, the ears and the hair cap) at three times per
  shot, through the shot's camera; heads under 110 px tall are not judged.
- `hook_clear`: the hook plate covers no face and at most 12% of a prop (the probes during the hook and the cover).
- `stills_shots_ok`, `stills_match_video`: see "How a story is made".

## Speed on GitHub (no GPU)

On Linux, `render.mjs` runs WebGL on SwiftShader (the CPU: `--use-angle=swiftshader --enable-unsafe-swiftshader`) and
the page goes lite: no depth of field or bloom, PCF shadows with a 768 map instead of soft ones, 2x instead of 4x
multisampling, no shadows from point or spot lights (the lamp, the nilavilakku's flame). `GL=gpu` or
`GL=swiftshader` overrides the choice; `LITE=1` forces lite on a GPU. `render.mjs` prints ms per frame and the fps.
SwiftShader spreads one frame over every core it gets (4 to 7 cores busy on a 10-core Mac), so two renders on one
4-core runner do not finish sooner than one; separate runners do.

Where a home frame's time goes (SwiftShader, show_card, CPU time per frame on an M2 Pro): 5.7 s in all; the lighting
of every pixel (ten lights, the environment map, PCF shadows) is most of it (2.0 s with unlit materials); the
nilavilakku's cube-map shadow 0.9 s (now off in lite); the PNG capture 0.19 s wall (now 0.065 s with Chrome's fast
encoder). Tried and kept out (no gain or a visible change): no multisampling, front-to-back sorting, shadow maps every
third frame, anisotropy 1, standard instead of physical skin, no environment map (20% faster, but the faces lose their
soft fill).

Steady ms per frame under SwiftShader at 720x1280, lite, the GitHub story's own frames (M2 Pro, busy with other work):

| shot | before (2026-11-27) | after |
|---|---|---|
| show_card (0.5 to 2.5 s) | 1113 | 877 |
| face_react, Amma at the door (3 to 5 s) | 769 | 565 |
| app_lesson (12 to 14 s) | 614 | 523 |
| two_shot (17 to 19 s) | 1111 | 907 |
| the whole GitHub story, 979 frames | 1015 (994 s), then 102 s for the stills and cover pages: 18.3 min in all | 811 (794 s), the stills and cover on the way: 13.9 min in all |

GitHub's 4-core runner was 3.5 to 4 times slower than this Mac on the same story (3.4 to 4 s a frame, 60 to 70
minutes), so about 45 to 50 minutes is to be expected there now. The render also no longer opens two more pages for the
stills and the cover: the video page saves them as it goes (every shot built and its shaders compiled again).

Since 2026-11-30 the app_lesson shot is a flat screen (no 3D frame is drawn under it), the formats' shots are props,
cards and sets with no people, and the layout check's 150 or so probes pose the scene without drawing it (a few seconds
on SwiftShader), so a story renders no slower than before.

Splitting into parts on separate runners is the big win: `make.py --out DIR --parts 6` prints six ranges cut at shot
starts (each part builds and compiles only its own shots):

```
make.py --spec s.json --out DIR --prepare           # once: voices (cached), timeline, mix, edit.json with the face probes
make.py --out DIR --parts 6                         # [[0, 6.4], [6.4, 10.93], ...]: the matrix
make.py --spec s.json --out DIR --from 0 --to 6.4 --part 1     # one job per range, each with DIR from the prepare job;
...                                                            # it writes DIR/part_1.mp4 and DIR/video-stills/
make.py --join DIR                                  # collect DIR/part_*.mp4 and DIR/video-stills/ first
```

A part job needs the prepared DIR (timeline.json, edit.json, mix.wav, meta.json); without it, it would prepare again
and call the voices again. The join needs every part's `video-stills/` (the stills and the cover the parts saved);
without them it renders the stills on a page of its own.

## Sound

- The voice, then optionally a music bed: `spec.bed` (a repository path) or `engines/story/assets/bed.mp3` when it is
  there, looped at -19.6 dB with fades. No bed ships with the engine: the sample's piano bed was made on a paid
  account and is not licensed for a public repository. Add one made with `pipeline/music.py` if wanted.
- The app's `tap` (a card pops in) and `drop` (a morph) from assets/sfx, at the compare_props cues and at `spec.sfx`
  (`[cue, "tap" | "drop", gain]`).

## Story formats (a different kind of story every day)

Bazi 2026-11-30: "every day the same type of story: an animal, a kid, its sound. Bring different types of stories
every day." pipeline/kinds.py `story_format` picks the day's format from the slot's day: a fixed daily rotation from
1 December 2026 (`FORMAT_ORDER`: riddle, hunt, race, mixup, mystery, magic, bedtime), skipping a format the day's sound
cannot carry (`format_fits`) and any format a story used in the 4 days before, never yesterday's. From 15 December to
5 January the Christmas story comes first whenever the sound has a Christmas word. The format is recorded in the
topic (history shows `topic.format`), the writer gets its shape and shot list (`FORMAT_SHAPES`) and its own example
(examples/<format>.json), and `check_format` holds a spec that does not follow it.

| format | what the viewer sees | the voices | first shot | needs |
|---|---|---|---|---|
| `riddle` | a dark silhouette with a question mark, two clues (the sound, a picture clue), the reveal in colour | the narrator asks, Ammu guesses | riddle | a story word |
| `hunt` | three bushes; each thing jumps out on its word, a counter at the top fills | Ammu | hunt | three pictured words |
| `race` | two things run at us down the path (or across the sea); the one with the sound wins a trophy | the narrator, Ammu cheers | race | a 3D prop |
| `mixup` | the wrong sound turns the thing into another (ship into sheep) and back | Ammu, the narrator | prop_in_world | any |
| `mystery` | paw prints to a bush; who left them peeks over it, then hops out | Ammu the detective | mystery | an animal that walks |
| `magic` | a letter flies into the word card: hat becomes cat, and the thing changes | the narrator, Ammu | magic | a one-letter word pair |
| `bedtime` | a moonlit garden, the things asleep (shut eyes, a zzz), soft and slow | the narrator, Ammu sleepy | prop_in_world (night) | any |
| `festival` | the porch with the Christmas star lantern, a Christmas word | Ammu, the narrator | prop_in_world (porch) | 15 Dec to 5 Jan, a Christmas word |

## Writing a good story spec

prompts/write_story.md has the rules, and pipeline/kinds.py `check_story` and `check_format` check them in code
before anything is rendered (a broken spec goes back to Claude twice, then the slot fails):

- One sound, one idea: every word shown or named has the sound (the app's breakdown; c, k and ck count as one sound,
  they share the bridge ക്), one mix-up word at most (the mix-up, the other racer, the word before the magic letter).
  Only claims from the lesson lines (data/sounds.json intro, tip, the Malayalam sound bridge) and brand/facts.md:
  nothing about Malayalam lacking a sound, classrooms, how Malayalis speak, or phonics in general. The sounds' teacher
  notes are background for the writer, never said.
- The first shot is prop_in_world or the format's own shot (riddle, hunt, magic, race, mystery): they frame their
  picture below the hook's plate, and the formats' shots push in once the hook has gone. It shows what the hook
  names (a hook may ask without naming: "ഇത് ആരാ?!"). `hook_clear` and `layout_ok` hold a video whose hook covers
  a face or a prop.
- The sound itself, on its own, in line 0 or 1 (the bridge in `say`, "ആ... ആ...", the English letters in `show`).
- Every app word a line names is on screen while it is said; every prop and card on screen belongs to its line (or is
  the hook's subject); the app_lesson line points at the sound, the letter or the word card, and the word card shows
  a word the story says.
- The app line names both teachers together ("Naina Teacher മലയാളത്തിലും Arun Sir ഇംഗ്ലീഷിലും", on one caption card;
  kinds.py merges the cards when a writer splits them) or neither ("Kutty Phonics-ൽ ഈ p പഠിക്കാം."): the app screen
  shows both teachers either way.
- Latin words are written in `say` as they are said in Malayalam (ഷിപ്പ്) and in `show` in English (ship), so the
  caption cards and cues can use the English word.
- Cue on words that are in the line; `make.py` stops with the line's words if one is missing.
- Props never talk: a riddle is told about the thing, not by it.
- No em dashes anywhere (the check refuses them).

## Files

| file | what |
|---|---|
| make.py | the engine: spec check, voices, timeline, mix, render calls, join, report |
| render.mjs | Playwright renderer: `dump` (the edit and the face probes), `stills`, `video` (frames to ffmpeg, the stills and the cover on the way) |
| index.html | the page every story renders on: fonts, hook, captions, end card |
| src/main.js | renderer, lights, post effects (lite mode), overlays, `renderAt(t)`, `probe(t)` (faces on screen), `layout(t)` (every text box, face and prop for the layout check) |
| src/story.js | the director: cues, shots, caption cards, hook, end card, sound cues |
| src/templates.js | the eight shot templates, `fitView` (framing by measure), `REGION` and `HEAD_REGION` |
| src/formats.js | the story formats' own shots: riddle, hunt, magic, race, mystery |
| src/badge.js | an app picture as a billboard (the question mark, the tick, the trophy, zzz) |
| src/library.js | the props |
| src/world.js | the garden set and the night garden (moon and stars) |
| src/sea.js | the sea set, the sheep and the ship, word cards, ripples, the poof |
| src/kutty.js | the Kutty Phonics app screens: `appLesson` (the flat lesson screen of app_lesson), the lesson and worlds map on the phone and tablet |
| src/human.js, anim.js, props*.js, sets.js, textures.js, rtt.js | the 3D kit (LICENSE-kit.md): people, poses, props, the home and porch |
| spec.schema.json | the spec's JSON Schema, per template |
| examples/ | one per format (riddle, hunt, race, mixup, mystery, magic, bedtime: the writer's example for that format; each keeps every rule in pipeline/kinds.py), cat_kite.json (the fallback example), sheep_sea.json (the sample, with its own takes), dog_boat.json |

The 3D kit is MIT (Artem Novitckii, claude-animation-skills); see LICENSE-kit.md.
