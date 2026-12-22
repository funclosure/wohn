// How much can be said to a session in one go (FUN-278): the page refuses more, keeping it in the box, and so does the
// server (with room for the words the room puts before it: a topic, who it's from). Nothing is cut without a word.
export const SAY_MAX = 8000;
export const SAY_MAX_SENT = SAY_MAX + 2000;
export const tooLong = (n: number) => `Too long to send in one go: ${n.toLocaleString("en")} characters, up to ${SAY_MAX.toLocaleString("en")}. Split it, or put it in a file and send its path.`;
