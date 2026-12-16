// One thing at a time per session (FUN-244: moved from server/sessions.ts, unchanged): a line typed in, or an answer
// given, waits for the one before it, so two never mix on its screen.
const typing = new Map<string, Promise<unknown>>();
export function queued<R>(s: { key: string }, run: () => Promise<R>): Promise<R> {
  const before = typing.get(s.key) ?? Promise.resolve();
  const p = before.catch(() => {}).then(run);
  typing.set(s.key, p.catch(() => {}));
  return p;
}
