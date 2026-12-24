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
- **Nothing is sent by itself.** Words heard go into a line for you to read, change and send. A question that waits is
  never answered by voice.
- No key: everything is as before, and nothing about voice shows.

## Setting it up (anyone)

1. Make an ElevenLabs API key with the Speech to Text permission (and Text to Speech, for hearing replies later).
2. Put it alone in a file outside the room's folder, readable only by you: `chmod 600 ~/.config/elevenlabs.key`.
3. `wohn setup voice ~/.config/elevenlabs.key` (or `WOHN_VOICE_KEY_FILE` in the server's environment).
   `wohn setup` says `voice: on` once the file can be read; `wohn setup voice none` turns it off.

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

Not yet: Chinese comes back as the service writes it (Simplified); turning it to Traditional needs a converter, a
dependency to ask for. Talk listening, the microphone in a window's message box, and a key to hold on a Mac come once
the microphone is known to work on the phone.
