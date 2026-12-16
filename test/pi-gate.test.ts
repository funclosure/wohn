// Wohn's gate for Pi as the room's agent (FUN-247): which shell commands it asks the person about first.
import { test, expect } from "bun:test";
import { risky } from "../server/agents/pi/gate.ts";

test("asks before a push, deleting a tree, throwing away git work, sudo", () => {
  for (const c of ["git push", "git push origin main", "cd x && git  push -f", "rm -rf build", "rm -fr ~/x", "rm -R a", "rm --recursive a",
    "git reset --hard HEAD~1", "git clean -fd", "git branch -D old", "git checkout -- file.ts", "git restore file.ts", "sudo ls"])
    expect(risky(c)).not.toBeNull();
});
test("lets ordinary work through", () => {
  for (const c of ["git status", "git commit -m 'push it'", "rm file.txt", "rm -f a.log", "ls -R", "git checkout main", "git reset HEAD file",
    "grep -r pushd .", "echo pseudo", "bun run build", "git branch -d merged"])
    expect(risky(c)).toBeNull();
});
