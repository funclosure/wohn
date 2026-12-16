// What a Codex thread asks, as the room shows it, and the answer Codex takes back (FUN-244 step 5, docs/48 §14).
// Codex's app-server sends a client a request when a turn needs the person: approve a command or a file change, or
// answer a question. The room shows it as an Ask (its slip) and a Dialog (its numbered choices); picking choice n
// becomes the request's reply. No screen is read: everything is in the request.
import type { Ask, Dialog, Choice } from "../types.ts";

export interface Req { id: number | string; method: string; params: any }
type Reply = { result: any } | null;
interface Option { label: string; description?: string; typed?: boolean; reply: (words?: string) => any }

const decisionLabel = (d: any, p: any): string | null => {
  if (d === "accept") return "Yes, proceed";
  if (d === "acceptForSession") return "Yes, and don't ask again this session";
  if (d?.acceptWithExecpolicyAmendment) return `Yes, and don't ask again for commands that start with \`${(d.acceptWithExecpolicyAmendment.execpolicy_amendment ?? p.proposedExecpolicyAmendment ?? []).join(" ")}\``;
  if (d === "decline") return "No";
  if (d === "cancel") return "No, and stop";
  return null;                                     // (a network policy change: answered in its terminal)
};

/** the choices a request offers, each with the reply it makes; null: the room can't answer this kind */
function optionsOf(r: Req): Option[] | null {
  const p = r.params ?? {};
  if (r.method === "item/commandExecution/requestApproval" || r.method === "item/fileChange/requestApproval") {
    const offered: any[] = Array.isArray(p.availableDecisions) ? p.availableDecisions
      : r.method === "item/fileChange/requestApproval" ? ["accept", "acceptForSession", "decline", "cancel"] : ["accept", "decline", "cancel"];
    // (a "don't ask again" for a command is a rule Codex keeps in its own rules file: said under it, so the choice is clear)
    const note = (d: any) => (d?.acceptWithExecpolicyAmendment ? { description: "Saved in Codex's own rules, so it lasts beyond this room" } : {});
    return offered.flatMap((d) => { const label = decisionLabel(d, p); return label ? [{ label, ...note(d), reply: () => ({ decision: d }) }] : []; });
  }
  if (r.method === "item/tool/requestUserInput") {
    const qs: any[] = p.questions ?? [];
    if (qs.length !== 1 || qs[0].isSecret) return null;          // (several questions, or a secret: in its terminal)
    const q = qs[0], answer = (a: string) => ({ answers: { [q.id]: { answers: [a] } } });
    return [
      ...(q.options ?? []).map((o: any) => ({ label: String(o.label), ...(o.description ? { description: String(o.description) } : {}), reply: () => answer(String(o.label)) })),
      ...(q.isOther || !q.options?.length ? [{ label: "Type something else", typed: true, reply: (w?: string) => answer(w ?? "") }] : []),
    ];
  }
  return null;
}

/** short, for its slip */
export function askOf(r: Req): Ask {
  const p = r.params ?? {};
  if (r.method === "item/commandExecution/requestApproval") {
    const cmd = p.commandActions?.[0]?.command ?? p.command ?? "";
    return { kind: "permission", text: `Shell: ${cmd}`, tool: "Shell", detail: cmd };
  }
  if (r.method === "item/fileChange/requestApproval") return { kind: "permission", text: p.reason ? `Edit: ${p.reason}` : "Edit files", tool: "Edit", ...(p.grantRoot ? { detail: p.grantRoot } : {}) };
  if (r.method === "item/tool/requestUserInput") {
    const q = p.questions?.[0];
    return { kind: "question", text: q?.question ?? "It asks you something", ...(q?.options?.length ? { options: q.options.map((o: any) => ({ label: String(o.label), ...(o.description ? { description: String(o.description) } : {}) })) } : {}), questions: p.questions?.length ?? 1 };
  }
  if (r.method === "item/permissions/requestApproval") return { kind: "permission", text: p.reason ? `Permissions: ${p.reason}` : "More permissions", tool: "Permissions" };
  return { kind: "input", text: "It needs you" };
}

/** as the room's dialog: numbered choices (null: the room can't answer it; it's answered in its terminal) */
export function dialogOf(r: Req): Dialog | null {
  const opts = optionsOf(r);
  if (!opts?.length) return null;
  const p = r.params ?? {};
  const title = r.method === "item/tool/requestUserInput" ? String(p.questions?.[0]?.question ?? "")
    : r.method === "item/fileChange/requestApproval" ? "Do you want to make these changes?" : "Would you like to run the following command?";
  const lines = r.method === "item/commandExecution/requestApproval" ? [...(p.reason ? [`Reason: ${p.reason}`] : []), `$ ${p.commandActions?.[0]?.command ?? p.command ?? ""}`]
    : p.reason ? [String(p.reason)] : [];
  const choices: Choice[] = opts.map((o, i) => ({ n: i + 1, label: o.label, ...(o.description ? { description: o.description } : {}), ...(o.typed ? { typed: true } : {}) }));
  return { title, lines, choices, multi: false };
}

/** the reply for choice n (its label checked, so a changed request isn't answered by mistake); words for a typed row */
export function replyFor(r: Req, n: number, label: string, words?: string): Reply | { error: string } {
  const opts = optionsOf(r);
  const o = opts?.[n - 1];
  if (!o) return { error: "it can't be answered from the room: answer it in its terminal" };
  if (norm(o.label) !== norm(label)) return { error: "the question has changed" };
  if (o.typed && !words?.trim()) return { error: "say something to answer with" };
  return { result: o.reply(words?.trim()) };
}
/** put it aside: refuse (an approval) or leave it unanswered (a question) */
export function refusal(r: Req): any {
  if (r.method === "item/tool/requestUserInput") return { answers: {} };
  if (r.method === "item/permissions/requestApproval") return { permissions: {}, scope: "turn" };
  return { decision: "decline" };
}
const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
