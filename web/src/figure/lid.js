/* (Wohn: Wayside's app/src/scene/lid.js as it was.) Your laptop's lid (FUN-128; a guest, in Wayside's feedback on 12-08: "Can we design our laptop cover?"; the person, 12-12:
   "Shell colour + stickers", "With your look"). The shell colours and the stickers Wayside draws, flat and calm, each
   cut out with a cream edge as a real sticker is; drawn the same in the look picker (src/looks.ts) and on everyone's
   laptop in the shop (shop.js). Someone who never made one keeps the lid they had: stickers by chance from their key,
   the owner's own set (shop.js stickerTex). */
import { TAU, hash } from './util.js';
import { LID_SHELLS, LID_STICKERS } from './protocol.ts';

/* the shells: today's two (silver, space grey), then midnight, sand and two soft ones */
export var SHELL_HEX = { silver: '#c9ccd2', grey: '#3a3d45', midnight: '#212b3b', sand: '#d8c6a3', sage: '#a9bca4', blush: '#e4bfb5' };
export var SHELLS = LID_SHELLS.slice();
export var STICKERS = LID_STICKERS.slice();
/* the shell someone had before they picked one: the owner's silver; a guest's, by chance from their key, as shop.js
   draws it (light or dark) */
export function shellOf(seed, own) { return own || hash(seed + 'c') < .5 ? 'silver' : 'grey'; }
/* a sticker's size, as a share of the lid's height */
export var STICKER_K = .27;

var HAND = '"LXGW WenKai TC", "Noto Sans TC", "PingFang TC", serif';
var CREAM = '#f6f1e7';
function ell(g, x, y, rx, ry) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); }
function disc(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
/* each drawn round 0, 0 in a box r either way */
export var DRAW = {
  cup: function (g, r) {
    g.fillStyle = '#eadfcd'; ell(g, 0, r * .66, r * .92, r * .2);
    g.strokeStyle = '#8a5a3b'; g.lineWidth = r * .15; g.beginPath(); g.arc(r * .62, r * .08, r * .24, -Math.PI / 2, Math.PI / 2); g.stroke();
    g.fillStyle = '#8a5a3b'; g.beginPath(); g.moveTo(-r * .66, -r * .34); g.lineTo(r * .66, -r * .34); g.lineTo(r * .5, r * .5); g.quadraticCurveTo(0, r * .7, -r * .5, r * .5); g.closePath(); g.fill();
    g.fillStyle = '#e9cfa6'; ell(g, 0, -r * .34, r * .66, r * .17);
    g.strokeStyle = '#8a5a3b'; g.lineWidth = r * .09; g.lineCap = 'round';
    [-.22, .18].forEach(function (x) { g.beginPath(); g.moveTo(x * r, -r * .62); g.bezierCurveTo((x - .16) * r, -r * .76, (x + .16) * r, -r * .84, x * r, -r * .98); g.stroke(); });
  },
  roadside: function (g, r) {
    g.fillStyle = '#b8432f'; g.beginPath(); g.roundRect(-r * .98, -r * .56, r * 1.96, r * 1.12, r * .16); g.fill();
    g.fillStyle = '#f6efe2'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 ' + Math.round(r * .78) + 'px ' + HAND; g.fillText('路邊', 0, r * .04);
  },
  leaf: function (g, r) {
    g.rotate(-.55);
    g.fillStyle = '#6f9a5e'; g.beginPath(); g.moveTo(0, r * .92); g.bezierCurveTo(-r * .95, r * .3, -r * .62, -r * .7, 0, -r * .95); g.bezierCurveTo(r * .62, -r * .7, r * .95, r * .3, 0, r * .92); g.fill();
    g.strokeStyle = '#4c7342'; g.lineWidth = r * .08; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, r * .98); g.lineTo(0, -r * .6); g.stroke();
  },
  star: function (g, r) {
    g.fillStyle = g.strokeStyle = '#f0bd45'; g.lineWidth = r * .16; g.lineJoin = 'round'; g.beginPath();
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? r * .4 : r * .86; g.lineTo(Math.cos(a) * k, Math.sin(a) * k + r * .06); }
    g.closePath(); g.fill(); g.stroke();
  },
  cat: function (g, r) {
    /* a cat's head, blank as the faces in the shop are */
    g.fillStyle = '#34353b'; disc(g, 0, r * .18, r * .7);
    [-1, 1].forEach(function (s) {
      g.fillStyle = '#34353b'; g.beginPath(); g.moveTo(s * r * .66, r * .02); g.lineTo(s * r * .56, -r * .88); g.lineTo(s * r * .06, -r * .42); g.closePath(); g.fill();
      g.fillStyle = '#d6918a'; g.beginPath(); g.moveTo(s * r * .52, -r * .22); g.lineTo(s * r * .5, -r * .66); g.lineTo(s * r * .24, -r * .4); g.closePath(); g.fill();
    });
  },
  heart: function (g, r) {
    g.fillStyle = '#e2735f'; g.beginPath(); g.moveTo(0, r * .86); g.bezierCurveTo(-r * 1.12, r * .1, -r * .74, -r * .95, 0, -r * .4); g.bezierCurveTo(r * .74, -r * .95, r * 1.12, r * .1, 0, r * .86); g.fill();
  },
  moon: function (g, r) {
    g.fillStyle = '#f0d77f'; disc(g, -r * .08, 0, r * .86);
    g.globalCompositeOperation = 'destination-out'; disc(g, r * .38, -r * .26, r * .7); g.globalCompositeOperation = 'source-over';
  },
  sun: function (g, r) {
    g.fillStyle = g.strokeStyle = '#ee9a45'; disc(g, 0, 0, r * .46);
    g.lineWidth = r * .15; g.lineCap = 'round';
    for (var i = 0; i < 8; i++) { var a = i * TAU / 8; g.beginPath(); g.moveTo(Math.cos(a) * r * .66, Math.sin(a) * r * .66); g.lineTo(Math.cos(a) * r * .9, Math.sin(a) * r * .9); g.stroke(); }
  },
  wave: function (g, r) {
    g.fillStyle = '#4f7ea6'; disc(g, 0, 0, r * .92);
    g.save(); g.beginPath(); g.arc(0, 0, r * .92, 0, TAU); g.clip();
    g.strokeStyle = CREAM; g.lineWidth = r * .13; g.lineCap = 'round';
    [-.22, .2, .6].forEach(function (y) {
      g.beginPath(); g.moveTo(-r, y * r);
      for (var x = -1; x < 1; x += .5) g.quadraticCurveTo((x + .125) * r, (y - .2) * r, (x + .25) * r, y * r), g.quadraticCurveTo((x + .375) * r, (y + .2) * r, (x + .5) * r, y * r);
      g.stroke();
    });
    g.restore();
  },
  flower: function (g, r) {
    g.fillStyle = '#e8a3b0';
    for (var i = 0; i < 5; i++) { var a = -Math.PI / 2 + i * TAU / 5; disc(g, Math.cos(a) * r * .5, Math.sin(a) * r * .5, r * .42); }
    g.fillStyle = '#f2c14e'; disc(g, 0, 0, r * .3);
  },
  mountain: function (g, r) {
    g.fillStyle = '#bcd3df'; disc(g, 0, 0, r * .92);
    g.save(); g.beginPath(); g.arc(0, 0, r * .92, 0, TAU); g.clip();
    g.fillStyle = '#5f7a5a'; g.beginPath(); g.moveTo(-r, r * .6); g.lineTo(-r * .14, -r * .48); g.lineTo(r * .2, -r * .08); g.lineTo(r * .46, -r * .32); g.lineTo(r, r * .6); g.closePath(); g.fill();
    g.fillStyle = CREAM; g.beginPath(); g.moveTo(-r * .14, -r * .48); g.lineTo(-r * .36, -r * .2); g.lineTo(-r * .22, -r * .26); g.lineTo(-r * .12, -r * .16); g.lineTo(r * .02, -r * .26); g.closePath(); g.fill();
    g.fillStyle = '#4b6447'; g.fillRect(-r, r * .55, r * 2, r);
    g.restore();
  },
  kana: function (g, r) {
    g.fillStyle = '#f5efe2'; disc(g, 0, 0, r * .86);
    g.fillStyle = '#1d1e21'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 ' + Math.round(r * 1.08) + 'px ' + HAND; g.fillText('あ', 0, r * .06);
  },
};

/* the hand's characters (路邊, あ) are in slices the browser fetches only when asked: asked once, and whatever drew
   with them before is drawn again then (fontsReady) */
var fontsIn = false, fontWait = null;
export function lidFonts() {
  if (fontsIn) return Promise.resolve();
  if (!fontWait) {
    var f = typeof document !== 'undefined' && document.fonts;
    fontWait = f && f.load ? Promise.all([f.load('700 40px "LXGW WenKai TC"', '路邊あ')]).then(function () { fontsIn = true; cut.clear(); }, function () {}) : Promise.resolve();
  }
  return fontWait;
}

/* a sticker cut out: drawn, then a cream edge round it the shape of it (the drawing stamped round a ring, in cream),
   kept by size */
var cut = new Map();
function cutOut(id, px) {
  var key = id + '@' + px, c = cut.get(key);
  if (c) return c;
  var pad = Math.ceil(px * .09), n = px + pad * 2;
  var a = document.createElement('canvas'); a.width = a.height = n;
  var ga = a.getContext('2d'); ga.translate(n / 2, n / 2); (DRAW[id] || DRAW.star)(ga, px / 2);
  c = document.createElement('canvas'); c.width = c.height = n;
  var g = c.getContext('2d'), b = pad * .8;
  for (var i = 0; i < 16; i++) { var t = i / 16 * TAU; g.drawImage(a, Math.cos(t) * b, Math.sin(t) * b); }
  g.globalCompositeOperation = 'source-in'; g.fillStyle = CREAM; g.fillRect(0, 0, n, n);
  g.globalCompositeOperation = 'source-over'; g.drawImage(a, 0, 0);
  cut.set(key, c);
  return c;
}
/* one sticker, px across, its middle at x, y, a little askew (the same every time it is drawn) */
export function drawSticker(g, id, x, y, px, askew) {
  var c = cutOut(id, Math.max(8, Math.round(px)));
  g.save(); g.translate(x, y);
  if (askew) g.rotate(askew);
  g.shadowColor = 'rgba(0, 0, 0, .22)'; g.shadowBlur = px * .05; g.shadowOffsetY = px * .025;
  g.drawImage(c, -c.width / 2, -c.height / 2);
  g.restore();
}
export function askewOf(s, i) { return (hash(s.id + i + ':' + s.x + ',' + s.y) - .5) * .32; }
/* where a sticker's middle goes on a lid w × h: inside its edges */
export function stickerAt(s, w, h) {
  var half = h * STICKER_K / 2 + 2;
  return { x: Math.max(half, Math.min(w - half, s.x * w)), y: Math.max(half, Math.min(h - half, s.y * h)) };
}
/* a lid as made (shared/protocol.ts Lid), w × h, as it is seen from across the table, the hinge at the foot: its shell,
   and its stickers in the order they went on */
export function drawLid(g, w, h, lid) {
  g.fillStyle = SHELL_HEX[lid.shell] || SHELL_HEX.silver; g.fillRect(0, 0, w, h);
  /* a little light across it, as on brushed metal */
  var gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, 'rgba(255,255,255,.08)'); gr.addColorStop(.6, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.06)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  (lid.stickers || []).forEach(function (s, i) { var at = stickerAt(s, w, h); drawSticker(g, s.id, at.x, at.y, h * STICKER_K, askewOf(s, i)); });
}
/* the lid someone has before they make one, 256 × 180, drawn as it always was: a
   guest's shell light or dark and three shapes by chance from their key; the owner's own set (あ, 路邊, a red one and
   an amber dot) */
export function drawChance(g, w, h, seed, own) {
  g.fillStyle = own ? '#b9bcc2' : (hash(seed + 'c') < .5 ? '#c9ccd2' : '#3a3d45'); g.fillRect(0, 0, w, h);
  var C = ['#f2c14e', '#e57a6a', '#7fc8a9', '#9fb4ff', '#f4efe6', '#d99a1e'];
  if (own) {
    g.fillStyle = '#f5efe2'; g.beginPath(); g.arc(70, 70, 34, 0, TAU); g.fill(); g.fillStyle = '#18191b'; g.font = '700 40px "LXGW WenKai TC", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('あ', 70, 72);
    g.fillStyle = '#b8432f'; g.fillRect(140, 40, 82, 48); g.fillStyle = '#2a2a2e'; g.fillRect(140, 40, 82, 10);
    g.fillStyle = '#d99a1e'; g.beginPath(); g.arc(196, 132, 22, 0, TAU); g.fill();
    g.fillStyle = '#2a2a2e'; g.font = '600 18px "Geist Mono", monospace'; g.fillText('路邊', 92, 140); /* 路邊, not 來坐: the person, 11-27, "i think we can remove 來坐 anywhere" */
  } else {
    for (var i = 0; i < 3; i++) { g.fillStyle = C[Math.floor(hash(seed + i) * C.length)]; var x = 40 + hash(seed + 'x' + i) * 170, y = 40 + hash(seed + 'y' + i) * 100; if (i % 2) { g.beginPath(); g.arc(x, y, 22, 0, TAU); g.fill(); } else g.fillRect(x - 24, y - 16, 48, 32); }
  }
}
