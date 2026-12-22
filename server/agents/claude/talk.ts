// Saying something to a Claude Code session (FUN-244: moved from server/sessions.ts, unchanged). A background one is
// typed into, as you would (attached: ./attach.ts), pictures pasted in as file paths; any other gets a message through its
// messaging socket, arriving as one from another session, pictures as paths it can open.
import { queued } from "../queue.ts";
import { CC } from "./find.ts";
import { openAttach } from "./attach.ts";
import type { Session } from "../types.ts";
import { dialogOf } from "./dialog.ts";
import { SAY_MAX_SENT, tooLong } from "../../../web/src/say.ts";

/** typed into a background session; rejects when it couldn't be (FUN-278: said so, not reported as typed) */
export function typeInto(s: Session, text: string, pictures: string[] = []): Promise<void> {
  if (!s.id) return Promise.reject(new Error("not a background session"));
  return queued(s, () => typeOnce(s.id!, text, pictures));
}
async function typeOnce(id: string, text: string, pictures: string[]) {
  const p = openAttach(id);
  try { await typeIn(p, text, pictures); } finally { p.close!(); }
}
async function typeIn(p: ReturnType<typeof openAttach>, text: string, pictures: string[]) {
  await Bun.sleep(1500);                                         // let the prompt draw
  // (a dialog on its screen would take the line as its answer: nothing typed, and said so. FUN-278)
  if (dialogOf(await p.read())) throw new Error("it's asking you something on its screen now: answer it, or skip it and send");
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (i) await p.text("\x1b\r");                              // a new line in the prompt, as Option+Enter
    await p.text(lines[i]);
    await Bun.sleep(30);
  }
  for (const path of pictures) {                                 // pasted, as a file dragged into the terminal
    await p.text(" \x1b[200~" + path + "\x1b[201~");
    await Bun.sleep(400);
  }
  await Bun.sleep(250);
  await p.key("enter");
  await Bun.sleep(700);
}

// A line through the session's messaging socket: it arrives as a message from another session.
export async function sendToSocket(s: Session, text: string): Promise<void> {
  const info = await Bun.file(`${CC}/sessions/${s.pid}.json`).json().catch(() => null);
  const path = info?.messagingSocketPath;
  if (!path) throw new Error("this session has no messaging socket");
  // (all of it, FUN-278: the socket takes what it can now and says how much; the rest goes on its drain, as Pi's
  // lines.ts does. Sent only once the whole line is)
  const line = Buffer.from(JSON.stringify({ type: "user", message: { role: "user", content: text } }) + "\n");
  await new Promise<void>((resolve, reject) => {
    let at = 0, done = false;
    const fail = (e: unknown) => { if (!done) { done = true; clearTimeout(t); reject(e instanceof Error ? e : new Error(String(e))); } };
    const t = setTimeout(() => fail(new Error("its messaging socket didn't take the whole message")), 10_000);
    const more = (sock: any) => {
      while (at < line.length) { const n = sock.write(line.subarray(at)); if (n <= 0) return; at += n; }
      if (done) return;
      done = true; clearTimeout(t); sock.flush();
      setTimeout(() => { sock.end(); resolve(); }, 300);
    };
    Bun.connect({
      unix: path,
      socket: { open: more, drain: more, error(_s, e) { fail(e); }, close() { if (at < line.length) fail(new Error("its messaging socket closed before the whole message went")); }, data() {} },
    }).catch(fail);
  });
}

/** a line to it, pictures (saved files) with it: typed in (a background session) or as a message */
export async function sayTo(s: Session, text: string, paths: string[]): Promise<"typed" | "message"> {
  // (too long: refused whole, never cut. FUN-278)
  if (text.length > SAY_MAX_SENT) throw new Error(tooLong(text.length));
  if (s.kind === "background" && s.id) {
    await typeInto(s, text, paths);                   // (typed, or why not: FUN-278)
    return "typed";
  }
  // an interactive session can't be typed into from here: a message, with any picture as a path it can open
  const withPics = text + paths.map((p) => `\n[picture: ${p}]`).join("");
  await sendToSocket(s, withPics);
  return "message";
}
