# Song engine: a letter-friends song for one sound

Two letters come alive in the app's style, a little story (a gag) shows why they make their sound together, then the
day's song style takes over: the letters walk, march, row a snake boat, sway or bounce while 4 to 6 of the app's picture
words come to them (each with its Malayalam meaning), a recap shows every word, and the end card shows the app and the
store badges. The song is sung (ElevenLabs Music) and every cue is timed to the sung words. About 25 to 30 seconds,
1080x1920.

```
python3 engines/song/make.py --spec spec.json --out <dir> [--fps 30] [--draft]
```

It keeps the contract in `engines/README.md`: `video.mp4`, `cover.jpg`, `report.json` (with the transcript of what was
sung and the picture checks below), `stills/` (hook, intro, gag, merge, every word, recap, end). Exit 2 for a spec
that breaks a rule below, 3 when ElevenLabs has no credits for a song (the pipeline makes another kind of video
instead), 4 when no clean take, a failed render or a failed picture check (the video and report stay for a person).

## Song styles (Bazi 2026-11-30: "generate different style of songs")

A style is the music (genre, tempo, instruments, voice), the song's shape (how the chorus sings each word, the outro)
and the look (the world after the gag, how each word's picture appears, how the letters move, the scenery). The verse
is the same in every style: the hook line, the gag's two lines, "<L1> and <L2> together say <sound>!".
`styles.py` holds the music and the lyric patterns, `engine/src/look.js` the looks.

| Style | Music | Each word is sung | The look |
|---|---|---|---|
| `clap` Clap-along pop | upbeat kids pop, 120 bpm, handclaps, ukulele, children join the chorus | "Sh, sh, ship! Sh, sh, shell!" then "Clap your hands and sing with me!" | the letters walk and hop through a sunny world; each picture in a white circle; clapping hands pop on every word; confetti on the recap |
| `lullaby` Moonlight lullaby | gentle lullaby, 88 bpm, music box, soft piano, celesta | "Sh, sh, ship, sleep tight." one word a line | moonlit night (the gag's world tinted), stars, a moon; the letters sway slowly; each picture rises in a glowing bubble in the middle; sleepy eyes at the end |
| `boat` Vallam kali boat song | Kerala boat-race song, vanchipattu rhythm, chenda, claps, children answer the lead | "Sh, sh, ship! Paddle, paddle!" | a wide river; the letters ride a snake boat (chundan vallam) and paddle on the beat, their outer hands on the oars (the blades stay inside x 70 to 1010); pictures in white circles left and right in turn; the store badges sit a little lower, clear of the hull |
| `chant` Call and response | kids chant over a steady hip hop beat, 96 bpm, the teacher calls, the children answer | "Who says sh? Sh, sh, ship!" | a festival stage at dusk, spotlight and coloured beams: the "Who says sh?" card opens the chorus, each picture slams into a spotlight in the middle with rays turning on the beat; the letters bounce on the beat; no sun or clouds on the stage (the dusk dimmed them to a muddy disc and grey) |
| `parade` Marching band | marching band, 116 bpm, snare, bass drum, brass, glockenspiel | "Left, right, sh, sh, ship!" | bunting over the street; the letters march with their knees up; each picture passes on a parade rosette; no sun or clouds (the bunting is the sky's decoration) |
| `beach` Kovalam calypso | calypso, 100 bpm, steel drums, ukulele, shaker | "Sh, sh, ship, by the sea!" | Kovalam beach; sunglasses slide onto both letters and they sway; pictures bob on the water left of the pair (when there is room) or pop up in a circle on the right |
| `count` Counting song | nursery counting song, 104 bpm, piano, xylophone | "Sh, sh, ship! That is one!" | each word fills a numbered tile (1, 2, 3...) in a centred grid above the letters (a row stays centred as it fills: the tiles there slide over to make room just before the next one pops in); the letters hop on every number |
| `carol` Christmas carol (15 Dec to 5 Jan only, the app's Christmas season) | carol, 96 bpm, sleigh bells, celesta, children's choir | "Sh, sh, ship! Sh, sh, shell!" then "Ring the bells and sing with me!" | night, fairy lights and a paper star lantern; each picture pops out of a gift box in the middle |

**How the day's style is picked** (`styles.pick`, called by `plan_song` in `pipeline/kinds.py`): the rotation
`clap, lullaby, parade, count, boat, chant, beach` by the slot's day (counted from 2026-12-01), skipping any style used
in the last 4 days (so never two days running, none again within 4 days) and the style the day's sound had last time.
In the Christmas season the carol comes first whenever it is allowed. The style is recorded as `topic.format` in the
history (songs from before the styles count as `clap`). The gag still goes with the sound (the sound rotation is
unchanged), so the same gag comes back in a new style.

The plan restyles the day's gag example (`styles.restyle`) and gives it to Claude (`prompts/write_song.md`), who writes
the words and lyrics in the style's pattern; the style's music styles and chunk lengths are set again in code after
Claude answers (`styles.fit`). `examples/style-<style>.json` has one complete spec per style (each on a different gag).

**Every chorus line gets its time.** ElevenLabs Music drops lyric lines it has no time for: on 2026-11-30 a 72 bpm
lullaby with a 12 s verse began with its third line (the hook was gone), and five chant lines in 11 s lost the last
word. Each style sets seconds per chorus line (2.3 to 3.25) and the chorus chunk is that times its lines, plus a breath;
the lullaby is 88 bpm with a 14 s verse. The boat song's own refrain, "Thei, thei, thei", was heard as "A-A, day" (the
ai sound, in an oa song) and the take lost three words around it, so it sings "Paddle, paddle!" instead.

**Singing in Malayalam was tested (2026-11-30) and is not used.** Two short takes with Malayalam lines and the
English sound and words ("S-ഉം H-ഉം ചേർന്നാൽ എന്താ? Sh!"), heard back with speech-to-text in Malayalam: the English
sound and words came back right ("Sh Sh Ship, Sh Sh Shell"), the Malayalam was garbled in the first take
("ഉറങ്ങുന്നു" heard as "വങ്ങുന്നു", "S-ഉം H-ഉം" as "നം ഹും") and clear in the second but with the letter H (എച്ചും) heard as
M both times ("S ഉം M ഉം ചേർന്നാൽ"). Songs stay sung in English with each word's Malayalam meaning on screen.

## A day's spec

The daily plan writes it (above). By hand: copy `examples/style-<style>.json` (or restyle a gag example with
`styles.restyle`) and change only the words, the gag lines of the verse if you like, the chorus tags, and the cue
phrases. `spec.schema.json` describes every field. Daily runs never write code. `make.py` refuses (exit 2):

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
- **A known style** (`style`, default `clap`).

## The gags

| Gag | Sound | The story (from the app's own lesson line) | Intro world |
|---|---|---|---|
| `shush` | sh | Unni the baby elephant sleeps in a cradle hanging from a palm above them; S hisses, H puts a finger on its lips: "shhh!" | backwaters |
| `train` | ch | "like a train": a toy train rolls along the hill with H in its car, C points, the chimney puffs "ch, ch", H hops down | munnar |
| `shy` | th | "a tongue-out sound, don't be shy": T is shy from the start (hands on its cheeks, eyes squeezed shut in a smile, turned away), then peeks at H, H sticks its tongue out, then both do | vallamkali |
| `bell` | ng | "a ringing sound": a temple bell hangs over them, N pulls its rope, G hums "nnng" with the bell | pooram |
| `hands` | ck | "C and K are holding hands... at the end of a word": a sign over them reads "du_" (it stands on the far field behind them: its post ends on the ground line above their heads), they hold hands and jump, it reads "duck" and a duck pops up beside it | munnar |
| `bee` | ee | "a long, happy sound, like a bee in a tree": a bee pops in and loops round the tree beside them, both grin, "eee!" pops in a burst right of the tree | spice |
| `boat` | oa | "like a boat on the water": a canoe floats out on the river, up and left of O and fully in view; O hops into it, it wobbles, "oh!" right of it | backwaters |
| `rain` | ai | "the rain on our roof": rain from two clouds, they look up, an umbrella opens over both, "drip / drop!": they both hold it, its shaft straight down the gap between them and into their inner hands below both faces (no hooked handle); the clouds are grey while it rains and turn white when it stops | munnar |
| `moon` | oo (long) | "like the moon": at night the moon rises clear of the hills (its glow fades out under the title card), both look up; on the sound it swells and glows and "ooh!" pops in a burst | night |
| `coconut` | ow | "like when you bump your toe": they dance under a palm, a coconut drops on W ("bonk!"), bounces off and lands at W's feet, "ow!", O helps; the coconut is a whole brown one drawn as a shape (the app's coconut emoji is a halved one, grey-lilac inside, and read as a blob) | kovalam |
| `friends` | qu | Q looks around alone, a duck swims by, U arrives, "quack!" (no example: the app has one qu picture that names its word, squid) | backwaters |

The world after the gag comes from the style. Each gag's code is in `engine/src/gags.js` (world, intro, fx, outro), its
props in `engine/src/props2.js`. None copies another creator's gag.

## The frame (every style)

- **Top zone, y 300 to 660: one card at a time.** The title ("s + h = ?", then the sound), the sound alone, the
  chant's call, each word (with its sound marked and its Malayalam meaning), the recap, the end badge. `main.js` keeps
  them in one timeline (`TOP`): a card fades out (0.12 s) before the next fades in, so two cards never overlap, and a
  card never grows from nothing (it fades in growing from 86 %; the posted 30 Nov song showed tiny "ghost" chips).
- **The recap** is a centred grid of equal cards in one font size: one column for 3 words, two for 4 to 6 (an odd last
  card centred). They come in 0.08 s apart and stay together until the gag's world comes back.
- **Middle zone, y 665 to 965: the pictures**, never over a card or a letter's head: the gag's things, then each word's
  picture as it is sung (big, 200 to 220 px; a word's picture also shows in its card when the middle has room for
  more than one picture). Emoji are never drawn bigger than their own 256 px (`drawImg` caps it); bigger things (palms,
  the bee's tree, the umbrella, the snake boat) are drawn as shapes.
- **The letters** stand centred on the frame, 0.07 F apart when together (with 0.03 F their outlines touched and a t's
  bar ran into the h), feet at y 1430; a pair too wide is drawn a little smaller, and so is a
  pair with a tall letter (h, k, t...), whose head stays under y 990 so the pictures above it keep their size; 400 px
  letters in the counting song so the grid fits above them.
- **The store badges**, y 1480 to 1580 (1486 to 1598 under the snake boat), from the recap on; they fade in at full size (the posted 30 Nov song showed
  them as a tiny black bar while they grew).
- **Scenery** (palms, trees) is planned, not scattered: `planDecor` in `main.js` tries spots for each piece and keeps
  only those where, at every moment of the walk, it is clear of every word picture, the clapping hands and the cards
  (the posted 30 Nov song had palms behind the word circles). The sun and the clouds stay above the cards: the sun
  high on the right with a soft warm-white glow, the clouds solid white in one row under it (y 205 to 289), so they
  never cross it (see-through clouds over a flat yellow halo looked ghosted and muddy). No sun and no clouds under
  the parade's bunting, the Christmas lights, on the chant's stage or at night; the night's stars stay above the cards
  and at the sides. No ground flowers where the store badges come (one peeked out at a badge's edge as a speck). The
  Kovalam lighthouse stands only in a gag's world, short and far left (after the gag the water's pictures are there).
  At night (lullaby, carol) only the world is tinted moonlit blue: the gag's things and the pictures keep their
  colours. Scenery may bleed off the frame's edges; nothing the video is
  about does.
- **Bursts** ("sh!", "bonk!") are as big as their words: a long word gets a smaller font (down to 66 px) and a wider
  burst, or two lines ("drip / drop!"), so no word spills out. They have no sound bar under their word (tilted with
  the burst it read as a stray bar). **Puffs** ("sss", "ch", "nnng") are 76 px and solid for most of their rise (a
  still caught small, half-faded ones). No sparkles round the title card's answer (half hidden behind it, they read
  as stray bits); the carol's gift sparkles start clear of their bubble and fly sideways. Bursts
  go above the heads, clear of every face (with room for a hop and the pop's overshoot),
  at a gag's own spot or, after the gag, on whichever side has no picture (none when both have one: the hop alone).

## Checks in report.json

`make.py` draws every frame again without pictures (10 a second, plus the moment of every still; `render.mjs probe`)
and checks the boxes of what was drawn in code. Each is `{"ok": true|false, ...}`; any failed one ends `make.py` with
exit 4 after the video and report are written, so the daily run holds it:

- `hook_by_3s` (the answer and the gag's things on screen by 3 s), `max_dead_gap_s` (nothing new for at most 2.6 s: a
  card, a picture, a burst, a puff, a pose), `no_upscaled_emoji`, `letters_centred` (within 30 px whenever both stand
  on their spots), `word_pictures_big` (each word's picture at least 180 px of visible picture, or drawn 200 px or more for
  an emoji with a wide empty margin like the wing; in the world or in its card).
- **Inside the safe area and the frame:** `props_in_safe_area`, `cards_in_safe_area` (cards, bursts, puffs and letter
  trails: nothing to read is cut), `letters_in_safe_area` (a letter walking in from the edge is the only exception).
- **No overlaps, at any moment it can be seen** (alpha 0.15 or more): `text_clear` (a card, a burst, a puff or a letter
  trail over another one, over any picture or over a letter's face), `props_no_overlap` (pictures of different
  things), `scenery_clear` (scenery behind or over a picture or a card; two worlds crossfading are not compared),
  `bursts_clear` (a burst over a card or the gag's subject).
- `stills_settled`: in every still the reviewer sees, each card and word picture is fully shown, not fading or still
  growing.
- `sky_clear` (no cloud over the sun's disc), `oars_in_frame` (the boat's oars inside x 60 to 1020),
  `bursts_clear_of_scenery` (no burst on the Kovalam lighthouse), and in `stills_settled` the gag's things fully shown
  (the 11 Dec coconut was a ghosted blob in its still; the sleeping baby's zzz fades by design). Added 2026-12-11.
- Plus `loudness_ok`, `banned_words`, `cues_heard`, and `song_lead_cut_s` (the music cut before the first sung word).

A palm or a tree is checked as its crown and the pieces of its trunk, the temple bell's arch as its beam and two
posts: one box round a leaning palm is mostly sky. `SONG_CHECK_LIST=100` lists more than 4 findings per check.

## Takes: only a clean one becomes the video (since 2026-12-11)

Every song of 8 to 11 December was held by the review, mostly for what the singer did with the lyrics: "theft" and a
Swedish word in the march, "thermometer" sung as "theether", the "owl" and "balloon" lines dropped, "O and W" heard as
"O-N-W", "Oo, oo, moon" sung as the letter names "O and O". Until then `pipeline/music.py` used any take without a
swear word. Now it makes up to `SONG_TAKES` takes (pipeline/daily.py: 3 on a slot's first attempt, 2 on its second),
hears each back and lines it up with the lyrics (`judge`, using `cues.py`). A take is used only when:

- every cue line (the hook, the gag's lines, the "together" line, the recap, the outro) and every picture word itself is
  heard, and every capital letter name in a letter line ("O and W") is heard;
- no single letter the song does not have is heard ("N" for a fast "and"), and the sound is never sung as a letter name
  where the name is not the sound ("O" for "oo"; "E" for "ee", "O" for "oh", "A" for "ay" and "K" for "k" are fine);
- no word in another language is heard, at most 3 heard words are in no lyric line, and no word children must never hear.

With no clean take the engine stops with exit 4 and `report.json` lists what each take got wrong, which the next
attempt's writer reads. Each take costs about 320 ElevenLabs credits (Dec 2026); a take is made only when the credits
left after it still cover the game and story voices until the monthly reset (`VOICE_PER_DAY`, 250 a day). Every style
sings 4 words (fewer lines to drop, a cheaper take, an even recap), and the oo song is written "Ooh, ooh, moon".

## Testing without credits

- `"fake_song": true`: evenly timed words over a quiet hum (`fake_timeline.py`), every cue found. The beat falls back
  to a grid at the style's tempo.
- `"song_file"` and `"stt_file"`: an existing take, for example the first sh song in marketing-hq.
- Every style on every gag: `styles.restyle(json.load(open('examples/<gag>.json')), '<style>')` plus `"fake_song": true`,
  then `make.py --draft`; the checks run as on a daily render.

## Timing and speed

- An ElevenLabs take opens with 0.5 to 3 s of music before the first sung word: `cues.py` cuts it (0.35 s kept, faded
  in), so the video starts with the singer. The untouched take stays in `work/song.untrimmed.mp3`.
- `cues.py` lines up the lyrics with what speech-to-text heard, word by word, so every lyric word gets a time: heard,
  or placed from its heard neighbours in the same line (right after the word before it). Sung letters and sounds are
  heard loosely: single letters match their spoken names ("E" for "ee"), `<S>` matches the ways the sound is heard
  ("chuh"), a word one letter off counts, two words heard as one ("smiley" for "smile, eee") count, and tags like
  "[buzzing]" are ignored. A cue that was not heard is placed that way and listed in `report.json` warnings.
- A take sometimes sings a line twice ("Oh, road, paddle, paddle" twice on 2026-11-30): a word's card comes the first
  time it is heard, not the second.
- `cues.py` also finds the song's beat (`beats` in the timeline: the tempo from the onsets' autocorrelation, lined up
  with the strongest onsets; 107.7 bpm found in a 108 bpm take). The chant bounces, the boat paddles and the beach
  sways on it.
- The first second moves: a hello hop, the "?" bouncing until the answer. The walk (the change to the style's world)
  starts in the middle of the music break between the sound said together and the first word; an "echo" (a hop, and
  the sound in a burst where there is room) fills any stretch longer than 2.4 s; the end card stays at most 2.6 s.
- Rendering is canvas 2D in headless Chromium: about 0.12 s a frame on a Mac, so about 2 minutes for a 24 s song.
  On a GitHub runner without a GPU expect two to three times that. `--draft` renders 10 frames a second for checks.
- Parts for parallel runners: `--prepare` once (makes the song and the cues), then `--part n --from a --to b` per
  runner (pictures only), then `--join <dir>` (joins the parts, adds the sound, cover, stills, checks and report).

## Adding a gag

1. Pick the sound's line in `data/sounds.json` (`intro_en`) and turn it into a two-beat story; every gag line needs
   something new on screen (a pose, a puff, a burst, a prop).
2. Write it in `engine/src/gags.js` with the shared pieces (`base`, `together`, `singing`, `mergeHop`, `mergeBurst`,
   `outroBase`, `ride`, `hopArc`). The letters start on `G.apart` (centred) and end on `G.pair`; the gag's things go
   above them (y 610 to 990, under the title card), drawn inside `gagProps(...)` so the checks see them. Puffs and
   bursts never cross a face, the title card or the gag's pictures. `intro` must depend only on t.
3. Add its world to `GAG_WORLD`, its name to `GAGS` in `make.py` and to the schema's `gag` enum, and a template to
   `tools/make_examples.py`; run it (it checks every example).
4. Render it in every style with a fake song (above) and fix what the checks find.

## Adding a style

Add its music, chorus pattern and outro to `styles.py` (`STYLES`, and `ORDER` for the rotation), its look to `LOOKS` in
`engine/src/look.js` (a stage, a presenter, a motion, scenery), its name to the schema's `style` enum and an example
gag to `STYLE_GAG` in `tools/make_examples.py`. A new presenter goes in `present()` and `itemBox()` in `main.js`, so the
scenery plan and the checks see it. Render it on every gag with a fake song before a real one.
