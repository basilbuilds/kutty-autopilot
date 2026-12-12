# Kutty Phonics autopilot

Three short videos a day for [Kutty Phonics](https://kuttyphonics.com), an English phonics app for Kerala children,
posted to Instagram, Facebook, YouTube and Threads with no one in the loop:

| Order | Video | How it is made |
|---|---|---|
| 1st | **Sound game**: a different game each day (first sound, odd one out, blend, which letter, ending sound) | planned from the app's own sounds, words and pictures; a teacher voice; a countdown |
| 2nd | **Sound song**: two letters come alive and sing their sound (sh, ch, th...), in a different style each day (clap-along, lullaby, boat song, chant, parade, beach, counting; a carol at Christmas) | Claude writes the lyrics into a gag from the library; ElevenLabs Music sings up to 3 takes; each is heard back and only a take where every line, letter and word comes through clearly is used |
| 3rd | **3D story** for parents, a different kind each day (riddle, hunt, race, mix-up, mystery, magic letter, bedtime; Christmas in the season) | Claude writes the story from a library of 3D shots, sets and props (no people since 2026-12-11); Malayalam narration and Ammu's voice |

The times change by weekday (Bazi 2026-12-01: post at the best times in India each day; brand/brand.json
`times_by_weekday`, read by pipeline/slot.py; India time):

| Day | Game | Song | Story |
|---|---|---|---|
| Monday | 17:00 | 19:00 | 21:00 |
| Tuesday | 15:00 | 17:00 | 19:30 |
| Wednesday | 08:00 | 12:00 | 18:30 |
| Thursday | 09:00 | 13:00 | 19:30 |
| Friday | 07:00 | 16:00 | 21:00 |
| Saturday | 11:00 | 19:00 | 21:00 |
| Sunday | 10:00 | 17:00 | 21:00 |

Chosen from Buffer's 2026 studies (times in the poster's local time: Instagram 9.6M posts, Facebook 14M, YouTube
1.8M videos with Shorts separate), Sprout Social 2026 and Indian guides (evening peak 7 to 9 PM): Instagram's top
hours first, at least two hours apart, the game earliest and the story in the evening. A slot id is the date and
its time (2026-12-02-1830), so a day's ids follow the table; slot.py also treats a day that already has its game,
song or story (at any time) as done, so changing the table never makes a second one. To move videos that are already
"ready", rename their history ids and their files on the media branch together.

```mermaid
flowchart LR
  A[Plan or write] --> B[Voice and render]
  B --> C[Claude reviews every still and word]
  C -->|pass| D[Captions] --> E[GitHub Pages hosts the MP4] --> F[Posted at the slot time]
  C -->|fail twice| G[Held: an issue is opened]
```

Every video keeps [brand/rules.md](brand/rules.md): children watch these, so the review fails anything doubtful.

## What is where

| Path | What |
|---|---|
| `.github/workflows/daily.yml` | runs every 30 minutes; makes the next slot that has no video, then posts it at its time |
| `.github/workflows/post.yml` | posts a video made outside the daily run (a sample, a Mac re-render) at its slot time: put `<id>.mp4`, `<id>.jpg` and `<id>.post.json` on the `media` branch and give the slot's entry in `data/history.json` `"status": "ready"` |
| `engines/game`, `engines/song`, `engines/story` | the three renderers (headless Chromium, Canvas 2D and three.js), one contract: [engines/README.md](engines/README.md) |
| `pipeline/` | slot picker, planner (`kinds.py`), Claude calls, voice (ElevenLabs, Gemini fallback), music, review, captions, posting |
| `prompts/` | what Claude is asked (writers, reviewer, captions) |
| `brand/`, `data/` | brand settings, rules, public facts; the app's 48 sounds and 427 words with their pictures and Malayalam meanings |
| `data/history.json`, `data/reels/`, `data/posts/` | every video made: its spec, review, captions and links |
| `assets/` | fonts (SIL OFL), the app's pictures (Microsoft Fluent Emoji, MIT), the official store badges, the app icon |

## Switches

Repository variables: `DAILY=on` makes videos on the schedule, `POSTING=on` posts them. Manual runs (Actions > Daily
Kutty video > Run workflow) are test runs by default and never post.

Games and stories are in Malayalam every day for now (Naina Teacher; Bazi 2026-11-30: the Malayalam posts get more
views). `MIX = True` in pipeline/kinds.py brings back English on alternate days. Stories are told in Malayalam with the English sound and words; songs are sung in English with each
word's Malayalam meaning on screen.

## Each video is posted once

The 20:00 story of 2026-11-28 went out twice: a queued post run read the history from the commit it was queued on,
from before the run ahead of it saved "posted". Four checks now stand between a video and a second post, and each one
alone stops it:

1. Every job that picks a slot checks out the newest `main`, never the commit the run was queued on.
2. Right before posting, the job claims the slot (`pipeline/claim.py`): a commit on the newest `main`. Git refuses a
   push that is not on top of the newest `main`, so of two runs only one holds the claim; the other sees it and stops.
3. `pipeline/post.py` skips every platform that `data/posts/<id>.json` on the newest `main` already has.
4. Before each upload, `pipeline/post.py` reads the account's posts from the last 48 hours and records the existing
   post instead if one has the same caption (YouTube: the same title). `pipeline/save.py` never replaces a
   platform's first post in `data/posts/`.

Secrets: `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`), `ELEVENLABS_API_KEY`, `GEMINI_API_KEY` (the fallback when
ElevenLabs is out: Gemini voices work on the free tier, Lyria songs need a paid Gemini API tier; without one a song slot
becomes a game), and the Kutty Phonics account tokens for Instagram, Facebook, YouTube and Threads. None of them are in this repository.

## Licence

MIT for the code (LICENSE). The 3D kit in engines/story comes from claude-animation-skills (MIT, Artem Novitckii).
Fonts: SIL OFL. Pictures: Microsoft Fluent Emoji (MIT). The App Store and Google Play badges are Apple's and Google's
trademarks, used as their guidelines allow. Kutty Phonics, its name, icon and characters belong to Pizazoo.
