# Engines: one per kind of video

| Engine | Video | Made from |
|---|---|---|
| `game/` | a phonics sound game in five formats (first sound, odd one out, blend, which letter, ending sound), one a day, about 30 s | the app's pictures and letters, a teacher voice, a countdown, the answer |
| `song/` | a letter-friends song for one sound (sh, ch, th...) in one of eight styles, about 25 s | two letters as characters, a gag, a walk past the app's words, a sung song |
| `story/` | a 3D story for parents in one of eight formats, about 20 s | props, animals and picture cards from a library in a Kerala garden or on the sea (no people since 2026-12-11), the narrator and Ammu's voice, the app screen |

## The contract every engine keeps

```
python3 engines/<kind>/make.py --spec <spec.json> --out <dir> [--fps 30] [--draft]
```

- Reads a spec (JSON) that Claude writes each day; `engines/<kind>/spec.schema.json` describes it and
  `engines/<kind>/examples/` holds at least one complete example. `--draft` renders fast (lower quality) for checks.
- Writes into `<dir>`:
  - `video.mp4`: 1080x1920, 30 fps, H.264 High yuv420p, AAC 48 kHz stereo, -14 LUFS, true peak under -1 dB.
  - `cover.jpg`: 1080x1920, the frame that sells the video (it must read in a 4:5 crop of the middle).
  - `report.json`: `{"duration": s, "voices": ["elevenlabs" | "gemini" ...], "checks": {...}, "warnings": [...],
    "transcript": [{"who": ..., "text": ..., "start": s, "end": s}]}` (transcript = what is said or sung, for the critic).
  - `stills/`: one PNG per shot or scene at its middle (the critic looks at these).
- Exit codes: 0 ok, 2 bad spec, 3 out of voice or music credits (the pipeline swaps the slot to another kind),
  4 render or check failed.
- Speech only through `pipeline/voice.py` (ElevenLabs first, Gemini fallback). Music only through `pipeline/music.py`.
- Draws only inside the safe area in `brand/brand.json` (y 290 to 1600, x 60 to 918 on 1080x1920) for text, faces and
  the things the video is about.
- Renders in headless Chromium with Playwright (`npm ci`). Must work on GitHub's ubuntu-latest runners, which have
  no GPU: WebGL falls back to SwiftShader (`--use-angle=swiftshader --enable-unsafe-swiftshader`), so keep 3D scenes
  light. Rendering can be split: `--from <s> --to <s> --part <n>` writes `<dir>/part_<n>.mp4` without audio, and
  `make.py --join <dir>` joins the parts and adds the sound (GitHub runs parts in parallel).
- Uses only files in this repository: assets/ (fonts, the app's Fluent emoji, store badges, icon, sounds), data/
  (the app's words and sounds), brand/.
- Ends with the end card: the app icon, "Kutty Phonics" / "കുട്ടി ഫോണിക്സ്", the Google Play and App Store badges
  (official artwork, never redrawn), and the Instagram ask from brand.json `ask.instagram` (short form: "APP എന്ന്
  കമന്റ് ചെയ്യൂ").
