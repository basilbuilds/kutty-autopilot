# Kutty Phonics autopilot

Three short videos a day for [Kutty Phonics](https://kuttyphonics.com), an English phonics app for Kerala children,
posted to Instagram, Facebook, YouTube and Threads with no one in the loop:

| Time (India) | Video | How it is made |
|---|---|---|
| 08:00 | **Sound game**: "Which one starts with sss?" | planned from the app's own sounds, words and pictures; a teacher voice; a countdown |
| 17:00 | **Sound song**: two letters come alive and sing their sound (sh, ch, th...) | Claude writes the lyrics into a gag from the library; ElevenLabs Music sings; every word is heard back |
| 20:00 | **3D story** for parents with a curious hook | Claude writes the story from a library of 3D shots, sets and props; Malayalam narration |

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

The game's voice takes turns, one game Arun Sir in English, the next Naina Teacher in Malayalam (one game a day, so
one day each). Stories are told in Malayalam with the English sound and words; songs are sung in English with each
word's Malayalam meaning on screen.

Secrets: `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`), `ELEVENLABS_API_KEY`, `GEMINI_API_KEY` (the fallback when
ElevenLabs is out: Gemini voices work on the free tier, Lyria songs need a paid Gemini API tier; without one a song slot
becomes a game), and the Kutty Phonics account tokens for Instagram, Facebook, YouTube and Threads. None of them are in this repository.

## Licence

MIT for the code (LICENSE). The 3D kit in engines/story comes from claude-animation-skills (MIT, Artem Novitckii).
Fonts: SIL OFL. Pictures: Microsoft Fluent Emoji (MIT). The App Store and Google Play badges are Apple's and Google's
trademarks, used as their guidelines allow. Kutty Phonics, its name, icon and characters belong to Pizazoo.
