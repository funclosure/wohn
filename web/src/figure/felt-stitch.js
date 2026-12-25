/* Stitches and yarn: the felt figures' thread, hair and knits (figure.js calls this file).

   The person picked it on 12-04 from the felt studio (prototype/wayside-felt-studio.html, docs/ideation/100: "just letting
   you know I'm picking 1,4"): layer 4, on every figure. Carried over from the studio's layers/stitch.js.

   What it makes, by how close the figure is (info.detail):
   - near (the door, your menu's picture, and in the shop whoever is close to the camera): the stitches as real raised
     thread, twisted, sunk into the felt at each end: the side seams, yokes and plackets and the hem's blanket stitch
     on the cloth, a running stitch round every sewn-on piece (pockets, flaps, lapels, bibs, a cardigan's bands), a
     blanket stitch along the bottom of a hem band. Each dash sits exactly where felt paints it (the same layout,
     taken through the piece's own uv), and the cloth under it is pressed in, not painted. The hair in felted locks:
     each a soft tapered bundle of wool laid from the crown (or the parting, or up to the bun) to the hairline, wavy,
     with a few wisps at its end; buns coiled; a tail, a long curtain and a quiff in locks; curls as loops of yarn; a
     buzz cut only heathered. The beanie's cuff in real ribs, the scarf with a fringe at both ends. A few loose
     fibres, seeded per person: one or two on the shoulders, one standing off the hair.
   - far: textures only: the hair heathered, the knits knitted, the cap stitched; felt's own painted stitches on the
     cloth. Nothing added to draw.

   Per figure at near this adds at most three meshes (thread on the body, locks on the head, fibres on the head), each
   merged and made for that figure (disposed with it); far none. Everything is seeded from the look (K.hash,
   K.seeded), never Math.random. Faces stay blank (the person, 11-28: "no, don't add eyes"): nothing is drawn on a face;
   hair stops at its hairline. */
import * as THREE from 'three';
import { r187Params, disp, fromDisp } from './util.js';

var TAU = Math.PI * 2;
function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
function lerp(a, b, k) { return a + (b - a) * k; }
function sstep(a, b, x) { var k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }

/* ---------- the near world's surfaces: a point and its normal at (u, v) on any piece ---------- */

/* a geometry's uv as a map back onto it: (u, v) -> { p, n } in the geometry's own space, by the triangle holding that
   uv (bucketed). opt.wrap: u wraps (a lathe's or a sphere's); opt.from/to: only the vertices in that range (one face
   of a rounded box) */
var SAMPLERS = new WeakMap();
function sampler(geo, opt) {
  opt = opt || {};
  var key = (opt.wrap ? 'w' : '') + (opt.from || 0) + ':' + (opt.to || 0);
  var m = SAMPLERS.get(geo); if (!m) SAMPLERS.set(geo, m = {});
  if (m[key] !== undefined) return m[key];
  var pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv, idx = geo.index;
  if (!pos || !uv) return m[key] = null;
  var NB = 48, B = new Array(NB * NB), nt = idx ? idx.count / 3 : pos.count / 3, T = [];
  for (var t = 0; t < nt; t++) {
    var a = idx ? idx.getX(t * 3) : t * 3, b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
    if (opt.to && (a < opt.from || a >= opt.to)) continue;
    var u0 = Math.min(uv.getX(a), uv.getX(b), uv.getX(c)), u1 = Math.max(uv.getX(a), uv.getX(b), uv.getX(c));
    var v0 = Math.min(uv.getY(a), uv.getY(b), uv.getY(c)), v1 = Math.max(uv.getY(a), uv.getY(b), uv.getY(c));
    if (u1 - u0 > .5 || v1 - v0 > .5) continue;
    var ti = T.length; T.push(a, b, c);
    for (var i = Math.floor(clamp(u0, 0, 1) * (NB - 1e-6)); i <= Math.floor(clamp(u1, 0, 1) * (NB - 1e-6)); i++)
      for (var j = Math.floor(clamp(v0, 0, 1) * (NB - 1e-6)); j <= Math.floor(clamp(v1, 0, 1) * (NB - 1e-6)); j++) (B[j * NB + i] || (B[j * NB + i] = [])).push(ti);
  }
  function at(u, v) {
    if (opt.wrap) u -= Math.floor(u);
    u = clamp(u, 0, 1); v = clamp(v, 0, 1);
    var l = B[Math.floor(v * (NB - 1e-6)) * NB + Math.floor(u * (NB - 1e-6))]; if (!l) return null;
    var best = -1, bw = null;
    for (var q = 0; q < l.length; q++) {
      var A = T[l[q]], Bv = T[l[q] + 1], C = T[l[q] + 2];
      var ax = uv.getX(A), ay = uv.getY(A), bx = uv.getX(Bv) - ax, by = uv.getY(Bv) - ay, cx = uv.getX(C) - ax, cy = uv.getY(C) - ay, px = u - ax, py = v - ay;
      var d = bx * cy - by * cx; if (Math.abs(d) < 1e-12) continue;
      var w1 = (px * cy - py * cx) / d, w2 = (bx * py - by * px) / d, w0 = 1 - w1 - w2, mn = Math.min(w0, w1, w2);
      if (mn > best) { best = mn; bw = [A, Bv, C, w0, w1, w2]; }
      if (mn >= 0) break;
    }
    if (!bw || best < -.02) return null;
    var p = new THREE.Vector3(), n = new THREE.Vector3();
    for (var k = 0; k < 3; k++) {
      p.x += pos.getX(bw[k]) * bw[3 + k]; p.y += pos.getY(bw[k]) * bw[3 + k]; p.z += pos.getZ(bw[k]) * bw[3 + k];
      if (nor) { n.x += nor.getX(bw[k]) * bw[3 + k]; n.y += nor.getY(bw[k]) * bw[3 + k]; n.z += nor.getZ(bw[k]) * bw[3 + k]; }
    }
    if (n.lengthSq() < 1e-10) n.copy(p); n.normalize();
    return { p: p, n: n };
  }
  return m[key] = at;
}
/* a sphere-made shape (the hair, a lump, a hat, the curtain) by direction: its sphere's uv for that direction */
function dirUV(d) { var u = Math.atan2(d.z, -d.x) / TAU; return [u - Math.floor(u), clamp(1 - Math.acos(clamp(d.y, -1, 1)) / Math.PI, .004, .996)]; }
function onDir(S, d) { var q = dirUV(d); return S(q[0], q[1]); }
function slerp(a, b, t) {
  var d = clamp(a.dot(b), -1, 1), w = Math.acos(d);
  if (w < 1e-4) return a.clone().lerp(b, t).normalize();
  var s = Math.sin(w);
  return a.clone().multiplyScalar(Math.sin((1 - t) * w) / s).addScaledVector(b, Math.sin(t * w) / s).normalize();
}
function unit(x, y, z) { return new THREE.Vector3(x, y, z).normalize(); }
/* a direction on the head's sphere at azimuth a (0 the front, +x at pi/2) and height y (-1..1) */
function azim(a, y) { var r = Math.sqrt(Math.max(0, 1 - y * y)); return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r); }

/* where a part is, relative to another (its matrix and normal matrix), and what it does to a sample */
function rel(mesh, to) {
  var root = to; while (root.parent) root = root.parent;
  root.updateMatrixWorld(true);
  var m = new THREE.Matrix4().copy(to.matrixWorld).invert().multiply(mesh.matrixWorld);
  return { m: m, nm: new THREE.Matrix3().getNormalMatrix(m) };
}
function moved(s, R) { return s && R ? { p: s.p.clone().applyMatrix4(R.m), n: s.n.clone().applyMatrix3(R.nm).normalize() } : s; }

/* ---------- thread, yarn and locks: tubes merged into one geometry ---------- */

function Buf(colours) { this.P = []; this.N = []; this.U = []; this.C = colours ? [] : null; this.I = []; this.n = 0; }
/* a tube along pts (the centreline), each with the surface's up there; rad(t) -> [across, up]; colour (vertex colours
   only); o.rs: sides round; o.uvLen: length per texture repeat (v runs along it, u round it, so a hair texture's
   fibres, drawn up and down, lie along a lock); o.wave(t) -> sideways offset; o.soft: the normal leant to the surface */
Buf.prototype.tube = function (pts, ups, rad, colour, o) {
  o = o || {};
  var m = pts.length; if (m < 2) return;
  var RS = o.rs || 5, L = [0], i, k;
  for (i = 1; i < m; i++) L.push(L[i - 1] + pts[i].distanceTo(pts[i - 1]));
  if (L[m - 1] < 1e-5) return;
  var col = colour != null ? new THREE.Color(colour) : null, T = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(), q = new THREE.Vector3(), nn = new THREE.Vector3();
  var base = this.n;
  for (i = 0; i < m; i++) {
    var t = L[i] / L[m - 1];
    T.copy(pts[Math.min(m - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
    up.copy(ups[i]); up.addScaledVector(T, -up.dot(T)); if (up.lengthSq() < 1e-8) up.set(0, 1, 0); up.normalize();
    side.crossVectors(T, up).normalize();
    var r = rad(t), ra = r[0], ru = r[1], wv = o.wave ? o.wave(t) : 0;
    for (k = 0; k <= RS; k++) {
      var a = k / RS * TAU, ca = Math.cos(a), sa = Math.sin(a);
      q.copy(pts[i]).addScaledVector(side, ca * ra + wv).addScaledVector(up, sa * ru);
      nn.copy(side).multiplyScalar(ca * ru).addScaledVector(up, sa * ra).normalize();
      /* soft: the normal leant toward the surface's, so a lock's sides melt into the felt under it */
      if (o.soft) nn.lerp(up, o.soft).normalize();
      this.P.push(q.x, q.y, q.z); this.N.push(nn.x, nn.y, nn.z); this.U.push(k / RS, L[i] / (o.uvLen || .006));
      if (this.C) { var c = col || new THREE.Color(1, 1, 1); this.C.push(c.r, c.g, c.b); }
    }
  }
  for (i = 0; i < m - 1; i++) for (k = 0; k < RS; k++) {
    var A = base + i * (RS + 1) + k;
    this.I.push(A, A + RS + 1, A + RS + 2, A, A + RS + 2, A + 1);
  }
  this.n += m * (RS + 1);
};
/* a stitch: a short thread over surface samples ss ({p, n}), lifted in its middle and sunk at both ends */
Buf.prototype.stitch = function (ss, r, colour, o) {
  if (!ss || ss.length < 2) return;
  var pts = [], ups = [], m = ss.length;
  for (var i = 0; i < m; i++) { var t = i / (m - 1), h = r * (-.45 + 1.2 * Math.sin(Math.PI * t)); pts.push(ss[i].p.clone().addScaledVector(ss[i].n, h)); ups.push(ss[i].n); }
  this.tube(pts, ups, function (t) { var k = .5 + .5 * Math.sin(Math.PI * t); return [r * k, r * .85 * k]; }, colour, Object.assign({ rs: 4, uvLen: r * 5 }, o || {}));
};
Buf.prototype.geometry = function () {
  if (!this.n) return null;
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
  if (this.C) g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
  g.setIndex(this.I);
  g.computeBoundingSphere();
  return g;
};

/* ---------- textures (drawn once per colour; cheap at every detail) ---------- */

var TEX = {};
function canvas(w, h, draw) { var c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
function texOf(c, rx, ry, rot) {
  var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx || 1, ry || 1); t.userData = { keep: true };
  if (rot) { t.center.set(.5, .5); t.rotation = rot; }
  return t;
}
function rgb(c, k) { c = c && c.isColor ? c : disp(c); return 'rgb(' + Math.round(clamp(c.r * k, 0, 1) * 255) + ',' + Math.round(clamp(c.g * k, 0, 1) * 255) + ',' + Math.round(clamp(c.b * k, 0, 1) * 255) + ')'; }
/* thread: two plies twisted (diagonal grooves), light, tinted by the vertex colours */
function threadTex() {
  return TEX.thread || (TEX.thread = texOf(canvas(64, 32, function (g, w, h) {
    g.fillStyle = 'rgb(250,250,250)'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,.2)'; g.lineWidth = 5;
    for (var x = -h; x < w + h; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h, h); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2;
    for (x = -h + 7; x < w + h; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h, h); g.stroke(); }
  })));
}
var THREAD_MAT = null;
function threadMat(K) {
  if (THREAD_MAT) return THREAD_MAT;
  var t = threadTex();
  THREAD_MAT = K.feltify(new THREE.MeshStandardMaterial(r187Params({ color: 0xffffff, vertexColors: true, roughness: .95, metalness: 0, map: t, bumpMap: t, bumpScale: .0008 })));
  THREAD_MAT.userData.keep = true;
  return THREAD_MAT;
}
/* hair, heathered: locks in soft bands, and fibres laid along them in a few shades of the colour (lighter, darker,
   warmer, greyer), as wool carded from several dyes. buzz: short fibres every way, the skin a little through */
function heathTex(colour, buzz, K, fine) {
  var key = 'heath:' + colour + ':' + !!buzz + ':' + !!fine;
  if (TEX[key]) return TEX[key];
  /* (a shade under the colour: felt's own hair texture is grey, ~.86, under it) */
  /* (colours as written, for the canvas: util.js disp) */
  var base = disp(colour).multiplyScalar(.86), r = K.seeded(4100 + (colour % 997));
  var shades = [base.clone().multiplyScalar(1.28), base.clone().multiplyScalar(.7), base.clone().lerp(disp(0xb0602a), .22), base.clone().lerp(disp(0x9a9a96), .3), base.clone().multiplyScalar(1.12)];
  var c = canvas(256, 128, function (g, w, h) {
    g.fillStyle = rgb(base, 1); g.fillRect(0, 0, w, h);
    if (!buzz && !fine) {
      var x = 0; g.filter = 'blur(2px)';
      while (x < w) {
        var lw = 14 + r() * 12, gr = g.createLinearGradient(x, 0, x + lw, 0);
        gr.addColorStop(0, rgb(base, .8)); gr.addColorStop(.35, rgb(base, 1.02)); gr.addColorStop(.6, rgb(base, 1.1)); gr.addColorStop(1, rgb(base, .82));
        g.fillStyle = gr; g.fillRect(x, -4, Math.min(lw, w - x), h + 8); x += lw;
      }
      g.filter = 'none';
    }
    g.lineCap = 'round';
    var n = buzz ? 5200 : fine ? 4200 : 3400;
    for (var i = 0; i < n; i++) {
      var px = r() * w, py = r() * h, a = buzz || fine ? r() * TAU : Math.PI / 2 + (r() - .5) * .45, l = buzz ? 2 + r() * 4 : fine ? 3 + r() * 9 : 8 + r() * 22, s = shades[Math.floor(r() * shades.length)];
      g.strokeStyle = 'rgba(' + Math.round(clamp(s.r, 0, 1) * 255) + ',' + Math.round(clamp(s.g, 0, 1) * 255) + ',' + Math.round(clamp(s.b, 0, 1) * 255) + ',' + (.22 + r() * .3) + ')';
      g.lineWidth = .6 + r() * .8;
      for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) {
        var ex = px + Math.cos(a) * l, ey = py + Math.sin(a) * l;
        g.beginPath(); g.moveTo(px + ox * w, py + oy * h); g.quadraticCurveTo(px + ox * w + (ex - px) * .5 + (r() - .5) * 3, py + oy * h + (ey - py) * .5, ex + ox * w, ey + oy * h); g.stroke();
      }
    }
    g.filter = 'blur(.4px)'; g.drawImage(g.canvas, 0, 0); g.filter = 'none';
  });
  return TEX[key] = texOf(c, 2, 1);
}
/* knitted, on a ground under white (the material's colour tints it): stockinette, columns of V's (8 x 8 a tile).
   rib: knit columns raised between purl valleys (for a cuff) */
function knitCanvas(rib) {
  return canvas(128, rib ? 64 : 128, function (g, w, h) {
    var cw = 16, ch = rib ? 12 : 16;
    g.fillStyle = 'rgb(192,192,192)'; g.fillRect(0, 0, w, h);
    g.lineCap = 'round';
    for (var cx = 0; cx < w; cx += cw) {
      if (rib && (cx / cw) % 2) {
        /* a purl column: small bumps across, sunk */
        for (var y = 0; y < h; y += 6) { g.fillStyle = 'rgba(214,214,214,.8)'; g.beginPath(); g.ellipse(cx + cw / 2, y + 3, cw * .38, 2.2, 0, 0, TAU); g.fill(); }
        continue;
      }
      for (var cy = -ch; cy < h + ch; cy += ch) {
        [[2.5, 1, cw / 2, ch + 2], [cw - 2.5, 1, cw / 2, ch + 2]].forEach(function (l) {
          var ax = cx + l[0], ay = cy + l[1], bx = cx + l[2], by = cy + l[3];
          g.strokeStyle = 'rgba(60,60,60,.28)'; g.lineWidth = 8; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
          g.strokeStyle = 'rgb(228,228,228)'; g.lineWidth = 5.6; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
          g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(ax + .6, ay + .3); g.lineTo(bx + .6, by - 1.5); g.stroke();
        });
      }
    }
    /* a fuzz of fibres over the yarn */
    var r = (function (s) { return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; })(rib ? 77 : 78);
    for (var i = 0; i < 900; i++) {
      var x = r() * w, y2 = r() * h, a = r() * TAU, l = 3 + r() * 6, lt = r() < .55;
      g.strokeStyle = lt ? 'rgba(255,255,255,' + (.08 + r() * .12) + ')' : 'rgba(0,0,0,' + (.06 + r() * .08) + ')'; g.lineWidth = .7;
      g.beginPath(); g.moveTo(x, y2); g.lineTo(x + Math.cos(a) * l, y2 + Math.sin(a) * l); g.stroke();
    }
  });
}
function knitTex(name, rx, ry, rib, rot) {
  var key = 'knit:' + name;
  if (TEX[key]) return TEX[key];
  var c = TEX[rib ? 'ribC' : 'knitC'] || (TEX[rib ? 'ribC' : 'knitC'] = knitCanvas(rib));
  return TEX[key] = texOf(c, rx, ry, rot);
}
/* a cap's crown: six panels sewn from the button down, in a thread that shows; its peak top-stitched in rows round
   its edge. Drawn in the cap's colour, with the wool's grain */
function capTex(colour, K, peak) {
  var key = 'cap:' + colour + ':' + !!peak;
  if (TEX[key]) return TEX[key];
  var th = K.threadOf(colour);
  var c = canvas(peak ? 256 : 512, peak ? 128 : 256, function (g, w, h) {
    /* (a shade under the colour, as felt's grain is under white) */
    g.fillStyle = K.hexCss(K.shade(colour, .87)); g.fillRect(0, 0, w, h);
    K.mottle(g, w, h, 30, 81, 1.4);
    K.fibres(g, w, h, peak ? 1600 : 4000, 82, { len0: 3, len1: 9, a0: .04, a1: .08, w0: .6, w1: .6 });
    if (peak) {
      /* the lump's top half is v .5 to 1 (the edge at .5): rows a little in from it */
      [.555, .6, .645].forEach(function (v) { K.running(g, [[0, (1 - v) * h], [w, (1 - v) * h]], th, { len: 7, gap: 4, w: 2.2 }); });
    } else {
      for (var i = 0; i < 6; i++) {
        var x = (i + .5) / 6 * w;
        /* a seam: the panels' edges pressed in, and a row of stitches each side of it */
        g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, h * .03); g.lineTo(x, h); g.stroke();
        K.running(g, [[x - 5, h * .05], [x - 5, h]], th, { len: 8, gap: 5, w: 2.2 });
        K.running(g, [[x + 5, h * .05], [x + 5, h]], th, { len: 8, gap: 5, w: 2.2, start: 7 });
      }
    }
  });
  var t = texOf(c, 1, 1); t.wrapT = THREE.ClampToEdgeWrapping;
  return TEX[key] = t;
}

/* ---------- the stitches' layout: the same dashes felt paints, so the thread lands on them ---------- */

/* a small seeded stream (an LCG), for the hand's unevenness: the same path always gets the same stitches, so the
   dents in the cloth's texture and the thread over them land together */
function lcg(seed) { var s = (Math.floor(Math.abs(seed)) % 2147483646) + 1; return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }
function pathSeed(pts) { var h = 17; pts.forEach(function (p) { h = (h * 31 + Math.round(p[0] * 3)) % 1000003; h = (h * 31 + Math.round(p[1] * 3)) % 1000003; }); return h; }
/* running(): the dashes along a polyline (px), as [a, b]. o.hand: sewn by hand, each dash a little longer or shorter
   (about a quarter), each gap a little different, the line wandering a pixel or so either side */
function dashes(pts, o) {
  o = o || {};
  var len = o.len || 9, gap = o.gap || 6, segs = [], tot = 0, out = [];
  for (var i = 1; i < pts.length; i++) { var l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(l); tot += l; }
  function at(d, off) {
    for (var i = 0; i < segs.length; i++) {
      if (d <= segs[i] || i === segs.length - 1) {
        var k = segs[i] ? clamp(d / segs[i], 0, 1) : 0, x = lerp(pts[i][0], pts[i + 1][0], k), y = lerp(pts[i][1], pts[i + 1][1], k);
        if (off && segs[i]) { var nx = -(pts[i + 1][1] - pts[i][1]) / segs[i], ny = (pts[i + 1][0] - pts[i][0]) / segs[i]; x += nx * off; y += ny * off; }
        return [x, y];
      }
      d -= segs[i];
    }
  }
  if (!o.hand) { for (var d = (o.start || gap / 2); d + len <= tot + .01; d += len + gap) out.push([at(d), at(d + len)]); return out; }
  var r = lcg(pathSeed(pts)), ph = r() * TAU, wv = function (d) { return 1.1 * Math.sin(ph + d * .045) + .5 * Math.sin(ph * 1.7 + d * .13); };
  for (var d2 = (o.start || gap / 2) * (.7 + .6 * r()); ; ) {
    var ln = len * (.75 + .5 * r());
    if (d2 + ln > tot + .01) break;
    out.push([at(d2, wv(d2) + (r() - .5) * .8), at(d2 + ln, wv(d2 + ln) + (r() - .5) * .8)]);
    d2 += ln + gap * (.85 + .3 * r());
  }
  return out;
}
/* blanket(): its legs, and the edge between them, as [a, b]; hand: the legs a little uneven in spacing, length and
   slant, as sewn by eye */
function blanketDashes(x0, x1, y, leg, step, hand) {
  var out = [], prev = null, r = hand ? lcg(x0 * 7 + x1 * 3 + y * 11 + leg * 13 + step) : null;
  for (var x = x0 + step / 2; x < x1; x += step) {
    var xx = r ? x + (r() - .5) * step * .24 : x, lg = r ? leg * (.82 + .3 * r()) : leg, sl = r ? (r() - .5) * step * .18 : 0;
    out.push({ leg: true, ab: [[xx, y], [xx + sl, y - lg]] });
    if (prev != null) out.push({ leg: false, ab: [[prev, y], [xx, y]] });
    prev = xx;
  }
  /* the edge runs on round to the first leg (the cloth goes all the way round) */
  if (prev != null && x1 - x0 > 600) out.push({ leg: false, ab: [[prev, y], [x0 + step / 2 + (x1 - x0), y]] });
  return out;
}
/* felt's own stitches on a cloth (styles/felt.js, clothTex), as a list */
function clothPaths(fit, w, h, K) {
  var X = function (u) { return u * w; }, Y = function (v) { return (1 - v) * h; }, R = [];
  function run(p, o) { R.push({ k: 'run', pts: p, o: o || {} }); }
  if (!K.KNITS[fit] && fit !== 'breton' && fit !== 'puffer') { run([[X(.25), Y(.1)], [X(.25), Y(.86)]]); run([[X(.75), Y(.1)], [X(.75), Y(.86)]]); }
  if (fit !== 'puffer') R.push({ k: 'blanket', x0: 0, x1: w, y: Y(.04), leg: 22, step: 24, wd: 6 });
  if (fit === 'jacket') {
    run([[X(.78), Y(.8)], [X(.9), Y(.78)], [X(1.01), Y(.78)]]); run([[X(-.01), Y(.78)], [X(.1), Y(.78)], [X(.22), Y(.8)]]);
    run([[X(.3), Y(.76)], [X(.42), Y(.74)], [X(.47), Y(.74)]]); run([[X(.53), Y(.74)], [X(.58), Y(.74)], [X(.7), Y(.76)]]);
    run([[X(.474), Y(.09)], [X(.474), Y(.9)]]); run([[X(.526), Y(.09)], [X(.526), Y(.9)]]);
  } else if (fit === 'hood') {
    [[.5, 1], [0, 1], [1, -1]].forEach(function (c) { [-1, 1].forEach(function (sd) { run([[X(c[0] + sd * .07), Y(.97)], [X(c[0] + sd * .15), Y(.86)], [X(c[0] + sd * .23), Y(.74)]]); }); });
  } else if (fit === 'shirt') {
    run([[X(.78), Y(.82)], [X(.9), Y(.8)], [X(1.01), Y(.8)]]); run([[X(-.01), Y(.8)], [X(.1), Y(.8)], [X(.22), Y(.82)]]);
  } else if (fit === 'chore' || fit === 'trench') {
    run([[X(.78), Y(.8)], [X(.9), Y(.78)], [X(1.01), Y(.78)]]); run([[X(-.01), Y(.78)], [X(.1), Y(.78)], [X(.22), Y(.8)]]);
    var fu = fit === 'chore' ? .5 : .53, top = fit === 'chore' ? .9 : .62;
    run([[X(fu + .012), Y(.0)], [X(fu + .012), Y(top)]]);
  } else if (fit === 'overalls') {
    run([[0, Y(.9)], [w, Y(.9)]]);
  } else if (fit === 'puffer') {
    K.PUFF_CUTS.forEach(function (c) { run([[0, Y(c / .464)], [w, Y(c / .464)]], { len: 7, gap: 5 }); });
  }
  return R;
}

/* px dashes onto a piece: n samples from a to b through its uv; null where it leaves the piece */
function onPiece(S, a, b, w, h, n, R) {
  var out = [];
  for (var i = 0; i < n; i++) {
    var k = i / (n - 1), s = S(lerp(a[0], b[0], k) / w, 1 - lerp(a[1], b[1], k) / h);
    if (!s) return null;
    out.push(moved(s, R));
  }
  return out;
}

/* ---------- canvas hooks ---------- */

/* the band's felt: felt's running stitch along it (bands are also neck ribs and a shirt's placket, so nothing
   wider is painted here; a hem band's blanket stitch is thread, near) */
export function trim(g, ctx) { ctx.defaults(); }

/* the cloth: near, the felt pressed in where each thread goes (the thread itself is real, from clothes()); far,
   felt's painted stitches */
export function cloth(g, ctx) {
  bleed(g, ctx.w, ctx.h);
  if (ctx.detail !== 'near') { ctx.defaults(); return; }
  var w = ctx.w, h = ctx.h;
  g.save(); g.lineCap = 'round';
  function dent(a, b, wd) {
    g.strokeStyle = 'rgba(30,18,10,.16)'; g.lineWidth = wd + 2.4; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    g.fillStyle = 'rgba(20,12,6,.32)';
    [a, b].forEach(function (p) { g.beginPath(); g.arc(p[0], p[1], wd * .45, 0, TAU); g.fill(); });
  }
  clothPaths(ctx.fit, w, h, ctx.K).forEach(function (p) {
    if (p.k === 'run') dashes(p.pts, hand(p.o)).forEach(function (d) { dent(d[0], d[1], 2.6); });
    else blanketDashes(p.x0, p.x1, p.y, p.leg, p.step, true).forEach(function (d) { dent(d.ab[0], d.ab[1], p.wd * .7); });
  });
  g.restore();
}
function hand(o) { return Object.assign({ hand: true }, o || {}); }
/* felt's blurred patterns (a breton's stripes, a shirt's check, a knit's ribs) fade at the canvas's two edges, which
   meet at the back: a pale line down it. Each edge strip taken again from 24 px in (a whole repeat of every
   pattern), so the pattern runs on across the wrap */
function bleed(g, w, h) {
  if (w < 96) return;
  g.drawImage(g.canvas, 24, 0, 6, h, 0, 0, 6, h);
  g.drawImage(g.canvas, w - 30, 0, 6, h, w - 6, 0, 6, h);
}
/* a sewn-on piece: felt's (its thread lies under the real one where there is one) */
export function patch(g, ctx) { ctx.defaults(); }

/* ---------- the clothes: real thread, near ---------- */

var LAID_PATCH = { cardiL: .86, cardiR: .86, cardiF: .86, choreL: .78, choreR: .78, chorePocketL: 1, chorePocketR: 1, chorePocketC: 1, trenchL: .93, trenchR: .93, overBib: 1, apronBib: -1, apronPocket: -1, apronSkirt: -1 };
function nameOf(m) { var g = m.geometry; return (g && g.userData && g.userData.name) || (g && g.type) || ''; }
function isBox(m) { var n = nameOf(m); return n === 'rbox' || n === 'RoundedBoxGeometry'; }

export function clothes(o, info) {
  if (info.detail !== 'near') return;
  var K = info.K, k = info.k, fit = info.fit, body = o.body, buf = new Buf(true);
  var coatC = k.coatC, innerC = k.innerC;
  /* the cloth's stitches, on the piece the cloth is (the body, or dungarees' waist) */
  var clothMesh = fit === 'overalls' ? info.meshes.filter(function (m) { return nameOf(m) === 'overWaist'; })[0] || info.meshes[1] : info.bodyMeshes[0];
  var clothC = fit === 'breton' ? K.TEE : coatC, th = K.threadOf(clothC);
  if (clothMesh && clothMesh.isMesh) {
    var S = sampler(clothMesh.geometry, { wrap: true }), R = rel(clothMesh, body), W = 768, H = 384, per = 1.2 / 768;
    if (S) clothPaths(fit, W, H, K).forEach(function (p) {
      if (p.k === 'run') dashes(p.pts, hand(p.o)).forEach(function (d, i) { buf.stitch(onPiece(S, d[0], d[1], W, H, 4, R), .0019, vary(th, i)); });
      else blanketDashes(p.x0, p.x1, p.y, p.leg, p.step, true).forEach(function (d, i) { buf.stitch(onPiece(S, d.ab[0], d.ab[1], W, H, d.leg ? 4 : 5, R), d.leg ? .003 : .0032, vary(th, i)); });
    });
  }
  /* pieces sewn on: a running stitch round each (felt's patch layout: inset .16, 8 on 6 off, on 128 px) */
  info.meshes.forEach(function (m, mi) {
    if (!m.isMesh) return;
    var nm = nameOf(m), col = null, Sp = null;
    if (isBox(m) && m.material === k.coat) {
      var cnt = m.geometry.attributes.position.count, n6 = cnt / 6;
      Sp = sampler(m.geometry, { from: n6 * 4, to: n6 * 5 }); col = coatC;
    } else if (LAID_PATCH[nm] != null) {
      Sp = sampler(m.geometry); col = LAID_PATCH[nm] < 0 ? innerC : K.shade(coatC, LAID_PATCH[nm]);
    } else if (nm === 'hem' || nm === 'band') {
      /* a hem band: a blanket stitch along its bottom edge, in a thread that shows on it */
      var Sb = sampler(m.geometry, { wrap: true }), Rb = rel(m, body), tb = K.threadOf(K.shade(coatC, .84));
      if (Sb) blanketDashes(0, 1024, 48 - 4, 13, 20, true).forEach(function (d, i) { buf.stitch(onPiece(Sb, d.ab[0], d.ab[1], 1024, 48, 4, Rb), .0013, vary(tb, i)); });
      return;
    }
    if (!Sp) return;
    var Rp = rel(m, body), a = .16 * 128, b = (1 - .16) * 128, tp = K.threadOf(col);
    dashes([[a, a], [b, a], [b, b], [a, b], [a, a]], { len: 8, gap: 6 }).forEach(function (d, i) { buf.stitch(onPiece(Sp, d[0], d[1], 128, 128, 3, Rp), .0013, vary(tp, i + mi)); });
  });
  o.__stitch = { body: buf };
}
/* each stitch a touch lighter or darker, as thread pulled through by hand */
function vary(c, i) { var x = Math.sin(i * 12.9898) * 43758.5453; x -= Math.floor(x); return fromDisp(disp(c).multiplyScalar(.9 + .2 * x)); }

/* ---------- the hair: locks, near; heathered, near and far ---------- */

/* where the hair ends on the head (felt's hairline, styles/felt.js hairGeo), at azimuth a (0 the front) */
function hairline(h, a) {
  var c = Math.cos(a), line = c >= 0 ? lerp(h.side, h.front, c * c) : lerp(h.side, h.back, c * c);
  if (c > .3) line -= .06 * Math.abs(Math.sin(a)) * Math.sqrt(Math.max(0, 1 - line * line)) * c;
  return line;
}
/* a hat's rim on the head (cap or beanie, as felt's wear() makes them) */
var RIMS = { cap: [.34, .24, .1], beanie: [.2, .1, -.04] };
function rimAt(acc, a) { var r = RIMS[acc]; if (!r) return 2; var c = Math.cos(a); return c >= 0 ? lerp(r[1], r[0], c * c) : lerp(r[1], r[2], c * c); }

/* a lock along surface samples: a soft tapered bundle, rising out of the felt at its root, widest a third of the way,
   narrowing to its end, waving a little side to side */
function lock(buf, ss, W, TH, rnd, o) {
  o = o || {};
  if (!ss || ss.length < 3) return;
  var pts = [], ups = [], m = ss.length, ph = rnd() * TAU, amp = (o.wave == null ? .3 : o.wave) * W;
  for (var i = 0; i < m; i++) {
    var t = i / (m - 1), lift = TH * (-.55 + .95 * sstep(0, .25, t) + (o.tipUp || .25) * sstep(.7, 1, t));
    pts.push(ss[i].p.clone().addScaledVector(ss[i].n, lift)); ups.push(ss[i].n);
  }
  /* (a little wider and flatter than a round lock: neighbours overlap, so the hair reads as wool laid in locks, not
     as grooves carved between them) */
  buf.tube(pts, ups, function (t) {
    var grow = sstep(0, o.root == null ? .3 : o.root, t), taper = 1 - (o.taper == null ? .8 : o.taper) * sstep(.5, 1, t);
    return [W * 1.12 * (.45 + .55 * grow) * taper, TH * .78 * (.6 + .4 * grow) * (1 - .55 * sstep(.6, 1, t))];
  }, null, { rs: 6, uvLen: .05, soft: Math.min(.85, (o.soft == null ? .55 : o.soft) + .18), wave: function (t) { return amp * Math.sin(ph + t * 5.2) * sstep(0, .3, t); } });
  return { tip: pts[m - 1], dir: pts[m - 1].clone().sub(pts[m - 2]).normalize(), up: ups[m - 1], W: W };
}
/* wisps past a lock's end: a few fibres going on, spreading, lifting a little */
function wisps(fb, end, n, len, colour, rnd) {
  if (!end) return;
  var side = new THREE.Vector3().crossVectors(end.dir, end.up).normalize();
  for (var i = 0; i < n; i++) {
    var sp = (rnd() - .5) * .9, l = len * (.6 + rnd() * .6), pts = [], ups = [];
    var d = end.dir.clone().addScaledVector(side, sp).normalize();
    for (var j = 0; j < 5; j++) {
      var t = j / 4; pts.push(end.tip.clone().addScaledVector(d, l * t).addScaledVector(end.up, l * .25 * t * t).addScaledVector(side, (rnd() - .5) * .0015 * t)); ups.push(end.up);
    }
    fb.tube(pts, ups, function (t) { var r = .0008 * (1 - .7 * t); return [r, r]; }, vary(colour, i * 3 + n), { rs: 3, uvLen: .004 });
  }
}
/* a fringe's edge, broken: past a front lock's end, one or two tufts of its wool going on over the brow, tapered to a
   point, each its own length (felted fringes are never cut straight) */
function tufts(buf, end, n, rnd) {
  if (!end) return;
  var side = new THREE.Vector3().crossVectors(end.dir, end.up).normalize();
  for (var i = 0; i < n; i++) {
    var l = .006 + rnd() * .016, off = (rnd() - .5) * end.W * 1.1, sp = (rnd() - .5) * .5, pts = [], ups = [];
    var d = end.dir.clone().addScaledVector(side, sp).normalize(), o = end.tip.clone().addScaledVector(side, off).addScaledVector(end.dir, -.004);
    for (var j = 0; j < 5; j++) { var t = j / 4; pts.push(o.clone().addScaledVector(d, l * t).addScaledVector(end.up, -.0012 * t)); ups.push(end.up); }
    var r0 = end.W * (.3 + .15 * rnd());
    buf.tube(pts, ups, function (t) { var k = Math.pow(1 - t, .85); return [r0 * k + .0002, r0 * .55 * k + .0002]; }, null, { rs: 4, uvLen: .03, soft: .5 });
  }
}
/* a path on a shape, from direction a to b (through c, if given), as surface samples */
function path(S, R, a, b, n, c) {
  var out = [];
  for (var i = 0; i < n; i++) {
    var t = i / (n - 1), d = c ? (t < .5 ? slerp(a, c, t * 2) : slerp(c, b, t * 2 - 1)) : slerp(a, b, t), s = onDir(S, d);
    if (!s) return null;
    out.push(moved(s, R));
  }
  return out;
}

export function hair(o, info) {
  var K = info.K, style = info.style, hatted = info.hatted, acc = info.lk.acc, colour = info.colour;
  /* heathered, near and far: the shell, the buns, the tail, the curtain and locks, in fibres of a few shades */
  var heath = heathTex(colour, style === 6, K, style === 4);
  var mh = info.M(0xffffff, { map: heath, bumpMap: heath, bumpScale: style === 6 ? .004 : .0045 }, 'hair', colour);
  info.meshes.forEach(function (m) { if (m.isMesh && m.material === info.material) m.material = mh; });
  if (info.detail !== 'near') return;

  var head = o.head, shell = info.meshes[0];
  if (!shell || !shell.isMesh) return;
  var Ssh = sampler(shell.geometry, { wrap: true }), Rsh = rel(shell, head), H = K.HAIR[style] || K.HAIR[0];
  if (!Ssh) return;
  var rnd = K.seeded(Math.floor(K.hash(JSON.stringify([info.lk.hair, info.lk.skin, info.lk.coat, style, info.lk.fit])) * 1e9));
  var lb = new Buf(false), fb = new Buf(true), light = new THREE.Color(colour).multiplyScalar(1.15).getHex();
  /* a lock at azimuth a, from a start direction to its hairline (or under a hat, from under its rim) */
  function down(a, from, o2) {
    o2 = o2 || {};
    var end = hairline(H, a) + (o2.endOff == null ? .02 : o2.endOff), start = from;
    if (hatted) {
      var rim = rimAt(acc, a) - .02;
      if (rim < end + .07) return null;
      start = azim(a, rim);
    }
    var e = azim(a + (o2.sweep || 0), end);
    var ss = path(Ssh, Rsh, slerp(start, e, o2.skip == null ? .06 : o2.skip), e, hatted ? 6 : o2.n || 12, o2.via);
    return lock(lb, ss, o2.W || .011, o2.TH || .0042, rnd, o2);
  }
  /* a lock from the hairline up to a point (a bun, a tie) */
  function up(a, to, o2) {
    o2 = o2 || {};
    var s0 = azim(a, hairline(H, a) + .03);
    if (hatted) { var rim = rimAt(acc, a) - .02; if (rim < hairline(H, a) + .1) return null; to = azim(a, rim); }
    var ss = path(Ssh, Rsh, s0, slerp(s0, to, o2.reach || .9), hatted ? 5 : 12);
    return lock(lb, ss, o2.W || .011, o2.TH || .004, rnd, Object.assign({ taper: .55, tipUp: 0, wave: .15 }, o2));
  }
  var i, n, a, e;
  if (style === 0 || style === 8) {
    /* short: from the crown, round and down to the hairline; the front swept to one side. A quiff keeps the sides */
    var crown = unit(.04, 1, -.42);
    n = style === 8 ? 18 : 26;
    for (i = 0; i < n; i++) {
      a = (i + rnd() * .5) / n * TAU;
      if (style === 8 && Math.cos(a) > .45) continue;
      var front = Math.max(0, Math.cos(a));
      e = down(a, crown, { sweep: .45 * front * front, W: .0105 + .002 * rnd(), skip: .04 + rnd() * .1 });
      if (front < .6) wisps(fb, e, 2, .012, colour, rnd);
      else if (!hatted) tufts(lb, e, 1 + Math.floor(rnd() * 2), rnd);
    }
  } else if (style === 2 || style === 5) {
    /* a bob, long hair: parted (a bob to one side, long hair in the middle), each lock from the parting down */
    var px = style === 2 ? .3 : 0, pf = unit(px, .78, .62), pb = unit(px * .6, .85, -.52);
    n = style === 2 ? 24 : 26;
    for (i = 0; i < n; i++) {
      a = (i + .5 + (rnd() - .5) * .4) / n * TAU;
      var c = Math.cos(a), sd = Math.sin(a), st = slerp(pf, pb, (1 - c) / 2);
      /* the parting's own side goes the short way over */
      if (sd > 0 && px > 0 && Math.abs(c) > .2) st = slerp(st, unit(.6, .7, c * .3), .25);
      e = down(a, st, { W: style === 2 ? .012 : .0125, TH: .0045, skip: .02, endOff: style === 2 ? -.02 : .0, tipUp: style === 2 ? .5 : .3 });
      wisps(fb, e, style === 5 ? 3 : 2, .014, colour, rnd);
      if (c > .35 && !hatted) tufts(lb, e, 1 + Math.floor(rnd() * 2), rnd);
    }
  } else if (style === 1 || style === 3 || style === 7) {
    /* pulled back: from the hairline up to the bun, the buns, or the tie of a tail */
    var bunAt = info.lk.vary ? unit(0, .14, -.03) : unit(0, .118, -.058), tieAt = unit(0, -.09, -1);
    n = style === 3 ? 30 : 24;
    for (i = 0; i < n; i++) {
      a = (i + .5 + (rnd() - .5) * .3) / n * TAU;
      var to = style === 1 ? bunAt : style === 3 ? tieAt : unit(Math.sin(a) < 0 ? -.082 : .082, .104, -.026);
      if (style === 3 && Math.cos(a) < -.75) continue;
      up(a, to, { W: style === 3 ? .0095 : .0105, TH: style === 3 ? .0032 : .004, soft: .7, reach: style === 3 ? .86 : .82 });
    }
  } else if (style === 4) {
    /* curls: loops of yarn, one on each felted ball (under a hat, only below its rim) */
    /* French knots of yarn: small rings lying on the cloud, close together, each tipped its own way */
    var pts = K.curlsOn(180);
    pts.forEach(function (d, j) {
      var a2 = Math.atan2(d.x, d.z);
      if (d.y < hairline(H, a2) + .05) return;
      if (hatted && d.y > rimAt(acc, a2) - .04) return;
      var s = moved(onDir(Ssh, d), Rsh); if (!s) return;
      /* under a hat, none on the hair's pressed shelf just below the rim (a ring there reads as an eyelet) */
      if (hatted && d.y > rimAt(acc, a2) - .2) return;
      loop(lb, s, .0062 + rnd() * .002, .003, rnd);
    });
  }
  /* the shapes past the shell: buns coiled, a tail, a curtain and side locks, a quiff, each in locks */
  info.meshes.forEach(function (m, mi) {
    if (!m.isMesh || mi === 0 || m.material !== mh) return;
    var nm = nameOf(m), S = sampler(m.geometry, { wrap: true }), R = rel(m, head);
    if (!S) return;
    if (nm === 'longCurtain' || (style === 5 && mi === 1)) {
      for (var j = 0; j < 9; j++) {
        var f = 1.06 + (j + rnd() * .5) / 9 * .88, x0 = -Math.cos(f * Math.PI), z0 = Math.sin(f * Math.PI);
        var ee = lock(lb, path(S, R, unit(x0 * .6, .95, z0 * .6), unit(x0, -.95, z0 * .7), 12), .0125, .004, rnd, { taper: .7, tipUp: .5 });
        wisps(fb, ee, 3, .016, colour, rnd);
      }
    } else if (nm === 'longLock' || style === 5) {
      var sx = m.position.x < 0 ? -1 : 1;
      [-.45, .45].forEach(function (dz) {
        var ee = lock(lb, path(S, R, unit(sx * .7, .9, dz), unit(sx, -.92, dz * .5), 10), .0095, .0038, rnd, { taper: .75, tipUp: .4 });
        wisps(fb, ee, 2, .014, colour, rnd);
      });
    } else if (style === 3) {
      /* a tail: locks along it, from the tie to its end, wisps out past it */
      for (var q = 0; q < 6; q++) {
        var ph = q / 6 * TAU + rnd() * .3, ee2 = lock(lb, path(S, R, new THREE.Vector3(Math.sin(ph) * .45, .9, Math.cos(ph) * .45).normalize(), new THREE.Vector3(Math.sin(ph) * .3, -.96, Math.cos(ph) * .3).normalize(), 10), .009, .0036, rnd, { taper: .85, root: .15 });
        wisps(fb, ee2, 3, .016, colour, rnd);
      }
    } else if (style === 1 || style === 7) {
      /* a bun: a lock coiled round it from the top, as felted buns are wound */
      var cp = [], cu = [], turns = 3.2, N = 64;
      for (var t2 = 0; t2 < N; t2++) {
        var k2 = t2 / (N - 1), th2 = lerp(.12, .62, k2) * Math.PI, f2 = k2 * turns * TAU, d2 = new THREE.Vector3(Math.sin(th2) * Math.cos(f2), Math.cos(th2), Math.sin(th2) * Math.sin(f2));
        var s2 = moved(onDir(S, d2), R); if (!s2) continue;
        cp.push(s2.p.clone().addScaledVector(s2.n, .0012)); cu.push(s2.n);
      }
      lb.tube(cp, cu, function (t) { return [.0082 * (.5 + .5 * sstep(0, .08, t)) * (1 - .5 * sstep(.92, 1, t)), .0032]; }, null, { rs: 6, uvLen: .04, soft: .65 });
    } else if (style === 8) {
      /* a quiff: locks up from its front, over and back */
      for (var r2 = 0; r2 < 6; r2++) {
        var xq = (r2 + .5) / 6 * 1.4 - .7, ee3 = lock(lb, path(S, R, unit(xq, -.35, 1), unit(xq * .8, .25, -1), 10, unit(xq * .5, 1, .1)), .0135, .0056, rnd, { taper: .7, tipUp: .6, soft: .4 });
        wisps(fb, ee3, 2, .012, colour, rnd);
      }
    }
  });
  var lg = lb.geometry();
  if (lg) { var lm = new THREE.Mesh(lg, mh); lm.name = 'locks'; lm.castShadow = true; lm.receiveShadow = true; lm.userData.part = 'hair'; head.add(lm); }
  o.__stitch = Object.assign(o.__stitch || {}, { head: fb, rnd: rnd });
}
/* a loop of yarn standing on a curl, tipped a little, half sunk into it */
function loop(buf, s, R0, r, rnd, off) {
  var n = s.n.clone(), t1 = new THREE.Vector3(0, 1, 0).cross(n); if (t1.lengthSq() < 1e-6) t1.set(1, 0, 0); t1.normalize();
  var t2 = new THREE.Vector3().crossVectors(n, t1), ang = rnd() * TAU, tilt = .12 + rnd() * .4;
  var ax = t1.clone().multiplyScalar(Math.cos(ang)).addScaledVector(t2, Math.sin(ang));
  var c = s.p.clone().addScaledVector(ax, off || 0).addScaledVector(n, r * .75);
  var a = ax.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(n, Math.sin(tilt)).normalize();
  var b = new THREE.Vector3().crossVectors(n, ax).normalize(), pts = [], ups = [];
  /* nearly a full ring, its two ends tucked in (into the curl under it) */
  for (var i = 0; i <= 10; i++) { var f = i / 10 * Math.PI * 1.85, p = c.clone().addScaledVector(a, Math.sin(f) * R0).addScaledVector(b, Math.cos(f) * R0).addScaledVector(n, -r * 1.4 * (1 - Math.sin(Math.PI * i / 10))); pts.push(p); ups.push(n); }
  buf.tube(pts, ups, function (t) { var k = .6 + .4 * Math.sin(Math.PI * t); return [r * k, r * .9 * k]; }, null, { rs: 4, uvLen: .02, soft: .3 });
}

/* ---------- the whole figure: hats and the scarf, loose fibres, the meshes ---------- */

export function figure(o, info) {
  var K = info.K, lk = info.lk, near = info.detail === 'near', st = o.__stitch || {};
  delete o.__stitch;
  var accs = o.parts.acc.filter(function (m) { return m.isMesh; });
  /* what they put on, knitted or stitched (near and far: textures; near: the cuff's ribs and the fringe) */
  if (lk.acc === 'beanie' && accs.length >= 2) {
    var bc = accs[0].material.color ? accs[0].material.color.getHex() : info.inner;
    accs[0].material = info.M(bc, { map: knitTex('crown', 4, 1.2), bumpMap: knitTex('crown', 4, 1.2), bumpScale: .01, side: THREE.DoubleSide }, 'plain');
    var cc = accs[1].material.color ? accs[1].material.color.getHex() : info.inner;
    accs[1].material = info.M(cc, { map: knitTex('cuff', 5, 1, true), bumpMap: knitTex('cuff', 5, 1, true), bumpScale: .01, side: THREE.DoubleSide }, 'plain');
    if (near) { var rg = ribbedCuff(K); if (rg) accs[1].geometry = rg; }
  } else if (lk.acc === 'cap' && accs.length >= 3) {
    var capC = accs[0].material.color ? accs[0].material.color.getHex() : info.inner, ct = capTex(capC, K);
    accs[0].material = info.M(0xffffff, { map: ct, bumpMap: ct, bumpScale: .004, side: THREE.DoubleSide }, 'detail', capC);
    var pkC = accs[2].material.color ? accs[2].material.color.getHex() : capC, pt = capTex(pkC, K, true);
    accs[2].material = info.M(0xffffff, { map: pt, bumpMap: pt, bumpScale: .004 }, 'detail', pkC);
  } else if (lk.acc === 'scarf' && accs.length >= 4) {
    var sc = accs[0].material.color ? accs[0].material.color.getHex() : info.inner, sc2 = accs[2].material.color ? accs[2].material.color.getHex() : sc;
    accs[0].material = info.M(sc, { map: knitTex('roll', 8, 2.5, false, Math.PI / 2), bumpMap: knitTex('roll', 8, 2.5, false, Math.PI / 2), bumpScale: .012 }, 'plain');
    accs[1].material = accs[0].material;
    accs[2].material = info.M(sc2, { map: knitTex('end', .34, 1.3), bumpMap: knitTex('end', .34, 1.3), bumpScale: .012 }, 'plain');
    accs[3].material = info.M(sc, { map: knitTex('end', .34, 1.3), bumpMap: knitTex('end', .34, 1.3), bumpScale: .012 }, 'plain');
    if (near) {
      var bb = st.body || (st.body = new Buf(true)), puff = lk.fit === 'puffer';
      fringe(bb, accs[2], o.body, sc2, puff, K, 101);
      fringe(bb, accs[3], o.body, sc, puff, K, 202);
    }
  }
  if (!near) return;
  var rnd = st.rnd || K.seeded(Math.floor(K.hash(JSON.stringify(lk)) * 1e9));
  var body = st.body || new Buf(true), hd = st.head || new Buf(true);
  /* loose fibres: one or two on the shoulders' sides, strands of wool near the coat's own colour (undyed, a little
     of the coat's dye in it), fine, lying on the felt at one end and lifting clear at the other, its tip in the light */
  var bm = o.parts.body[0];
  if (bm && bm.isMesh) {
    var S = sampler(bm.geometry, { wrap: true }), R = rel(bm, o.body), nf = 1 + Math.floor(rnd() * 2);
    var undyed = disp(0xe6dac4), coatC = disp(info.coat != null ? info.coat : 0xe6dac4);
    for (var i = 0; S && i < nf; i++) {
      var u0 = (rnd() < .5 ? .2 : .8) + (rnd() - .5) * .08, v0 = .72 + rnd() * .14, ang = rnd() * TAU, L = .022 + rnd() * .018;
      var col = fromDisp(undyed.clone().lerp(coatC, .3 + .25 * i).multiplyScalar(1.04)), ss = [];
      for (var j = 0; j < 7; j++) {
        var t = j / 6, bend = Math.sin(t * 2.4) * .35, du = Math.cos(ang + bend) * L * t / .95, dv = Math.sin(ang + bend) * L * t / .46;
        var s = moved(S(u0 + du, clamp(v0 + dv, .05, .97)), R); if (!s) { ss = null; break; }
        s.p.addScaledVector(s.n, .0004 + .0075 * Math.pow(t, 2.2)); ss.push(s);
      }
      if (ss) body.tube(ss.map(function (x) { return x.p; }), ss.map(function (x) { return x.n; }), function (t) { var r = .00032 * (1 - .45 * t); return [r, r]; }, vary(col, i), { rs: 3, uvLen: .004 });
    }
  }
  var shell = o.parts.hair[0];
  if (shell && shell.isMesh && !(lk.acc in RIMS)) {
    var Sh = sampler(shell.geometry, { wrap: true }), Rh = rel(shell, o.head), a0 = rnd() * TAU, d0 = azim(a0, .55 + rnd() * .3), s0 = Sh && moved(onDir(Sh, d0), Rh);
    if (s0) {
      var side = new THREE.Vector3(0, 1, 0).cross(s0.n).normalize(), pts = [], ups = [];
      for (var k2 = 0; k2 < 8; k2++) { var t2 = k2 / 7; pts.push(s0.p.clone().addScaledVector(s0.n, .022 * t2 * (1 - .35 * t2)).addScaledVector(side, .02 * t2 * t2).addScaledVector(new THREE.Vector3(0, -1, 0), .006 * t2 * t2 * t2)); ups.push(side); }
      hd.tube(pts, ups, function (t) { var r = .0008 * (1 - .5 * t); return [r, r]; }, fromDisp(disp(info.hair).multiplyScalar(1.2)), { rs: 3, uvLen: .004 });
    }
  }
  var tm = threadMat(K);
  [[body, o.body, 'stitches'], [hd, o.head, 'fibres']].forEach(function (x) {
    var g = x[0].geometry(); if (!g) return;
    var m = new THREE.Mesh(g, tm); m.name = x[2]; m.castShadow = true; m.receiveShadow = true; m.userData.part = 'stitch'; x[1].add(m);
  });
}

/* a scarf's end, fringed: strands of its yarn from its bottom edge, hanging down the front, knotted where they leave */
function fringe(buf, end, body, colour, puff, K, seed) {
  var g = end.geometry, pos = g.attributes.position, uv = g.attributes.uv;
  if (!pos || !uv) return;
  /* the laid grid: its bottom row (t = 0) is the first nu + 1 points; take the row just in from it */
  var nu = 0; while (nu + 1 < pos.count && Math.abs(uv.getY(nu + 1)) < 1e-6) nu++;
  if (nu < 2) return;
  var R = rel(end, body), rnd = K.seeded(seed), N = 7, zf = puff ? K.puffFront : K.frontZ;
  var row = function (s) {
    var f = s * nu, i = Math.min(nu - 1, Math.floor(f)), k = f - i, A = new THREE.Vector3().fromBufferAttribute(pos, nu + 1 + i), B = new THREE.Vector3().fromBufferAttribute(pos, nu + 2 + i);
    return A.lerp(B, k).applyMatrix4(R.m);
  };
  for (var j = 0; j < N; j++) {
    var s = .08 + (j + rnd() * .4) / N * .84, p0 = row(s), L = .036 + rnd() * .014, sp = (s - .5) * .012 + (rnd() - .5) * .004, pts = [], ups = [];
    for (var i = 0; i < 7; i++) {
      var t = i / 6, y = p0.y - L * t, x = p0.x + sp * t * t, zt = zf(y, x) + .0045;
      var z = lerp(p0.z, zt, sstep(0, .5, t));
      pts.push(new THREE.Vector3(x, y, z)); ups.push(new THREE.Vector3(0, 0, 1));
    }
    var c = vary(colour, j);
    buf.tube(pts, ups, function (t) { var r = .0029 * (t < .1 ? 1.45 - t * 4.5 : 1) * (1 - .3 * sstep(.8, 1, t)); return [r, r * .85]; }, c, { rs: 5, uvLen: .01 });
  }
}

/* a beanie's cuff with real ribs: felt's cuff (hatGeo 'beanieCuff4'), finer round and ridged, 40 ribs, the knit
   columns on the ridges where the rib texture puts them */
var CUFF = {};
function ribbedCuff(K) {
  var HD = K.HEAD, key = [HD.a, HD.b, HD.c, HD.p].join(',');
  if (CUFF[key]) return CUFF[key];
  var front = .2, side = .1, back = -.04, off = .021, top = .01, band = .34, fold = .015;
  var TH = Math.PI * .98, g = new THREE.SphereGeometry(1, 160, 18, 0, TAU, 0, TH), pos = g.attributes.position, uv = g.attributes.uv, v = new THREE.Vector3(), s = new THREE.Vector3();
  for (var i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    var h = Math.hypot(v.x, v.z), c = h > 1e-6 ? v.z / h : 1, k = Math.acos(clamp(v.y, -1, 1)) / TH;
    var rim = c >= 0 ? lerp(side, front, c * c) : lerp(side, back, c * c);
    var y = lerp(rim + band, rim, k), w = Math.sqrt(Math.max(0, 1 - y * y));
    s.set(h > 1e-6 ? v.x / h * w : 0, y, h > 1e-6 ? v.z / h * w : 0);
    K.jaw(K.superPoint(s, HD.a, HD.b, HD.c, HD.p));
    var R = s.length(), u = uv.getX(i), rib = .5 + .5 * Math.cos(TAU * (40 * u - .25)), edge = Math.sqrt(Math.max(0, Math.sin(Math.PI * clamp(k, 0, 1))));
    s.multiplyScalar((R + off + top * Math.max(0, y) + fold * edge + .0032 * Math.pow(rib, 1.6) * edge) / R);
    pos.setXYZ(i, s.x, s.y, s.z);
  }
  g = K.named(K.weld(g), 'hat-beanieCuffRib'); g.userData.keep = true;
  return CUFF[key] = g;
}
