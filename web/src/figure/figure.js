/* Wohn: ported from Wayside (app/src/scene/figure.js, 12-12) to three r187, as it was there but for its backpacks
   (Wohn has none) and what r187 needed: see util.js (the bump maps, r128's bump) and felt-wool.js (the sheen).
   What follows is Wayside's own account.

   The figures: a head, a body and two hands, floating apart; the eye fills the gaps. shop.js's makePerson makes one
   with buildFigure, adds what it carries (a laptop, a cup), and poses it.

   Since 11-30 (the person: "learn from the lo-poly style and the texture of the image", a toy figure walking with a
   coffee, docs/ideation/62): blocks with soft edges, and clothes made of their parts: a collar, a zip, pockets, a
   hem. Still floating apart, and still no face (11-28: "no, don't add eyes").

   Since 12-04, needle-felted from wool (the person, of the figures page's five materials: "the felt is the top pick"; of
   the felt studio's six layers, "just letting you know I'm picking 1,4", then "yes, build it with the outline up
   close"; docs/ideation/100). Carried over from prototype/figures-src/styles/felt.js and the studio's felt-hi.js:
   - every surface is wool: rounder, pillowier forms; a fibre texture for the colour and the bump, fully matte, with
     a soft lift toward the edges where light catches loose fibres (feltify); hair as a cap of fibres in soft locks,
     curls as felted balls; clothes as felt layers sewn on, pockets and flaps cut out with a running stitch round
     them, zips and buttons in thread and wood, not metal;
   - the wool (felt-wool.js, the studio's layer 1), on everyone: heathered colour; near, fibres in the surface and a
     sheen where the light grazes it;
   - stitches and yarn (felt-stitch.js, layer 4), on everyone: near, real thread, hair in felted locks, a knitted
     cuff, a fringed scarf, a stray fibre; far, the same as textures;
   - the fuzzy outline (felt-wool.js, layer 2), near only: shells of fibre ends and single strands at the edges.
   Not the studio's stuffed shapes, its light, or stop-motion.

   Near or far (buildFigure's opt.detail): the door's figure and your menu's picture are near; in the shop each
   figure is near only while it is close to the camera (shop.js setDetail, world.js), far otherwise.

   How someone looks is one record (lookOf): skin, hair and its style, what they wear and its two colours, an
   accessory, a build and a height. It comes from their key and name, the same on every screen, but for what they
   picked at the door (FUN-22; the person: "we should have the options for setting up accessory and changing skin colors
   later as well"): p.fig, shared/protocol.ts's Fig. Since 12-04 with more to tell people apart (the person picked
   Variety "More" on the figures page, prototype/wayside-figures.html: "Who's who at a glance"): three builds,
   three heights, nine ways to do the hair, more skins and hair colours, and no two coats close in a room. Glasses:
   "Not now" (none, and not offered). Since 12-07 the build and the height are Regular and Medium until someone picks
   another (docs/ideation/111).

   One geometry per shape, one material per colour and use, one texture per cloth and colour, shared by everyone
   (marked userData.keep, so taking a figure away leaves them; util.js disposeTree). */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TAU, clamp, lerp, ease, hash, seeded, canvasTex, SKINS, HAIRS, COLOURS, INNERS, OWNER_COLOUR, OWNER_INNER, PICK_SKINS, PICK_HAIRS, PICK_COLOURS, r187Params, r128Bump, swap, disp, dispHex, liftAs } from './util.js';
import { FIG_FITS, FIG_ACCS } from './protocol.ts';
import * as wool from './felt-wool.js';
import * as stitch from './felt-stitch.js';

/* ---------- near and far ---------- */

/* how close the figure being built is: 'near' (fibres, thread, the fuzzy outline) or 'far' (textures only) */
export var DETAILS = ['near', 'far'];
var DETAIL = 'near';
/* which part of the figure is being built (every mesh add() makes is listed under it in o.parts) */
var PART = 'body';
/* what the wool and the stitches are told about the build in hand */
function base(o) { return Object.assign({ detail: DETAIL, part: PART, K: K }, o || {}); }
/* a shape's name, for the wool and the stitches (which parts take strands, which are pieces sewn on) */
function named(g, n) { if (g && g.userData && !g.userData.name) g.userData.name = n; return g; }
/* made once and shared: left alone when a figure is taken away */
function keep(x) { if (x) { x.userData = x.userData || {}; x.userData.keep = true; } return x; }
/* Made once and shared, but let go of when nobody wears it any more: the cloth pictures (one per fit, colour and
   detail, 1.5 MB each on the graphics card) and the felt patches. Kept for ever, they grew without end in a shop where
   people come and go all day (the felt review, 12-04: 48 MB to 158 MB over six groups of seven, the room empty each
   time; a phone's browser can drop the whole scene under that). So each is counted: by the materials made with it,
   and each such material by the meshes of the figures wearing it (counted when a figure is built, buildFigure;
   uncounted when one is taken away, util.js disposeTree); at none, it is disposed and taken out of its list, and made
   again if someone comes in wearing it. drop: what takes it out of its list */
function counted(t, drop) {
  keep(t);
  t.userData.users = 0;
  var gone = false;
  t.userData.evict = function () { if (gone) return; gone = true; drop(); t.dispose(); };
  return t;
}
/* a material made with any counted picture is counted too: at none it goes, and lets go of its pictures */
function countedMat(m, drop) {
  var ts = ['map', 'bumpMap'].map(function (k) { return m[k]; }).filter(function (t, i, a) { return t && t.userData && t.userData.evict && a.indexOf(t) === i; });
  if (!ts.length) return m;
  ts.forEach(function (t) { t.userData.users++; });
  m.userData.users = 0;
  var gone = false;
  m.userData.evict = function () {
    if (gone) return; gone = true;
    drop(); m.dispose();
    ts.forEach(function (t) { if (--t.userData.users <= 0) t.userData.evict(); });
  };
  return m;
}

/* (felt) the tee's ground a shade under white: undyed wool, never paper */
var NEUTRAL = 0xe9e4da, TEE = 0xe6dcc8;
function soft(hexv, k, toward) { return dispHex(disp(hexv).lerp(disp(toward == null ? NEUTRAL : toward), k)); }
function shade(hexv, f) { return dispHex(disp(hexv).multiplyScalar(f)); }

export var BODY_H = .46, GAP = .075, HEAD_R = .118;
/* what people wear, from their name. The first four since 11-30; six more the person kept the same day from a page of
   twelve (prototype/wayside-clothes.html, docs/ideation/63: "and for the cloth, can you create one artifact to
   choose from different styles") */
export var FITS = FIG_FITS.slice();
/* drawn, but worn by nobody: the two he didn't keep */
export var MORE_FITS = ['apron', 'trench'];
export var ALL_FITS = FITS.concat(MORE_FITS);
var KNITS = { knit: 1, cardigan: 1, turtle: 1 };
/* and over them, if they pick one: a cap, a beanie or a scarf (FUN-22) */
export var ACCESSORIES = FIG_ACCS.slice();
var HATS = { cap: 1, beanie: 1 };

/* ---------- who's who ----------
   a build: how wide and deep the body is (the shoulders with it), and how big the hands; a height: how tall the
   body is, and how high its hem floats standing; nine ways to do the hair, by number. The names and values are
   shared/protocol.ts's FIG_BUILDS, FIG_HEIGHTS and FIG_STYLES (what someone can pick at the door) */
export var BUILDS = ['slim', 'regular', 'broad'];
/* three steps each, far enough apart to tell across a room (a broad one a third wider than a regular one; a tall
   one a quarter taller than a short one) */
export var BUILD_DIMS = { slim: { w: .78, d: .86, hand: .92 }, regular: { w: 1, d: 1, hand: 1 }, broad: { w: 1.32, d: 1.2, hand: 1.1 } };
export var HEIGHTS = [.88, 1, 1.13];
export var STYLES = ['short', 'bun', 'bob', 'tail', 'curly', 'long', 'buzz', 'buns', 'quiff'];
export var OLD_STYLES = 4;
export var VARIETY = { builds: BUILDS, heights: HEIGHTS, styles: STYLES, skins: PICK_SKINS, hairs: PICK_HAIRS };
/* where things are in the shop (shop.js): the table's top; the body's hem standing and seated */
export var TABLE_Y = .77, STAND_BASE = .86, SIT_BASE = .535;

/* who looks how: the same on every screen, from their key (skin, hair, colours) and their name (what
   they wear and how their hair is done, so it changes at the door as they write it); but what they picked for
   themselves (p.fig) wins, part by part.
   The variety (Variety "More", 12-04) only adds to the look of before: most keep the skin, hair colour and hair they
   had, and the rest draw one of the new ones on a hash of their own. opt.taken: the coats already in the room (world.js
   coatsTaken): a coat steps on past one too like them; opt.keep, the coat they wear now ({ coat, gap }), kept while
   it is as clear of those as it was (so nobody's coat changes as others come and go). opt.variety false (or p.variety) gives the look of before 12-04
   exactly */
export function lookOf(p, opt) {
  opt = opt || {};
  var vary = (opt.variety != null ? opt.variety : p.variety) !== false;
  var id = p.id || p.name || '', nm = p.name || p.id || '', owner = p.role === 'owner', fg = p.fig || {};
  var f = function (s, a) { return a[Math.floor(hash(id + s) * a.length)]; };
  var more = function (s, k, a, from) { return vary && hash(id + s + '+') < k ? a[from + Math.floor(hash(id + s + '2') * (a.length - from))] : null; };
  var skin = fg.skin != null ? PICK_SKINS[fg.skin] : more('s', 2 / 7, PICK_SKINS, SKINS.length) || f('s', SKINS), coat, coatGap = null;
  var taken = vary && opt.taken ? opt.taken : [];
  if (fg.colour != null) coat = PICK_COLOURS[fg.colour];
  else {
    coat = owner ? OWNER_COLOUR : (p.colour != null ? p.colour : f('c', COLOURS));
    /* a coat never the colour of the skin, or it reads as bare */
    for (var m = 0; !owner && m < COLOURS.length && near(coat, skin, .25); m++) coat = COLOURS[(COLOURS.indexOf(coat) + 1) % COLOURS.length];
    /* and, with the room's coats given, the first from there on not close to one of them; if every one is,
       the one furthest from them all */
    if (!owner && taken.length) {
      var gap = function (c) { return near(c, skin, .25) ? -1 : Math.min.apply(null, taken.map(function (t) { return dist(c, t); })); };
      var at = COLOURS.indexOf(coat), best = coat, bg = gap(coat);
      for (var q = 0; q < COLOURS.length && bg < .3; q++) { var cand = COLOURS[(at + q) % COLOURS.length], cg = gap(cand); if (cg >= .3 || cg > bg) { best = cand; bg = cg; } }
      coat = best;
      /* the coat they wear now ({ coat, gap }: how clear of the others it was when it was given), kept while it is no
         less clear than that, or clear enough: someone coming in after them, or anyone leaving, never changes it; only
         someone before them now looking too like it does (in a full shop, where the furthest was taken, it stays) */
      var kp = opt.keep;
      if (kp && kp.coat != null && kp.coat !== coat && COLOURS.indexOf(kp.coat) >= 0) { var kg = gap(kp.coat); if (kg >= 0 && kg >= Math.min(.3, kp.gap == null ? .3 : kp.gap)) { coat = kp.coat; bg = kg; } }
      coatGap = Math.round(bg * 1000) / 1000;
    }
  }
  /* the second colour: whatever shows under or beside the first, never too like it (the owner's navy, unless he has
     picked a coat like it) */
  var inner = owner ? OWNER_INNER : f('i', INNERS), loose = !owner || fg.colour != null;
  for (var n = 0; loose && n < INNERS.length && near(inner, coat); n++) inner = INNERS[(INNERS.indexOf(inner) + 1) % INNERS.length];
  /* the build and the height: Regular and Medium for everyone, unless they pick another in Body (the person, 12-07: "for
     body sizes, / lets default only using regular and medium, unless user opt-in to change to tohers"; from 12-04 to
     12-07 they came from the key, as the skin) */
  var build = fg.build || 'regular';
  var height = fg.height != null ? fg.height : 1;
  return {
    skin: skin, hair: fg.hair != null ? PICK_HAIRS[fg.hair] : more('h', 3 / 8, PICK_HAIRS, HAIRS.length) || f('h', HAIRS), coat: coat, inner: inner,
    style: fg.style != null ? fg.style : owner ? 0 : vary && hash(nm + 'hair+') < 5 / 9 ? OLD_STYLES + Math.floor(hash(nm + 'hair2') * (STYLES.length - OLD_STYLES)) : Math.floor(hash(nm + 'hair') * OLD_STYLES),
    fit: fg.fit || (owner ? 'jacket' : FITS[Math.floor(hash(nm + 'fit') * FITS.length)]),
    acc: fg.acc || p.acc || 'none',
    build: build, height: height, vary: vary, coatGap: coatGap
  };
}
/* a figure's measures, from its look: how wide, deep and tall its body; where its hands go standing and at the
   table; how high its hem floats standing (a taller one's a little higher, as if its legs were longer) */
export function dimsOf(lk) {
  var b = BUILD_DIMS[lk && lk.build] || BUILD_DIMS.regular, h = lk && lk.height ? lk.height : 1;
  return {
    build: (lk && BUILD_DIMS[lk.build]) ? lk.build : 'regular', w: b.w, d: b.d, h: h, hand: b.hand,
    bodyH: BODY_H * h, gap: GAP, headR: HEAD_R, neck: BODY_H * h + GAP,
    handX: .25 + (b.w - 1) * .17, handY: .19 * h, deskX: .125 + (b.w - 1) * .1,
    standBase: STAND_BASE + (h - 1) * .35, sitBase: SIT_BASE
  };
}
function dist(a, b) { var x = disp(a), y = disp(b); return Math.abs(x.r - y.r) + Math.abs(x.g - y.g) + Math.abs(x.b - y.b); }
function near(a, b, k) { var x = disp(a), y = disp(b); return Math.abs(x.r - y.r) + Math.abs(x.g - y.g) + Math.abs(x.b - y.b) < (k || .35); }

/* ---------- surfaces: wool ---------- */

/* fibres: short strokes, a little curved, crossing every way, some lighter, some darker, drawn round the tile's edges
   so it repeats without a seam. dir (optional) lays them mostly one way (radians, 0 across), spread by how much */
function fibres(g, w, h, n, seed, o) {
  o = o || {};
  var r = seeded(seed), len0 = o.len0 || 5, len1 = o.len1 || 18;
  g.lineCap = 'round';
  for (var i = 0; i < n; i++) {
    var x = r() * w, y = r() * h, a = o.dir != null ? o.dir + (r() - .5) * (o.spread || .5) : r() * TAU, l = len0 + r() * (len1 - len0), bend = (r() - .5) * .9;
    var light = r() < (o.light == null ? .5 : o.light), al = (o.a0 || .06) + r() * (o.a1 || .14);
    g.strokeStyle = light ? 'rgba(255,255,255,' + al + ')' : 'rgba(0,0,0,' + al * (o.dark || 1) + ')';
    g.lineWidth = (o.w0 || .7) + r() * (o.w1 || .9);
    var cx = Math.cos(a), cy = Math.sin(a), mx = x + cx * l * .5 - cy * l * bend * .3, my = y + cy * l * .5 + cx * l * bend * .3, ex = x + cx * l, ey = y + cy * l;
    for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) {
      if ((ox && Math.min(x, ex) > len1 && Math.max(x, ex) < w - len1) || (oy && Math.min(y, ey) > len1 && Math.max(y, ey) < h - len1)) continue;
      g.beginPath(); g.moveTo(x + ox * w, y + oy * h); g.quadraticCurveTo(mx + ox * w, my + oy * h, ex + ox * w, ey + oy * h); g.stroke();
    }
  }
}
/* soft mottling, as wool carded from a few shades */
function mottle(g, w, h, n, seed, k) {
  var r = seeded(seed);
  for (var i = 0; i < n; i++) {
    var x = r() * w, y = r() * h, rr = 8 + r() * 26, dark = r() < .5;
    for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) {
      var gr = g.createRadialGradient(x + ox * w, y + oy * h, 0, x + ox * w, y + oy * h, rr);
      gr.addColorStop(0, dark ? 'rgba(0,0,0,' + .05 * k + ')' : 'rgba(255,255,255,' + .06 * k + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x + ox * w - rr, y + oy * h - rr, rr * 2, rr * 2);
    }
  }
}
/* the wool, as grey: the colour's map and its bump (felt: a grain of fibres, ground a little under white so the
   lighter fibres show); the same wool on mid grey, to lay over a coloured cloth (soft-light); fibres laid one way
   for hair */
var grainTex = null, strandTex = null, ribTex = null, trimTex = null, woolOver = null;
var WOOL_GROUND = 222;
function textures() {
  if (grainTex) return;
  grainTex = canvasTex(256, 256, function (g, w, h) {
    g.fillStyle = 'rgb(' + WOOL_GROUND + ',' + WOOL_GROUND + ',' + WOOL_GROUND + ')'; g.fillRect(0, 0, w, h);
    mottle(g, w, h, 60, 61, 1.6);
    fibres(g, w, h, 5200, 62, { len0: 3, len1: 10, a0: .035, a1: .07, light: .55, w0: .6, w1: .6 });
    g.filter = 'blur(.5px)'; g.drawImage(g.canvas, 0, 0); g.filter = 'none';
  });
  grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping; grainTex.repeat.set(2, 2);
  woolOver = document.createElement('canvas'); woolOver.width = woolOver.height = 256;
  (function (g, w, h) { g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, w, h); mottle(g, w, h, 60, 61, 2.4); fibres(g, w, h, 5200, 62, { len0: 3, len1: 10, a0: .06, a1: .1, light: .55, w0: .6, w1: .6 }); g.filter = 'blur(.5px)'; g.drawImage(g.canvas, 0, 0); g.filter = 'none'; })(woolOver.getContext('2d'), 256, 256);
  /* hair: felted locks from the crown down: soft bands, then long fibres along them */
  strandTex = canvasTex(256, 128, function (g, w, h) {
    var r = seeded(63), x = 0;
    g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, w, h);
    g.filter = 'blur(2px)';
    while (x < w) {
      var lw = 14 + r() * 12, gr = g.createLinearGradient(x, 0, x + lw, 0);
      gr.addColorStop(0, 'rgb(200,200,200)'); gr.addColorStop(.3, 'rgb(230,230,230)'); gr.addColorStop(.6, 'rgb(242,242,242)'); gr.addColorStop(1, 'rgb(206,206,206)');
      g.fillStyle = gr; g.fillRect(x, -4, Math.min(lw, w - x), h + 8); x += lw;
    }
    g.filter = 'none';
    mottle(g, w, h, 30, 69, 1.6);
    fibres(g, w, h, 1600, 64, { dir: Math.PI / 2, spread: .5, len0: 8, len1: 24, a0: .05, a1: .09, light: .5, w0: .6, w1: .7 });
    fibres(g, w, h, 2400, 65, { len0: 3, len1: 8, a0: .035, a1: .06, w0: .6, w1: .6 });
    g.filter = 'blur(.4px)'; g.drawImage(g.canvas, 0, 0); g.filter = 'none';
  });
  strandTex.wrapS = strandTex.wrapT = THREE.RepeatWrapping; strandTex.repeat.set(2, 1);
  /* a knit felted: soft ribs under the fibres, with a running stitch along the middle for the bands */
  ribTex = canvasTex(128, 64, function (g, w, h) {
    g.fillStyle = 'rgb(' + WOOL_GROUND + ',' + WOOL_GROUND + ',' + WOOL_GROUND + ')'; g.fillRect(0, 0, w, h);
    for (var x = 0; x < w; x += 16) { var gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, 'rgba(0,0,0,.08)'); gr.addColorStop(.5, 'rgba(255,255,255,.08)'); gr.addColorStop(1, 'rgba(0,0,0,.08)'); g.fillStyle = gr; g.fillRect(x, 0, 16, h); }
    fibres(g, w, h, 1300, 66, { len0: 3, len1: 9, a0: .035, a1: .07, w0: .6, w1: .6 });
  });
  ribTex.wrapS = ribTex.wrapT = THREE.RepeatWrapping; ribTex.repeat.set(6, 1);
  /* a band's felt (a hem, a cuff): long and low, soft ribs across it, a running stitch along its middle (in a
     lighter grey: on the band's colour it shows as a paler thread) */
  trimTex = canvasTex(1024, 48, function (g, w, h) {
    g.fillStyle = 'rgb(' + WOOL_GROUND + ',' + WOOL_GROUND + ',' + WOOL_GROUND + ')'; g.fillRect(0, 0, w, h);
    g.filter = 'blur(1.5px)';
    for (var x = 0; x < w; x += 10) { g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(x, 0, 4, h); }
    g.filter = 'none';
    fibres(g, w, h, 2400, 68, { len0: 3, len1: 9, a0: .035, a1: .07, w0: .6, w1: .6 });
    /* the band's running stitch */
    stitch.trim(g, base({ w: w, h: h, defaults: function () { running(g, [[0, h * .5], [w, h * .5]], 0xffffff, { len: 9, gap: 6, w: 2.6 }); } }));
  });
  trimTex.wrapS = THREE.RepeatWrapping;
  [grainTex, strandTex, ribTex, trimTex].forEach(keep);
  /* and the wool's own (the fibres, the heather) */
  wool.textures({ grain: grainTex }, base());
}

/* a thread over the wool: little dashes along a line (a running stitch), each with a soft shadow and sunk at its
   ends. pts in pixels */
function hexCss(c) { return '#' + new THREE.Color(c).getHexString(); }
function threadOf(c) { var k = disp(c), l = .3 * k.r + .55 * k.g + .15 * k.b; return l < .5 ? 0xf3e9d4 : shade(c, .5); }
function running(g, pts, col, o) {
  o = o || {}; var len = o.len || 9, gap = o.gap || 6, wd = o.w || 2.6;
  var segs = [], tot = 0;
  for (var i = 1; i < pts.length; i++) { var l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(l); tot += l; }
  function at(d) { for (var i = 0; i < segs.length; i++) { if (d <= segs[i] || i === segs.length - 1) { var k = segs[i] ? clamp(d / segs[i], 0, 1) : 0; return [lerp(pts[i][0], pts[i + 1][0], k), lerp(pts[i][1], pts[i + 1][1], k)]; } d -= segs[i]; } }
  g.lineCap = 'round';
  for (var d = (o.start || gap / 2); d + len <= tot + .01; d += len + gap) {
    var a = at(d), b = at(d + len);
    g.strokeStyle = 'rgba(40,25,15,.28)'; g.lineWidth = wd + 1.6; g.beginPath(); g.moveTo(a[0] + .6, a[1] + 1.2); g.lineTo(b[0] + .6, b[1] + 1.2); g.stroke();
    g.strokeStyle = hexCss(col); g.lineWidth = wd; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = wd * .4; g.beginPath(); g.moveTo(a[0], a[1] - wd * .2); g.lineTo(b[0], b[1] - wd * .2); g.stroke();
  }
}
/* a blanket stitch along a horizontal edge at y (pixels), its legs reaching up by leg */
function blanket(g, x0, x1, y, leg, col, step, wd) {
  step = step || 14; wd = wd || 2.6; var c = hexCss(col);
  g.lineCap = 'round';
  [['rgba(40,25,15,.3)', wd + 1.8, .8, 1.4], [c, wd, 0, 0]].forEach(function (s) {
    g.strokeStyle = s[0]; g.lineWidth = s[1]; g.beginPath(); g.moveTo(x0 + s[2], y + s[3]); g.lineTo(x1 + s[2], y + s[3]); g.stroke();
    for (var x = x0 + step / 2; x < x1; x += step) { g.beginPath(); g.moveTo(x + s[2], y + s[3]); g.lineTo(x + s[2], y - leg + s[3]); g.stroke(); }
  });
}
/* a cloth: the colour, the wool over it, and its stitches, in a thread that shows on it. One per fit and colour,
   drawn round the body (u from the back round to the front at .5 and on; v up), as base.js's seams */
var clothTexs = {};
function clothTex(fit, colour, ink) {
  var key = DETAIL + ':' + fit + ':' + colour + ':' + (ink == null ? '' : ink);
  if (clothTexs[key]) return clothTexs[key];
  textures();
  var th = threadOf(colour);
  var t = canvasTex(768, 384, function (g, w, h) {
    g.fillStyle = hexCss(colour); g.fillRect(0, 0, w, h);
    var X = function (u) { return u * w; }, Y = function (v) { return (1 - v) * h; };
    if (fit === 'breton') {
      /* stripes knitted in, felted soft at their edges */
      g.fillStyle = hexCss(ink); g.filter = 'blur(1.2px)';
      for (var i = 0; i < 11; i++) { var v = .07 + i * .067; g.fillRect(0, (1 - v - .03) * h, w, .03 * h); }
      g.filter = 'none';
    } else if (fit === 'shirt') {
      /* a soft check, as a felted plaid */
      g.fillStyle = 'rgba(0,0,0,.09)'; g.filter = 'blur(1.5px)';
      for (var x = 0; x < w; x += 24) g.fillRect(x, 0, 10, h);
      for (var y = 0; y < h; y += 24) g.fillRect(0, y, w, 10);
      g.filter = 'none';
    } else if (KNITS[fit]) {
      g.filter = 'blur(2px)';
      for (var xr = 0; xr < w; xr += 12) { g.fillStyle = 'rgba(0,0,0,.07)'; g.fillRect(xr, 0, 4, h); g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(xr + 6, 0, 4, h); }
      g.filter = 'none';
    }
    /* the wool over the cloth: near, lighter (the fibres are in the shader); far, felt's */
    wool.cloth(g, base({ fit: fit, colour: colour, ink: ink, w: w, h: h, woolOver: woolOver, grain: grainTex, defaults: function () {
    g.save(); g.globalCompositeOperation = 'soft-light';
    for (var tx = 0; tx < w; tx += 256) for (var ty = 0; ty < h; ty += 256) g.drawImage(woolOver, tx, ty);
    /* and the wool's grain over it, so even a pale cloth shows its fibres */
    g.globalCompositeOperation = 'multiply'; g.globalAlpha = .45;
    for (tx = 0; tx < w; tx += 256) for (ty = 0; ty < h; ty += 256) g.drawImage(grainTex.image, tx, ty);
    g.restore();
    } }));
    /* the stitches: near, the felt pressed in where the thread goes; far, felt's painted ones (seams, hem, the fit's own) */
    stitch.cloth(g, base({ fit: fit, colour: colour, ink: ink, thread: th, w: w, h: h, X: X, Y: Y, running: running, blanket: blanket, defaults: function () {
    /* stitches: side seams, a blanket stitch round the hem, and the fit's own */
    if (!KNITS[fit] && fit !== 'breton' && fit !== 'puffer') { running(g, [[X(.25), Y(.1)], [X(.25), Y(.86)]], th); running(g, [[X(.75), Y(.1)], [X(.75), Y(.86)]], th); }
    /* (thick, in a thread that shows: the felt's mark seen across the room) */
    if (fit !== 'puffer') blanket(g, 0, w, Y(.04), 22, th, 24, 6);
    if (fit === 'jacket') {
      running(g, [[X(.78), Y(.8)], [X(.9), Y(.78)], [X(1.01), Y(.78)]], th); running(g, [[X(-.01), Y(.78)], [X(.1), Y(.78)], [X(.22), Y(.8)]], th);
      running(g, [[X(.3), Y(.76)], [X(.42), Y(.74)], [X(.47), Y(.74)]], th); running(g, [[X(.53), Y(.74)], [X(.58), Y(.74)], [X(.7), Y(.76)]], th);
      running(g, [[X(.474), Y(.09)], [X(.474), Y(.9)]], th); running(g, [[X(.526), Y(.09)], [X(.526), Y(.9)]], th);
    } else if (fit === 'hood') {
      [[.5, 1], [0, 1], [1, -1]].forEach(function (c) { [-1, 1].forEach(function (sd) { running(g, [[X(c[0] + sd * .07), Y(.97)], [X(c[0] + sd * .15), Y(.86)], [X(c[0] + sd * .23), Y(.74)]], th); }); });
    } else if (fit === 'shirt') {
      running(g, [[X(.78), Y(.82)], [X(.9), Y(.8)], [X(1.01), Y(.8)]], th); running(g, [[X(-.01), Y(.8)], [X(.1), Y(.8)], [X(.22), Y(.82)]], th);
    } else if (fit === 'chore' || fit === 'trench') {
      running(g, [[X(.78), Y(.8)], [X(.9), Y(.78)], [X(1.01), Y(.78)]], th); running(g, [[X(-.01), Y(.78)], [X(.1), Y(.78)], [X(.22), Y(.8)]], th);
      var fu = fit === 'chore' ? .5 : .53, top = fit === 'chore' ? .9 : .62;
      running(g, [[X(fu + .012), Y(.0)], [X(fu + .012), Y(top)]], th);
    } else if (fit === 'overalls') {
      running(g, [[0, Y(.9)], [w, Y(.9)]], th);
    } else if (fit === 'puffer') {
      /* quilted: a running stitch round each ring */
      PUFF_CUTS.forEach(function (c) { running(g, [[0, Y(c / .464)], [w, Y(c / .464)]], th, { len: 7, gap: 5 }); });
    }
    } }));
  });
  t.wrapS = THREE.RepeatWrapping;
  return clothTexs[key] = counted(t, function () { delete clothTexs[key]; });
}
/* a piece cut from felt and sewn on (a pocket, a flap, a lapel): its colour, the wool, and a running stitch round
   its edge, inset by m (of its size). Its uv runs 0..1 each way, as RoundedBoxGeometry's faces and laid()'s pieces do */
var patchTexs = {};
function patchTex(colour, m) {
  m = m == null ? .16 : m;
  var key = DETAIL + ':' + colour + ':' + m;
  if (patchTexs[key]) return patchTexs[key];
  textures();
  var th = threadOf(colour);
  return patchTexs[key] = counted(canvasTex(128, 128, function (g, w, h) {
    g.fillStyle = hexCss(colour); g.fillRect(0, 0, w, h);
    /* the wool, and the stitch round the edge */
    wool.patch(g, base({ colour: colour, w: w, h: h, woolOver: woolOver, defaults: function () {
    g.save(); g.globalCompositeOperation = 'soft-light'; g.drawImage(woolOver, 0, 0, 256, 256, 0, 0, 128, 128); g.restore();
    } }));
    var a = m * w, b = (1 - m) * w;
    stitch.patch(g, base({ colour: colour, thread: th, inset: m, w: w, h: h, running: running, defaults: function () {
    running(g, [[a, a], [b, a], [b, b], [a, b], [a, a]], th, { len: 8, gap: 6, w: 3.2 });
    } }));
  }), function () { delete patchTexs[key]; });
}

/* ---------- shapes ---------- */

/* normals averaged where a shape's seam or pole puts two points in one place, so no crease shows there */
function weld(g) {
  g.computeVertexNormals();
  var pos = g.attributes.position, nrm = g.attributes.normal, m = new Map();
  for (var i = 0; i < pos.count; i++) {
    var k = Math.round(pos.getX(i) * 1e4) + ',' + Math.round(pos.getY(i) * 1e4) + ',' + Math.round(pos.getZ(i) * 1e4);
    var l = m.get(k); if (!l) m.set(k, l = []); l.push(i);
  }
  m.forEach(function (l) {
    if (l.length < 2) return;
    var x = 0, y = 0, z = 0; l.forEach(function (i) { x += nrm.getX(i); y += nrm.getY(i); z += nrm.getZ(i); });
    var d = Math.hypot(x, y, z) || 1; l.forEach(function (i) { nrm.setXYZ(i, x / d, y / d, z / d); });
  });
  nrm.needsUpdate = true; return g;
}
/* a block of clay: a ball pushed out toward a box of half-sizes a, b, c; p is how square (2 a ball, more a box).
   shape(v), if given, moves each point after */
function superPoint(v, a, b, c, p) {
  var t = Math.pow(Math.pow(Math.abs(v.x), p) + Math.pow(Math.abs(v.y), p) + Math.pow(Math.abs(v.z), p), -1 / p);
  return v.set(v.x * t * a, v.y * t * b, v.z * t * c);
}
function clay(a, b, c, p, ws, hs, shape) {
  var g = new THREE.SphereGeometry(1, ws || 20, hs || 14), pos = g.attributes.position, v = new THREE.Vector3();
  for (var i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i); superPoint(v, a, b, c, p);
    if (shape) shape(v);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  return weld(g);
}
/* turned on a lathe, then squared off: the round section pushed out toward a rounded rectangle (p as above), and
   flattened front to back by dz. Its u runs round from the back (the front is at u = .5), its v up, by height */
function turned(prof, seg, p, dz, phiStart, phiLen) {
  var g = new THREE.LatheGeometry(prof.map(function (q) { return new THREE.Vector2(q[0], q[1]); }), seg, phiStart == null ? Math.PI : phiStart, phiLen || TAU);
  var pos = g.attributes.position, uv = g.attributes.uv, y0 = Infinity, y1 = -Infinity;
  for (var i = 0; i < pos.count; i++) { y0 = Math.min(y0, pos.getY(i)); y1 = Math.max(y1, pos.getY(i)); }
  for (i = 0; i < pos.count; i++) {
    var x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z);
    if (r > 1e-6) {
      var cx = x / r, cz = z / r, t = Math.pow(Math.pow(Math.abs(cx), p) + Math.pow(Math.abs(cz), p), -1 / p);
      pos.setX(i, cx * r * t); pos.setZ(i, cz * r * t * dz);
    }
    uv.setY(i, (pos.getY(i) - y0) / Math.max(1e-6, y1 - y0));
  }
  return weld(g);
}

/* the body: a block with its shoulders rounded off, a little wider at the hem than at the waist (a jacket's line,
   not a capsule's) */
/* (felt) pillowier: rounder in section (p 2.5, less of a box), a little deeper, the hem tucked under in a round and
   the shoulders rounded right over, as wool packed round a core */
var BODY_P = 2.2, BODY_DZ = .8;
var BODY_PROF = [[0, 0], [.1, 0], [.134, .006], [.152, .024], [.16, .06], [.163, .12], [.165, .2], [.168, .29], [.167, .345], [.16, .39], [.146, .422], [.124, .443], [.096, .456], [.06, .462], [0, .464]];
/* the body's radius at a height, along the profile; its front there (the squared section is flat across the front) */
function bodyR(y) {
  for (var i = 1; i < BODY_PROF.length; i++) { var a = BODY_PROF[i - 1], b = BODY_PROF[i]; if (y <= b[1]) return lerp(a[0], b[0], clamp((y - a[1]) / Math.max(1e-6, b[1] - a[1]), 0, 1)); }
  return 0;
}
function frontZ(y, x) {
  var R = bodyR(y), D = R * BODY_DZ, k = Math.min(.999, Math.pow(Math.abs(x || 0) / Math.max(1e-6, R), BODY_P));
  return D * Math.pow(1 - k, 1 / BODY_P);
}

/* a small rounded box, for pockets and flaps */
function rbox(w, h, d, r) { return named(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - .0005, h / 2 - .0005, d / 2 - .0005)), 'rbox'); }

/* the same shape for everyone who wears the same thing: made once */
var ONCE = {};
function once(key, make) { return ONCE[key] || (ONCE[key] = keep(named(make(), key))); }

/* a piece laid on the front of the body (or, side -1, its back), following its curve: a bib, an apron, a lapel. q is
   its four corners, [x, y]: bottom left, bottom right, top left, top right. d thick, its edges rounded over r and
   tucked under the surface. z(y, x), if given, is where it lies in place of the body's own front */
function laid(q, d, r, opt) {
  opt = opt || {};
  var nu = opt.nu || 10, nv = opt.nv || 14, side = opt.side || 1, zf = opt.z || frontZ, P = [], UV = [], I = [];
  for (var j = 0; j <= nv; j++) for (var i = 0; i <= nu; i++) {
    var s = i / nu, t = j / nv;
    var bx = lerp(q[0][0], q[1][0], s), by = lerp(q[0][1], q[1][1], s), tx = lerp(q[2][0], q[3][0], s), ty = lerp(q[2][1], q[3][1], s);
    var x = lerp(bx, tx, t), y = lerp(by, ty, t);
    var wide = Math.hypot(lerp(q[1][0], q[3][0], t) - lerp(q[0][0], q[2][0], t), lerp(q[1][1], q[3][1], t) - lerp(q[0][1], q[2][1], t));
    var tall = Math.hypot(tx - bx, ty - by);
    var e = Math.min(Math.min(s, 1 - s) * wide, Math.min(t, 1 - t) * tall) / r, k = e >= 1 ? 1 : Math.sqrt(1 - (1 - e) * (1 - e));
    P.push(x, y, side * (zf(y, x) - .0015 + (d + .0015) * k)); UV.push(s, t);
  }
  for (j = 0; j < nv; j++) for (i = 0; i < nu; i++) {
    var a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, e2 = c + 1;
    if (side > 0) I.push(a, b, e2, a, e2, c); else I.push(a, e2, b, a, c, e2);
  }
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
  g.computeVertexNormals(); return g;
}
/* the body's surface: from a point c inside it, out toward g, and off past it */
function inside(x, y, z) {
  if (y <= 0 || y >= .464) return false;
  var R = bodyR(y); if (R <= 1e-6) return false;
  return Math.pow(Math.abs(x) / R, BODY_P) + Math.pow(Math.abs(z) / (R * BODY_DZ), BODY_P) < 1;
}
function surf(c, g, off) {
  var d = new THREE.Vector3().copy(g).sub(c).normalize(), lo = 0, hi = .4;
  for (var i = 0; i < 30; i++) { var m = (lo + hi) / 2; if (inside(c.x + d.x * m, c.y + d.y * m, c.z + d.z * m)) lo = m; else hi = m; }
  return new THREE.Vector3().copy(c).addScaledVector(d, lo + off);
}
/* a cord through points; flat (a strap), if w is given, as wide as w across x */
function cord(pts, r, w) {
  var g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 56, r, 8, false);
  if (w) { var pos = g.attributes.position, cx = pts[0].x; for (var i = 0; i < pos.count; i++) pos.setX(i, cx + (pos.getX(i) - cx) * w / (2 * r)); g.computeVertexNormals(); }
  return g;
}
/* a strap from the front at y0, up over the shoulder at x, and down the back to y1 */
function overShoulder(x, y0, y1, off) {
  var c = new THREE.Vector3(x, .3, 0), a0 = Math.atan2(y0 - .3, frontZ(y0, x)), a1 = Math.PI + Math.atan2(.3 - y1, frontZ(y1, x)), pts = [];
  for (var i = 0; i <= 40; i++) { var a = lerp(a0, a1, i / 40); pts.push(surf(c, new THREE.Vector3(x, .3 + Math.sin(a), Math.cos(a)), off)); }
  return pts;
}
/* a puffer's body: the same block, quilted in rings */
var PUFF_CUTS = [.03, .115, .2, .285, .365, .43];
function puffR(y) {
  if (y < PUFF_CUTS[0] || y > PUFF_CUTS[PUFF_CUTS.length - 1]) return bodyR(y);
  var n = 0; while (n < PUFF_CUTS.length - 2 && y >= PUFF_CUTS[n + 1]) n++;
  return bodyR(y) + .009 * Math.pow(Math.sin(Math.PI * clamp((y - PUFF_CUTS[n]) / (PUFF_CUTS[n + 1] - PUFF_CUTS[n]), 0, 1)), .7);
}
function puffFront(y, x) {
  var R = puffR(y), D = R * BODY_DZ, k = Math.min(.999, Math.pow(Math.abs(x || 0) / Math.max(1e-6, R), BODY_P));
  return D * Math.pow(1 - k, 1 / BODY_P);
}
function puffGeo() {
  return once('puff', function () {
    var prof = BODY_PROF.filter(function (q) { return q[1] < .03; });
    for (var y = .03; y < .43; y += .0035) prof.push([puffR(y), y]);
    BODY_PROF.forEach(function (q) { if (q[1] >= .43) prof.push(q); });
    return turned(prof, 32, BODY_P, BODY_DZ);
  });
}
/* the head: rounder than a block, squarer than a ball, a touch narrower at the jaw. It was squarer still on 11-30, after
   the picture (p 3.2), until the person: "we dont need to make the face too sqaure" */
/* (felt) rounder still: a ball of wool, a touch fuller at the cheeks */
var HEAD = { a: .109, b: .12, c: .107, p: 2.05 };
/* (felt) and never quite even: a few soft lumps, as wool packed by a needle. In jaw, so the hair and the hats over
   the head follow the same lumps */
function lumps(x, y, z) {
  var l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
  return 1 + .016 * Math.sin(5.1 * x + 1.3) * Math.sin(4.3 * y + .7) * Math.sin(4.7 * z + 2.1) + .008 * Math.sin(8.3 * x + 3.1 * y + 1.9) * Math.sin(7.7 * z - 2.3 * y);
}
function jaw(v) { var k = clamp(-v.y / HEAD.b, 0, 1), m = lumps(v.x, v.y, v.z); v.x *= (1 - .05 * k * k) * m; v.y *= m; v.z *= (1 - .03 * k * k) * m; return v; }

var G = null;
function shapes() {
  if (G) return G;
  G = {};
  G.body = turned(BODY_PROF, 32, BODY_P, BODY_DZ);
  G.head = clay(HEAD.a, HEAD.b, HEAD.c, HEAD.p, 28, 20, jaw);
  G.ear = clay(.014, .025, .02, 2.1, 10, 8);
  /* a hand like a mitten, and its thumb */
  /* (felt) near-round balls of wool */
  G.palm = clay(.043, .047, .033, 2.05, 16, 12, function (v) { v.multiplyScalar(lumps(v.x * 3, v.y * 2, v.z * 5)); });
  G.thumb = clay(.016, .02, .016, 2, 10, 8);
  /* a band round the hem, a collar standing up (open at the front, as a zip's is), and a rib round the neck */
  G.hem = turned([[.151, .0], [.162, .004], [.164, .04], [.16, .047]], 32, BODY_P, BODY_DZ);
  G.collar = turned([[.066, .43], [.068, .478], [.074, .498], [.084, .503], [.094, .494], [.099, .47], [.098, .43], [.066, .43]], 28, 3, .84, .32, TAU - .64);
  G.neckRib = new THREE.TorusGeometry(.064, .013, 8, 28);
  G.neckRibThin = new THREE.TorusGeometry(.064, .007, 6, 28);
  G.band = turned([[.164, .0], [.167, .004], [.167, .036], [.164, .04]], 32, BODY_P, BODY_DZ);
  G.hood = clay(.1, .068, .028, 2.6, 18, 12, function (v) { v.x *= 1 - .35 * clamp(-v.y / .075, 0, 1); });
  G.lump = clay(1, 1, 1, 2.4, 12, 9);
  G.button = new THREE.CylinderGeometry(.0075, .0075, .004, 12);
  /* a collar up round the back of the neck, open in front (a work jacket's, a coat's); a puffer's, standing all the
     way round but for its zip; a turtleneck's, rolled */
  G.stand = turned([[.07, .445], [.074, .463], [.082, .472], [.09, .466], [.09, .445]], 24, 3, .84, Math.PI * .3, Math.PI * 1.4);
  G.tallCollar = turned([[.068, .44], [.07, .49], [.076, .508], [.088, .512], [.098, .5], [.1, .44]], 28, 3, .84, .15, TAU - .3);
  G.turtle = turned([[.06, .44], [.066, .444], [.07, .47], [.073, .502], [.07, .512], [.063, .51], [.058, .47], [.056, .44]], 28, 3, .9);
  G.pencil = new THREE.CylinderGeometry(.0042, .0042, .06, 6);
  G.tip = new THREE.ConeGeometry(.0042, .012, 6);
  /* each by its name (for the wool and the stitches), and kept */
  Object.keys(G).forEach(function (k) { keep(named(G[k], k)); });
  return G;
}

/* hair: a shell over the head whose edge follows a hairline (up over the brow, down round the ears, low at the nape),
   instead of a cap cut straight across. Per style: the hairline in front, at the sides and at the back (heights on
   the head, -1..1), how far it stands off, its volume on top, and how a bob flares at its ends */
var HAIR = [
  { front: .52, side: .02, back: -.56, off: .012, top: .026, flare: 0 },
  { front: .5, side: .08, back: -.3, off: .012, top: .014, flare: 0 },
  { front: .36, side: -.66, back: -.8, off: .02, top: .028, flare: .03 },
  { front: .46, side: .04, back: -.36, off: .013, top: .018, flare: 0 },
  /* 4 curly: a round cloud well off the head all over, in curls; 5 long: down over the ears and the
     nape (a curtain down the back and a lock each side, added in buildFigure); 6 buzzed: close all over, the
     hairline higher; 7 two buns (added in buildFigure), pulled back; 8 a quiff: short at the sides, swept up in
     front (added in buildFigure) */
  { front: .42, side: -.34, back: -.6, off: .046, top: .028, flare: .012, curl: .02, curls: 64, res: 72, grain: 1 },
  { front: .38, side: -.72, back: -.92, off: .016, top: .02, flare: 0 },
  { front: .72, side: .2, back: -.5, off: .0045, top: 0, flare: 0, bump: .008, toSkin: .45, grain: 1 },
  { front: .5, side: .06, back: -.32, off: .011, top: .008, flare: 0 },
  { front: .62, side: .22, back: -.46, off: .007, top: .006, flare: 0 }
], hairGeos = {};
/* curls: bumps round points spread evenly over a ball (a sunflower's spiral), each a rounded lump */
var curlPts = {};
function curlsOn(n) {
  if (curlPts[n]) return curlPts[n];
  var pts = [], ga = Math.PI * (3 - Math.sqrt(5));
  for (var i = 0; i < n; i++) { var y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), a = i * ga; pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
  return curlPts[n] = pts;
}
function curlAt(v, n) {
  var pts = curlsOn(n), best = 0, rad = 2.1 / Math.sqrt(n);
  for (var i = 0; i < pts.length; i++) { var d = v.distanceTo(pts[i]) / rad; if (d < 1) best = Math.max(best, Math.sqrt(1 - d * d)); }
  return best;
}
/* flat: pressed down under a hat, close to the head (what shows under its rim is the same as without one). The
   new styles (4 on) keep their volume below the rim, flattened only above it. Far, coarser (the locks and the fuzz
   that need the fine shell are near only; curls keep enough to be curls) */
function hairGeo(style, flat) {
  var h = HAIR[style], res = DETAIL === 'far' ? (h.curl ? 56 : 40) : h.res || 72;
  var key = style + (flat ? 'f' : '') + ':' + res;
  if (hairGeos[key]) return hairGeos[key];
  var fresh = style >= OLD_STYLES, full = h;
  if (flat && !fresh) h = Object.assign({}, h, { off: Math.min(h.off, .013), top: 0 });
  var g = new THREE.SphereGeometry(1, res, Math.round(res * .7)), pos = g.attributes.position, v = new THREE.Vector3(), s = new THREE.Vector3();
  for (var i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    /* where the head is, this way: the same block as the head's */
    jaw(superPoint(s.copy(v), HEAD.a, HEAD.b, HEAD.c, HEAD.p));
    var R = s.length();
    var c = v.z / Math.max(1e-6, Math.hypot(v.x, v.z)), line = c >= 0 ? lerp(h.side, h.front, c * c) : lerp(h.side, h.back, c * c);
    /* a gentle curve of the fringe: a little lower at the temples than at the middle */
    if (c > .3) line -= .06 * Math.abs(v.x) * c;
    /* below the line the shell sinks into the head; where it comes through the skin is the hairline */
    var k = ease((v.y - line) / .1), sink = ease((v.y - line + .14) / .14);
    var off = h.off, top = h.top, curl = h.curl || 0;
    /* under a hat: above its rim (about level with the brow) as close as the old styles; below it, all of it */
    if (flat && fresh) { var capK = ease((v.y + .02) / .3); off = lerp(full.off, Math.min(full.off, .013), capK); top = 0; curl *= 1 - capK; }
    var r = lerp(R * .9, R + .004, sink) + (off - .004) * k + top * Math.max(0, v.y) * k + h.flare * clamp(-v.y * 1.4, 0, 1) * k;
    if (curl) r += curl * curlAt(v, h.curls) * k;
    s.multiplyScalar(r / R);
    pos.setXYZ(i, s.x, s.y, s.z);
  }
  return hairGeos[key] = keep(named(weld(g), 'hair' + style + (flat ? 'f' : '')));
}
/* a hat over the head and its hair (FUN-22): a shell from the crown down to a rim, whose heights on the head (-1..1, as
   the hairline's) are given in front, at the sides and at the back; standing off the head by off, and by top more at
   the crown, clear of the fullest hair. o (optional): band > 0, only a band that high over the rim (a beanie's turned-up
   cuff), as thick as fold, rounded over at both edges; peak, more height at the very top, and taper, narrower there (a
   knitted crown, not a helmet's); slouch, the top falling back a little */
function hatGeo(key, front, side, back, off, top, band, o) {
  o = o || {};
  return once('hat-' + key, function () {
    var TH = Math.PI * .98, g = new THREE.SphereGeometry(1, 40, 18, 0, TAU, 0, TH), pos = g.attributes.position, v = new THREE.Vector3(), s = new THREE.Vector3();
    for (var i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      var h = Math.hypot(v.x, v.z), c = h > 1e-6 ? v.z / h : 1, k = Math.acos(clamp(v.y, -1, 1)) / TH;
      var rim = c >= 0 ? lerp(side, front, c * c) : lerp(side, back, c * c);
      var y = lerp(band ? rim + band : 1, rim, k), w = Math.sqrt(Math.max(0, 1 - y * y));
      s.set(h > 1e-6 ? v.x / h * w : 0, y, h > 1e-6 ? v.z / h * w : 0);
      jaw(superPoint(s, HEAD.a, HEAD.b, HEAD.c, HEAD.p));
      var R = s.length(), up = Math.max(0, (y - .45) / .55);
      s.multiplyScalar((R + off + top * Math.max(0, y) + (o.peak || 0) * up * up + (o.fold || 0) * Math.sqrt(Math.max(0, Math.sin(Math.PI * clamp(k, 0, 1))))) / R);
      if (o.taper) { var tp = 1 - o.taper * up * up; s.x *= tp; s.z *= tp; }
      if (o.slouch) s.z -= o.slouch * up * up * up;
      pos.setXYZ(i, s.x, s.y, s.z);
    }
    return weld(g);
  });
}

/* ---------- the wool's light ---------- */

/* (felt) in the shader: a soft lift toward the edges, where loose fibres catch the light, and a little light let
   into the shade (wool is never black in its folds). For a ghost's wool and the thread (the wool's own materials,
   felt-wool.js, have their own). One program, shared by every colour */
var FELT_FRAG = '{ vec3 fv = normalize(vViewPosition); float fz = 1.0 - clamp(abs(dot(normal, fv)), 0.0, 1.0);\n' +
  liftAs('0.06 + 0.44 * fz * fz * fz') + '}\n#include <tonemapping_fragment>';
function feltify(m) {
  m.onBeforeCompile = function (sh) { r128Bump(sh); sh.fragmentShader = swap(sh.fragmentShader, '#include <tonemapping_fragment>', FELT_FRAG, 'felt'); };
  m.customProgramCacheKey = function () { return 'felt'; };
  return m;
}
/* one material per colour and use, for everyone: a room of thirty shares them */
var matCache = {};
function keyOf(o) { return Object.keys(o).sort().map(function (k) { var v = o[k]; return k + '=' + (v && v.isTexture ? v.uuid : String(v)); }).join('|'); }
/* ---------- the figure ---------- */

/* the wool for a build in hand (o: { root, parts }): M, a material; P, a piece of felt sewn on; add, a mesh on a part,
   its fuzzy outline near; count, last: every mesh's counted materials counted (counted, above). A figure's, or (since
   12-08, FUN-68) a backpack's */
function kitFor(o, ghost) {
  var see = ghost ? { transparent: true, opacity: .4, depthWrite: false } : {};
  /* the counted materials this build asked for, so any it made and nobody wears (a pocket's felt on a fit with no
     pockets) goes again at the end */
  var askedFor = [];
  function asked(m) { if (m.userData.evict) askedFor.push(m); return m; }
  /* all of it wool, fully matte. use: what it is for ('coat', 'trim', 'inner', 'skin', 'hair', 'plain', 'patch', or
     'detail'); colour: the wool's colour where c is white under a cloth's texture. The wool's own material
     (felt-wool.js), or a ghost's plain felt */
  function M(c, opts, use, colour) {
    opts = Object.assign({ color: c, roughness: 1, metalness: 0, map: grainTex, bumpMap: grainTex, bumpScale: .0025 }, see, opts || {});
    opts.roughness = 1; opts.metalness = 0;
    var wc = colour != null ? colour : c, key = keyOf(opts) + '#' + (use || 'detail') + '#' + wc + '#' + DETAIL;
    if (matCache[key]) return asked(matCache[key]);
    var m = wool.material(opts, base({ use: use || 'detail', colour: wc, ghost: !!ghost })) || feltify(new THREE.MeshStandardMaterial(r187Params(opts)));
    return asked(matCache[key] = countedMat(keep(m), function () { delete matCache[key]; }));
  }
  /* a piece of felt sewn on, a running stitch round its edge */
  function P(c, opts, use) { var t = patchTex(c); return M(0xffffff, Object.assign({ map: t, bumpMap: t, bumpScale: .003 }, opts || {}), use || 'patch', c); }
  /* fuzz: the colour of its fuzzy outline (the larger parts: body, head, hair, palms), near; the wool's outline then
     gives it its shells, and marks it (and the smaller parts) for strands */
  function add(geo, m, x, y, z, parent, fuzz) {
    var me = new THREE.Mesh(geo, m); me.position.set(x || 0, y || 0, z || 0); me.castShadow = !ghost; me.receiveShadow = true; parent.add(me);
    me.userData.part = PART; if (o.parts[PART]) o.parts[PART].push(me);
    if (!ghost) {
      var fo = wool.outline(me, base({ colour: fuzz == null ? null : fuzz, geo: geo, material: m }), DETAIL);
      if (fo) [].concat(fo).forEach(function (x) { if (x) { x.userData.fuzz = true; me.add(x); } });
    }
    return me;
  }
  return {
    M: M, P: P, add: add,
    count: function () {
      /* every mesh wearing a counted material counts once toward it (counted, above) */
      o.root.traverse(function (x) {
        if (!x.isMesh) return;
        var ms = [].concat(x.material).filter(function (m) { return m && m.userData && m.userData.evict; });
        if (!ms.length) return;
        ms.forEach(function (m) { m.userData.users++; });
        x.userData.counted = ms;
      });
      askedFor.forEach(function (m) { if (m.userData.users <= 0) m.userData.evict(); });
    }
  };
}

/* a figure, from a look (lookOf): { root, body, head, hands, phones, anchor, shoulder, dims, look, detail, parts }.
   ghost: a passer-by's, pale and see-through, without the small parts. opt.detail: 'near' (the default) or 'far'.
   o.parts lists every mesh by the part it was made for (body, clothes, head, hair, acc, hand, phones) */
export function buildFigure(lk, ghost, opt) {
  DETAIL = opt && opt.detail === 'far' ? 'far' : 'near'; PART = 'body';
  textures(); var S = shapes();
  var root = new THREE.Group(), o = { root: root };
  o.parts = { body: [], clothes: [], head: [], hair: [], acc: [], hand: [], phones: [] }; o.detail = DETAIL; o.look = lk; root.name = 'figure';
  var kt = kitFor(o, ghost), M = kt.M, P = kt.P, add = kt.add;
  /* (felt) dyed wool: every colour a little dustier than the clay's, so the felt reads from across the room */
  var coatC = ghost ? 0xd6d4d0 : soft(lk.coat, .25), innerC = ghost ? 0xc9c7c3 : soft(lk.inner, .22);
  var fit = lk.fit, knit = !!KNITS[fit];
  /* the cloth: its colour, the wool and its stitches in one texture (a ghost's, plain wool) */
  var cloth = ghost ? null : clothTex(fit === 'breton' ? 'breton' : fit, fit === 'breton' ? TEE : coatC, fit === 'breton' ? coatC : null);
  var mCoat = ghost ? M(coatC, null, 'coat') : M(0xffffff, { map: cloth, bumpMap: cloth, bumpScale: .003 }, 'coat', fit === 'breton' ? TEE : coatC);
  var mTrim = M(shade(coatC, .84), { map: trimTex, bumpMap: trimTex, bumpScale: .004 }, 'trim');
  var mInner = M(innerC, null, 'inner');
  var skinC = ghost ? 0xdad8d4 : soft(lk.skin, .12);
  var mSkin = M(skinC, { bumpScale: .0012 }, 'skin');
  var hs = HAIR[lk.style] || HAIR[0];
  /* curls take the fine grain, not the locks' grooves (their own bumps are the curls); a buzz cut is
     the hair's colour a little toward the skin's, as the skin shows through */
  var hairC = ghost ? 0xc9c7c3 : soft(hs.toSkin ? soft(lk.hair, hs.toSkin, lk.skin) : lk.hair, .1);
  var mHair = hs.grain ? M(hairC, { bumpScale: .006 }, 'hair') : M(hairC, { map: strandTex, bumpMap: strandTex, bumpScale: hs.bump ? .004 : .007 }, 'hair');
  /* the build and the height: the body (and all it wears) wider, deeper, taller; the hands a little bigger or
     smaller. The head stays the size it is */
  var dm = o.dims = dimsOf(lk);

  o.body = new THREE.Group(); root.add(o.body); o.body.name = 'body';
  o.body.scale.set(dm.w, dm.h, dm.d);
  /* the body is the coat, but for a puffer's quilting, dungarees' tee under them, and a striped tee's stripes */
  var bodyGeo = S.body, bodyMat = mCoat;
  if (!ghost && fit === 'puffer') bodyGeo = puffGeo();
  if (!ghost && fit === 'overalls') bodyMat = mInner;
  add(bodyGeo, bodyMat, 0, 0, 0, o.body, fit === 'overalls' ? innerC : fit === 'breton' ? TEE : coatC);
  /* the parts sewn on: pockets and flaps as pieces of felt stitched round (coat); a hood or a collar in the cloth
     without stitches (plain) */
  var plain = knit ? M(coatC, { map: ribTex, bumpMap: ribTex, bumpScale: .012 }, 'plain') : M(coatC, null, 'plain');
  PART = 'clothes';
  var dk = { coat: P(coatC), plain: plain, P: P, body: bodyMat, trim: mTrim, inner: mInner, M: M, add: add, S: S, coatC: coatC, innerC: innerC };
  if (!ghost) dress(o.body, lk, dk);
  /* near, the stitches as real thread */
  if (!ghost) stitch.clothes(o, base({ lk: lk, fit: fit, body: o.body, meshes: o.parts.clothes, bodyMeshes: o.parts.body, thread: threadOf(coatC), k: dk }));

  PART = 'head';
  o.head = new THREE.Group(); root.add(o.head); o.head.name = 'head';
  add(S.head, mSkin, 0, 0, 0, o.head, skinC);
  [-1, 1].forEach(function (sd) { add(S.ear, mSkin, sd * (HEAD.a - .002), -.012, -.004, o.head); });
  /* faces stay blank (the person, 11-28: "no, don't add eyes") */
  var style = HAIR[lk.style] ? lk.style : 0, hatted = lk.acc in HATS;
  PART = 'hair';
  if (!ghost || style < 2 || style === 6 || style === 8) {
    add(hairGeo(style, !ghost && hatted), mHair, 0, 0, 0, o.head, hairC);
    /* a bun on top; or tied back in a short tail */
    if (style === 1 && !hatted && !lk.vary) { add(S.lump, mHair, 0, .118, -.058, o.head).scale.set(.054, .046, .05); add(new THREE.TorusGeometry(.03, .008, 6, 16), mInner, 0, .094, -.05, o.head).rotation.x = Math.PI / 2 + .7; }
    /* (with variety) the bun up on the crown and bigger, so it breaks the outline seen from the front too */
    if (style === 1 && !hatted && lk.vary) { add(S.lump, mHair, 0, .14, -.03, o.head).scale.set(.07, .06, .065); var bt = add(new THREE.TorusGeometry(.03, .008, 6, 16), mInner, 0, .111, -.024, o.head); bt.rotation.x = Math.PI / 2 + .21; bt.scale.setScalar(1.3); }
    if (style === 3 && !lk.vary) { var tail = add(S.lump, mHair, 0, -.058, -.128, o.head); tail.scale.set(.03, .05, .028); tail.rotation.x = .35; }
    /* (with variety) a real tail: out behind, tied in the second colour as the bun is, and ending above the
       chin, so from the front it never shows under the face */
    if (style === 3 && lk.vary) { var tl = add(S.lump, mHair, 0, -.06, -.162, o.head); tl.scale.set(.042, .09, .037); tl.rotation.x = .85; add(new THREE.TorusGeometry(.024, .008, 6, 16), mInner, 0, -.012, -.13, o.head).rotation.x = Math.PI / 2 + .85; }
    if (!ghost) hairMore(o, style, hatted, dm, { add: add, S: S, hair: mHair, inner: mInner });
    /* the hair heathered; near, in felted locks */
    if (!ghost) stitch.hair(o, base({ lk: lk, style: style, hatted: hatted, colour: hairC, material: mHair, inner: mInner, meshes: o.parts.hair, head: o.head, add: add, M: M, S: S, dims: dm }));
  }
  /* what they put on: a cap, a beanie, or a scarf, in their second colour */
  PART = 'acc';
  if (!ghost && lk.acc && lk.acc !== 'none') wear(o, lk, { M: M, add: add, S: S, inner: mInner, innerC: innerC, coatC: coatC });
  PART = 'hand';
  o.hands = [-1, 1].map(function (sd) {
    var h = new THREE.Group(); root.add(h); h.name = sd < 0 ? 'hand-l' : 'hand-r';
    add(S.palm, mSkin, 0, 0, 0, h, skinC);
    var th = add(S.thumb, mSkin, -sd * .036, -.006, .006, h); th.rotation.z = sd * .5;
    if (dm.hand !== 1) h.scale.setScalar(dm.hand);
    h.userData.sd = sd; return h;
  });
  o.anchor = new THREE.Object3D(); o.anchor.position.y = HEAD_R + .1; o.head.add(o.anchor);
  o.shoulder = new THREE.Object3D(); o.shoulder.position.set(.13, BODY_H - .04, .05); o.body.add(o.shoulder);
  /* headphones: everyone has a pair, round the neck until they put them on */
  PART = 'phones';
  if (!ghost) {
    var ph = new THREE.Group(); o.head.add(ph); o.phones = ph; ph.name = 'phones';
    var pm = M(0x34363c), cm = M(0xc98a2e);
    /* the band clears the hair (the tallest style stands .05 over the head), and comes down onto the cups */
    /* over a hat, the band goes up over its crown, and the cups out over its sides */
    var hat = lk.acc in HATS, cx = hat ? .012 : 0;
    /* round curls or two buns, the band higher and the cups further out still (curls stay full under a hat, below its
       rim, so the cups go out past them there too) */
    var big = style === 4 || (!hat && style === 7); if (big) cx = style === 4 ? .042 : .006;
    var band = add(new THREE.TorusGeometry(.176, .011, 6, 26, Math.PI), pm, 0, 0, 0, ph); band.castShadow = false; band.scale.set(.775 + cx * 4.4, lk.acc === 'beanie' ? 1.24 : hat ? 1.11 : big ? (style === 4 ? 1.4 : 1.22) : 1, 1);
    [-1, 1].forEach(function (sd) {
      add(S.lump, cm, sd * (HEAD_R + .016 + cx), 0, 0, ph).scale.set(.018, .046, .042);
      add(S.lump, pm, sd * (HEAD_R + .001 + cx), 0, 0, ph).scale.set(.008, .04, .036);
    });
    ph.visible = false;
  }
  /* last, on the whole figure: near, the wool's strands (rooted on every part) and the loose fibres and thread;
     near and far, the hats and the scarf knitted or stitched */
  if (!ghost) { var fk = base({ lk: lk, add: add, M: M, P: P, S: S, skin: skinC, hair: hairC, coat: coatC, inner: innerC, dims: dm }); wool.figure(o, fk); stitch.figure(o, fk); }
  PART = 'body';
  kt.count();
  return o;
}

/* what they put on, over what they wear (FUN-22): a cap with its peak to the front; a knitted beanie with its cuff
   turned up; or a knitted scarf wound once round the neck, its two ends hanging down the front */
function wear(o, lk, k) {
  var add = k.add, M = k.M, acc = lk.acc;
  if (acc === 'cap') {
    var cm = M(k.innerC, { side: THREE.DoubleSide });
    add(hatGeo('cap2', .34, .24, .1, .019, .016, 0), cm, 0, 0, 0, o.head);
    /* a band round its rim, so the rim's edge is the cloth's, not a dark line */
    add(hatGeo('capBand', .34, .24, .1, .019, .016, .07, { fold: .005 }), cm, 0, 0, 0, o.head);
    /* the peak, its back half inside the crown; tipped down a little */
    var peak = add(k.S.lump, M(shade(k.innerC, .92)), 0, .043, .12, o.head); peak.scale.set(.094, .0105, .078); peak.rotation.x = .12;
    add(k.S.lump, cm, 0, .156, 0, o.head).scale.set(.013, .006, .013);
  } else if (acc === 'beanie') {
    /* knitted, not a helmet (the person, 11-30: "it's like a helmet, not Beanie"): sitting higher, its crown standing up soft
       and a little back off the head, and a thick cuff turned up round it */
    var bm = M(k.innerC, { map: ribTex, bumpMap: ribTex, bumpScale: .02, side: THREE.DoubleSide });
    add(hatGeo('beanie4', .2, .1, -.04, .02, .01, 0, { peak: .05, taper: .16, slouch: .03 }), bm, 0, 0, 0, o.head);
    add(hatGeo('beanieCuff4', .2, .1, -.04, .021, .01, .34, { fold: .015 }), M(shade(k.innerC, .9), { map: ribTex, bumpMap: ribTex, bumpScale: .02, side: THREE.DoubleSide }), 0, 0, 0, o.head);
  } else if (acc === 'scarf') {
    /* under dungarees the second colour is the tee at the neck: a scarf there in a third */
    var sc = k.innerC;
    if (lk.fit === 'overalls') { var third = INNERS.filter(function (c) { return !near(c, lk.inner) && !near(c, lk.coat); })[0]; sc = soft(third == null ? 0xe4dac4 : third, .1); }
    var sm = M(sc, { map: ribTex, bumpMap: ribTex, bumpScale: .02 }), puff = lk.fit === 'puffer';
    var roll = add(once('scarfRoll', function () { return new THREE.TorusGeometry(.097, .037, 10, 36); }), sm, 0, .458, 0, o.body);
    roll.rotation.x = Math.PI / 2 - .1; roll.scale.set(1, .84, 1);
    /* filled in, so from above it is wound round the neck, not a ring with the shoulders showing through it */
    add(k.S.lump, sm, 0, .468, 0, o.body).scale.set(.082, .024, .068);
    /* the ends: the longer one over the shorter, both clear of the clothes' buttons and pockets */
    var zf = function (lift) { return function (y, x) { return (puff ? puffFront(y, x) : frontZ(y, x)) + lift; }; };
    add(once('scarfEndB' + puff, function () { return laid([[-.075, .275], [-.022, .268], [-.07, .44], [-.016, .44]], .01, .006, { z: zf(.012), nu: 6, nv: 12 }); }), M(shade(sc, .9), { map: ribTex, bumpMap: ribTex, bumpScale: .02 }), 0, 0, 0, o.body);
    add(once('scarfEndA' + puff, function () { return laid([[-.098, .215], [-.04, .222], [-.09, .44], [-.036, .44]], .011, .006, { z: zf(.02), nu: 6, nv: 14 }); }), sm, 0, 0, 0, o.body);
  }
}

/* the new styles' parts past the shell: long hair's curtain down the back and its two locks over the
   ears, onto the shoulders; two buns; a quiff swept up in front */
function hairMore(o, style, hatted, dm, k) {
  var add = k.add, S = k.S, mh = k.hair;
  if (style === 5) {
    /* the curtain: behind the neck and down over the back of the shoulders (further back on a deeper body), a little
       wider at its ends; the locks fall each side of the face, over the ears */
    var cz = -.098 - (dm.d - 1) * .1;
    var cur = add(once('longCurtain', function () {
      return clay(.104, .13, .03, 3, 20, 16, function (v) { var t = clamp(-v.y / .13, 0, 1); v.x *= 1 + .14 * t; v.z -= .03 * (1 - Math.abs(v.x) / .12) * Math.max(0, v.y / .13); });
    }), mh, 0, -.12, cz, o.head);
    cur.rotation.x = .1;
    [-1, 1].forEach(function (sd) {
      var lock = add(once('longLock', function () { return clay(.024, .1, .036, 2.6, 12, 12, function (v) { v.z += .012 * Math.max(0, -v.y / .1); }); }), mh, sd * (.103 + (dm.w - 1) * .05), -.09, -.012, o.head);
      lock.rotation.z = sd * .1;
    });
  } else if (style === 7 && !hatted) {
    /* two buns, high at the back of each side, tied in the second colour */
    [-1, 1].forEach(function (sd) {
      var b = add(S.lump, mh, sd * .082, .104, -.026, o.head); b.scale.set(.047, .045, .046);
      var tie = add(once('bunTie', function () { return new THREE.TorusGeometry(.028, .007, 6, 14); }), k.inner, sd * .066, .086, -.022, o.head);
      tie.rotation.set(Math.PI / 2 + .3, 0, sd * -.75);
    });
  } else if (style === 8 && !hatted) {
    /* a quiff: up from the hairline and a little forward, swept to one side */
    var q = add(S.lump, mh, .012, .108, .044, o.head); q.scale.set(.074, .036, .066); q.rotation.set(-.42, .15, -.14);
    var q2 = add(S.lump, mh, .004, .118, -.008, o.head); q2.scale.set(.08, .026, .07); q2.rotation.set(-.12, 0, -.06);
  }
}

/* what they wear, over the body: its collar, its fastening, its pockets and its hem */
function dress(body, lk, k) {
  var add = k.add, S = k.S, M = k.M;
  var fit = lk.fit;
  if (fit === 'jacket') {
    /* a zip jacket, as in the person's picture: a collar standing up, open at the zip; a jumper under it in the second
       colour; two flap pockets; a band at the hem */
    var mc = k.P(k.coatC, { side: THREE.DoubleSide });
    add(S.collar, mc, 0, 0, 0, body);
    add(S.neckRib, k.inner, 0, .452, .004, body).rotation.x = Math.PI / 2;
    add(S.hem, k.trim, 0, 0, 0, body);
    var zm = M(0x4a433d, { bumpScale: .002 });
    var zip = add(new THREE.BoxGeometry(.008, .4, .005), zm, 0, .235, frontZ(.235) + .002, body); zip.rotation.x = -.018;
    add(S.lump, zm, 0, .41, frontZ(.41) + .006, body).scale.set(.007, .013, .004);
    [-1, 1].forEach(function (sd) {
      var x = sd * .08, z = frontZ(.14, x);
      var patch = add(rbox(.064, .066, .008, .012), k.coat, x, .1, z + .001, body); patch.rotation.y = sd * .16;
      var flap = add(rbox(.07, .024, .012, .006), k.coat, x, .142, z + .004, body); flap.rotation.set(-.12, sd * .16, 0);
    });
  } else if (fit === 'hood') {
    /* a hoodie: its hood lying on the back of the shoulders, the cords, a pocket across the front, a ribbed hem */
    add(S.hood, k.plain, 0, .385, -.114, body).rotation.x = -.28;
    add(S.neckRibThin, k.trim, 0, .462, .002, body).rotation.x = Math.PI / 2;
    [-1, 1].forEach(function (sd) {
      var cord = add(new THREE.CylinderGeometry(.0045, .0045, .11, 6), k.inner, sd * .026, .405, frontZ(.405, .026) + .006, body); cord.rotation.x = -.12;
      add(S.lump, k.inner, sd * .026, .348, frontZ(.348, .026) + .008, body).scale.setScalar(.008);
    });
    add(rbox(.17, .08, .01, .018), k.coat, 0, .115, frontZ(.115) + .002, body);
    add(S.band, k.trim, 0, 0, 0, body);
  } else if (fit === 'shirt') {
    /* a shirt: a collar turned down at two points, a placket with three buttons, a pocket on the chest */
    var light = M(soft(k.coatC, .55, 0xffffff));
    var bandG = turned([[.064, .452], [.068, .488], [.074, .487], [.071, .452], [.064, .452]], 28, 3, .84);
    add(bandG, light, 0, 0, 0, body);
    [-1, 1].forEach(function (sd) { var pt = add(S.lump, light, sd * .032, .466, .066, body); pt.scale.set(.03, .007, .026); pt.rotation.set(.55, sd * .55, sd * -.3); });
    add(new THREE.BoxGeometry(.022, .4, .004), k.trim, 0, .24, frontZ(.24) + .001, body).rotation.x = -.018;
    var bm = M(soft(k.innerC, .3, 0xffffff), { roughness: .5, bumpScale: .002 });
    [.36, .27, .18].forEach(function (y) { var b = add(new THREE.CylinderGeometry(.007, .007, .004, 10), bm, 0, y, frontZ(y) + .004, body); b.rotation.x = Math.PI / 2; });
    add(rbox(.054, .058, .006, .008), k.coat, .072, .31, frontZ(.31, .072) + .001, body).rotation.y = .14;
  } else if (fit === 'knit') {
    /* a jumper: ribs round the neck and the hem, and a band across the chest in the second colour */
    add(S.neckRib, k.trim, 0, .458, .002, body).rotation.x = Math.PI / 2;
    add(S.band, k.trim, 0, 0, 0, body);
    var stripe = turned([[.1, .0], [.1, .04]].map(function (q, i) { var y = .27 + q[1]; return [bodyR(y) + .0025, y]; }), 32, BODY_P, BODY_DZ);
    add(stripe, k.inner, 0, 0, 0, body);
  } else if (fit === 'cardigan') {
    /* a cardigan, buttoned below a V: a tee under it in the second colour, a band up each side of the V and down
       the front, round the back of the neck and the hem; two pockets */
    var cb = k.P(shade(k.coatC, .86));
    add(once('cardiV', function () { return laid([[0, .3], [0, .3], [-.05, .46], [.05, .46]], .001, .002); }), k.inner, 0, 0, 0, body);
    add(once('cardiL', function () { return laid([[-.022, .292], [-.003, .302], [-.069, .456], [-.05, .462]], .006, .004, { nu: 4 }); }), cb, 0, 0, 0, body);
    add(once('cardiR', function () { return laid([[.003, .302], [.022, .292], [.05, .462], [.069, .456]], .006, .004, { nu: 4 }); }), cb, 0, 0, 0, body);
    add(once('cardiF', function () { return laid([[-.013, .006], [.013, .006], [-.013, .305], [.013, .305]], .006, .004, { nu: 4 }); }), cb, 0, 0, 0, body);
    var nb = add(once('cardiN', function () { return new THREE.TorusGeometry(.066, .008, 6, 24, Math.PI * 1.3); }), cb, 0, .456, 0, body); nb.rotation.set(Math.PI / 2, 0, Math.PI * .85);
    var cbm = M(soft(k.innerC, .35, 0xffffff), { roughness: .5, bumpScale: .002 });
    [.27, .2, .13, .06].forEach(function (y) { var b = add(S.button, cbm, 0, y, frontZ(y) + .0075, body); b.rotation.x = Math.PI / 2; });
    [-1, 1].forEach(function (sd) { var x = sd * .085; add(rbox(.062, .058, .008, .01), k.coat, x, .095, frontZ(.095, x) + .001, body).rotation.y = sd * .16; });
    add(S.band, k.trim, 0, 0, 0, body);
  } else if (fit === 'chore') {
    /* a work jacket in canvas: a corduroy collar lying flat, buttoned down the front, two big pockets and one on
       the chest, a pencil in it */
    var cc = k.P(shade(k.coatC, .78), { side: THREE.DoubleSide });
    add(once('choreL', function () { return laid([[-.07, .385], [-.008, .42], [-.08, .452], [-.02, .463]], .006, .005); }), cc, 0, 0, 0, body);
    add(once('choreR', function () { return laid([[.008, .42], [.07, .385], [.02, .463], [.08, .452]], .006, .005); }), cc, 0, 0, 0, body);
    add(S.stand, cc, 0, 0, 0, body);
    /* the button strip and the pockets laid on the body's curve: flat ones sank into it in places */
    add(once('choreStrip', function () { return laid([[-.012, .016], [.012, .016], [-.012, .416], [.012, .416]], .0035, .0025, { nu: 6, nv: 40 }); }), k.coat, 0, 0, 0, body);
    var dm = M(0x4a433d, { bumpScale: .002 });
    [.395, .305, .215, .125].forEach(function (y) { var b = add(S.button, dm, 0, y, frontZ(y) + .0055, body); b.rotation.x = Math.PI / 2; });
    [['chorePocketL', -.121, .057, .068, .076], ['chorePocketR', .053, .057, .068, .076], ['chorePocketC', .05, .273, .045, .054]].forEach(function (q) {
      var x0 = q[1], y0 = q[2], x1 = x0 + q[3], y1 = y0 + q[4];
      add(once(q[0], function () { return laid([[x0, y0], [x1, y0], [x0, y1], [x1, y1]], .005, .004, { nu: 14, nv: 14 }); }), k.coat, 0, 0, 0, body);
    });
    pencil(body, k, .078, .349, frontZ(.34, .078) + .0015, -.12);
  } else if (fit === 'puffer') {
    /* a puffer: quilted in rings (its body), a collar standing all the way up, a zip down a placket */
    var pm = k.P(k.coatC, { side: THREE.DoubleSide });
    add(S.tallCollar, pm, 0, 0, 0, body);
    var pz = M(0x4a433d, { bumpScale: .002 });
    add(once('puffZip', function () { return laid([[-.005, .03], [.005, .03], [-.005, .44], [.005, .44]], .004, .003, { z: puffFront, nu: 2, nv: 80 }); }), pz, 0, 0, 0, body);
    add(S.lump, pz, 0, .43, puffFront(.43, 0) + .008, body).scale.set(.007, .014, .004);
  } else if (fit === 'turtle') {
    /* a turtleneck: a ribbed neck rolled up high, ribs at the hem */
    add(S.turtle, k.plain, 0, 0, 0, body);
    add(S.band, k.trim, 0, 0, 0, body);
  } else if (fit === 'overalls') {
    /* dungarees over a tee: their waist all round, a bib with a pocket, a strap over each shoulder buttoned at the
       front in brass */
    var dt = clothTex('overalls', k.coatC), dn = M(0xffffff, { map: dt, bumpMap: dt, bumpScale: .006 }), dp = k.P(k.coatC);
    add(S.neckRibThin, M(shade(k.innerC, .9)), 0, .462, .002, body).rotation.x = Math.PI / 2;
    add(once('overWaist', function () {
      var sh = BODY_PROF.filter(function (q) { return q[1] < .19; }).map(function (q) { return [q[0] ? q[0] + .0035 : 0, q[1] - (q[1] < .01 ? .0035 : 0)]; });
      sh.push([bodyR(.19) + .0035, .19], [bodyR(.19) + .0005, .193]);
      return turned(sh, 32, BODY_P, BODY_DZ);
    }), dn, 0, 0, 0, body);
    add(once('overBib', function () { return laid([[-.068, .185], [.068, .185], [-.062, .358], [.062, .358]], .007, .006); }), dp, 0, 0, 0, body);
    add(rbox(.058, .048, .006, .008), dp, 0, .285, frontZ(.285) + .0085, body);
    var brass = M(0xc9a24a, { roughness: .4, metalness: .5, bumpScale: .002 });
    [-1, 1].forEach(function (sd) {
      add(once('overStrap' + sd, function () { return cord(overShoulder(sd * .05, .352, .186, .004), .0055, .024); }), dp, 0, 0, 0, body);
      var b = add(S.button, brass, sd * .05, .344, frontZ(.344, sd * .05) + .0115, body); b.rotation.x = Math.PI / 2; b.scale.set(1.2, 1, 1.2);
    });
  } else if (fit === 'apron') {
    /* an apron over a tee, the shop's own: a bib, a skirt hanging past the hem with a pocket and a pencil in it, tied
       at the back in a bow, and a strap round the back of the neck */
    var am = k.P(k.innerC, { side: THREE.DoubleSide });
    add(S.neckRibThin, k.trim, 0, .462, .002, body).rotation.x = Math.PI / 2;
    add(once('apronSkirt', function () { return laid([[-.135, -.06], [.135, -.06], [-.13, .19], [.13, .19]], .005, .006, { z: hang, nu: 16, nv: 18 }); }), am, 0, 0, 0, body);
    add(once('apronBib', function () { return laid([[-.07, .185], [.07, .185], [-.064, .37], [.064, .37]], .005, .006); }), am, 0, 0, 0, body);
    add(once('apronPocket', function () { return laid([[-.085, .005], [.085, .005], [-.085, .065], [.085, .065]], .011, .006, { z: hang, nu: 12, nv: 6 }); }), am, 0, 0, 0, body);
    add(new THREE.BoxGeometry(.0025, .058, .002), M(shade(k.innerC, .7)), .025, .035, hang(.035, .025) + .0115, body);
    pencil(body, k, .055, .078, hang(.06, .055) + .0075, .1);
    add(once('apronTie', function () {
      var c = new THREE.Vector3(0, .19, 0), pts = [];
      for (var i = 0; i <= 30; i++) { var a = lerp(1.2, TAU - 1.2, i / 30); pts.push(surf(c, new THREE.Vector3(Math.sin(a), .19, Math.cos(a)), .004)); }
      return cord(pts, .0045);
    }), am, 0, 0, 0, body);
    var zb = -frontZ(.19, 0) - .008;
    [-1, 1].forEach(function (sd) {
      var loop = add(S.lump, am, sd * .02, .192, zb, body); loop.scale.set(.021, .012, .006); loop.rotation.z = sd * .35;
      var end = add(rbox(.008, .05, .003, .0015), am, sd * .01, .155, zb + .001, body); end.rotation.z = sd * .18;
    });
    add(S.lump, am, 0, .191, zb - .002, body).scale.set(.009, .01, .007);
    add(once('apronNeck', function () {
      var pts = [], c = new THREE.Vector3(0, .38, 0);
      [.37, .395, .42, .44, .452, .458].forEach(function (y) { pts.push(new THREE.Vector3(-.064, y, frontZ(y, .064) + .004)); });
      for (var i = 0; i <= 16; i++) { var a = lerp(-Math.PI * .35, -Math.PI * 1.65, i / 16); pts.push(surf(c, new THREE.Vector3(.1 * Math.sin(a), .5, .1 * Math.cos(a)), .004)); }
      [.458, .452, .44, .42, .395, .37].forEach(function (y) { pts.push(new THREE.Vector3(.064, y, frontZ(y, .064) + .004)); });
      return cord(pts, .0045);
    }), am, 0, 0, 0, body);
  } else if (fit === 'breton') {
    /* a striped tee (its body): a light ground, stripes in its colour, and a plain rib round the neck */
    add(S.neckRibThin, M(shade(TEE, .93)), 0, .462, .002, body).rotation.x = Math.PI / 2;
  } else if (fit === 'trench') {
    /* a belted coat: lapels open over a shirt in the second colour, buttoned double down the front, a collar up at
       the back, and a belt with a buckle */
    var lm = k.P(shade(k.coatC, .93));
    add(once('trenchV', function () { return laid([[0, .29], [0, .29], [-.05, .458], [.05, .458]], .001, .002); }), k.inner, 0, 0, 0, body);
    add(once('trenchL', function () { return laid([[-.026, .288], [-.002, .29], [-.105, .41], [-.05, .458]], .006, .005); }), lm, 0, 0, 0, body);
    add(once('trenchR', function () { return laid([[.002, .29], [.026, .288], [.05, .458], [.105, .41]], .006, .005); }), lm, 0, 0, 0, body);
    add(S.stand, M(shade(k.coatC, .93), { side: THREE.DoubleSide }), 0, 0, 0, body);
    var hm = M(0x4b3b2f, { roughness: .5, bumpScale: .002 });
    [-1, 1].forEach(function (sd) { [.262, .212].forEach(function (y) { var b = add(S.button, hm, sd * .042, y, frontZ(y, sd * .042) + .0045, body); b.rotation.x = Math.PI / 2; }); });
    var bm2 = M(shade(k.coatC, .84));
    add(once('trenchBelt', function () { return turned([[bodyR(.13) + .001, .13], [bodyR(.134) + .0055, .134], [bodyR(.172) + .0055, .172], [bodyR(.176) + .001, .176]], 32, BODY_P, BODY_DZ); }), bm2, 0, 0, 0, body);
    var bz = frontZ(.153, .035) + .0085;
    add(rbox(.036, .032, .006, .004), M(0x4a443c, { roughness: .5, metalness: .3, bumpScale: .002 }), .035, .153, bz, body);
    add(rbox(.022, .019, .007, .003), bm2, .035, .153, bz + .0012, body);
  }
}
/* where an apron hangs: on the front down to the belly, then straight down, past the hem */
function hang(y, x) { return frontZ(Math.max(y, .1), x); }
/* a pencil, in a pocket */
function pencil(body, k, x, y, z, tilt) {
  var p = new THREE.Group(); p.position.set(x, y, z); p.rotation.z = tilt; body.add(p);
  k.add(k.S.pencil, k.M(0xe0b13a, { roughness: .6, bumpScale: .002 }), 0, 0, 0, p);
  k.add(k.S.tip, k.M(0xdcc19a, { roughness: .8, bumpScale: .002 }), 0, .036, 0, p);
}

/* felt's own helpers, for the wool and the stitches (felt-wool.js, felt-stitch.js): shapes, the body's surface, the
   canvas stitches, and the textures (made on the first figure) */
var K = {
  THREE: THREE, TAU: TAU, clamp: clamp, lerp: lerp, ease: ease, hash: hash, seeded: seeded, canvasTex: canvasTex,
  soft: soft, shade: shade, hexCss: hexCss, threadOf: threadOf, fibres: fibres, mottle: mottle, running: running, blanket: blanket,
  weld: weld, superPoint: superPoint, clay: clay, turned: turned, rbox: rbox, laid: laid, cord: cord, surf: surf, inside: inside, overShoulder: overShoulder,
  once: once, named: named, lumps: lumps, jaw: jaw, bodyR: bodyR, frontZ: frontZ, puffR: puffR, puffFront: puffFront, hang: hang,
  hairGeo: hairGeo, hatGeo: hatGeo, curlsOn: curlsOn, curlAt: curlAt, feltify: feltify, FELT_FRAG: FELT_FRAG,
  HAIR: HAIR, PUFF_CUTS: PUFF_CUTS, KNITS: KNITS, HATS: HATS, TEE: TEE, NEUTRAL: NEUTRAL, WOOL_GROUND: WOOL_GROUND,
  BODY_P: BODY_P, BODY_DZ: BODY_DZ, BODY_PROF: BODY_PROF, HEAD: HEAD,
  get tex() { return { grain: grainTex, strand: strandTex, rib: ribTex, trim: trimTex, woolOver: woolOver }; }
};
