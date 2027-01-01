# Rules every Kutty Phonics video and caption keeps

These are checked by the critic (prompts/critic.md) and by code (pipeline/check.py). A video that breaks one is not posted.

- **Children watch these.** Nothing scary, rude, unsafe or sad; no brand names, no other apps, no real people.
  Every sung or spoken word is heard back with speech-to-text: a take that sounds like a swear word (for example
  "sh" followed by "too" heard as a swear word) is thrown away.
- **Captions speak to parents**, in Malayalam with English words where Kerala parents use them.
- **Never name one teacher alone.** Name both (Naina Teacher in Malayalam and Arun Sir in English) or say "the teacher".
  The teachers are characters, never presented as real people.
- **Only true things about the app** (brand/facts.md). No learning promises ("your child will read in 7 days"), no
  "best", no numbers of users or downloads, no shaming parents or schools (India's ASCI rules for education ads).
- **Only the app's own words and pictures** (data/words.json, assets/emoji): English pronunciation the app's way.
- **Phonics is right:** the sound, not the letter name ("sss", not "ess"); digraphs as the app teaches them
  (data/sounds.json intro and tip lines are the source).
- Present the app as live and completely free (no ads, nothing to buy). Both stores. Never mention Premium or prices.
- **Picture and sound:** 1080x1920, 30 fps; everything readable inside the safe area (brand.json); -14 LUFS, true peak
  under -1 dB; AI label on (the voices and songs are AI).
- No em dashes in any text.
