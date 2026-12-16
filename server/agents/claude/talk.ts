// Saying something to a Claude Code session (FUN-244: moved from server/sessions.ts, unchanged). A background one is
// typed into, as you would (attached: ./attach.ts), pictures pasted in as file paths; any other gets a message through its
// messaging socket, arriving as one from another session, pictures as paths it can open.
import { queued } from "../queue.ts";
import { CC } from "./find.ts";
import { openAttach } from "./attach.ts";
import type { Session } from "../types.ts";

export function typeInto(s: Session, text: string, pictures: string[] = []): Promise<void> {
  if (!s.id) return Promise.reject(new Error("not a background session"));
  return queued(s, () => typeOnce(s.id!, text, pictures)).catch(() => {});
}
async function typeOnce(id: string, text: string, pictures: string[]) {
  const p = openAttach(id);
  await Bun.sleep(1500);                                         // let the prompt draw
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
  p.close!();
}

// A line through the session's messaging socket: it arrives as a message from another session.
export async function sendToSocket(s: Session, text: string): Promise<void> {
  const info = await Bun.file(`${CC}/sessions/${s.pid}.json`).json().catch(() => null);
  const path = info?.messagingSocketPath;
  if (!path) throw new Error("this session has no messaging socket");
  const line = JSON.stringify({ type: "user", message: { role: "user", content: text } }) + "\n";
  await new Promise<void>((resolve, reject) => {
    Bun.connect({
      unix: path,
      socket: {
        open(sock) { sock.write(line); sock.flush(); setTimeout(() => { sock.end(); resolve(); }, 300); },
        error(_s, e) { reject(e); },
        data() {},
      },
    }).catch(reject);
  });
}

/** a line to it, pictures (saved files) with it: typed in (a background session) or as a message */
export async function sayTo(s: Session, text: string, paths: string[]): Promise<"typed" | "message"> {
  if (s.kind === "background" && s.id) {
    typeInto(s, text.slice(0, 8000), paths);
    return "typed";
  }
  // an interactive session can't be typed into from here: a message, with any picture as a path it can open
  const withPics = text + paths.map((p) => `\n[picture: ${p}]`).join("");
  await sendToSocket(s, withPics.slice(0, 8000));
  return "message";
}
