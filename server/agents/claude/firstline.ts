// The first line of a reply to a spoken message, read from the session's screen (FUN-343, step 6 "B"). Claude Code
// saves a message's records only once the whole message is written, its commands included, so a line reaches the disk
// seconds after it's on the screen (Wohn measured about 6 s on a background session). While a spoken message waits for
// its first line, the page asks here; the room looks at the screen with `claude logs <id>`, which prints the session's
// recent terminal output without attaching, so nothing changes for a terminal the person has open on it. Only for
// background sessions; one look at a time, in the whole room; the disk stays the fallback and the truth.
import { Screen } from "../../screen.ts";
import { CLAUDE } from "./find.ts";

/** how the room's note on a spoken message begins (server/speakable.ts), as the screen shows the message */
const NOTE = "[Spoken in Wohn:";
const flat = (s: string) => s.replace(/\s+/g, " ").trim();
/** two rows of one wrapped line joined: no space between two CJK letters */
const join = (a: string, b: string) => (/[\u3000-\u9fff\uff00-\uffef]$/.test(a) && /^[\u3000-\u9fff\uff00-\uffef]/.test(b) ? a + b : `${a} ${b}`);
/** a command's line, not words: "Bash(…)", "Running 1 shell command…", "Ran 2 shell commands", "Read 1 file" */
const TOOL = /^(?:[A-Z]\w*\(.*|[A-Z][a-z]+ing\b.*…|(?:Ran|Read|Searched|Wrote|Edited|Listed|Fetched|Updated|Created|Found)\b.*)$/;

export type FirstLine = { line: string; whole: boolean };

/** the first line of Claude's after the spoken message whose words begin with `words`, on a screen's rows; whole when
 *  something is drawn after it (it may still be streaming otherwise). null when the message isn't on the screen, or
 *  no line has come yet */
export function firstLineOn(rows: string[], words: string): FirstLine | null {
  const want = flat(words).slice(0, 24);
  // (the message: its first row starts "❯ " with the note; its other rows follow, up to a blank row. Only the
  // latest spoken message on the screen, and only if it's this one: never an earlier one's reply)
  let end = -1;
  for (let i = rows.length - 1; i >= 0; i--) {
    if (!rows[i].startsWith("❯ ")) continue;
    let j = i + 1, text = rows[i].slice(2);
    while (j < rows.length && rows[j].trim() && !/^[⏺❯]/.test(rows[j])) text = join(text, rows[j++].trim());
    if (!flat(text).startsWith(NOTE)) continue;
    if (want && !flat(text).includes(want)) return null;
    end = j;
    break;
  }
  if (end < 0) return null;
  for (let i = end; i < rows.length; i++) {
    if (!rows[i].startsWith("⏺ ")) continue;
    let j = i + 1, text = rows[i].slice(2).trim();
    while (j < rows.length && /^ {2}\S/.test(rows[j]) && !/^ {2}⎿/.test(rows[j])) text = join(text, rows[j++].trim());
    text = flat(text).replace(/\s*·\s*summary$/, "");          // (an update saved as thinking is marked so: FUN-344)
    if (!text || TOOL.test(text)) continue;
    // (whole: another line of Claude's or a command's after it; the spinner and the prompt below it don't count)
    const after = rows.slice(j).some((r) => r.startsWith("⏺ ") || /^ {2}(?:Ran|Read|Searched|Wrote|Edited|Listed|Fetched|Updated|Created|Found)\b/.test(r));
    return { line: text, whole: after };
  }
  return null;
}

let looking: Promise<unknown> = Promise.resolve();
const lastSeen = new Map<string, string>();
/** one look at background session `id`'s screen for the first line after the spoken `words`. Never two at once: a
 *  look waits for the one before it. The same line in two looks running counts as whole too */
export function lookForFirstLine(id: string, words: string, claude = CLAUDE): Promise<FirstLine | null> {
  const run = looking.then(async () => {
    const p = Bun.spawn([claude, "logs", id], { stdout: "pipe", stderr: "ignore", env: { ...process.env, TERM: "xterm-256color" } });
    const t = setTimeout(() => p.kill(), 5000);
    const bytes = new Uint8Array(await new Response(p.stdout).arrayBuffer());
    clearTimeout(t);
    if ((await p.exited) !== 0 || !bytes.length) return null;
    const raw = new TextDecoder().decode(bytes);
    // (drawn at the session's own size: the furthest row and column its output moves to, at least 120 × 40)
    let cols = 120, rows = 40;
    for (const m of raw.matchAll(/\x1b\[(\d+);(\d+)H/g)) { rows = Math.max(rows, +m[1]); cols = Math.max(cols, +m[2]); }
    for (const m of raw.matchAll(/\x1b\[(\d+)G/g)) cols = Math.max(cols, +m[1]);
    const sc = new Screen(Math.min(cols, 400), Math.min(rows, 200));
    sc.write(bytes);
    const f = firstLineOn(sc.text(), words);
    const seen = `${id}\n${words}`, before = lastSeen.get(seen);
    lastSeen.clear();                                         // (only the latest spoken message is looked for)
    if (f) lastSeen.set(seen, f.line);
    return f && !f.whole && before === f.line ? { ...f, whole: true } : f;
  });
  looking = run.catch(() => {});
  return run.catch(() => null);
}
