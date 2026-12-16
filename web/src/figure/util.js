/* The small helpers the felt figure needs, from Wayside's app/src/scene/util.js (the parts figure.js, felt-wool.js,
   felt-stitch.js and lid.js use), ported to three r187; and what the port to r187 needed (at the end). */
import * as THREE from 'three';

export var TAU = Math.PI * 2;
export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
export function lerp(a, b, k) { return a + (b - a) * k; }
export function ease(k) { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }
export function hash(s) { s = String(s); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; }
/* f.fork(): another generator that goes on from where this one has got to */
export function seeded(seed) {
  var s = seed >>> 0 || 1;
  function f() { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }
  f.fork = function () { var g = seeded(1); g.at(s); return g; };
  f.at = function (v) { s = v >>> 0; return f; };
  return f;
}

/* how people look (Wayside: the colours are a toy's in clay, warm and a little muted; the owner's coat mustard over
   navy). PICK_*: what anyone can pick for themselves; their lengths are protocol.ts's FIG_N */
export var SKINS = [0xf1c9a5, 0xe3b08a, 0xc98d66, 0x9c6646, 0xf5d6bb];
export var HAIRS = [0x2b211c, 0x4a3426, 0x1d1d22, 0x7a5232, 0x3a2a3a];
export var COLOURS = [0x3f7f7a, 0xb3643f, 0x52678c, 0x8b9b72, 0x7f5670, 0xa24e3f, 0xcdb78f, 0x7d7a45, 0x6584a6, 0x5f7350, 0x8c7aa6];
export var INNERS = [0x34405a, 0x3b3936, 0xe4dac4, 0xc9953f, 0xa65a3a, 0x8e9c7a];
export var OWNER_COLOUR = 0xcf9a3e, OWNER_INNER = 0x34405a;
export var PICK_SKINS = SKINS.concat([0x7a4b33, 0x5a3a2b]);
export var PICK_HAIRS = HAIRS.concat([0xb08850, 0x9a948c, 0x8a3f28]);
export var PICK_COLOURS = COLOURS.concat([0x46474c, OWNER_COLOUR]);

/* a canvas texture: (r187) a picture of colours, so sRGB; used as a bump map too, it gets a linear twin (bumpOf) */
export function canvasTex(w, h, draw) {
  var c = document.createElement('canvas'); c.width = w; c.height = h;
  var g = c.getContext('2d'); draw(g, w, h);
  var t = new THREE.CanvasTexture(c); t.userData = { draw: draw };
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/* a canvas texture drawn again, with another drawing if given */
export function repaint(t, draw) {
  if (draw) t.userData.draw = draw;
  var c = t.image, g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); t.userData.draw(g, c.width, c.height); t.needsUpdate = true;
}

/* everything under root let go of, but what is marked userData.keep (made once and shared: the figure's shapes,
   materials and textures); a mesh wearing a counted material (figure.js counted) counts one less, and at none it goes */
export function disposeTree(root) {
  root.traverse(function (o) {
    if (o.userData.counted) { o.userData.counted.forEach(function (m) { if (--m.userData.users <= 0) m.userData.evict(); }); o.userData.counted = null; }
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose();
    var ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    ms.forEach(function (m) {
      if (m.userData.keep) return;
      ['map', 'emissiveMap'].forEach(function (k) { if (m[k] && !(m[k].userData && m[k].userData.keep)) m[k].dispose(); });
      m.dispose();
    });
  });
}

/* ---------- three r128 to r187 ----------

   - A bump map is heights, not colours: sampled from an sRGB texture it would be decoded first (the bumps steeper and
     bent). Wayside uses one canvas as both a cloth's map and its bump, so the bump gets a twin of the same picture,
     read as data (a clone shares the image; r187 uploads it again for the other colour space). */
var twins = new WeakMap();
export function bumpOf(t) {
  if (!t || !t.isTexture || t.colorSpace !== THREE.SRGBColorSpace) return t;
  var b = twins.get(t);
  if (b) return b;
  b = t.clone(); b.colorSpace = THREE.NoColorSpace; b.userData = t.userData;
  twins.set(t, b);
  t.addEventListener('dispose', function () { b.dispose(); twins.delete(t); });
  return b;
}
/* a material's params made ready for r187: its map read as sRGB, its bump map as data */
export function r187Params(p) {
  if (p.map && p.map.isTexture && p.map.colorSpace === THREE.NoColorSpace) { p.map.colorSpace = THREE.SRGBColorSpace; p.map.needsUpdate = true; }
  if (p.bumpMap) p.bumpMap = bumpOf(p.bumpMap);
  return p;
}
/* - r128's bump: the height's change per pixel over the surface's change per pixel in metres, so a bump has its slope
     in the figure's own metres, the same near or far. r187 normalizes the surface's change (to keep a bump the same
     whatever the texture's scale), which makes the slope per pixel: Wayside's bumpScales would be some 600 times too
     faint at the desk. So the figure's materials take r128's chunk back. */
var R128_BUMP = '#ifdef USE_BUMPMAP\n' +
  '  uniform sampler2D bumpMap;\n  uniform float bumpScale;\n' +
  '  vec2 dHdxy_fwd() {\n' +
  '    vec2 dSTdx = dFdx( vBumpMapUv ); vec2 dSTdy = dFdy( vBumpMapUv );\n' +
  '    float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;\n' +
  '    float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;\n' +
  '    float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;\n' +
  '    return vec2( dBx, dBy );\n  }\n' +
  '  vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {\n' +
  '    vec3 vSigmaX = dFdx( surf_pos.xyz ); vec3 vSigmaY = dFdy( surf_pos.xyz ); vec3 vN = surf_norm;\n' +
  '    vec3 R1 = cross( vSigmaY, vN ); vec3 R2 = cross( vN, vSigmaX );\n' +
  '    float fDet = dot( vSigmaX, R1 ) * faceDirection;\n' +
  '    vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );\n' +
  '    return normalize( abs( fDet ) * surf_norm - vGrad );\n  }\n' +
  '#endif\n';
export function r128Bump(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <bumpmap_pars_fragment>', R128_BUMP);
}
/* - every replace an onBeforeCompile does must find its chunk: one that doesn't is said once in the console, so a
     chunk renamed in a later three shows at once instead of the wool silently going flat */
var warned = {};
export function swap(src, from, to, who) {
  if (src.indexOf(from) < 0) { if (!warned[who + from]) { warned[who + from] = true; console.warn('felt (' + who + '): no ' + from + ' in the shader'); } return src; }
  return src.replace(from, to);
}
/* - Colours: r128 had no colour management, so Wayside's sums on colours (a coat a little dustier, a thread half as
     dark, how close two coats are) were on the colours as written, and so were the canvases drawn from them. r187
     keeps a Color in linear light. disp(c): a colour's components as written (sRGB), for those sums; dispHex(d): back
     to a hex; fromDisp(d): a Color for a material or a vertex colour, from components as written. */
export function disp(c) { return new THREE.Color().setHex(new THREE.Color(c).getHex(), THREE.LinearSRGBColorSpace); }
export function dispHex(d) { return d.getHex(THREE.LinearSRGBColorSpace); }
export function fromDisp(d) { return new THREE.Color().setRGB(d.r, d.g, d.b, THREE.SRGBColorSpace); }
/* - The light the wool lets in (Wayside: added to the colour after the light, before the output): r128 added it to
     colours as written; r187's are in linear light. So it is added as written: the colour out of the light taken back
     to sRGB-ish, the lift added there, and back. GLSL: liftAs(expr) adds diffuseColor.rgb * (expr) that way */
export function liftAs(expr) {
  return '{ vec3 fo = pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(1.0 / 2.2));\n' +
    '  fo += pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.0 / 2.2)) * (' + expr + ');\n' +
    '  gl_FragColor.rgb = pow(fo, vec3(2.2)); }\n';
}
