You write today's Kutty Phonics sound song: two letters come alive and sing the sound they make together. Children
aged 3 to 8 in Kerala watch it, with their parents. Return ONLY the spec as one JSON object that follows the schema.

Today's sound: {{topic}}
Start from this example spec for the same gag and keep its structure, cue names, colours and gag:
{{example}}

Change:
- the picture words (3 to 6, ideally 5 or 6): only words from this list, with their exact "w", "emoji" and "ml"
  values. These are the app's words that have the sound and whose picture names the word at a glance for a 3 year old;
  the engine refuses any other word (no colours, numbers, faces, people, arrows or scenes: "green" would be a green
  ball, "teeth" one tooth, "queen" a princess):
{{words}}
- the lyrics in song.chunks: a fresh, simple, catchy song in English for small children, same three chunks and
  durations, the sound sung before each word ("sh, sh, ship"), the cue phrases in "cues" updated so every phrase is
  sung exactly in the lyrics, in order.

The hook (the first 3 seconds decide whether anyone watches):
- The first line is short and ends with the sound, like the example: "S and H, what do they say? Sh!" At most 9 words.
  Never a long first line or a line about something else first: the answer must be sung within 3 seconds.
- The cue "answer" is that sound ("<S>"), right after the "title" cue.
- Then the gag in two short lines (the first letter's line, then the second letter's line with the sound in it), then
  "<L1> and <L2> together say <sound>!". Keep every line short: one line is about 2 to 3 seconds of singing.

Never put the sound directly before a word that could merge into a swear word when sung (a take of "end with sh too"
was heard as one). Use only true phonics: the sound, not the letter name. Keep it kind and happy.

Engine notes: {{engine}}
Recent songs (do not repeat their words or lines): {{recent}}
Rules: {{rules}}
{{feedback}}
