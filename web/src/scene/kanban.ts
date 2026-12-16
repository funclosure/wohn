// The kanban on the wall (FUN-159; the person, 12-13, in the room: "I want to see the physical Kandan there, hahaah"):
// a cork board in a timber frame on the front wall, left of the window, with Wohn's tickets pinned on it as paper cards
// in four columns: Todo, In Progress, In Review, Done (the last few). The main session keeps it current (`wohn board`,
// Linear's tickets as it last read them). A tap on it brings it up close, readable, each card a link (ui/board.ts).
import { placed } from "../interior.ts";
import * as THREE from "three";
import { scene } from "./kit.ts";
import { Mt, rb, put, drawTex } from "./make.ts";
import { ZF, T } from "./room.ts";
import { pickables } from "./blocks.ts";
import type { Card } from "../api.ts";

export const COLUMNS = ["Todo", "In Progress", "In Review", "Done"] as const;
const DONE_SHOWN = 4;
/** the board's cards by column, as the wall and the close-up show them: Done only its last few */
export function columns(cards: Card[]): Card[][] {
  return COLUMNS.map((c) => {
    const here = cards.filter((x) => x.status === c).sort((a, b) => (c === "Done" ? b.at - a.at : num(a.id) - num(b.id)));
    return c === "Done" ? here.slice(0, DONE_SHOWN) : here;
  });
}
const num = (id: string) => Number(id.split("-")[1]) || 0;

// where: the front wall's solid stretch left of the window (the corner post at -2.27, the window's casing at -1.6)
const W = 0.62, H = 1.2, X = placed.board, Y = 1.55;   // (X: where the interior puts it, FUN-211)
const g = new THREE.Group(); g.name = "kanban";
g.position.set(X, Y, ZF + T / 2 + 0.004); scene.add(g);
export const boardGroup = g;                             // (FUN-211)
/** the board on the wall, or not (the room's setup says "none": FUN-212) */
export function showBoard(on: boolean) { g.visible = on; for (const x of [...g.children]) x.traverse((o) => { if (o.userData.board) { const i = pickables.indexOf(o); if (on && i < 0) pickables.push(o); if (!on && i >= 0) pickables.splice(i, 1); } }); }
const timber = Mt(0x8a6038, { roughness: 0.7 });
put(g, rb(W + 0.05, 0.03, 0.03, 0.008), timber, 0, H / 2 + 0.01, 0.012);
put(g, rb(W + 0.05, 0.03, 0.03, 0.008), timber, 0, -H / 2 - 0.01, 0.012);
put(g, rb(0.03, H + 0.05, 0.03, 0.008), timber, -W / 2 - 0.01, 0, 0.012);
put(g, rb(0.03, H + 0.05, 0.03, 0.008), timber, W / 2 + 0.01, 0, 0.012);
const PX = 1024, PY = Math.round((PX * H) / W);
const mat = new THREE.MeshStandardMaterial({ roughness: 0.92 });
const cork = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat);
cork.position.z = 0.008; cork.receiveShadow = true; cork.userData.board = true;
g.add(cork); pickables.push(cork);

/** where the board is, for what you see (sight.ts) */
export const BOARD_AT = new THREE.Vector3(X, Y, ZF + T / 2);

let drawn = "-";
export function setBoard(cards: Card[] | null) {
  const key = JSON.stringify(cards ?? []);
  if (key === drawn) return;
  drawn = key;
  const old = mat.map;
  mat.map = drawTex(PX, PY, (c, w, h) => paint(c, w, h, cards));
  mat.needsUpdate = true;
  old?.dispose();
}

const TITLE = "600 27px system-ui, -apple-system, sans-serif";
const PAPER: Record<string, string> = { Todo: "#fbf6ea", "In Progress": "#fbefc4", "In Review": "#dcebe3", Done: "#e9e4da" };
const PIN: Record<string, string> = { Todo: "#c4473a", "In Progress": "#d99a1e", "In Review": "#3f7f6a", Done: "#8a8379" };
function paint(c: CanvasRenderingContext2D, w: number, h: number, cards: Card[] | null) {
  // cork: warm, speckled
  c.fillStyle = "#b98a5a"; c.fillRect(0, 0, w, h);
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9000; i++) {
    c.fillStyle = rnd() < 0.5 ? "rgba(90,55,25,0.22)" : "rgba(235,200,150,0.25)";
    c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2.5, 1 + rnd() * 2.5);
  }
  const cols = columns(cards ?? []), cw = w / 4;
  c.textBaseline = "top";
  COLUMNS.forEach((name, i) => {
    const x0 = i * cw;
    // the column's label, on a strip of masking tape
    c.save(); c.translate(x0 + cw / 2, 30); c.rotate((i % 2 ? 1 : -1) * 0.02);
    c.fillStyle = "rgba(240,228,196,0.95)"; c.fillRect(-cw / 2 + 12, -8, cw - 24, 48);
    c.fillStyle = "#3a2e22"; c.font = "700 30px system-ui, -apple-system, sans-serif"; c.textAlign = "center";
    c.fillText(name, 0, 0);
    c.restore();
    let y = 96;
    const list = cols[i];
    for (let k = 0; k < list.length; k++) {
      const card = list[k];
      const lines = wrap(c, card.title, cw - 44, TITLE, 4);
      const ch = 62 + lines.length * 33;
      if (y + ch > h - 50) {
        c.fillStyle = "rgba(40,28,16,0.75)"; c.font = "600 20px system-ui, sans-serif"; c.textAlign = "center";
        c.fillText(`+ ${list.length - k} more`, x0 + cw / 2, h - 44);
        break;
      }
      const tilt = (((num(card.id) * 37) % 9) - 4) * 0.006;
      c.save(); c.translate(x0 + cw / 2, y + ch / 2); c.rotate(tilt);
      c.shadowColor = "rgba(40,25,10,0.35)"; c.shadowBlur = 8; c.shadowOffsetY = 3;
      c.fillStyle = PAPER[name]; c.fillRect(-(cw - 16) / 2, -ch / 2, cw - 16, ch);
      c.shadowColor = "transparent";
      c.textAlign = "left";
      c.fillStyle = "#6b5b4a"; c.font = "800 24px system-ui, -apple-system, sans-serif";
      c.fillText(card.id, -(cw - 16) / 2 + 12, -ch / 2 + 18);
      c.fillStyle = "#231c15"; c.font = TITLE;
      lines.forEach((l, j) => c.fillText(l, -(cw - 16) / 2 + 12, -ch / 2 + 50 + j * 33));
      // its pin
      c.fillStyle = PIN[name]; c.beginPath(); c.arc(0, -ch / 2 + 7, 7, 0, Math.PI * 2); c.fill();
      c.fillStyle = "rgba(255,255,255,0.5)"; c.beginPath(); c.arc(-2, -ch / 2 + 5, 2.2, 0, Math.PI * 2); c.fill();
      c.restore();
      y += ch + 12;
    }
  });
  if (!cards?.length) {
    c.fillStyle = "rgba(40,28,16,0.7)"; c.font = "500 24px system-ui, sans-serif"; c.textAlign = "center";
    c.fillText("No tickets yet: the main session pins them", w / 2, h / 2);
  }
}
function wrap(c: CanvasRenderingContext2D, text: string, max: number, font: string, most: number): string[] {
  c.font = font;
  const words = text.split(/\s+/), out: string[] = [];
  let line = "";
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (c.measureText(t).width <= max) { line = t; continue; }
    if (line) out.push(line);
    line = w;
    if (out.length === most) break;
  }
  if (out.length < most && line) out.push(line);
  if (out.length === most && words.join(" ").length > out.join(" ").length) {
    let l = out[most - 1];
    while (l && c.measureText(l + "…").width > max) l = l.slice(0, -1);
    out[most - 1] = l + "…";
  }
  return out;
}
setBoard(null);
