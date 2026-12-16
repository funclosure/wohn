// Make a test fixture from a scratch-room session (FUN-244): `bun test/record.ts <transcript.jsonl | screen.txt> <out>`.
// Only from sessions made for testing, never the person's own. A transcript keeps just the records Wohn reads (what was
// said, tool calls and results, the queue, compaction), with only the fields it reads; a screen is kept as it is. Both
// are scrubbed: a home folder's name, an email address, a tailnet host. test/fixtures.test.ts fails if any is left.
const [src, out] = process.argv.slice(2);
if (!src || !out) { console.error("usage: bun test/record.ts <transcript.jsonl | screen.txt> <out>"); process.exit(2); }

const PNG_1PX = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";
export const scrub = (t: string) => t
  .replace(/\/Users\/[^/\s"'\\]+/g, "/Users/me")
  .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "someone@example.com")
  .replace(/\b[\w-]+(\.[\w-]+)*\.ts\.net\b/g, "host.example")
  .replace(/-Users-[^-/"]+-/g, "-Users-me-");             // (a folder name as Claude Code writes it in a path)

const KEEP = ["type", "subtype", "timestamp", "isMeta", "isSidechain", "isCompactSummary", "isVisibleInTranscriptOnly", "cwd", "operation", "content", "attachment", "toolUseResult"];
function record(rec: any): any | null {
  const t = rec?.type;
  if (t === "system" && rec.subtype !== "compact_boundary") return null;
  if (t === "attachment" && rec.attachment?.type !== "queued_command") return null;
  if (!["user", "assistant", "system", "queue-operation", "attachment"].includes(t)) return null;
  const o: any = {};
  for (const k of KEEP) if (rec[k] !== undefined && k !== "toolUseResult") o[k] = rec[k];
  if (rec.message) {
    const m = rec.message;
    o.message = { role: m.role, content: m.content, ...(m.model ? { model: m.model } : {}), ...(m.usage ? { usage: { input_tokens: m.usage.input_tokens, output_tokens: m.usage.output_tokens, cache_read_input_tokens: m.usage.cache_read_input_tokens, cache_creation_input_tokens: m.usage.cache_creation_input_tokens } } : {}) };
  }
  // (pictures: a one-pixel one in their place)
  const pics = (c: any) => Array.isArray(c) && c.forEach((b: any) => { if (b?.type === "image" && b.source?.type === "base64") b.source = { type: "base64", media_type: "image/png", data: PNG_1PX }; });
  pics(o.message?.content); pics(o.attachment?.prompt);
  return o;
}

const text = await Bun.file(src).text();
if (src.endsWith(".jsonl")) {
  const lines: string[] = [];
  for (const l of text.split("\n")) {
    if (!l.trim()) continue;
    let r: any; try { r = JSON.parse(l); } catch { continue; }
    const k = record(r);
    if (k) lines.push(scrub(JSON.stringify(k)));
  }
  await Bun.write(out, lines.join("\n") + "\n");
  console.log(`${lines.length} records → ${out}`);
} else {
  await Bun.write(out, scrub(text));
  console.log(`screen → ${out}`);
}
