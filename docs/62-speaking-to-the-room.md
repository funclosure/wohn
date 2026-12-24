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
  the room's chat card. It reads the reply whole; again pauses, again goes on. One thing reads at a time: another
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
  44 px on touch, beside the picture button, only where the room can hear. A tap starts and a tap ends; held for more
  than 0.3 s, it ends when let go. The words go in at the caret and wait for Send.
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
  your line to type instead. On a Mac, **hold Space** in the room (not in a field, not on a button) and let go to
  send; the pill says "hold Space to speak". The person's line shows the words as they go.
- **Sent at once,** with a note before them for the session, which the chat doesn't show: it was said aloud, the reply
  will be read aloud, so start with a short plain answer, and speech can be misheard, so check before anything hard to
  undo. Nothing is sent when nothing was heard or something failed.
- **A session that's waiting** on a question or a permission gets nothing: the words stay in your line, unsent, and a
  line says why. So does a room whose main session isn't running.
- **The reply read aloud:** the reply that ends its turn, not its working lines or tools; the first part only, about
  600 letters to a sentence end; "Go on ›" reads the rest. Then it's your turn: the microphone doesn't open by itself.
  A tap on Talk stops the reading and listens. One reading at a time, and never over your typing or over a question
  being answered: it waits for that (up to five minutes, then it's dropped).
- **Your menu › Read replies aloud**, beside Bell: on unless turned off. Off, voice mode still sends at once, and
  nothing is read.
- **On an iPhone** each tap on Talk plays a moment of silence on the page's one player (step 2), so a reply that comes
  later can still be read. Checked on the simulated iPhone 17 with a page doing the same: tapped, the reading set on
  the player 60 s later played to its end, while a player the tap hadn't touched was refused. With the phone locked
  or Wohn in the background, iOS may stop or hold the reading: nothing is promised either way.
- **Not checked on an iPhone:** the microphone itself. The simulator's permission sheet hangs Safari, and its
  microphone never opens, on Wohn's page and on a bare one alike. The whole round (speak, sent, answered, read, Go on)
  was checked in Chrome with a recorded voice for a microphone, on a phone's size and a Mac's.

`web/src/ui/voice.ts` (voice mode, the pill), `server/speakable.ts` (`firstPartEnd`, `SPOKEN_NOTE`, `unSpoken`).
