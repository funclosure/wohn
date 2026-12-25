# Speaking to the room (FUN-331, FUN-332, FUN-333)

The person, 2026-12-24, on the phone: "I'm actually thinking if we can support voice chat with ElevenLabs". Said yes
the same day: speaking (what you say written down, into your line, to read and send yourself) and then hearing replies
read aloud, with an ElevenLabs key the person already has.

## The choice

- **ElevenLabs**, with the person's own key: speech-to-text on Scribe v3 (it hears the language itself, so English and
  Chinese can mix in one clip), and later text-to-speech. No new dependency: the server calls its HTTP API with
  `fetch`.
- **The key stays on the server.** Wohn reads it from a file the room's setup names, each time it's needed, and never
  copies it: not into the room's folder (which is kept in git), not into the page, a log, an error or the repo. The
  page learns only that the room can hear.
- **The recording** goes from the page to the room's own server once (`POST /api/hear`, under the guard: sound only, from
  the room's own page), is held in memory for that one request, sent on, and let go. Never written. At most 6 MB.
- **Two ways to speak** (the person, 2026-12-24: "send right away is the fact that making voice mode voice mode"). Talk
  is voice mode: what you say is sent when you end, and the reply is read aloud. The microphone in a message box only
  writes your words in, for you to read, change and send. A question or a permission that waits is never answered by
  voice.
- No key: everything is as before, and nothing about voice shows.

## Setting it up (anyone)

1. Make an ElevenLabs API key with the Speech to Text permission (and Text to Speech, for hearing replies later).
2. Put it alone in a file outside the room's folder, readable only by you: `chmod 600 ~/.config/elevenlabs.key`.
3. `wohn setup voice ~/.config/elevenlabs.key` (or `WOHN_VOICE_KEY_FILE` in the server's environment).
   `wohn setup` says `voice: on` once the file can be read; `wohn setup voice none` turns it off.
4. Who reads replies aloud: `wohn setup reader matilda|sarah|george`, or any ElevenLabs voice id (`default`: Matilda).

Each clip costs a little on the person's ElevenLabs account.

## Step 1: try the microphone (FUN-332)

Before building the look, the unknown: does the microphone open from a Home Screen icon on an iPhone, does iOS ask
once or each time, does it still work after the app is closed and opened again, after the phone is locked? (Older
WebKit had trouble with each.) So the first thing shipped is the smallest that records and gives the words back:

- **Your menu › Try the microphone** (only where the room can hear): a card with one button. A tap starts and a tap
  ends; held, it ends when let go. The time and a level bar while it listens; then the words, the language heard, how
  long it took. One plain line says what you say goes to ElevenLabs.
- The card says where it runs (Home Screen or browser) and the microphone's permission as the page sees it, and keeps
  the last eight tries (when, where, the permission, how long the microphone took to open, the words or what went
  wrong), so a try after reopening or locking can be compared with the one before.

`server/voice.ts`, `web/src/ui/mictest.ts`; tests on a stand-in for the service (`test/voice.test.ts`, never a real key).

Chinese in Traditional (2026-12-24, the person's yes, q45): the service writes Mandarin in Simplified, whatever was
said. Words with Han characters and no Japanese kana are turned into Traditional (Taiwan) by `opencc-js` 1.4.2
(pinned), OpenCC's cn → tw, character by character and never word by word, so they stay the person's own words (软件
becomes 軟件, not 軟體); English among them is left as it was. On the server, after the words come back; the tables
load with the first one (about 30 ms), then each takes well under a millisecond. MIT for the code, Apache-2.0 for
OpenCC's tables.

The person asked for the real thing before trying the card on the phone (2026-12-24): steps 3 and 4 below. The card
stays until a try on the iPhone shows the microphone holds after closing, reopening and a lock.

## Step 2: hearing the reply (FUN-333)

Read aloud by ElevenLabs' text-to-speech, **v4 Turbo**: under a second to the first sound, and Mandarin read well
(Flash reads it badly, as found by ear before). The voice is the person's pick: three samples of the same two
sentences, English and Mandarin, were made for the choice (Matilda, Sarah, George); another can be named by its id.

- **Listen** on any reply: at the foot of each of Claude's replies in a window, and a small speaker on its lines in
  the room's chat card. In a window it stands under the reply that ends a turn: for Claude Code, the words of a
  message whose record says `stop_reason: end_turn` (each block is a record of its own, each with its message's
  stop_reason), so a note after it, a background task finishing, doesn't hide it; for Codex and Pi, the last of their
  lines before your next one, or before the end once they're no longer working; under a working line ("Filing it now.") only while the
  pointer is over it on a Mac, laid over the line's right end so nothing below moves, and not on touch (Wohn,
  2026-12-24: 16 of them in one stretch). One being read keeps its button. It reads the reply whole; again pauses, again goes on. One thing reads at a time: another
  Listen stops it, and so does opening the microphone. Only where the room has a key.
- **What's read** is the prose (`server/speakable.ts`): no code, tables or pictures; no paths, addresses, file names or
  commit hashes; markdown's marks dropped, links by their words; up to 5,000 characters, cut at a sentence end.
- **The language** is the reply's: Mandarin when Chinese makes up a fifth of its letters, else English.
- **iOS plays sound only from a tap.** The page has one player; the tap on Listen plays a moment of silence on it,
  then the reading follows on the same player when the server has it (POST `/api/speak` with the text gives an id;
  GET `/api/speak/<id>` streams the reading, as an audio element can only GET). With the phone locked or the app in
  the background iOS may stop it; that's not promised either way.
- **Kept:** each reading is kept whole once it has come (even if the page stopped listening: it's been paid for), by
  what was read, the voice and the language, in the system's cache folder (`~/Library/Caches/wohn/voice` on a Mac,
  `~/.cache/wohn/voice` elsewhere, or `WOHN_VOICE_CACHE`), never in the room's folder, which is kept in git. Again
  costs nothing. The cache holds 200 MB at most: each new reading trims it, the ones heard longest ago first (hearing
  one again keeps it longer). Removing the folder is safe; it fills again as replies are heard.
- **Safari asks in ranges.** It asks for media "bytes=0-1" first and plays only after a 206. A kept reading answers
  any range. One still coming from the service is streamed as it comes to an ask with no range (Chrome, first sound
  at once); an ask with a range waits until it has all come, then gets its range, so on an iPhone a long reply takes a
  moment more before the first sound the first time. Asks at once share one reading (Safari asks more than once): it's
  paid for once.
- **Checked on the simulated iPhone 17 (iOS 27.2), in Safari and from a Home Screen icon**, on a stand-in service:
  Safari asked bytes=0-1 and then the rest, each answered 206; the English and the Mandarin reply played the first
  time and from the cache; pause, go on, and switching to another reply; the Dynamic Island showed it playing.

`server/voice.ts` (`speak`), `server/speakable.ts`, `web/src/ui/listen.ts`; tests on a stand-in (`test/speak.test.ts`).

## Step 3: speaking (FUN-332)

- **Where:** Talk (below), and a microphone in each message box: a window's, and your line while you type in it.
  44 px on touch, beside the picture button, only where the room can hear. Held: hold, speak, let go (step 5). The
  words go in at the caret and wait for Send.
- **While it listens:** the button goes red, with a ring that follows your voice, and a clock. Two minutes at most;
  shorter than half a second is thrown away. × or Esc throws it away, while it listens or while it's being written
  down: nothing is sent. Opening the microphone stops anything being read aloud.
- **What goes:** the recording, as the browser makes it (mp4 on Safari, webm on Chrome), in one POST to `/api/hear`;
  the words come back in Traditional where they're Chinese (step 1).
- **When it fails,** one plain line says why (the microphone not allowed, no network, nothing heard, the service's
  answer), and what you'd typed stays as it was.
- **The first time,** one line: what you say goes to ElevenLabs to be written down.

`web/src/speech-model.ts` (the presses and what they mean, with no page: `test/speech.test.ts`), `web/src/ui/speech.ts`
(the recorder).

## Step 4: voice mode (FUN-333)

- **Talk is the microphone.** On touch, the Talk pill is a microphone with a small keyboard beside it, which opens
  your line to type instead. On a Mac, hold right ⌥ anywhere, or Space in the room (step 5), and let go to send. The
  person's line shows the words as they go.
- **Sent at once,** with a note before them for the session, which the chat doesn't show: it was said aloud, the reply
  will be read aloud, so start with a short plain answer, and speech can be misheard, so check before anything hard to
  undo. Nothing is sent when nothing was heard or something failed.
- **A session that's waiting** on a question or a permission gets nothing: the words stay in your line, unsent, and a
  line says why. So does a room whose main session isn't running.
- **The reply read aloud:** the reply that ends its turn, not its working lines or tools; the first part only, about
  600 letters to a sentence end; "Go on ›" reads the rest. Then it's your turn: the microphone doesn't open by itself.
  Pressing Talk stops the reading and listens. One reading at a time, and never over your typing or over a question
  being answered: it waits for that (up to five minutes, then it's dropped).
- **Your menu › Read replies aloud**, beside Bell: on unless turned off. Off, voice mode still sends at once, and
  nothing is read.
- **On an iPhone** each time Talk is let go, it plays a moment of silence on the page's one player (step 2), so a reply that comes
  later can still be read. Checked on the simulated iPhone 17 with a page doing the same: tapped, the reading set on
  the player 60 s later played to its end, while a player the tap hadn't touched was refused. With the phone locked
  or Wohn in the background, iOS may stop or hold the reading: nothing is promised either way.
- **Not checked on an iPhone:** the microphone itself. The simulator's permission sheet hangs Safari, and its
  microphone never opens, on Wohn's page and on a bare one alike. The whole round (speak, sent, answered, read, Go on)
  was checked in Chrome with a recorded voice for a microphone, on a phone's size and a Mac's.

`web/src/ui/voice.ts` (voice mode, the pill), `server/speakable.ts` (`firstPartEnd`, `SPOKEN_NOTE`, `unSpoken`).

## Step 5: hold to speak, let go to send (FUN-339)

The person, trying it on the Mac (2026-12-24): "how about using hold Space to speak" · "tapping again to stop felt
weird" · "or holding other key". In a window, holding Space typed spaces into its box and heard nothing.

- **Right ⌥ held, anywhere on a Mac:** in the room, in a window with the caret in its box, in Talk's line. It types
  nothing by itself, so it works while writing. In a window it goes to that session through its box; in the room, to
  whom Talk is turned to. Space held in the room still works. The left ⌥ shows the names as before; the right one no
  longer does, where the room can hear (without a speech key it's as before).
- **An empty box: voice mode** (step 4), sent at once and the reply read aloud, even once the window is closed (Talk's
  follower watches the turn). **A draft** (words, a picture, a video, or a box that can't take a line now): the words
  join it at the caret and wait for Send, so a half-written message never goes by itself. Talk's line the same.
- **Hold only.** Talk on the phone and the microphone in a box: hold, speak, let go. A press let go within 0.3 s records
  nothing and says "Hold to speak". A keyboard's click on the button, or VoiceOver's, can't hold: it starts, and the
  next one ends it.
- **Thrown away:** ×, Esc, a finger slid off the button (more than 24 px), another key pressed with right ⌥ (a special
  letter being typed), the window losing focus (so a key-up lost never leaves the microphone open).
- **On a phone** a long press on the microphone selects no text and opens no menu. The first time, iOS asks whether
  the page may listen while the finger is down: nothing is recorded then, and once it may, a line says to hold again.
- **Seen:** under a window's box, "hold right ⌥ to speak"; the ? list has right ⌥ and Space.
- **Not a setting:** the room's own keys (`wohn setup key`) are single letters, and a letter can't be held to speak
  while typing; right ⌥ stays fixed for now.

Checked in Chrome with a recorded voice: at 402 × 812 a held Talk sent and was read, a quick tap sent nothing and said
"Hold to speak", a finger slid off sent nothing, a press while reading stopped it and listened; at 1280 × 800 right ⌥
in the room sent and was read with no names shown, ⌥E sent nothing, the left ⌥ showed the names; in a window, an empty
box sent at once and was read, a draft took the words and sent nothing, the box's microphone held wrote them in, a
quick click said "Hold to speak".

## Step 6: the first line at once, then the answer (FUN-343)

In voice mode the person waited in silence. Over 11 of their messages, a session's first words came after 5.6 s
(median), and the reply that ends the turn after 27 s when tools were used (122 s at worst). Hearing words takes 0.4 to
0.9 s. So the slow part is the session at work, not the voice. A second, quicker model to fill the gap was considered
and dropped. Instead:

- After a spoken message, the session's first words are read as soon as they're in its record, while it goes on
  working. Only the first: its other working lines, background notes and helpers' reports stay silent, and so does
  anything after a typed message.
- The first line is kept short aloud: the speak route's part `lead` is its first sentence or two, up to about 200
  letters (`LEAD_PART`), with no "Go on" after it.
- The answer that ends the turn is read as before. If it's ready while the first line is still being read, it follows
  that line; it doesn't cut in. When the first words are the whole reply, they're read once.
- For Claude Code the turn's end comes from the record's `stop_reason: end_turn` (step 4's mark), not from the session
  going idle. While a spoken message waits, the page looks every 0.5 s instead of 1.5 s. Codex and Pi have no such
  mark: their first line is read the same way, and the answer once they're idle.
- A first line held back (the person typing, a question being answered) for more than 6 s is dropped: it's no longer
  news. A new spoken message drops whatever was still to be read and stops a reading; Esc, × and leaving voice mode
  work as they do for any reading.
- The note sent with a spoken message now also asks for one short line first, before anything is looked up, and then a
  short answer. Its words changed, so a line is now recognised by its opening "[Spoken in Wohn:"; older messages keep
  the old words and still show without them.

Measured on a scratch room with a stand-in session (first line 2 s after the message, the answer 10 or 14 s after) and
the stand-in voice service, from letting go of right ⌥:

| | first sound | the answer, after it's written |
|---|---|---|
| before (6f4273c) | 12.9 s (the answer) | 2.8 s |
| after | 2.1 to 2.5 s (the first line) | 0.45 s, or right after the first line when that is still being read |

**Sound held back by the browser.** Chrome plays sound only once the person has done something in the page: a click, a
tap, a key. A modifier key alone doesn't count, so on a page just loaded, with only right ⌥ held since, Chrome refuses
the sound (`NotAllowedError`), both at the hold (the moment of silence that unlocks the player) and for the reading.
Such a reading isn't lost: it stays on the player, and the page says so: in a note at the hold and when the reading
is refused, and on the voice line ("click anywhere to hear it", during the hold and while the session answers; "Tap to
hear it" on a phone). The note is there because the voice line is hidden while Talk's line is open on a Mac. The next click, tap or key that isn't Esc
or a modifier plays it; so does a click on the line itself. Checked in Chrome with its rule recreated in the page (it
doesn't apply in a headless browser driven from outside): the note and the line said so at the hold, the first line
was kept, and a click or the K key played it.

**The voice's own start, in Chrome.** Chrome asks for a reading with `Range: bytes=0-`, and the server held every ask
with a range until the whole reading had come from the voice service. That was meant for Safari, which first asks for
two bytes (`bytes=0-1`), then for a closed range, and wants a 206 with the full size. So in Chrome a reading started
only once all of it had come: about 1 s per 10 s of sound (4.0 s for a 38 s answer; Wohn measured 3.7 s). The voice
service itself is quick whatever the length: first bytes in 0.3 to 0.7 s, and sound faster than it plays (4 s of
sound within 1.2 s). Now an open `bytes=0-` is streamed as it comes, as an ask with no range is, unless that reading's
two bytes were asked for first. Checked: Safari on the simulated iPhone 17 still asks `bytes=0-1`, then `bytes=0-149253`,
and played to the end.

**The first line reaches the disk late.** Claude Code saves a message's records only when the whole message is
written, its commands included: Wohn measured 4.5 s median from a line's own time to its being on disk (8.9 s for
nine in ten, 12.5 s at worst, over 81 messages with a line and a command). The room passes a line on within 0.6 s,
so looking more often doesn't help. The note on a spoken message now says why, and asks for the first line with one
short command after it at most, or none (Wohn's choice, 2026-12-25). Reading the session's screen instead was
considered. Wohn measured it on its own background session (through `claude logs`, without attaching): the line is
on the screen about 6 s before it's on disk. So it can work there too; it's built only if, with the note, the first
line still takes more than about 3 s to be heard.

**The first line from the screen (B, 2026-12-25).** With the note alone the first line still took 4.5 s to reach the
disk, 3.6 s of it after the last command was written (Wohn measured), so the room now also reads it from the
session's screen, which has it about 6 s sooner:

- Only for background sessions (where most spoken messages go: the room's agent is one), through `claude logs <id>`,
  which prints the session's recent terminal output without attaching: nothing changes for a terminal the person has
  open on it. `claude attach` would be one steady stream, but whether attaching resizes the session is unknown, and
  the daemon's own socket isn't documented: both left alone.
- Only while a spoken message waits for its first line: the page asks (`POST /api/firstline`), one look at a time in
  the whole room, a quarter second apart, and stops at a whole line, at the disk's first line, or after 60 s.
- The look draws the output at the session's size (the furthest row and column it moves to, at least 120 × 40) and
  finds the latest spoken message (its row starts `❯ [Spoken in Wohn:`, and it holds the words spoken); if that's
  another message, nothing. The first `⏺` row after it that isn't a command's ("Bash(…)", "Running 1 shell command…")
  is the line, its wrapped rows joined (CJK without a space), an update's " · summary" left out.
- It's whole once something is drawn after it (another `⏺` row or a finished command), or once two looks running
  find the same words; until then it may still be streaming, and isn't read.
- A line is read once, from whichever has it first. The disk stays the truth: the answer that ends the turn is still
  taken from it, and the same words aren't read twice however each source wrote them (markdown, spaces).

Measured on the scratch room with a stand-in background session (typed into through the tests' fake Claude; its
screen shows the first line 1 s after the message, its disk 5 s after): from letting go of right ⌥ to the first sound,
1.7 to 1.8 s (about 6 s from the disk); five looks, the line read once, the answer after it.

## Step 7: stopping the voice (FUN-346)

The person, right after voice mode worked for them: "when using voice mode, I need to have a way to stop the voice if
I want". In a full-screen chat nothing on the screen stopped it (the voice line with its × is in the room's pill, which
the window covers), and Esc closed the chat while the voice read on.

- **Stop, where the eyes are.** While something is read, or on its way, or an answer is still to be read after its
  first line, a small line shows who is reading and a **Stop** button (with "esc" beside it, not on a phone, where it
  is 44 px high). It is laid over the page, so it takes no room and moves nothing: just over an open window's message
  box (over the cards shown above the box on a phone), or just under Talk's line in the room (over that line are the
  messages sent from it). In the room with neither open, the pill says the same and a click on it stops.
- **Esc stops the voice first**, in a window, the room and Talk's line; only the next Esc does what it did before.
  Not while something nearer has Esc: a recording, a menu or card (they hear Esc on the window, before), the picture
  viewer, ⌘K, a snapshot, the whiteboard up close, or a list of names in a box. main.ts tells voice.ts which of those
  are open, as importing them from voice.ts turns the page's modules round (it stopped the page from starting).
- **Stop means this reply:** the first line stopped, the answer still to come isn't read; stopped between the two,
  the answer isn't read either. Voice mode stays on, the next spoken message is read again, and the reply keeps its
  Listen. A reading started with Listen stops the same way.
- **A quick tap of right ⌥** goes on stopping it, now without the "Hold to speak" note when it stopped something.

Checked on the scratch room in Chrome at 1374 × 759 (full screen, a smaller window, the room with Talk's line) and at
402 × 812 as a phone: Esc stops and the window stays, the answer written 20 s later isn't fetched, the next Esc closes
the window; Stop between the two keeps the answer silent; a quick tap stops a Listen without the note; the next
spoken message is read.

## Step 8: pause, play, speed and close, as icons (FUN-348)

After using Stop, the person: "the stop button cannot resume … I should have a pause button and play button, and also a
close." And: "can we adjust the speed of the speech?"

- **The line's buttons are icons now:** pause, which is play while paused and goes on from the same place; the speed;
  and close (×), which is what Stop was: this reply is over, the answer still to come included, voice mode stays on.
  Labels for VoiceOver and as pointer tips: Pause, Play, Speed 1.25×, Close (Esc). On touch each is 44 px, 6 px apart.
  The line stays while paused and says "Paused". The same three in the room's pill, where they stand in for the × that
  leaves voice mode till the reply is over; clicking the pill's words pauses and plays too.
- **Paused on the first line when the answer comes:** the answer waits (it isn't even asked of the voice service) and
  follows once Play has finished the first line. A new spoken message ends a paused reading, as a playing one. Paused
  ten minutes, it closes by itself. Paused while still on its way, it doesn't start till Play.
- **The speed:** 1×, 1.25×, 1.5×, the next at each press, at once, mid-reading. It's the player's own rate with the
  pitch kept (preservesPitch, and webkitPreservesPitch for Safari), not a new reading from the service: kept readings
  stay good and nothing more is paid. Remembered on the device (localStorage `wohn.readRate`), for Listen too. The
  default rate is set as well, as a new source puts the rate back to it. Slower would be one more figure in the list.
- **Right ⌥:** a reading pauses as the key goes down. Let go quickly, and it was pause or play: a playing reading
  stays paused, a paused one plays on; no note. Held, it stops the reading and listens, as before. ⌥ with a letter
  (typing) puts it back as it was.
- Listen's own button under the reply shows the same state as the line (both are drawn from the one player).
- **The buttons stay under the finger** (found by Wohn on the live room: "Reading aloud" became "Paused", the centred
  line shrank, and the button slid 22 px, so a second press in the same place missed). The words keep the widest
  they've been while a reading lasts (a floor, measured in their font, as the pill's may be hidden behind Talk's line
  when it's taken; short of the screen less its buttons, so a phone still shortens them), and the speed button is as
  wide as "1.25×". And pressing the line no longer takes the focus: under Talk's line, the first press closed that
  line (it closes when its words lose the focus), and the line went with it.

Checked on the scratch room in Chrome (full screen, a smaller window, the room under Talk's line and in its pill, and
402 × 812 as a phone): paused at 1.66 s, played on from 1.66 s; the answer written while paused wasn't fetched till the
first line ended, then read; the speed changed mid-reading and held over a reload; a quick tap paused, another played
on, a hold stopped. Through reading, pause, play and the three speeds, the buttons' middles didn't move by a pixel,
in a full-screen window, on the phone, under Talk's line and in the pill. In Safari on a simulated iPhone 17, the same reply read in 8.66 s at 1× and 5.42 s at 1.5× (a new
source, the speed remembered): the rate holds. The pitch is kept by the setting; not listened to here.

## Step 9: the person's languages (FUN-355)

A short spoken line came back as "Tá bien, gracias.": the service guesses each line's language by itself, and a few
words give it little to go by.

- **A setting:** `wohn setup languages en,zh` (theirs first; two- or three-letter codes; `any`, unset, as before). It
  lives in the room's setup with the voice's other settings; `wohn setup` shows it.
- **Written down again only when it's needed:** the first ask is as before, with nothing named, so the usual line
  costs one ask. When it comes back in a language that isn't one of theirs, the same recording (still the same bytes
  in memory, for that one request) goes once more with theirs named: the likeliest as `language_code` (by the letters
  the first try came back in: Han characters, Chinese; Latin letters, the first of theirs written in them) and the
  others as `secondary_language_codes`, which Scribe v3 takes. A mixed line (English words in a Chinese sentence)
  comes back as one of theirs, and stays. If the second ask fails, the first words still come back.
- **Codes:** the service answers in two letters or three ("en", "eng", "cmn"); both are brought to two to compare.
- **Words to expect:** the service takes a list (`keyterms`, up to 1,000, at 20% more per request). Not added: the
  ticket asked for it only if names or words come out wrong often; the sessions' names would be the list.
