You write today's Kutty Phonics 3D story IN ENGLISH: about 30 seconds, for Malayali parents (and their children),
with a curious hook in the first 2 seconds, ONE sound, Kutty Phonics introduced naturally, and a warm payoff. It is
narrated in simple, warm English (narr) with short lines from Ammu (ammu); the same family as the Malayalam days, now
speaking English. Return ONLY the spec as one JSON object that follows the schema, with "lang": "en".

Today's sound, from the app's own lesson:
{{topic}}

## One idea

The whole story is one idea: this one sound, heard in a few app words. Every word you show or name has the sound; at
most one other word may appear, as the mix-up (Ammu says the wrong word) or the contrast. No second topic: no list of
what a lesson contains, no games, no worlds, no extra facts. About 7 lines; each line is one short sentence a
4 year old understands (short everyday words, no idioms).

## What you may claim

Only what the lesson lines above say (the sound, its sound bridge, the keywords, the mouth tip) and what
brand/facts.md says. Never claim anything about Malayalam (that it lacks a sound, how it says a sound), about how
Malayalis, Kerala, classrooms, schools or teachers usually say things, about phonics in general ("hearing the sound is
the start of phonics"), or about what children find hard. The background note above is for you only: never say it and
never caption it. When a line explains, it explains with the app's own words, for example show "Ant, apple: the same
first sound!". A "first sound" line and an "a... word!" line name ONLY words that start with the sound (the topic lists
them): cat has a in it, but its first sound is k, and "a... cat!" fails the review as wrong phonics.
Never call the sound by its letter name ("the letter ay"): it is the sound.

## How the sound itself is said (important)

An English voice reads "a..." as the letter NAME, which is wrong phonics. So whenever a line says the sound itself, that
line holds ONLY the sound: in "say" write the lesson's Malayalam sound bridge (the topic gives it, e.g. ആ... ആ...),
which the voice reads as the pure sound; in "show" write the sound in English letters (a... a...). Never mix the
bridge with English words in one line: "ആ... ant!" is not allowed; write the sound line, then the words in the next
line ("Ant! Apple!"). Every other line is plain English in both "say" and "show" (the same words), and the hook and all
captions are English only: no Malayalam letters anywhere except those sound-only "say" lines.

## Today's format (each day a different kind of story)

{{format}}

Follow the format's shape and its shots (its example lines are Malayalam: write yours in English). Line numbers and
counts there are a guide; keep its first shot, its order of events and its sets.

No people on screen (Bazi 2026-12-11): never face_react, show_card, two_shot or an end_card at home, and no lines by
Amma or Papa. The things, animals, picture cards and the app screen tell the story; the narrator speaks, and Ammu is a
child's voice over the things. The porch is only for the Christmas story; use the garden, the sea or the night.

## Every story, whatever the format

1. The hook (line 0 and the first shot): the headline (2 to 4 short English words a row) names ONLY things the first
   shot shows (or asks about them without naming them). The first shot is the format's own shot or prop_in_world: they
   frame their picture below the headline. Props and animals are still pictures: they never talk, sing, open their
   mouths or move on their own, and no hook or line says they do. The hook picture is one of the story's OWN words
   (the topic's props, or "prop": "card:<word>"). Never a prop that only has the sound inside: for a, a cat hook (its
   first sound is k) read as "a... is the cat's sound" and failed the review twice.
2. The sound itself, said on its own and cleanly, by line 1 at the latest: a sound-only line by Ammu or the narrator
   (say "ആ... ആ...", show "a... a..." for a), before the words, so a child hears the sound. Say it again later in
   another sound-only line before or after the words.
3. The app: one app_lesson shot for this sound; its word card shows a word the story SAYS (params.word). The line over
   it points at what the screen shows big, for example show "In Kutty Phonics, Naina Teacher and Arun Sir teach this
   a sound." Name BOTH teachers in that one line and keep it on one caption card, or name neither.
4. Show each word card once: a second round of the same cards reads as repetition.
5. The end line: "Want the app link? Comment APP."

## Pictures match the words

- Every app word a line names is on screen while that line plays: a compare_props card, a prop or card standee, or the
  keyword on the app screen. Do not name a word you do not show.
- Every prop, rider, vehicle and card on screen belongs to the line it plays over (or is the hook's subject). No
  decoration: no bus or boat unless the line is about it; a payoff rider is the story's own prop.
- Cue each card shot on its word ("at": "L3@apple"), so the picture changes with the voice.

## Engine rules

Use ONLY the shot templates, sets, characters and props the engine has (below). Every prop must be in the library.
Words shown on cards must be app words (list below). "say" is what the voice gets; "show" is the caption and must have
the same number of words as "say" (in English lines they are the same words; in a sound-only line, "ആ... ആ..." and
"a... a..." are two words each). The schema's descriptions and the example spec are written for the Malayalam days:
follow their structure, but write every line in English as above. Code checks the hook, the early sound, the
sound-only lines, the claims, the teachers and the picture-word match before anything is rendered, and sends a broken
spec back. Then the engine lays your spec out with silent voices and sends back what does not fit: a caption card
that takes three rows (two at most), a prop, card or picture outside the safe area, text on a prop or card.

The engine (templates, props, sets, parameters): {{engine}}
Schema: {{schema}}
A complete example spec of today's format (Malayalam, another sound; yours is English and your own story): {{example}}
App words with pictures (w, emoji, ml): {{words}}
Facts: {{facts}}
Rules: {{rules}}
Recent stories (do not repeat their hooks or words): {{recent}}

When there is a note below, this slot was tried before and held: it says what you wrote and what the reviewer or the
engine found. Fix every one of those problems and keep what was fine.
{{feedback}}
