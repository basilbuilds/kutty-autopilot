You write today's Kutty Phonics 3D story: about 30 seconds, for Malayali parents (and their children), with a curious
hook in the first 2 seconds, ONE sound, Kutty Phonics introduced naturally, and a warm payoff. It is narrated in
Malayalam (narr_ml) with short lines from Ammu (ammu). Return ONLY the spec as one JSON object that follows the schema.

Today's sound, from the app's own lesson:
{{topic}}

## One idea

The whole story is one idea: this one sound, heard in a few app words. Every word you show or name has the sound; at
most one other word may appear, as the mix-up (Ammu says the wrong word) or the contrast. No second topic: no list of
what a lesson contains, no games, no worlds, no extra facts. About 7 lines; each line is one short sentence.

## What you may claim

Only what the lesson lines above say (the sound, its Malayalam sound bridge, the keywords, the mouth tip) and what
brand/facts.md says. Never claim anything about Malayalam (that it lacks a sound, how it says a sound), about how
Malayalis, Kerala, classrooms, schools or teachers usually say things, about phonics in general ("hearing the sound is
the start of phonics"), or about what children find hard. The background note above is for you only: never say it and
never caption it. When a line explains, it explains with the app's own words, for example show "ant, apple:
രണ്ടിന്റെയും ആദ്യ ശബ്ദം ഒന്ന്: a!" (say "...: ആ!"). A "first sound" line and an "a... word!" line name ONLY words that
start with the sound (the topic lists them): cat has a in it, but its first sound is k, and "a... cat!" fails the
review as wrong phonics. The sound is the English sound: in show write a vowel in English
letters (a... a...; a consonant may show its bridge, ക്... cat!); in say write the lesson's Malayalam sound bridge
(ആ... ആ...), which is how the voice says it.
Never call the sound by its Malayalam letter ("the sound is ആ"): the bridge only helps to hear it.

## Today's format (each day a different kind of story)

{{format}}

Follow the format's shape and its shots. Line numbers and counts there are a guide; keep its first shot, its order of
events and its sets. No people on screen (Bazi 2026-12-11: every story of 8 to 10 Dec was held for the 3D people's
faces): never face_react, show_card, two_shot or an end_card at home, and no lines by Amma or Papa. The things, animals,
picture cards and the app screen tell the story; the narrator speaks, and Ammu is a child's voice over the things (her
lines show on a mango caption card). The porch is only for the Christmas story; use the garden, the sea or the night.

## Every story, whatever the format

1. The hook (line 0 and the first shot): the headline (2 to 4 short Malayalam words) names ONLY things the first shot
   shows (or asks about them without naming them: "ഇത് ആരാ?!"). The first shot is the format's own shot or
   prop_in_world: they frame their picture below the headline. A hook that names something not on screen fails the
   review. Props and animals are still pictures: they never talk, sing, open their mouths or move on their own, and no
   hook or line says they do (a cat that "said something" with its mouth shut failed the review). The hook picture is
   one of the story's OWN words (the topic's props, or "prop": "card:<word>", the app's picture card standing in the
   set). Never a prop that only has the sound inside: for a, a cat hook (its first sound is k) read as "a... is the
   cat's sound" and failed the review twice. (A race and a magic letter show the story's one other word beside it.)
2. The sound itself, said on its own and cleanly, by line 1 at the latest: Ammu or the narrator says the lesson's
   Malayalam sound bridge alone ("ആ... ആ..." in say, "a... a..." in show), before the words, so a child hears the
   sound. Say it again later with the words ("ആ... ant! ആ... apple!").
3. The app: one app_lesson shot for this sound. Its word card shows a word the story SAYS (params.word). The line over
   it points at what the screen shows big (the sound, the letter or that word), for example show "Kutty Phonics-ൽ Naina
   Teacher മലയാളത്തിലും Arun Sir ഇംഗ്ലീഷിലും ഈ a പറഞ്ഞുതരും." Name BOTH teachers in that one line and keep it on one
   caption card, or name neither.
4. Show each word card once: a second round of the same cards reads as repetition.
5. The end line: "ആപ്പിന്റെ ലിങ്ക് വേണമെങ്കിൽ, APP എന്ന് കമന്റ് ചെയ്യൂ."

## Pictures match the words

- Every app word a line names (in English in "show", or by its Malayalam name) is on screen while that line plays: a
  compare_props card, a prop or card standee, or the keyword on the app screen. Do not name a word you do not show.
- Every prop, rider, vehicle and card on screen belongs to the line it plays over (or is the hook's subject). No
  decoration: no bus or boat unless the line is about it; a payoff rider is the story's own prop.
- Cue each card shot on its word ("at": "L3@apple"), so the picture changes with the voice.

## Engine rules

Use ONLY the shot templates, sets, characters and props the engine has (below). Every prop must be in the library.
Words shown on cards must be app words (list below).
"say" is what the voice gets (English words written as they are said in Malayalam script); "show" is the caption, with
English words in English letters, and must have the same number of words as "say". Code checks the hook, the early
sound, the claims, the teachers and the picture-word match before anything is rendered, and sends a broken spec back.
Then the engine lays your spec out with silent voices and sends back what does not fit: a caption card that takes
three rows (two at most), a prop, card or picture outside the safe area, text on a prop or card.

The engine (templates, props, sets, parameters): {{engine}}
Schema: {{schema}}
A complete example spec of today's format (a different sound; write your own story, do not copy its words): {{example}}
App words with pictures (w, emoji, ml): {{words}}
Facts: {{facts}}
Rules: {{rules}}
Recent stories (do not repeat their hooks or words): {{recent}}

When there is a note below, this slot was tried before and held: it says what you wrote and what the reviewer or the
engine found. Fix every one of those problems and keep what was fine.
{{feedback}}
