# Task 01: research and a plan (no code yet)

Asked by: the person, 2026-12-12. Read `CLAUDE.md` first.

## Goal

A short plan the person can read and say yes, change or no to. Write it as `docs/02-plan.md` (and any study notes as `docs/01-…`), then send back a short summary plus the file path.

## Questions to answer

1. **Getting at the sessions.** How does Wohn know which Claude sessions exist, what state each is in (busy, idle, waiting on a permission, needs the person), and how does it send a message in and read the reply? Compare: `claude --channels` (current docs), an earlier hub app's channel plugin and its agent API, Rex's CLI. Which one fits an open repo that someone else can run on their own machine without that hub app?
2. **The scene.** 3D (three.js, as Wayside uses r128) or 2.5D (isometric sprites, CSS 3D, a canvas)? What carries status best at a glance? Two or three options, each with what it costs and what it looks like; a quick sketch or a throwaway prototype page is welcome if it helps them choose.
3. **Placement.** One desk for all sessions or one per project? Who decides where an object sits: the user dragging it, a layout by project, or both? What happens when a session ends or a new one starts?
4. **Talking.** What exactly to take from Wayside (the panel, name tags, the record card) and from an earlier hub app (cards for ask / approve / progress, threads). What would be new.
5. **Someone else installing it.** Steps for a stranger with Claude Code and nothing else of the person's. What has to run (a local server? a plugin?), where, and what it costs them.
6. **A first slice.** The smallest thing that shows the idea working end to end on this machine (e.g. three real sessions as three objects, tap one, send a line, see the reply).

## Out of scope for now

Code in this repo beyond a throwaway prototype in `prototype/`; domains; licence; anything outside this folder.
