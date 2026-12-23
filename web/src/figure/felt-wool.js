/* The wool, and the fuzzy outline up close: how every figure's surface is felt (figure.js calls this file).

   The person picked the felt figures on 12-04 from the felt studio (prototype/wayside-felt-studio.html, docs/ideation/100:
   "the felt is the top pick", then "just letting you know I'm picking 1,4"): layer 1, the wool, on every figure; and
   then "yes, build it with the outline up close": layer 2, the fuzzy outline, only on figures near the camera. Carried
   over from the studio's layers/surface.js.

   THE WOOL, on every figure:
   - Fibres in the surface (near only): a fibre normal map made here in code (short fibres crossing every way, some
     longer ones, and the small dimples a felting needle leaves), laid on in the figure's own space by its size in
     metres (triplanar), so every part, a pocket or a head, has fibres of the same size, with no seams or stretching
     from its uv. Far, felt's own bump.
   - A soft sheen where light grazes it (near): MeshPhysicalMaterial's sheen (r128; in Wohn r187's, sheenOf), its colour a paler wool, so lit
     edges go soft and silvery and faces stay matte; a little light let into the shade, as wool does.
   - Heathered colour (near and far): a few neighbouring fibre colours mixed in (each fibre a little warmer, cooler,
     lighter or darker than the dye, its hue turned a few degrees), and a slow mottling over a part, as carded wool
     is. Skin is a pale wool too (less heathered); hair is wool.
   THE FUZZY OUTLINE, near only (none far):
   - Shells: the part drawn again out to 7 mm, four times in one draw (instanced), cut by a fibre mask (alphaTest
     and alpha to coverage, no blending), only where the surface turns away at the silhouette (seen face on they
     would read as specks), and lit as the surface under them is: a dense short fuzz.
   - Strands: single stray fibres rooted on the surface, lying out at an angle and curling, a few millimetres to
     two and a half centimetres long, drawn a pixel wide and as see-through as they are thin (alpha to coverage,
     with the canvas's MSAA), so they never go fat; merged into one mesh for each of the figure's groups (body,
     head, each hand). A strand that would run into another part (the skin under the hair, the coat under a
     pocket) is left out.
   Neither casts a shadow (a fibre's shadow is too fine to see).

   What is made once (textures, shell geometries, materials) is marked userData.keep, so a figure taken away
   (util.js disposeTree) leaves it for everyone else. Everything a figure is made of is seeded (K.hash, K.seeded),
   never Math.random, so every screen draws the same wool. */
import * as THREE from 'three';
import { r187Params, r128Bump, swap, disp, fromDisp, liftAs } from './util.js';
import { keptWool, keepWool, codeKey } from './kept.ts';

/* ---------- small helpers ---------- */
function seedOf(K, s) { return 1 + Math.floor(K.hash(s) * 99991) * 43 + Math.floor(K.hash(s + '~') * 99991); }

/* ---------- the wool's textures (made once, shared by every world) ----------
   NRM: the fibres' normal map (512², tangent space, from a height field drawn here); HEA: the heather (R: each
   fibre's lightness, G: each fibre's hue, B: a slow mottle); FUZ: fibre ends for the shells (R). One tile is TILE
   metres of the figure */
var TILE = .085, NRM = null, HEA = null, FUZ = null;
function fibreList(K, n, w, seed, o) {
  var r = K.seeded(seed), out = [];
  for (var i = 0; i < n; i++) {
    var long = r() < (o.long || .06);
    var len = long ? o.l1 + r() * (o.l2 - o.l1) : o.l0 + r() * (o.l1 - o.l0);
    out.push({ x: r() * w, y: r() * w, a: r() * K.TAU, len: len, bend: (r() - .5) * (long ? 1.6 : .9), wd: o.w0 + r() * (o.w1 - o.w0) * (long ? .7 : 1),
      v: r(), hue: r(), hv: r(), al: r() });
  }
  return out;
}
/* a fibre stroke, drawn again across the tile's edges so it repeats */
function stroke(g, f, w, style, wd) {
  var cx = Math.cos(f.a), cy = Math.sin(f.a), l = f.len;
  var mx = f.x + cx * l * .5 - cy * l * f.bend * .3, my = f.y + cy * l * .5 + cx * l * f.bend * .3, ex = f.x + cx * l, ey = f.y + cy * l;
  g.strokeStyle = style; g.lineWidth = wd;
  for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) {
    if ((ox && Math.min(f.x, ex) > l && Math.max(f.x, ex) < w - l) || (oy && Math.min(f.y, ey) > l && Math.max(f.y, ey) < w - l)) continue;
    g.beginPath(); g.moveTo(f.x + ox * w, f.y + oy * w); g.quadraticCurveTo(mx + ox * w, my + oy * w, ex + ox * w, ey + oy * w); g.stroke();
  }
}
function canvas(w) { var c = document.createElement('canvas'); c.width = c.height = w; return c; }
function dataTex(c) {
  var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.userData = { keep: true };
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; return t;
}
function makeTextures(K) {
  if (NRM) return;
  /* kept by the browser after the first visit (FUN-306): the very pixels drawn below, put back; the key is the code
     that draws them, so a change to it draws them anew */
  var key = codeKey(makeTextures, fibreList, stroke, canvas, K.seeded, K.TAU), kept = keptWool(key);
  if (kept && kept.nrm && kept.hea && kept.fuz) { NRM = dataTex(kept.nrm); HEA = dataTex(kept.hea); FUZ = dataTex(kept.fuz); return; }
  var W = 512;
  /* the fibres: px per metre of figure = W / TILE (about 6 px a millimetre). Short ones 1.5 to 7 mm, a few longer to
     16 mm; fine, a little curved, crossing every way */
  var fib = fibreList(K, 10000, W, 7101, { l0: 12, l1: 44, l2: 110, w0: 1.2, w1: 2.4, long: .08 });
  /* the height: the felted mass first, softly lumpy where the needle packed it more or less; then fibres raised a
     little over it (a few lying lower, between), and the small dimples a felting needle leaves */
  var hc = canvas(W), hg = hc.getContext('2d'), rd = K.seeded(7102);
  hg.fillStyle = 'rgb(118,118,118)'; hg.fillRect(0, 0, W, W); hg.lineCap = 'round';
  hg.filter = 'blur(5px)';
  for (var i = 0; i < 220; i++) {
    var bx = rd() * W, by = rd() * W, br = 10 + rd() * 26, up0 = rd() < .5;
    for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) { hg.fillStyle = up0 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.07)'; hg.beginPath(); hg.arc(bx + ox * W, by + oy * W, br, 0, K.TAU); hg.fill(); }
  }
  hg.filter = 'none';
  fib.forEach(function (f) {
    var up = f.al < .8, k = up ? .07 + f.v * .12 : .05 + f.v * .07;
    stroke(hg, f, W, up ? 'rgba(255,255,255,' + k + ')' : 'rgba(0,0,0,' + k + ')', f.wd);
  });
  for (i = 0; i < 150; i++) {
    var x = rd() * W, y = rd() * W, rr = 1.2 + rd() * 1.8;
    for (ox = -1; ox <= 1; ox++) for (oy = -1; oy <= 1; oy++) {
      var gr = hg.createRadialGradient(x + ox * W, y + oy * W, 0, x + ox * W, y + oy * W, rr * 2.2);
      gr.addColorStop(0, 'rgba(0,0,0,.26)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); hg.fillStyle = gr; hg.fillRect(x + ox * W - rr * 3, y + oy * W - rr * 3, rr * 6, rr * 6);
    }
  }
  hg.filter = 'blur(.9px)'; hg.drawImage(hc, 0, 0); hg.filter = 'none';
  var h = hg.getImageData(0, 0, W, W).data, nc = canvas(W), ng = nc.getContext('2d'), nd = ng.createImageData(W, W), S = 2.4 / 255;
  var H = function (x, y) { return h[(((y + W) % W) * W + ((x + W) % W)) * 4]; };
  for (var y2 = 0; y2 < W; y2++) for (var x2 = 0; x2 < W; x2++) {
    var dx = (H(x2 + 1, y2 - 1) + 2 * H(x2 + 1, y2) + H(x2 + 1, y2 + 1) - H(x2 - 1, y2 - 1) - 2 * H(x2 - 1, y2) - H(x2 - 1, y2 + 1)) * S;
    var dy = (H(x2 - 1, y2 + 1) + 2 * H(x2, y2 + 1) + H(x2 + 1, y2 + 1) - H(x2 - 1, y2 - 1) - 2 * H(x2, y2 - 1) - H(x2 + 1, y2 - 1)) * S;
    var nx = -dx, ny = dy, nz = 1, l = Math.hypot(nx, ny, nz), j = (y2 * W + x2) * 4;
    nd.data[j] = Math.round((nx / l * .5 + .5) * 255); nd.data[j + 1] = Math.round((ny / l * .5 + .5) * 255); nd.data[j + 2] = Math.round((nz / l * .5 + .5) * 255); nd.data[j + 3] = 255;
  }
  ng.putImageData(nd, 0, 0); NRM = dataTex(nc);
  /* the heather, drawn with the same fibres: each its own lightness (R) and hue (G: most at the dye, .5; one in four
     turned a little one way or the other), opaque, so every texel belongs to some fibre; then a slow mottle (B) */
  var ec = canvas(W), eg = ec.getContext('2d');
  eg.fillStyle = 'rgb(128,128,0)'; eg.fillRect(0, 0, W, W); eg.lineCap = 'round';
  fib.forEach(function (f) {
    var lv = Math.round(128 + (f.v - .5) * 150), hv = f.hue < .74 ? 128 + Math.round((f.hv - .5) * 30) : f.hue < .87 ? Math.round(30 + f.hv * 50) : Math.round(176 + f.hv * 50);
    stroke(eg, f, W, 'rgb(' + lv + ',' + hv + ',0)', f.wd + .8);
  });
  eg.filter = 'blur(.45px)'; eg.drawImage(ec, 0, 0); eg.filter = 'none';
  var mc = canvas(W), mg = mc.getContext('2d'), rm = K.seeded(7103);
  mg.fillStyle = 'rgb(128,128,128)'; mg.fillRect(0, 0, W, W);
  for (i = 0; i < 90; i++) {
    var mx = rm() * W, my = rm() * W, mr = 40 + rm() * 110, dk = rm() < .5;
    for (ox = -1; ox <= 1; ox++) for (oy = -1; oy <= 1; oy++) {
      var g2 = mg.createRadialGradient(mx + ox * W, my + oy * W, 0, mx + ox * W, my + oy * W, mr);
      g2.addColorStop(0, dk ? 'rgba(0,0,0,.22)' : 'rgba(255,255,255,.22)'); g2.addColorStop(1, 'rgba(128,128,128,0)');
      mg.fillStyle = g2; mg.fillRect(mx + ox * W - mr, my + oy * W - mr, mr * 2, mr * 2);
    }
  }
  var ed = eg.getImageData(0, 0, W, W), md = mg.getImageData(0, 0, W, W).data;
  for (i = 0; i < W * W; i++) { ed.data[i * 4 + 2] = md[i * 4]; ed.data[i * 4 + 3] = 255; }
  eg.putImageData(ed, 0, 0); HEA = dataTex(ec);
  /* fibre ends for the shells: short, fine strokes on black (alpha in R), denser than felt's */
  var fc = canvas(256), fg = fc.getContext('2d'), rf = K.seeded(7104);
  fg.fillStyle = '#000'; fg.fillRect(0, 0, 256, 256); fg.lineCap = 'round';
  for (i = 0; i < 2600; i++) {
    var f = { x: rf() * 256, y: rf() * 256, a: rf() * K.TAU, len: 3 + rf() * 9, bend: (rf() - .5) * .8 }, v = Math.round(150 + rf() * 105);
    stroke(fg, f, 256, 'rgb(' + v + ',' + v + ',' + v + ')', .9 + rf() * .9);
  }
  FUZ = dataTex(fc);
  keepWool(key, { nrm: nc, hea: ec, fuz: fc });
}

/* ---------- the wool's shader ---------- */
var FELT_VERT_HEAD = 'varying vec3 vFeltP;\nvarying vec3 vFeltN;\n';
/* the figure's own space in metres: its position and normal with the model's scale taken in (a bun is a ball
   scaled small; its fibres are the same size as the head's) */
var FELT_VERT_POS = '{ vec3 fs = vec3(length(modelViewMatrix[0].xyz), length(modelViewMatrix[1].xyz), length(modelViewMatrix[2].xyz));\n' +
  '  vFeltP = transformed * fs; vFeltN = objectNormal / fs; }\n';
var FELT_FRAG_HEAD = 'varying vec3 vFeltP;\nvarying vec3 vFeltN;\nuniform mat4 modelViewMatrix;\nuniform sampler2D feltNrm;\nuniform sampler2D feltHea;\n' +
  'uniform vec4 feltK;\nuniform vec4 feltL;\n' +
  'vec3 feltW(vec3 n) { vec3 w = pow(abs(n), vec3(6.0)); return w / (w.x + w.y + w.z); }\n' +
  'vec2 feltMain(vec3 p, vec3 w) { return w.x > w.y && w.x > w.z ? p.zy : (w.y > w.z ? p.xz : p.xy); }\n';
/* heather: each fibre's hue turned a little (in YIQ), its lightness up or down, and a slow mottle over the part */
var FELT_HEATHER = '{ vec3 fn = normalize(vFeltN); vec3 fw = feltW(fn); vec3 fp = vFeltP * feltK.x;\n' +
  '#ifdef FELT_NEAR\n' +
  '  vec3 hh = texture2D(feltHea, fp.zy).rgb * fw.x + texture2D(feltHea, fp.xz + .31).rgb * fw.y + texture2D(feltHea, fp.xy + .67).rgb * fw.z;\n' +
  '#else\n' +
  '  vec3 hh = texture2D(feltHea, feltMain(fp, fw)).rgb;\n' +
  '#endif\n' +
  '  float lo = texture2D(feltHea, feltMain(fp, fw) * .19 + vec2(.37, .71)).b;\n' +
  '  vec3 c = diffuseColor.rgb;\n' +
  '  float Y = dot(c, vec3(.299, .587, .114)), I = dot(c, vec3(.596, -.274, -.322)), Q = dot(c, vec3(.211, -.523, .312));\n' +
  '  float an = (hh.g - .5) * 2.0 * feltK.z, ca = cos(an), sa = sin(an);\n' +
  '  vec2 iq = vec2(I * ca - Q * sa, I * sa + Q * ca) * (1.0 + (hh.g - .5) * feltK.z * .6);\n' +
  '  Y *= pow(max(1.0 + (hh.r - .5) * feltK.w + (lo - .5) * feltL.z, 0.0), 2.2);\n' +
  '  diffuseColor.rgb = max(vec3(Y + .956 * iq.x + .621 * iq.y, Y - .272 * iq.x - .647 * iq.y, Y - 1.106 * iq.x + 1.703 * iq.y), 0.0); }\n';
/* the fibres in the surface (near): three samples of the normal map, blended by the normal (whiteout), turned from
   the figure's metres into the view */
var FELT_FIBRE = '#ifdef FELT_NEAR\n{ vec3 fn = normalize(vFeltN) * faceDirection; vec3 fw = feltW(fn); vec3 fp = vFeltP * feltK.x;\n' +
  '  vec3 tx = texture2D(feltNrm, fp.zy).xyz * 2.0 - 1.0, ty = texture2D(feltNrm, fp.xz + .31).xyz * 2.0 - 1.0, tz = texture2D(feltNrm, fp.xy + .67).xyz * 2.0 - 1.0;\n' +
  '  tx.xy *= feltK.y; ty.xy *= feltK.y; tz.xy *= feltK.y;\n' +
  '  tx = vec3(tx.xy + fn.zy, abs(tx.z) * fn.x); ty = vec3(ty.xy + fn.xz, abs(ty.z) * fn.y); tz = vec3(tz.xy + fn.xy, abs(tz.z) * fn.z);\n' +
  '  vec3 nO = normalize(tx.zyx * fw.x + ty.xzy * fw.y + tz.xyz * fw.z);\n' +
  '  mat3 fR = mat3(normalize(modelViewMatrix[0].xyz), normalize(modelViewMatrix[1].xyz), normalize(modelViewMatrix[2].xyz));\n' +
  '  normal = normalize(normal + fR * nO - fR * fn); }\n#endif\n';
/* the light the wool lets in: a little into the shade, more toward the edges (felt's lift, softer: the sheen does the rest) */
var FELT_LIFT = '{ vec3 fv = normalize(vViewPosition); float fz = 1.0 - clamp(abs(dot(normal, fv)), 0.0, 1.0);\n' +
  liftAs('feltL.x + feltL.y * fz * fz * fz') + '}\n#include <tonemapping_fragment>';

function woolify(m, o) {
  m.onBeforeCompile = function (sh) {
    sh.uniforms.feltNrm = { value: NRM }; sh.uniforms.feltHea = { value: HEA };
    sh.uniforms.feltK = { value: new THREE.Vector4(1 / TILE, o.bump, o.hue, o.light) };
    sh.uniforms.feltL = { value: new THREE.Vector4(o.fill, o.edge, o.mottle, 0) };
    var W = 'wool';
    sh.vertexShader = swap(swap(sh.vertexShader, '#include <common>', '#include <common>\n' + FELT_VERT_HEAD, W),
      '#include <begin_vertex>', '#include <begin_vertex>\n' + FELT_VERT_POS, W);
    r128Bump(sh);
    var f = sh.fragmentShader;
    f = swap(f, '#include <common>', '#include <common>\n' + FELT_FRAG_HEAD, W);
    f = swap(f, '#include <color_fragment>', '#include <color_fragment>\n' + FELT_HEATHER, W);
    f = swap(f, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FELT_FIBRE, W);
    f = swap(f, '#include <tonemapping_fragment>', FELT_LIFT, W);
    sh.fragmentShader = (o.near ? '#define FELT_NEAR\n' : '') + f;
  };
  m.customProgramCacheKey = function () { return 'feltwool' + (o.near ? 'N' : 'F'); };
  return m;
}

/* (r187) r128's sheen was one colour (and it took the place of the surface's gloss, with the surface's roughness);
   r187's is an amount, a colour and its own roughness, over the gloss. So: all of it, in that colour, at the wool's
   roughness, and no gloss under it (specularIntensity 0), fully matte as before */
function sheenOf(p, colour) {
  p.sheen = 1; p.sheenColor = colour; p.sheenRoughness = p.roughness == null ? .6 : p.roughness; p.specularIntensity = 0;
  return p;
}

/* felt's grain, as a number: its mean, so a part that drops it (near: the fibres here take its place) keeps its tone */
var GRAIN_MEAN = null;
function grainMean(t) {
  if (GRAIN_MEAN != null) return GRAIN_MEAN;
  try {
    var c = t.image, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, s = 0;
    for (var i = 0; i < d.length; i += 4) s += d[i];
    GRAIN_MEAN = s / (d.length / 4) / 255;
  } catch (e) { GRAIN_MEAN = .87; }
  return GRAIN_MEAN;
}

/* how each use takes the wool: fibre bump, hue turn (radians), fibre lightness, mottle */
var USE = {
  coat: { bump: .4, hue: .26, light: .32, mottle: .16 },
  patch: { bump: .4, hue: .26, light: .32, mottle: .12 },
  plain: { bump: .4, hue: .26, light: .32, mottle: .16 },
  inner: { bump: .4, hue: .26, light: .32, mottle: .16 },
  trim: { bump: .34, hue: .22, light: .26, mottle: .1 },
  skin: { bump: .26, hue: .1, light: .17, mottle: .12 },
  hair: { bump: .3, hue: .26, light: .3, mottle: .14 },
  detail: { bump: .34, hue: .18, light: .22, mottle: .1 }
};

/* ---------- what figure.js calls ---------- */

/* the wool's own textures (the fibres, the heather, the fibre ends), made once; and felt's grain read for its tone.
   T: felt's textures ({ grain, ... }), kept as they are (the cloth and hair still use them) */
export function textures(T, info) {
  makeTextures(info.K);
  if (T.grain) grainMean(T.grain);
}

/* a material: near, wool with fibres and a sheen (MeshPhysicalMaterial); far, felt's own with the heather; null (a
   ghost's) for felt's own */
export function material(params, info) {
  if (info.ghost) return null;
  makeTextures(info.K);
  var K = info.K, near = info.detail === 'near', u = USE[info.use] || USE.detail, p = Object.assign({}, params), tex = K.tex;
  var o = { near: near, bump: u.bump, hue: u.hue, light: u.light, mottle: u.mottle, fill: .05, edge: near ? .14 : .3 };
  var m;
  if (near) {
    /* felt's grain was the fibres, laid on by uv: the fibres here take its place, the tone kept */
    if (p.map && p.map === tex.grain) { p.map = null; p.color = fromDisp(disp(p.color).multiplyScalar(grainMean(tex.grain))); }
    if (p.bumpMap && p.bumpMap === tex.grain) p.bumpMap = null;
    /* hair keeps its locks' bump, a little softer, the fibres over it */
    if (p.bumpMap) p.bumpScale = (p.bumpScale || .003) * (info.use === 'hair' ? .75 : .85);
    var wc = disp(info.colour == null ? 0xdddddd : info.colour);
    p.roughness = .6; p.metalness = 0;
    sheenOf(p, fromDisp(wc.clone().lerp(disp(0xffffff), .45).multiplyScalar(info.use === 'skin' ? .5 : .62)));
    m = new THREE.MeshPhysicalMaterial(r187Params(p));
  } else {
    m = new THREE.MeshStandardMaterial(r187Params(p));
  }
  m.userData.feltWool = info.colour; m.userData.feltUse = info.use;
  return woolify(m, o);
}

/* the wool over a cloth's canvas: near, lighter than felt's (the fibres are in the shader now), the tone kept; far,
   felt's own */
export function cloth(g, ctx) {
  /* felt's blurred patterns fade at the canvas's edges, which meet at the back (a pale line): the edge strips taken
     again from 24 px in, a whole repeat of every pattern, so it runs on across the wrap */
  if (ctx.w >= 96) { g.drawImage(g.canvas, 24, 0, 6, ctx.h, 0, 0, 6, ctx.h); g.drawImage(g.canvas, ctx.w - 30, 0, 6, ctx.h, ctx.w - 6, 0, 6, ctx.h); }
  if (ctx.detail !== 'near') return ctx.defaults();
  wash(g, ctx.w, ctx.h, ctx.woolOver, ctx.K);
}
export function patch(g, ctx) {
  if (ctx.detail !== 'near') return ctx.defaults();
  wash(g, ctx.w, ctx.h, ctx.woolOver, ctx.K);
}
function wash(g, w, h, over, K) {
  g.save(); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = .45;
  for (var tx = 0; tx < w; tx += 256) for (var ty = 0; ty < h; ty += 256) g.drawImage(over, 0, 0, 256, 256, tx, ty, Math.min(256, w), Math.min(256, h));
  /* felt's grain darkened it by multiply: the same tone, flat */
  var gm = Math.round(255 * (1 - .45 * (1 - (GRAIN_MEAN || .87))));
  g.globalCompositeOperation = 'multiply'; g.globalAlpha = 1; g.fillStyle = 'rgb(' + gm + ',' + gm + ',' + gm + ')'; g.fillRect(0, 0, w, h);
  g.restore();
}

/* ---------- the fuzzy outline ---------- */

/* shells: the mesh's geometry again, n times in one draw (instanced), each a little further out: four, near */
var SHELLS = 4;
var shellGeos = new WeakMap(), shellMats = {};
function shellGeo(geo, n) {
  var m = shellGeos.get(geo); if (!m) shellGeos.set(geo, m = {});
  if (m[n]) return m[n];
  var g = new THREE.BufferGeometry();
  /* its name and marks go with it (stuffed moves a shell by the field its mesh took: seams baked or not) */
  g.userData = Object.assign({}, geo.userData, { keep: true });
  g.index = geo.index;
  ['position', 'normal', 'uv'].forEach(function (k) { if (geo.attributes[k]) g.setAttribute(k, geo.attributes[k]); });
  /* in an order where any first few are spread from the innermost to the outermost (0, 1, then the largest gaps
     filled), so a figure over its budget draws fewer (InstancedMesh.count) and keeps the halo's reach */
  var k = new Float32Array(shellOrder(n));
  g.setAttribute('fShell', new THREE.InstancedBufferAttribute(k, 1));
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  g.boundingSphere = geo.boundingSphere.clone(); g.boundingSphere.radius += .02;
  return m[n] = g;
}
function shellOrder(n) {
  if (n === 1) return [.5];
  var all = [], out = [0, n - 1], i;
  for (i = 1; i < n - 1; i++) all.push(i);
  while (all.length) {
    var best = 0, bd = -1;
    all.forEach(function (c, j) { var d = Math.min.apply(null, out.map(function (o) { return Math.abs(o - c); })); if (d > bd) { bd = d; best = j; } });
    out.push(all.splice(best, 1)[0]);
  }
  return out.map(function (x) { return x / (n - 1); });
}
/* lit as the surface under them is (so they never read as specks of another shade): the wool's sheen and its lift */
function shellMat(colour) {
  var key = String(colour);
  if (shellMats[key]) return shellMats[key];
  var p = { color: fromDisp(disp(colour).multiplyScalar(.93)), roughness: .6, metalness: 0, alphaTest: .5, alphaToCoverage: true };
  sheenOf(p, fromDisp(disp(colour).lerp(disp(0xffffff), .45).multiplyScalar(.6)));
  var m = new THREE.MeshPhysicalMaterial(p), lift = '0.05 + 0.14 * fz * fz * fz';
  m.userData.keep = true;
  m.onBeforeCompile = function (sh) {
    sh.uniforms.feltFuz = { value: FUZ }; sh.uniforms.feltHea = { value: HEA };
    /* out to 7 mm (the outer shells sparser) */
    sh.uniforms.feltOff = { value: new THREE.Vector2(.0012, .0085) };
    var W = 'shells', v = sh.vertexShader, f = sh.fragmentShader;
    v = swap(v, '#include <common>', '#include <common>\nattribute float fShell;\nvarying float vShell;\nvarying float vShellUp;\nuniform vec2 feltOff;\n' + FELT_VERT_HEAD, W);
    v = swap(v, '#include <begin_vertex>', '#include <begin_vertex>\n' + FELT_VERT_POS + 'vShell = fShell;\nvShellUp = smoothstep(-0.8, -0.4, normalize(mat3(modelMatrix) * objectNormal).y);\n', W);
    /* (each shell pushed out along its normal; the instance matrices are all the identity) */
    v = swap(v, '#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);\n' +
      'mvPosition.xyz += normalize(normalMatrix * objectNormal) * mix(feltOff.x, feltOff.y, fShell);\ngl_Position = projectionMatrix * mvPosition;\n', W);
    f = swap(f, '#include <common>', '#include <common>\nvarying float vShell;\nvarying float vShellUp;\nvarying vec3 vFeltP;\nvarying vec3 vFeltN;\nuniform sampler2D feltFuz;\nuniform sampler2D feltHea;\n' +
      'vec2 feltMain(vec3 p, vec3 w) { return w.x > w.y && w.x > w.z ? p.zy : (w.y > w.z ? p.xz : p.xy); }\n', W);
    /* (r128's alpha test: cut at .5, the alpha kept as it is for the coverage; r187's, with alpha to coverage, makes
       it a hard edge at .5, every shell fibre solid) */
    f = swap(f, '#include <alphatest_fragment>',
      '{ vec3 fn = abs(normalize(vFeltN)); vec2 fu = feltMain(vFeltP * ' + (1 / (TILE * .7)).toFixed(3) + ', fn) + vShell * vec2(.137, .291);\n' +
      '  float fm = texture2D(feltFuz, fu).r;\n' +
      '  float edge = smoothstep(0.36, 0.86, 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))));\n' +
      '  diffuseColor.a = fm * edge * (1.7 - 0.65 * vShell) * vShellUp;\n' +
      '  diffuseColor.rgb *= 0.92 + 0.2 * texture2D(feltHea, fu * 1.7).r; }\nif (diffuseColor.a < alphaTest) discard;\n' + THIN, W);
    f = swap(f, '#include <tonemapping_fragment>', '{ float fz = 1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0);\n' +
      liftAs(lift) + '}\n#include <tonemapping_fragment>', W);
    sh.vertexShader = v; sh.fragmentShader = f;
  };
  m.customProgramCacheKey = function () { return 'feltshell'; };
  return shellMats[key] = blendOver(m);
}
/* no shadow from a fibre */
function noShadow(x) { x.castShadow = false; x.receiveShadow = true; return x; }
/* A fibre's alpha is how much of a pixel it covers (alpha to coverage), never how see-through the picture is. The
   shop's canvas is see-through (alpha: true, cleared to nothing), so a fibre writing its alpha (under 1) into it let
   the page behind show through every fibre: a frost of pale specks round every near figure, magenta over a magenta
   page (the felt review, 12-04). So the colour is blended over what is there, and the alpha only ever added to: over
   the scene the canvas stays opaque; over nothing (the door's figure, your menu's picture) it comes out
   premultiplied, as the browser composites it. Coverage and the blend each thin a fibre, so the alpha a fibre gives
   is the square root of its share (felt studio's density kept). Blended, they are drawn after every surface (shells'
   and strands' renderOrder), so what they blend over is what is behind them */
function blendOver(m) {
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  return m;
}
var THIN = '\ndiffuseColor.a = sqrt(clamp(diffuseColor.a, 0.0, 1.0));\n';

/* which meshes take strands (the rest of the parts too, not only the big ones felt gave a fuzzy skin), and how many */
var NO_STRANDS = { button: 1, pencil: 1, tip: 1, BoxGeometry: 1, CylinderGeometry: 1, bunTie: 1, TorusGeometry: 1, puffZip: 1, ear: 0 };
function strandWool(mesh, info) {
  var m = info.material;
  if (info.colour != null) return info.colour;
  if (m && m.userData && m.userData.feltWool != null && m.userData.feltUse !== 'detail') return m.userData.feltWool;
  if (m && m.userData && m.userData.feltUse === 'detail' && info.part === 'acc') return m.userData.feltWool;
  /* a material not the wool's own (a ghost's): its colour; a cloth's is under its map */
  if (!m || !m.color) return null;
  if (m.map && m.color.getHex() === 0xffffff) return avgOf(m.map);
  return m.color.getHex();
}
var avgs = {};
function avgOf(t) {
  if (avgs[t.uuid] != null) return avgs[t.uuid];
  try {
    var c = t.image, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, r = 0, g = 0, b = 0, n = 0;
    for (var i = 0; i < d.length; i += 16) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
    return avgs[t.uuid] = (Math.round(r / n) << 16) | (Math.round(g / n) << 8) | Math.round(b / n);
  } catch (e) { return avgs[t.uuid] = 0xcccccc; }
}

/* a mesh just added to a figure: near, its shells (where figure.js gives it a fuzz colour, the larger parts), and
   marked for strands (made last, in figure(), where the whole figure is known); far, nothing */
export function outline(mesh, info, detail) {
  if (detail !== 'near') return null;
  var name = info.geo && info.geo.userData && info.geo.userData.name || info.geo.type;
  if (info.part !== 'phones' && !(NO_STRANDS[name] === 1)) {
    var wc = strandWool(mesh, info);
    if (wc != null) mesh.userData.feltStrands = { colour: wc, k: info.colour != null ? 1 : .7 };
  }
  if (info.colour == null) return null;
  makeTextures(info.K);
  var n = SHELLS;
  var sh = new THREE.InstancedMesh(shellGeo(info.geo, n), shellMat(info.colour), n);
  var id = new THREE.Matrix4(); for (var i = 0; i < n; i++) sh.setMatrixAt(i, id);
  sh.frustumCulled = false; sh.renderOrder = 1;
  sh.name = 'felt-shells';
  return noShadow(sh);
}

/* ---------- strands ---------- */

var strandMat = null, RES = { value: new THREE.Vector2(1200, 800) }, SZ = new THREE.Vector2();
function getStrandMat() {
  if (strandMat) return strandMat;
  /* both sides: a strand faces the camera however it is drawn, and on a mirrored part (the left mitten) three.js
     would turn its winding round */
  strandMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, alphaToCoverage: true, side: THREE.DoubleSide });
  strandMat.userData.keep = true;
  strandMat.onBeforeCompile = function (sh) {
    sh.uniforms.feltRes = RES;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 fDir;\nattribute float fT;\nattribute float fSide;\nuniform vec2 feltRes;\nvarying float vFT;\nvarying float vFA;\n')
      .replace('#include <project_vertex>',
        'vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);\n' +
        '{ vec3 td = normalize(mat3(modelViewMatrix) * fDir); vec3 cr = cross(td, normalize(-mvPosition.xyz)); float cl = length(cr);\n' +
        '  vec3 sd = cl > 1e-5 ? cr / cl : vec3(1.0, 0.0, 0.0);\n' +
        '  float px = -mvPosition.z * 2.0 / (projectionMatrix[1][1] * feltRes.y);\n' +
        /* a wool fibre at this scale: .3 mm, tapering; never under .8 of a pixel (it thins by coverage, MSAA) */
        '  float real = 0.00028 * (1.0 - 0.5 * fT), w = max(real, px);\n' +
        '  vFA = clamp(real / px, 0.0, 1.0);\n' +
        /* the halo is at the silhouette: a strand whose root faces the camera fades out (seen end on it is a speck on
           the face), and one hanging off a face that looks down (a hem's underside) is left out too */
        '  vec3 rn = normalize(normalMatrix * objectNormal); float rim = 1.0 - abs(dot(rn, normalize(-mvPosition.xyz)));\n' +
        '  vFA *= smoothstep(0.18, 0.62, rim) * smoothstep(-0.8, -0.4, normalize(mat3(modelMatrix) * objectNormal).y);\n' +
        '  mvPosition.xyz += sd * fSide * w * 0.5; vFT = fT; }\n' +
        'gl_Position = projectionMatrix * mvPosition;\n');
    /* a fibre thinner than a pixel is drawn a pixel wide and as see-through as it is thin: alpha to coverage, so with
       the canvas's MSAA it covers that share of the pixel, with no blending and no sorting */
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFT;\nvarying float vFA;\n')
      .replace('#include <alphatest_fragment>', 'diffuseColor.a = vFA;\n#include <alphatest_fragment>' + THIN)
      .replace('#include <tonemapping_fragment>', liftAs('0.06 + 0.2 * vFT') + '#include <tonemapping_fragment>');
  };
  strandMat.customProgramCacheKey = function () { return 'feltstrand'; };
  blendOver(strandMat);
  return strandMat;
}

/* the parts a strand may run into: every visible mesh of the group (not fibres), as world-space triangles */
function targetsOf(group) {
  var out = [];
  group.traverseVisible(function (x) {
    if (!x.isMesh || x.userData.fuzz || x.isInstancedMesh) return;
    var g = x.geometry, pos = g.attributes.position; if (!pos) return;
    var idx = g.index ? g.index.array : null, n = idx ? idx.length : pos.count, tri = new Float32Array(n * 3), v = new THREE.Vector3();
    for (var i = 0; i < n; i++) { v.fromBufferAttribute(pos, idx ? idx[i] : i).applyMatrix4(x.matrixWorld); tri[i * 3] = v.x; tri[i * 3 + 1] = v.y; tri[i * 3 + 2] = v.z; }
    var bs = new THREE.Sphere(); bs.setFromPoints((function () { var a = []; for (var j = 0; j < n; j += Math.max(1, Math.floor(n / 300))) a.push(new THREE.Vector3(tri[j * 3], tri[j * 3 + 1], tri[j * 3 + 2])); return a; })());
    bs.radius += .004;
    out.push({ mesh: x, tri: tri, bs: bs, grid: gridOf(tri), seen: new Uint32Array(n / 3) });
  });
  return out;
}
/* (app) the triangles of a part in a grid of small cells, so a strand (at most a few cells long) is tested only
   against the triangles in the cells it passes through, not every one of the part's: the same answers, a near build
   about ten times sooner (it was most of a near build's time: ~55 ms a figure on a laptop) */
var CELL = .012, QUERY = 0;
function cellKey(x, y, z) { return (x + 512) + 1024 * ((y + 512) + 1024 * (z + 512)); }
function gridOf(tri) {
  var g = new Map(), n = tri.length / 9, F = Math.floor;
  for (var t = 0; t < n; t++) {
    var i = t * 9;
    var x0 = F(Math.min(tri[i], tri[i + 3], tri[i + 6]) / CELL), x1 = F(Math.max(tri[i], tri[i + 3], tri[i + 6]) / CELL);
    var y0 = F(Math.min(tri[i + 1], tri[i + 4], tri[i + 7]) / CELL), y1 = F(Math.max(tri[i + 1], tri[i + 4], tri[i + 7]) / CELL);
    var z0 = F(Math.min(tri[i + 2], tri[i + 5], tri[i + 8]) / CELL), z1 = F(Math.max(tri[i + 2], tri[i + 5], tri[i + 8]) / CELL);
    for (var x = x0; x <= x1; x++) for (var y = y0; y <= y1; y++) for (var z = z0; z <= z1; z++) {
      var k = cellKey(x, y, z), l = g.get(k); if (!l) g.set(k, l = []); l.push(i);
    }
  }
  return g;
}
/* does the segment from o along d (unit) for len hit any of them (but skip)? two-sided Möller-Trumbore, over the
   triangles in the cells round the segment */
function hits(ts, skip, o, d, len) {
  var F = Math.floor, ex = o.x + d.x * len, ey = o.y + d.y * len, ez = o.z + d.z * len;
  var cx0 = F(Math.min(o.x, ex) / CELL), cx1 = F(Math.max(o.x, ex) / CELL), cy0 = F(Math.min(o.y, ey) / CELL), cy1 = F(Math.max(o.y, ey) / CELL), cz0 = F(Math.min(o.z, ez) / CELL), cz1 = F(Math.max(o.z, ez) / CELL);
  for (var k = 0; k < ts.length; k++) {
    var t = ts[k]; if (t.mesh === skip) continue;
    var c = t.bs.center, cx = c.x - o.x, cy = c.y - o.y, cz = c.z - o.z, along = cx * d.x + cy * d.y + cz * d.z;
    along = Math.max(0, Math.min(len, along));
    var qx = o.x + d.x * along - c.x, qy = o.y + d.y * along - c.y, qz = o.z + d.z * along - c.z;
    if (qx * qx + qy * qy + qz * qz > t.bs.radius * t.bs.radius) continue;
    var a = t.tri, q = ++QUERY;
    for (var gx = cx0; gx <= cx1; gx++) for (var gy = cy0; gy <= cy1; gy++) for (var gz = cz0; gz <= cz1; gz++) {
      var cell = t.grid.get(cellKey(gx, gy, gz)); if (!cell) continue;
      for (var ci = 0; ci < cell.length; ci++) {
      var i = cell[ci];
      if (t.seen[i / 9] === q) continue;
      t.seen[i / 9] = q;
      var e1x = a[i + 3] - a[i], e1y = a[i + 4] - a[i + 1], e1z = a[i + 5] - a[i + 2], e2x = a[i + 6] - a[i], e2y = a[i + 7] - a[i + 1], e2z = a[i + 8] - a[i + 2];
      var px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-12 && det < 1e-12) continue;
      var inv = 1 / det, sx = o.x - a[i], sy = o.y - a[i + 1], sz = o.z - a[i + 2], u = (sx * px + sy * py + sz * pz) * inv;
      if (u < 0 || u > 1) continue;
      var qx2 = sy * e1z - sz * e1y, qy2 = sz * e1x - sx * e1z, qz2 = sx * e1y - sy * e1x, vv = (d.x * qx2 + d.y * qy2 + d.z * qz2) * inv;
      if (vv < 0 || u + vv > 1) continue;
      var tt = (e2x * qx2 + e2y * qy2 + e2z * qz2) * inv;
      if (tt > 0 && tt < len) return true;
      }
    }
  }
  return false;
}

/* strands per square metre of wool (near), and their make */
var DENSITY = 2600, SEGS = 4, LONG = 1.3;
/* at most this many strands on a figure (a curly-haired figure in a puffer and a beanie has twice the wool of one in a
   breton): over it, every part's share is scaled down */
var STRAND_MAX = 2400;
function woolArea(group) {
  var tot = 0, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  group.traverseVisible(function (x) {
    if (!x.isMesh || x.userData.fuzz || !x.userData.feltStrands) return;
    var g = x.geometry, pos = g.attributes.position, idx = g.index ? g.index.array : null, cnt = idx ? idx.length / 3 : pos.count / 3, vi = function (k) { return idx ? idx[k] : k; };
    for (var f = 0; f < cnt; f++) {
      a.fromBufferAttribute(pos, vi(f * 3)).applyMatrix4(x.matrixWorld); b.fromBufferAttribute(pos, vi(f * 3 + 1)).applyMatrix4(x.matrixWorld); c.fromBufferAttribute(pos, vi(f * 3 + 2)).applyMatrix4(x.matrixWorld);
      tot += b.sub(a).cross(c.sub(a)).length() * .5 * x.userData.feltStrands.k;
    }
  });
  return tot;
}
function strandsOn(group, K, seedKey, scale) {
  var srcs = [];
  group.traverseVisible(function (x) { if (x.isMesh && !x.userData.fuzz && x.userData.feltStrands) srcs.push(x); });
  if (!srcs.length) return null;
  var ts = targetsOf(group), inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), nInv = new THREE.Matrix3().getNormalMatrix(inv);
  var P = [], N = [], D = [], T = [], SD = [], CO = [], I = [];
  var a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), na = new THREE.Vector3(), nb = new THREE.Vector3(), nc = new THREE.Vector3();
  var p = new THREE.Vector3(), n = new THREE.Vector3(), t1 = new THREE.Vector3(), dir = new THREE.Vector3(), ax = new THREE.Vector3(), q = new THREE.Quaternion(), tip = new THREE.Vector3(), chord = new THREE.Vector3();
  var pts = [], dirs = [];
  for (var s = 0; s < 6; s++) { pts.push(new THREE.Vector3()); dirs.push(new THREE.Vector3()); }
  srcs.forEach(function (x, si) {
    var g = x.geometry, pos = g.attributes.position, nrm = g.attributes.normal, idx = g.index ? g.index.array : null, cnt = idx ? idx.length / 3 : pos.count / 3;
    var nm = new THREE.Matrix3().getNormalMatrix(x.matrixWorld), cum = new Float64Array(cnt), tot = 0;
    var vi = function (k) { return idx ? idx[k] : k; };
    for (var f = 0; f < cnt; f++) {
      a.fromBufferAttribute(pos, vi(f * 3)).applyMatrix4(x.matrixWorld); b.fromBufferAttribute(pos, vi(f * 3 + 1)).applyMatrix4(x.matrixWorld); c.fromBufferAttribute(pos, vi(f * 3 + 2)).applyMatrix4(x.matrixWorld);
      tot += b.sub(a).cross(c.sub(a)).length() * .5; cum[f] = tot;
    }
    var fs = x.userData.feltStrands, want = tot * DENSITY * fs.k * (scale == null ? 1 : scale);
    var r = K.seeded(seedOf(K, seedKey + ':' + si + ':' + (g.userData.name || g.type) + ':' + x.userData.part));
    var count = Math.floor(want) + (r() < want - Math.floor(want) ? 1 : 0);
    var base = disp(fs.colour);
    for (var j = 0; j < count; j++) {
      /* a point on the surface, by area */
      var at = r() * tot, lo = 0, hi = cnt - 1;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (cum[mid] < at) lo = mid + 1; else hi = mid; }
      var u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
      a.fromBufferAttribute(pos, vi(lo * 3)); b.fromBufferAttribute(pos, vi(lo * 3 + 1)); c.fromBufferAttribute(pos, vi(lo * 3 + 2));
      p.copy(a).multiplyScalar(1 - u - v).addScaledVector(b, u).addScaledVector(c, v).applyMatrix4(x.matrixWorld);
      if (nrm) { na.fromBufferAttribute(nrm, vi(lo * 3)); nb.fromBufferAttribute(nrm, vi(lo * 3 + 1)); nc.fromBufferAttribute(nrm, vi(lo * 3 + 2)); n.copy(na).multiplyScalar(1 - u - v).addScaledVector(nb, u).addScaledVector(nc, v).applyMatrix3(nm).normalize(); }
      else n.set(0, 1, 0);
      /* its length: most short, some longer, a few long and curling */
      var lr = r(), len = LONG * (lr < .72 ? .0025 + .0055 * r() : lr < .96 ? .008 + .008 * r() : .016 + .01 * r());
      var tilt = .7 + .75 * r(), spin = r() * K.TAU, curl = (r() - .5) * (1.6 + len * 90), shadeK = .84 + r() * .12 + (r() < .1 ? .1 : 0);
      /* a direction along the surface, then out from it by tilt */
      t1.set(Math.abs(n.y) < .9 ? 0 : 1, Math.abs(n.y) < .9 ? 1 : 0, 0).cross(n).normalize().applyAxisAngle(n, spin);
      dir.copy(n).multiplyScalar(Math.cos(tilt)).addScaledVector(t1, Math.sin(tilt)).normalize();
      ax.crossVectors(dir, n); if (ax.lengthSq() < 1e-8) ax.copy(t1); ax.normalize();
      if (r() < .5) ax.negate();
      q.setFromAxisAngle(ax, curl / SEGS);
      pts[0].copy(p).addScaledVector(n, -.0008); dirs[0].copy(dir);
      for (var k = 1; k <= SEGS; k++) {
        dirs[k].copy(dirs[k - 1]).applyQuaternion(q);
        var up = dirs[k].dot(n); if (up < .12) dirs[k].addScaledVector(n, .12 - up).normalize();
        pts[k].copy(pts[k - 1]).addScaledVector(dirs[k - 1], len / SEGS * (k === 1 ? 1.15 : 1));
      }
      /* left out where it would run into another part */
      chord.copy(pts[SEGS]).sub(p); var cl = chord.length(); chord.divideScalar(cl || 1);
      tip.copy(p).addScaledVector(n, .0012);
      if (hits(ts, x, tip, chord, cl) || hits(ts, x, tip, n, Math.min(cl, .006))) continue;
      var col = fromDisp(base.clone().multiplyScalar(shadeK)), v0 = P.length / 3;
      for (k = 0; k <= SEGS; k++) {
        var tt = k / SEGS, dk = k < SEGS ? dirs[k] : dirs[SEGS - 1];
        b.copy(pts[k]).applyMatrix4(inv); c.copy(dk).transformDirection(inv); a.copy(n).applyMatrix3(nInv).normalize();
        for (var sd = -1; sd <= 1; sd += 2) {
          P.push(b.x, b.y, b.z); D.push(c.x, c.y, c.z); N.push(a.x, a.y, a.z); T.push(tt); SD.push(sd);
          var lift = 1 + .08 * tt; CO.push(col.r * lift, col.g * lift, col.b * lift);
        }
        if (k) { var e = v0 + (k - 1) * 2; I.push(e, e + 1, e + 2, e + 1, e + 3, e + 2); }
      }
    }
  });
  if (!I.length) return null;
  var geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(CO, 3)); geo.setAttribute('fDir', new THREE.Float32BufferAttribute(D, 3));
  geo.setAttribute('fT', new THREE.Float32BufferAttribute(T, 1)); geo.setAttribute('fSide', new THREE.Float32BufferAttribute(SD, 1));
  geo.setIndex(P.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
  geo.computeBoundingSphere(); geo.boundingSphere.radius += .04;
  var me = new THREE.Mesh(geo, getStrandMat());
  me.name = 'felt-strands'; me.userData.fuzz = true; me.userData.part = 'fibres';
  /* (blended, blendOver: drawn after every surface, or a strand drawn first takes the floor's colour behind it and
     keeps the coat from drawing there) */
  me.renderOrder = 2;
  me.onBeforeRender = function (renderer) { renderer.getDrawingBufferSize(SZ); RES.value.copy(SZ); };
  return noShadow(me);
}

/* the whole figure, last: its strands, one mesh for each group (body, head, each hand), within STRAND_MAX; and its
   shells within SHELL_MAX triangles (the largest parts draw fewer, keeping the innermost and the outermost) */
var SHELL_MAX = 36000;
export function figure(o, info) {
  if (info.detail !== 'near') return;
  var K = info.K, lk = o.look || {};
  o.root.updateMatrixWorld(true);
  var key = [lk.skin, lk.hair, lk.style, lk.fit, lk.coat, lk.inner, lk.acc, lk.build, lk.height].join('/');
  var groups = [o.body, o.head].concat(o.hands || []).filter(Boolean), area = 0;
  groups.forEach(function (gp) { area += woolArea(gp); });
  var scale = Math.min(1, STRAND_MAX / Math.max(1, area * DENSITY));
  groups.forEach(function (gp, gi) {
    var m = strandsOn(gp, K, key + ':' + gi, scale);
    if (m) gp.add(m);
  });
  var shells = [], tot = 0;
  o.root.traverse(function (x) {
    if (!x.isInstancedMesh || x.name !== 'felt-shells') return;
    var t = (x.geometry.index ? x.geometry.index.count : x.geometry.attributes.position.count) / 3;
    shells.push({ m: x, t: t }); tot += t * x.count;
  });
  shells.sort(function (a, b) { return b.t - a.t; });
  for (var floor = 3; tot > SHELL_MAX && floor >= 2; floor--) {
    for (var i = 0; i < shells.length && tot > SHELL_MAX; i++) {
      var sh = shells[i];
      if (sh.m.count > floor) { tot -= sh.t * (sh.m.count - floor); sh.m.count = floor; }
    }
  }
}
