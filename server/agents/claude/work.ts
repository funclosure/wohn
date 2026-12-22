// The folders and files a Claude Code session worked in, oldest first (FUN-274: its project, when it started in no
// project's folder): each step's `cwd` in its transcript, and the paths its tools named (a Read's file, a Bash command's
// `cd`). Its transcript's last 1.5 MB, read again only when it has grown.
import { openSync, readSync, closeSync, statSync } from "node:fs";
import type { Session } from "../types.ts";
import { transcriptPath } from "./conversation.ts";
import { toolPaths } from "../../workproject.ts";

const TAIL = 1536 << 10;
const seen = new Map<string, { size: number; paths: string[] }>();
export async function workPaths(s: Session): Promise<string[]> {
  const path = await transcriptPath(s);
  if (!path) return [];
  let size = 0; try { size = statSync(path).size; } catch { return []; }
  const c = seen.get(path);
  if (c && c.size === size) return c.paths;
  const from = Math.max(0, size - TAIL), buf = Buffer.alloc(size - from), fd = openSync(path, "r");
  try { readSync(fd, buf, 0, buf.length, from); } finally { closeSync(fd); }
  const paths: string[] = [];
  for (const line of buf.toString("utf8").split("\n").slice(from ? 1 : 0)) {
    if (!line.includes('"cwd"')) continue;
    let d: any; try { d = JSON.parse(line); } catch { continue; }
    if (d.isSidechain || typeof d.cwd !== "string") continue;
    paths.push(d.cwd);
    const blocks = Array.isArray(d.message?.content) ? d.message.content : [];
    for (const b of blocks) if (b?.type === "tool_use") paths.push(...toolPaths(b.input, d.cwd));
  }
  seen.set(path, { size, paths });
  if (seen.size > 200) seen.delete(seen.keys().next().value!);
  return paths;
}
