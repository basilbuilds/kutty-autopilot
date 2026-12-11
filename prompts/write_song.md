You write today's Kutty Phonics sound song: two letters come alive and sing the sound they make together. Children
aged 3 to 8 in Kerala watch it, with their parents. Return ONLY the spec as one JSON object that follows the schema.

Today's sound: {{topic}}
Today's song style: {{style}}
Every day has a different style (the music, the shape of the chorus and the look change; the engine draws the look).
Start from this example spec, already in today's style, and keep its structure, style, music styles, cue names,
colours, worlds and gag:
{{example}}

Change:
- the picture words ({{nwords}} of them): only words from this list, with their exact "w", "emoji" and "ml" values.
  Pick words a singer can sing clearly: one or two syllables first ("moon", "spoon", "boot"); a long word only when
  the list has too few short ones ("thermometer" came back as "theether" on 9 Dec). Every take is heard back with
  speech-to-text and a take where any picture word, letter name or line is not heard is never used.
  These are the app's words that have the sound and whose picture names the word at a glance for a 3 year old; the
  engine refuses any other word (no colours, numbers, faces, people, arrows or scenes: "green" would be a green
  ball, "teeth" one tooth, "queen" a princess):
{{words}}
- the lyrics in song.chunks: a fresh, simple, catchy song in English for small children, the same three chunks and
  durations, and the cue phrases in "cues" updated so every phrase is sung exactly in the lyrics, in order.
- keep every chunk's positive_styles and negative_styles exactly as the example has them: they are today's music.

The shape of today's style:
- the chorus sings each word in this pattern: {{chorus}}. {S} is the sound with a capital letter, {s} the sound,
  {w} the word, {n} the word's number in words (one, two, three...), {tag} a short, kind phrase you write for that
  word that fits the style (2 to 4 words, never a stage direction). Keep the pattern for every word.
- the outro is this line: {{outro}} ({L1} and {L2} are the letters, capitalised).
- the verse stays as the example has it (the hook line, the gag's two lines, the "together" line); you may reword
  the gag's two lines if they stay true to the gag and keep the rules below.

How to write the lyrics (the music model sings every word you write, exactly):
- Every sung line is a short, natural sentence a child can sing along to, 5 to 10 words, and grammatical. Never a
  stage direction or a description of the gag ("Big smile, eee!", "long and happy", "the bee flies round"): the
  engine animates the gag (the letters grin, the bee loops round the tree); the lyrics only sing.
- Sing every word the same way, the sound twice and then the word: "Ee, ee, bee! Ee, ee, tree! Ee, ee, sheep!
  Ee, ee, cheese!" Never shorten one ("Ee, cheese") or change the pattern.
- Write the sound exactly as the example spells it ("ee", "sh", "Ooh" for oo, the capital "A" for ai: a doubled "ay, ay"
  was sung "aye aye" on 11 Dec); never put the letter's name where a word belongs
  ("E a bee" is wrong; "Ee! A bee in a tree" is right).
- Every claim about letters and words is true letter for letter, and sung in whole words. Never sing a piece of a word
  or spell letters out ("du", "d-u", "sh-ip"): the singer sings "du" as "do", and do + ck spells dock, so "Put them after
  du and it says duck" failed the review twice (2026-12-08). The gag may show part of a word on a sign ("du_"); the
  lyrics never name that part, they sing what happens: "Put them at the end, and it says duck!" Code refuses a line
  that sings a piece of its picture word, and an "after X ... word" line where X and the sound's letters do not start
  the word.
- The songs are sung in English (a test on 2026-11-30 found the music model sang Malayalam lines unclearly and
  heard the letter H as M). The Malayalam meaning of every word is on screen.

The hook (the first 3 seconds decide whether anyone watches):
- The first line is short and ends with the sound, like the example: "S and H, what do they say? Sh!" At most 9 words.
  Never a long first line or a line about something else first: the answer must be sung within 3 seconds.
- The cue "answer" is that sound ("<S>"), right after the "title" cue.
- Then the gag in two short sentences (the first letter's line, then the second letter's line with the sound in it),
  then "<L1> and <L2> together say <sound>!". One line is about 2 to 3 seconds of singing.
- The singer starts on the first beat, no long instrumental intro (the example's music styles ask for it).

Never put the sound directly before a word that could merge into a swear word when sung (a take of "end with sh too"
was heard as one). Use only true phonics: the sound, not the letter name. Keep it kind and happy.

Engine notes: {{engine}}
Recent songs (do not repeat their words or lines): {{recent}}
Rules: {{rules}}

When there is a note below, this slot was tried before and held: it says what you wrote, what was heard, and what the
reviewer or the engine found. Fix every one of those problems; never send back a line it names as wrong.
{{feedback}}
