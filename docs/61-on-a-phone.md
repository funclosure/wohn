# On a phone (FUN-146, 2026-12-24)

The person tried Wohn on his iPhone (402 × 812, from the home screen) and asked for a long round on phones. The room's
agent went through the room at iPhone size and filed what it found, one ticket each, in this order: FUN-319, 321, 322,
320, 326, 327, 323, 324, 325. Each section here is one of them. Throughout: nothing changes for a mouse and keyboard.

## Two fingers zoom the room, not the page (FUN-319)

"When I'm using two fingers, it's zooming the window not the scene": his picture showed the whole page shrunk to three
quarters, bare paper round it. The room's canvas had no `touch-action` and no pinch of its own (only the wheel came
nearer), so iOS zoomed the page; nothing kept the page from going smaller than the screen either.

- **The room:** two fingers apart bring it nearer, together take it farther, as the wheel does, with its ends and the
  give at them (`pinchStart`, `pinchBy`, `pinchEnd` in scene/views.ts); up close to the shelf, nearer to the shelf, as
  the wheel is there. A second finger makes it a pinch: never a tap, never a pick-up; from two fingers to one, the one
  left looks round from where it is, with no jump. A block in hand stays in hand: another finger then does nothing.
  - It comes nearer toward the room's own middle, as the wheel does, not toward the point between the fingers: the
    camera keeps its orbit round you (FUN-220), and toward the fingers would take it off that orbit. If that's wanted,
    it's a change of the camera, for its own ticket.
- **The page never zooms,** wherever the fingers start: the viewport (`maximum-scale=1, user-scalable=no`, so a page
  zoomed already is back to its size on a reload), `touch-action: pan-x pan-y` on the page and `none` on the room, and,
  as iOS Safari zooms past both, its gesture events and any touch of more than one finger stopped (web/src/ui/nozoom.ts).
  One finger still scrolls what scrolls; a quick second tap doesn't zoom (touch-action).
- **A picture opened large** has its own pinch now (chat/viewer.ts): two fingers bring it nearer (up to 5 times), one
  finger moves it round while it's near, a tap puts it back; the end of a pinch isn't a tap.
- The whiteboard, a block's pick-up and the globe have their own `touch-action: none` and pointer handling, as before.

**Checked**, with touch sent through CDP at 402 × 812 (Chrome, mobile, touch), the page as it was and as it is now; the
page's own scale (`visualViewport.scale`):

| two fingers | before | now |
|---|---|---|
| apart on the room | 1.94 | 1.00, the room nearer |
| together on the room | 1.00 | 1.00, the room farther |
| apart, one lifted first, the other moved | 1.21 | 1.00, the view turned, no window opened |
| on a name tag | 1.21 | 1.00, no window opened |
| on the talk pill | 5.00 | 1.00 |
| on an open window | 4.35 | 1.00 |
| on a picture opened large | 1.27 (the page) | 1.00; the picture itself 2.5 |

In Safari on a simulated iPhone 17 (iOS 27.2), driven by a UI test (XCUITest's pinch): apart on the room, the room came
nearer and the page kept its size. Together, Safari's own pinch to its tabs took it, before the page could; that's
Safari's, at a page's normal size the old page couldn't go smaller either, and an app from the home screen has no tabs.
Adding it to the home screen worked (its sheet: "Open as Web App"); the pinch inside the app opened from there wasn't
driven: the test couldn't reach the web app's own process, and that's still to see on the phone.

## A tap on a session opens its conversation (FUN-321)

"Hard to open chat from iPhone": his tap on a session turned his talk tag to it with the caret in it, so the keyboard came up
over half the screen; the way on was a small "⇥ open", and its window was behind the keyboard. A tap on a block was
the talk tag in every state, the window only by Tab or ⌘K (FUN-221), and a phone has no Tab.

- **With a finger,** a tap on a block or its name tag opens its conversation, full screen, on its latest, with no
  keyboard (on a touch screen the window never puts the caret in the box by itself, FUN-261). A question it's asking is
  there to answer, as in any window. With a mouse, a click turns the talk tag to it, as before.
- **A tap in the message box** brings up the keyboard. While it's up, the window is the part of the screen it leaves
  (`visualViewport`, web/src/ui/keyboard.ts: `--vv-h`, `--vv-top`): the head with × on top, the box just over the
  keys, the last messages between; the page goes back down when the keyboard goes.
- **×** goes back to the room as it was, and puts the keyboard away (the caret out of the box). It's called "Close"
  for a screen reader now, not only its tooltip.
- Talking from the room without opening anything: the Talk button, FUN-320. Fields of 16 px on touch: FUN-322; until
  then `maximum-scale=1` (FUN-319) keeps iOS from zooming into a field.

**Checked.** Through CDP touch at 402 × 812: a tap on a name tag and one on a block each opened that session's
conversation full screen with nothing focused; × closed it; a one-finger drag of the view opened nothing; a mouse click
on a tag at 1280 × 800 opened no window, as before. In Safari on a simulated iPhone 17 (iOS 27.2, XCUITest): a tap on
the Wohn tag opened its conversation full screen with no keyboard; a tap in the box brought the keyboard up, the box
just above it and the head with × still on the screen; typed, ↑ sent it ("Sending…"); × went back to the room, the
keyboard gone. Two taps from the room to typing. (After ↑ the keyboard goes down, as the tap takes the caret out of the
box; whether it should stay up for the next line is for the phone round to say.)

### The block under your finger (FUN-321, again)

Checked by the room's agent on the live room: the name tags opened their sessions, but two blocks didn't. One beside
your head opened nothing, 5 taps of 5: `hitAt()` takes the first thing the ray meets, and your figure's invisible box
(`meHit`, wider than the figure drawn) was nearer, and a tap on yourself opens nothing. And the lower part of another
block opened a third session, whose name lay over it, now that a name can be tapped. A mouse missed the same way.

- Your box counts only where you're drawn (`figureOn` in scene/me.ts: the ray meets the figure itself); elsewhere it's
  passed over, and what's behind it wins: the block beside your head.
- A name lying over another session's block gives way to the block under the finger (or the pointer); a name over
  nothing, or over its own block, is its own.

**Checked** with taps on a grid at 402 × 812, through CDP touch, in a scratch room laid out the same way (a block
beside your head; turned so one block's name lies over the next), each tap noting what it opened, the page as it's live
and as it is now. The usual view: of the block beside your head, 14 taps at its far edge opened it before, 58 now, right
up to your head. Turned: the lower part of a block whose neighbour's name lies over it opened the neighbour, or
nothing, before; all of it opens its own now. No tap opened another session.

### The tap that opens a window doesn't click in it (FUN-321, again)

Seen by the room's agent through CDP touch: the window opens as the finger lifts, and the click the browser sends
after it went to whatever was under the finger by then, inside the window ("pointerdown on canvas · pointerup on canvas
· click on .c-scroll"). Over a picture, the picture opened large, 3 taps of 3; it could as well have pressed a question's
answer, a link or Stop.

- A click counts only where its press began: a press begun on the room clicks the room alone, whatever it opened as it
  was let go (a window, a slip, the board, the shelf). One rule, in main.ts. A click from the keyboard, or made in
  code, has no press and is left alone.

**Checked** through CDP touch at 402 × 812, a listener on the page noting every click that got through: three taps on a
block, on the page as it's live, each sent its click into the window (`.c-scroll`); now none does. A tap on × inside the
window still closes it, and a tap on a name still opens its session. On a simulated iPhone 17, a tap on the block opened
its window and no click reached it, on the live page as well as now: Safari there seems to drop that click when the
page changes under the finger, so the case shows in Chrome; the rule holds for both.

## What you write in the room stays on the screen (FUN-322)

Seen at 402 × 812: your line's bubble started at the middle and ran past the right edge, over a session's reply; the box
for a longer message was cut at the right, Send and × half outside; and the fields were 12.5 px (your line), 13.5 (the
longer box), 14 (a window's message box), 15 (⌘K's search) and 13 (the list's search). iOS zooms the page in on any
field under 16 px and leaves it so, which is why the page in FUN-321's picture was larger than the screen.

- Your tag and your lines are kept inside the screen, 12 px from each side, by their real width (talk.ts); a line is
  at most the screen less 24 px, and so is a reply's card.
- A reply keeps clear of your tag and your lines, as it did of the longer box (bubbles.ts).
- The longer box on a phone: 12 px from each side, its padding inside that width.
- While the keyboard is up, your tag, your lines and the longer box sit above it, and the replies keep above it
  (`visualViewport`; `--kb` in ui/keyboard.ts).
- On a touch screen every field is 16 px (style.css).

**Checked** through CDP touch at 402 × 812, the page as it's live and as it is now:

| | before | now |
|---|---|---|
| your tag, typing a long line | 201…412 | 179…390 |
| your line, sent | 201…501 | 90…390 |
| the longer box; its Send, its × | 14…413; to 401, to 405 | 12…390; to 378, to 382 |
| fields: your line, the longer box, a window's box, ⌘K, the list | 12.5, 13.5, 14, 15, 13 px | 16 px each |

On a simulated iPhone 17 in Safari: "talk" tapped, the keyboard up, a long line typed: your tag over your head, above
the keyboard, wrapping inside the screen; the page not zoomed. (A reply from a session wasn't drawn there: the scratch
room's sessions don't answer, so a reply next to your line is checked by its rule, not on the screen.)

### One column over your head (FUN-322, again)

Seen by the room's agent on the live room with `?talk=`: everything was inside the screen, but your line and your tag
lay over the session's reply, one or two words of it to be read. Both are near the screen's width now, so they can't sit
side by side as on a wide screen.

- **A narrow screen while you talk:** one column over your head: the reply, under it your lines, under them your tag,
  none over another (bubbles.ts places each reply straight over what's under it, newest nearest; its ceiling is under
  your name's button).
- **A reply too tall for that:** your tag goes to the foot of the screen, as it does when your figure is out of view,
  and the column has the screen's height (talk.ts counts the replies' height, `replyHeight()`, before it docks). The
  slips at the foot step aside while you type, and are back as you stop.
- **Still short of height** (the keyboard up): your older lines go first, then each reply is cut to the room left, with
  Read all.

**Checked** through CDP touch at 402 × 812, `?talk=` with the session's last line and reply answered in the browser (a
line of yours three lines long): a short reply over your line over your tag, none over another; a long reply, the
column at the foot, the reply whole, none over another; the long one at 402 × 430 (as with the keyboard up), the
column fits, none over another. (The demo shows your newest line only, so the older lines going first wasn't seen.)

## Buttons, not key hints, on a touch screen (FUN-320)

On his iPhone the pill said "/ talk" and "? keys", a reply's card "Read all F": without a keyboard those letters mean
nothing.

- **A touch screen with no keyboard** is marked `touch-only` (ui/touchonly.ts): no key letters anywhere (every
  `<kbd>`: the menu's letters, Read all's, a question's numbers, the shelf's Esc, the talk tag's Tab ⇥), no "keys" and
  no Keys row in the menu; "Talk" a plain button 44 px tall; the message box keeps what it says without "Enter to send ·
  Shift+Enter for a new line"; the longer box's "⌘⏎ to send" and a question's "1–9 picks · Esc closes" go; dressing
  says "Tap anything", not "Point at".
- **A keyboard brought to it** (an iPad's) brings them back at its first key: one pressed outside a field (the
  on-screen keyboard only types into one) or one it hasn't got (⌘, Ctrl, ⌥, Tab, Esc, the arrows).
- **While you talk on a narrow screen,** the history's pill and the light's button step aside too, with the slips (they
  lay under the column at the foot, FUN-322), and come back as you stop.

**Checked** through CDP at 402 × 812 with touch: touch-only; the pill one "Talk" 44 px tall; no key letter showing; a
letter typed in a field kept it so; Tab outside a field brought "/ talk", "? keys" and the letters back. While talking:
the slips, the history's pill and the light's button aside. Dressing: "Tap anything". A window's box: "it runs in a
terminal, so this arrives as a message from Wohn". At 1280 × 800 with a mouse: none of it (never touch-only; the hints
as before). On a simulated iPhone 17 in Safari: "Talk" alone in the pill.

## Large enough for a thumb (FUN-326)

Measured at 402 × 812 by the room's agent: ⌘K's and the tray's Talk 39 × 20, Close 48 × 20 beside it (Close ends a
topic, a finger's width from Talk), To the desk 82 × 20, topic names cut to a word or two; a window's block 30 × 24, its
project 67 × 22, its buttons 34 × 36, the tabs 34 high; your menu's button 80 × 31, More 30 × 30, its switches 24 high,
the light's button 34; dressing's dots 18 and its × 26; the topic strip's Log 40 × 23, Close beside it off the window's
edge.

- **On a touch screen, 44 px to hit.** Buttons that are only an icon grow to 44; a switch, a dot, a chip and a window's
  block keep their drawing, and an invisible margin round them takes the tap.
- **In ⌘K and the tray, the row opens what it names,** 44 px or more high; its other buttons (Talk and Close for a
  topic, To the desk for a session) are behind one "…" at its end, on a line of their own, 44 px each, Close at that
  line's far end. So the name gets the width, and Close isn't beside Talk.
- **The topic strip in a window:** Close is at the end of its log ("Close this topic"), not beside Log at the edge.
- Two leftovers from FUN-320: Talk is pressed as a "/" the page sends itself, and that was taken for a keyboard, so the
  letters came back after a tap on Talk; a key the page sends isn't a keyboard now. And Send in the longer box keeps
  its place at the right without the hint that pushed it there.

**Checked** through CDP at 402 × 812 with touch: your menu's button 64 × 44, More 44 × 44, the light's button 44 × 44; a
window's buttons and close 44 × 44, tabs 44 high; a switch, a window's block and its project reached by a tap 8 px
outside their drawing. ⌘K: rows 58 high, "…" 44 × 44; behind it To the desk 98 × 44, a topic's Talk 55 × 44 and Close
64 × 44, 195 px apart. The strip: Log 44 high, Close not in its row, "Close this topic" 100 × 44 at the end of the log.
After a tap on Talk: still touch-only, the tag's button "open" alone. The longer box: Send 12 px from its right edge.

### Every way in is a tap's, and the list by touch (FUN-326, again)

Checked by the room's agent: a row of the list opened a session the desk's way (not full screen, on the Terminal tab
it used last, the caret in the terminal and the keyboard up), and a topic not full screen either; the list itself had
no way in but ⌘K; and a few buttons were still small.

- **On a touch screen every way into a session is FUN-321's:** full screen, on its conversation, no keyboard, from a
  block, a row of the list, a topic, a slip's name or a link (one place: `openSession`, window.ts).
- **The list by touch:** a row in your menu, above The tray: "Sessions and topics".
- **Still small, now 44:** the menu's rows, dressing's ×, a window's picture button, the longer box's × and picture
  button; "To …" in your tag answers a tap round it. (Dressing's × hadn't taken: its own sheet comes after and won.)

**Checked** through CDP at 402 × 812, touch: the menu's "Sessions and topics" 320 × 44, and it opens the list; a
session's row and a topic's row each opened full screen on the conversation, nothing focused; the menu's rows 44 high;
a window's picture button, the longer box's × and picture button, dressing's × 44 × 44; "To …" reached 10 px above it.

## Held upright, the room fits the phone (FUN-327)

At 402 × 812 the upright picture was mostly window and floor: the desk a narrow strip, your figure in its middle, blocks
at its sides cut, a name running off the edge ("de prototype page brief").

- **Upright, the second person frames the desk** (scene/views.ts, `upright()`): it looks at the middle of what stands
  on it, from higher (looking down about 57°) and further back, a wider view (72° high, only ~40° across upright), at the
  distance that fits the blocks furthest out (main.ts tells it where they stand), between 1.4 and 2.8 m. So all of them
  are in the picture, and you're low in it. It eases over as the phone turns; on a wide screen nothing changes.
- **Names, upright,** stay whole inside the screen, 6 px from its edges; the ones waiting on you, then the ones at work,
  are placed first, so when there's no room for all, they keep their names (blocks.ts `placeTags`).
- With it, from FUN-326: on a touch screen the list's search takes the caret only when it's tapped, not as the list
  opens (the keyboard would come up over half of it).

**Checked** through CDP at 402 × 812 and 812 × 402, touch: upright, every block of the scratch desk in the picture, your
head at the desk's near edge instead of in its middle, every name inside the screen; turned, the wide view as before.
The list opened from the menu by touch: no caret; its search tapped: the caret there. (A block at the very edge of the
desk couldn't be set in the scratch room, which keeps blocks to its rows.)

## From the Home Screen, the room up under the clock (FUN-330)

Opened from its Home Screen icon, Wohn started below a cream band with the clock in it, and the chat card sat on Talk.

- **Up under the clock:** `viewport-fit=cover` and `apple-mobile-web-app-status-bar-style` `black-translucent`
  (index.html). The room and a full-screen window's paper go up behind the clock; iOS gives the clock dark or light
  figures by what's under it, so it reads over the room by night and over pale paper (seen on the simulated iPhone 17,
  iOS 27.2).
- **Clear of the edges by the phone's insets** (style.css, "the phone's edges"): the name button and its menu, the
  shelf's bar, a picture's ×, a full-screen window's head below the clock; Talk, the light, the slips, the chat card,
  the longer box, a picture's buttons and a window's message box above the home bar; sideways, by the left and right
  insets. The insets are 0 in Safari's own window and on a Mac, where nothing moves (checked: Talk 14 from the foot,
  the light 12, the slips 58, as before).
- **The chat card 8 px over Talk** on a touch screen (Talk is 44 px high there).
- **A strip iOS leaves:** with `black-translucent`, iOS 27 still makes the page as tall as the screen less the clock's
  band (812 of 874 on the iPhone 17), from the top. Below it is a 62 pt strip the page can't draw on: a bare page
  showed the same, a fixed box 874 px tall cut at 812. The strip takes the page's background colour and follows it as it
  changes, so `edges.ts` gives the page's background the colour of what's just above the strip: three points of the
  room's bottom row, read just after it's drawn, twice a second; a window's paper when one is full screen. The home
  bar's inset lies in that strip, so what's at the foot doesn't step up for it twice (`--foot`). This only happens
  when it's that (from the Home Screen, under the clock, the screen taller by the clock's band exactly), so a phone
  where iOS has it right, Safari, an iPad or a Mac are left alone.
- **An icon keeps the style it was added with:** on the simulator, an icon added from the old page opened the new one
  (it reloaded) still below the clock. **To have it, the icon has to be removed and added again** from Safari.
- The loading screen is unchanged: iOS's own launch (black now, grey before), then the cream cover with the mark.

## The sessions down the side, on a phone (FUN-334)

On his iPhone, in the room with the chat card open: "Of the conversations I need an entry for the side panel". Full
screen on a narrow screen the list wasn't beside the conversation (FUN-301), and nothing opened it.

- **Two ways in, one panel** (window.ts): a button with the side-panel sign at the far left of a full-screen window's
  head, and a round one at the room's bottom left, across from the light's (both 44 px). The list slides in from the
  left over what's there, at most 86% wide (380 px), the rest dimmed. It's the list itself, moved into the panel while
  it's open: what needs you first, then working, then the rest, its search at the top (no caret until it's tapped),
  rows 44 px or more, the open one marked, clear of the clock and the home bar.
- A tap on a session goes to its conversation, full screen, and the panel goes; a tap on the dimmed part, a swipe to
  the left, or Esc closes it. The swipe goes by the touches, as the list, scrolling, takes the pointer's.
- Each button shows a small amber dot when a session other than the open one waits on you.
- The room's button steps aside while a window is open, while you talk, and in zen. Sideways, or wider than 560 px, and
  on a Mac: as before, the list beside a full-screen window. The menu's "Sessions and topics" stays the list with
  topics.

**Checked** through CDP at 402 × 812, touch: the room's button 44 × 44 across from the light; the panel 346 wide, rows
51 high, nothing focused; a row opens its conversation full screen and the list goes back into the window; from one
conversation to another in two taps, and back, with the message being written in the first still there; the dimmed
part and a swipe close it; with a session waiting, the dot on the room's button and on the head's, not in that
session's own conversation; at 1280 × 800 no button.

## The chat card's short lines (FUN-148)

Seen on the iPhone in the chat card: "What changed on a touch screen: - **Hit size:** 44 px", a message from another
session flattened to one line with its marks left in, and "**When it presses ...", cut in the middle of bold words.
Your lines and other sessions' messages are now shortened as plain words (`plainLine`, md.ts): no list dashes,
headings, quote, bold or code marks, a mark without its other half included; list items apart by " · ", cut at a
word. The room's agent's replies were already a gist that closes what it cuts. By night, your name over your lines is
a lighter amber (#f0b85a): the day's dark amber was hard to read on the night's brown.

## The board, one column at a time (FUN-323)

At 402 × 812 the four columns shared 400 px: titles a word a line, broken inside words, headings on three lines. On a
narrow screen (560 px or less) the board now shows one column at a time, as wide as the board, its cards scrolling
down; the four names with their counts are on top to tap, and a swipe goes to the next (scroll snap, so it's the
browser's own swipe). It opens on In Progress, or the first column that has cards. The heading stays on one line ("from
…" cut with … if it must), and × is 44 px on a touch screen (the card up close's too). Wider, as before.
Checked through CDP at 402 × 812, touch: opened on In Progress; Done tapped; a swipe right back to In Review; at 1280 ×
800 the four columns as before.
Seen by Wohn on the live room with 20 cards In Review: the row of names was squeezed by the long column, cut through
the middle. It and the heading now keep their height (flex: none), and a column stops a swipe (scroll-snap-stop), so a
quick flick goes one column. Checked with 37 scratch cards: the names whole; two swipes right from In Review went to
In Progress, then Todo.
Then, now and then, a swipe ended where it began (1 in 11, seen by Wohn): every room update made the columns again,
which put the scroll back, and the column shown was only noted 80 ms after a swipe came to rest, so an update while a
column was sliding in put the old one back. Now the columns are left as they are when the cards haven't changed, and
when they have, the column shown is taken from the scroll before they're made again. Checked with an update posted as
each of six swipes slid in: each went one column.

## The shelf upright (FUN-324)

At 402 × 812 the shelf's close-up saw a strip 0.6 m across, at the camera's 44°: brown boards, no book or plate, and
its bar was cut at both ends. On a screen taller than wide the view at the shelf is now wider (66°) and stands back as
far as what must be seen across needs (`shelfFit`, views.ts): the whole shelf and a little round it, or, with a book or
plate taken out, what you hold (up to 2.9 m; two fingers still bring it nearer). The bar there reads The shelf · Add ·
Done: Add opens the three ways to add below it (a book, a project, all of it), 44 px each on touch, and the Esc hint
isn't shown. A screen wider than tall: as before.
Checked through CDP at 402 × 812 (the whole shelf with its books in the picture, Add's three) and 1280 × 800 (the same
framing and bar as before).

## The whiteboard on a phone (FUN-325)

At 402 × 812 the title and tools touched the left edge, Wipe fell onto a row of its own, and every note carried its ×
over its words. Now:
- **Upright:** the card has 16 px inside at the sides, as elsewhere. The tools are one row, 44 px each: the four
  markers, the eraser, one button for the two widths (a tap goes to the other), the note. While a note's paper is being
  chosen, the papers take the markers' place (the note button again brings them back). Undo and Wipe go up into the
  head, by ×, 44 px.
- **A note's ×** shows once the note is tapped, on a touch screen; a tap elsewhere on the board hides it. The click that
  follows the tap that shows it lands where × now is, so × ignores it for 0.4 s, and its finger-sized area reaches
  outward, off the note's middle. (Seen in testing: without that, the tap that picked a note took it off.)
- **Two fingers bring it nearer**, 1 to 4 times, about the point between them, and move it about; one finger draws, in
  the zoomed board too (the canvas is drawn sharper as it's zoomed, up to ~8 million pixels). A second finger down soon
  after the first lets go the line just begun; nothing draws again till every finger is up. Closing puts it back to 1.
- **Sideways** (a screen wider than tall and under 500 px high) the board fills the screen, the tools in two columns
  down its right side, × above them.
- A Mac: as before.
Checked through CDP at 402 × 812 (one row, 44 px; a tap shows one ×, a second tap on it takes the note off; a pinch to
4×, then a line drawn), 812 × 402, and 1280 × 800.

## Zen on a phone (FUN-335)

Zen hid everything and said "⌘. or Esc to bring everything back"; a phone has neither key, and Zen is kept across
reloads, so the only way out was the "n waiting for you" mark, there only when a session waited. On a touch screen now:
a tap on an empty part of the room (one that opens nothing else) brings everything back, the line says "Zen. Tap the
room to bring everything back", and the mark at the bottom left is always there while Zen is on: "Show all", quiet,
when nothing waits, 44 px high. A Mac: as before (no mark unless something waits).
Checked through CDP at 402 × 812, touch: in Zen after a reload, "Show all" shows; a tap on the room ends Zen; from the
menu, the line; the mark ends it too. At 1280 × 800 as before.

## Snap and mark, and the slips' buttons (FUN-336)

At 402 × 812 Snap's tools and colours were 32 px, Undo 45 × 22, × 26 px right beside Attach, the darkest marker hardly
seen on a dark card, and its foot named keys ("or Enter", "Esc"). The slips' ↓ and × were 22 px side by side, so
putting one away could start a download. On a touch screen now:
- **Snap:** three rows: the title with × at its right; the five tools and three colours in one row, up to 44 px each
  (they share the row on a narrower phone); Undo and Attach, 44 px high. The picture is sized to what's around it as it
  is (measured, no longer a fixed 150 px, which put the foot off a phone's screen), the card 8 px from the edges. The
  foot: "Draw on it, then Attach: it goes with what you write next · × throws it away".
- **Every screen:** the colours have a faint ring, so the darkest shows on a dark card too.
- **The slips:** ↓ and × are 40 px each with 17 px between them.
- A Mac: as before.
Checked through CDP at 402 × 812 and 1280 × 800.

Then (Wohn, 2026-12-24): with their larger buttons, a slip at the bottom left ran over the chat's pill at the right
once the pill said "1 new". The slips keep clear of the chat (ui/asks.ts): 8 px short of it when that leaves them
280 px, and with less, beside the folded pill, they stand 8 px above it. Squeezed to about 210 px beside the pill on a
402-wide phone, their titles were cut to a few letters, so there they stand above it. Beside the open chat card, which
goes up the screen, as before. A Mac as before (the pill is far from them).

## A chat's message box with the keyboard up (FUN-337, FUN-338)

On the person's iPhone, from the Home Screen icon, a full-screen chat with the keyboard up: the window ended where iOS's
visible part ends, and below it, through iOS's see-through bar (∧ ∨ ✓) and keys, the room showed. The page also took
the keyboard for down, so the home bar's 34 pt stayed under the message box, and the picture button (44 high) stood
6 pt over the text and the arrow (32 high).
- **Keyboard up or not** is told by how much shorter the visible part is than the page at its tallest in this
  orientation: iOS can make the page itself as short for a moment, and a page measured only against itself missed it.
  It's looked at again when the page's size settles and when a field gains or loses focus (ui/keyboard.ts).
- **The window's paper** goes on down behind iOS's bar and keys while the keyboard is up (copies of the window's paper
  below it), so nothing of the room shows between; what's in it still fits above the keys.
- **Under the box:** no home bar with the keyboard up. In Safari 10 px to its address pill; from an icon none, since iOS
  already leaves about 12 pt between what's visible and its bar.
- **The row, on a touch screen:** the picture, the text's line and the arrow 44 high with one middle; the picture's icon
  over the hint's first letter, 14 px from the words; with more lines the buttons stay at the last line.
- **Return (FUN-338):** while the page is touch-only, Return in a session's message box is a new line and its key shows
  the return arrow; ↑ sends. The box grows to five lines, then scrolls. A # or @ list open: Return picks from it. A real
  keyboard (a Mac, an iPad's) sends with Enter as before. The room's one-line Talk is unchanged.
- **Not changed:** the band under the clock on their picture is about 28% darker than the head behind it; the simulated
  iPhone draws the head's own colour there, so it looks like iOS's own darkening under the clock, not the page.
Checked on the simulated iPhone 17 (iOS 27.2) with its real keyboard, in Safari and from a Home Screen icon: nothing of
the room under the chat, the row one middle at 44, Return a new line, seven lines kept to five with the buttons at the
last, 10 px (Safari) and about 12 pt (icon) to iOS's bar.

## The message box over the keys, even when iOS doesn't say so (FUN-370)

The person, on the iPhone from the Home Screen: "Sometimes the input box is not pushing up". Their picture: the keyboard
up, the caret in the box, and the window full height, so the box was behind the keys.
- **Reproduced first,** on the simulated iPhone 17 with a probe in a scratch room's page that wrote down what
  visualViewport said, what the page had set, and each event, with its time. As an app from the Home Screen, back at the
  front with the caret in the box: the screen is whole for a moment (said with a resize), the keyboard comes back up,
  and one more resize, about 100 ms later, is all the page had to go by. With that one held back, as a late or missing
  event, the window kept 812 px over a 478 px screen: their picture. Its sizes were right all along, read when asked; it's
  only the events that can't be counted on.
- **So it looks again:** while a field has the caret, and for a while after a focus, a resize, or the page coming back
  to the front, ui/keyboard.ts reads the sizes five times a second and writes a property only when it changed. With the
  events held back the box went up within 50 ms, the conversation at its end.
- **Not a turn:** as the keyboard opens in Safari the page is for a moment 384 px tall on a phone 402 wide. Taken for a
  turn to landscape, that forgot the page's tallest and left the keyboard taken as down, the home bar's inset under the
  box (and on a busy phone it stayed so). A turn is now told by the width changing.
- **Not reproduced:** their conversation also stood at the top of what was loaded. In every run here it stayed at its end
  as the window shrank (it keeps its place only if the person had scrolled up). If it's seen again, a picture of when.
- Tests: test/keyboard-up.test.ts, keyboard.ts in a stand-in window with the resize held back; the old one fails it.

## The sessions panel dragged in under the finger (FUN-374)

The person, on the iPhone with the panel open: "Can we actually support drag to show the menu".
- **In:** in a full-screen conversation on a touch screen, a drag to the right from anywhere in it (not only the edge:
  in Safari the left edge is its own "back") brings the panel in under the finger, the shade darkening with it. Let go
  past a third of its width, or with a flick, and it opens; else it slides back. The keyboard goes down as it opens.
- **Out:** a drag to the left on the panel or the shade takes it out the same way: past a third, or a flick, shuts it.
- **The page's own first:** a touch is the page's until it has gone 10 px. Sideways, clearly more than up or down
  (1.5 times), it's the panel's from then on, and only then is the page kept from scrolling. Never from the message box
  or the voice's line, with a picture open, with text selected or after a long press, with two fingers, or where what's
  under the finger can still scroll that way (a wide code block or table: dragged right it scrolls back to its start,
  and only a drag from there brings the panel). Not in the room, where a drag turns the view.
- **Let go over the list:** no click comes from it, so it doesn't open a session.
- The button stays. With less movement asked for, it doesn't follow: it opens or shuts.
- Checked on the simulated iPhone 17, in Safari and from a Home Screen icon, with a probe noting the panel's place every
  30 ms: a slow drag in and out (the panel 10 px further every 33 ms at 300 px/s), a flick each way, a short drag that
  slides back, a slanted scroll (the conversation scrolled, no panel), the wide code block both ways (scrolled 400 px
  and back to its start, no panel), a word selected then a drag (no panel, the selection kept), and the session the same
  after every let-go over the list. A quick flick first read as no speed in Safari, where it's over in two moves: its
  speed is now taken from the touch's start.
- **On a slow phone** (Wohn's check: a page at about 10 frames a second, where 6 of 9 ordinary drags did nothing): the
  sums go by where the finger started (less the 10 px it takes to tell) and by the touch's own times (e.timeStamp), and
  the let-go's place counts, so a page that sees few moves, late, still gets the whole drag: one of 160 px first seen
  97 px along had counted 63, and slid back. No long-press rule: a finger that rests and then drags, with nothing
  selected, brings the panel; a selection, if the press made one, is what keeps it the page's. The sums are in
  ui/sidedrag.ts, tested in test/side-drag.test.ts with the moves a held-back page sees. Nine 160 px drags by CDP touch
  at 402 × 812, the page held to about 10 frames a second: 9 of 9 opened (the build before: 4 of 9).
