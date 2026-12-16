// A globe of dots, over the city search (the person, 11-27: "a little dots globe as well that
// showing the cities as bright dots and the map is dimmed dots").
//
// Since 11-28 it zooms, and by default shows part of the globe, its curve across the top (the person:
// "instead of showing the full globe, it's showing the certain curve/part of the globe that making it
// possible to zoom in"; close-set cities were hard to see and select).
//
// - It sits in a dark frame, a window onto it. The point in the middle of the frame is where it faces:
//   the city you are on in the list. Zoomed out all the way, the whole globe fits; as you zoom in, it
//   leans back so its edge curves across the top of the frame; further in, the edge leaves the frame and
//   you look straight down.
// - Zoom: the wheel or a trackpad pinch, toward the pointer; two fingers on a phone; or + and −.
//   Drag to turn it. Point at a city to see its name; click to pick it.
// - Land is dots in rows of latitude, finer as you zoom in: each finer row, and each dot between two,
//   fades in. Land or sea comes from a coarse map at once and a fine one loaded now (land.ts).
// - Day and night are where the sun says (sun.ts): the lit half is a shade warmer, and a city's dot is
//   amber by day and a cool white at night, like city lights.
// - Zoomed in, the world's cities show too, and the names of those with room for one.
// Drawn on a 2D canvas, only while something moves.
import type { City } from './cities';
import { coarseLand, loadFineLand, type Land } from './land';
import { subsolarPoint } from '../scene/sun.ts';

const RAD = Math.PI / 180;
const smooth = (x: number) => {
	const t = Math.min(1, Math.max(0, x));
	return t * t * (3 - 2 * t);
};
const angDiff = (a: number, b: number) => ((((b - a + 180) % 360) + 360) % 360) - 180;
const wrapLon = (l: number) => ((((l + 180) % 360) + 360) % 360) - 180;

/** zoom 1: the whole globe fits the frame; the frame opens here */
export const ZOOM_START = 1.8;
/** zoomed in all the way: this many pixels a degree (Taipei and Keelung, 0.2° apart, a fingertip apart) */
const MAX_PX_PER_DEG = 120;
/** land dots: rows this far apart at the coarsest, halving at each step down to a twentieth of a degree */
const ROW0 = 3.2;
const STEPS = 6;
/** and about this many pixels between dots (a little closer in a phone's small frame) */
const gapFor = (fit: number) => Math.max(3.8, Math.min(5.2, fit / 36));

/** a point on the globe, and where it is on the canvas now */
interface Spot {
	sl: number;
	cl: number;
	lon: number;
	x: number;
	y: number;
	/** facing us (and how squarely, for fading toward the edge) */
	z: number;
	seen: boolean;
}
interface CityPt extends Spot {
	city: City;
	/** 0 at night … 1 by day, for the sun now */
	day: number;
	/** one of the world's, shown only zoomed in */
	extra: boolean;
}

/** how much of daylight a point has: 1 with the sun 6° up, 0 once it is 6° down (as the shop's light) */
function dayAt(p: { sl: number; cl: number; lon: number }, s: { sl: number; cl: number; lon: number }): number {
	const alt = Math.asin(Math.max(-1, Math.min(1, p.sl * s.sl + p.cl * s.cl * Math.cos(p.lon - s.lon)))) / RAD;
	return smooth((alt + 6) / 12);
}
// the land's 4 steps from night to day, as the sine of the sun's height: smooth((alt + 6) / 12) at ¼, ½, ¾
const DAY_STEPS = [Math.sin(-2.083 * RAD), 0, Math.sin(2.083 * RAD)];

/** a soft round glow, drawn once and stamped under each city */
function glowSprite(rgb: string): HTMLCanvasElement {
	const c = document.createElement('canvas');
	c.width = c.height = 64;
	const g = c.getContext('2d')!;
	const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
	gr.addColorStop(0, `rgba(${rgb},0.55)`);
	gr.addColorStop(0.35, `rgba(${rgb},0.18)`);
	gr.addColorStop(1, `rgba(${rgb},0)`);
	g.fillStyle = gr;
	g.fillRect(0, 0, 64, 64);
	return c;
}

/** how far the globe leans back at a zoom, as the sine of the angle: none with the whole globe in view,
 *  most while its edge curves across the top of the frame, none again close in */
function lean(z: number): number {
	return 0.6 * smooth((z - 1) / 0.7) * (1 - smooth((z - 2.4) / 4.6));
}

export interface Globe {
	/** the cities always on it, and the world's, shown once zoomed in */
	setCities(main: City[], extra?: City[]): void;
	/** cities matching the search; null = no search, all bright */
	setMatches(ids: Set<string> | null): void;
	setActive(id: string | null): void;
	setChosen(id: string | null): void;
	/** turn to a city (instant: no easing); a long way off, it zooms back out to the start first */
	focus(city: City, instant?: boolean): void;
	/** back to where it opens, facing a city */
	home(city: City): void;
	/** zoom in (2) or out (0.5) about the middle, eased */
	zoomBy(factor: number): void;
	setTime(ms: number): void;
	resize(): void;
	onHover(fn: (c: City | null) => void): void;
	onPick(fn: (c: City) => void): void;
	/** whether it can zoom further in and out, each time that changes */
	onZoom(fn: (canIn: boolean, canOut: boolean) => void): void;
	/** for checks: where it faces, its zoom and pixels a degree, and where a city's dot is on the page (null if out of view) */
	view(): { lat: number; lon: number; zoom: number; pxPerDeg: number; fine: boolean };
	point(id: string): { x: number; y: number } | null;
}

export function createGlobe(canvas: HTMLCanvasElement): Globe {
	const ctx = canvas.getContext('2d')!;
	const reduce = matchMedia('(prefers-reduced-motion: reduce)');
	let land: Land = coarseLand();
	let fine = false;
	let cities: CityPt[] = [];
	let extra: CityPt[] = [];
	let matches: Set<string> | null = null;
	let active: string | null = null;
	let chosen: string | null = null;
	let hover: string | null = null;
	let sun = { sl: 0, cl: 1, lon: 0 };
	// where the middle of the frame is, now and where it is going; and the zoom, likewise
	const view = { lat: 20, lon: 120 };
	const want = { lat: 20, lon: 120 };
	let zoom = ZOOM_START;
	let wantZoom = ZOOM_START;
	let W = 0;
	let H = 0;
	let dpr = 1;
	let raf = 0;
	let last = 0;
	let hoverFn: (c: City | null) => void = () => {};
	let pickFn: (c: City) => void = () => {};
	let zoomFn: (canIn: boolean, canOut: boolean) => void = () => {};
	let zoomState = '';
	const warm = glowSprite('255,206,120');
	const cool = glowSprite('205,218,255');
	const widths = new Map<string, number>();

	loadFineLand().then(
		(l) => {
			land = l;
			fine = true;
			kick();
		},
		() => {},
	);

	// land: 4 steps from night to day × 8 steps of fading toward the rim, each one path
	const LAND_STYLE: string[] = [];
	for (let d = 0; d < 4; d++)
		for (let a = 0; a < 8; a++) {
			const t = d / 3;
			const f = 0.3 + (0.7 * (a + 0.5)) / 8;
			const r = Math.round(150 + (238 - 150) * t), g = Math.round(160 + (226 - 160) * t), b = Math.round(196 + (205 - 196) * t);
			LAND_STYLE.push(`rgba(${r},${g},${b},${((0.32 + (0.5 - 0.32) * t) * f).toFixed(3)})`);
		}

	// ---------- where things are ----------

	/** the radius at which the whole globe just fits the frame */
	const fit = () => Math.max(10, Math.min(W, H) / 2 - 1.5);
	const maxZoom = () => Math.max(ZOOM_START * 2, MAX_PX_PER_DEG / RAD / fit());
	const clampZoom = (z: number) => Math.min(maxZoom(), Math.max(1, z));

	// the globe as drawn: its radius, where its centre is on the canvas, and the point it is turned to
	// (below the middle of the frame by the lean, so the middle of the frame is `view`)
	const G = { R: 1, gx: 0, gy: 0, s0: 0, c0: 1, l0: 0, cosLean: 1 };
	function geom(): void {
		const s = lean(zoom);
		G.R = zoom * fit();
		G.gx = W / 2;
		G.gy = H / 2 + G.R * s;
		const lat0 = view.lat * RAD - Math.asin(s);
		G.s0 = Math.sin(lat0);
		G.c0 = Math.cos(lat0);
		G.l0 = view.lon * RAD;
		G.cosLean = Math.sqrt(1 - s * s);
	}

	/** a city's place on the canvas, from where the globe faces now */
	function place(c: Spot): void {
		const dl = c.lon - G.l0;
		const cd = Math.cos(dl);
		c.z = G.s0 * c.sl + G.c0 * c.cl * cd;
		c.x = G.gx + c.cl * Math.sin(dl) * G.R;
		c.y = G.gy - (G.c0 * c.sl - G.s0 * c.cl * cd) * G.R;
		c.seen = c.z > 0.05 && c.x > -20 && c.x < W + 20 && c.y > -20 && c.y < H + 20;
	}

	/** the latitude and longitude under a point of the canvas, or null off the globe */
	function unproject(X: number, Y: number): { lat: number; lon: number } | null {
		const x = (X - G.gx) / G.R;
		const y = (G.gy - Y) / G.R;
		const rr = x * x + y * y;
		if (rr >= 1) return null;
		const z = Math.sqrt(1 - rr);
		const sl = y * G.c0 + z * G.s0;
		const lon = G.l0 + Math.atan2(x, z * G.c0 - y * G.s0);
		return { lat: Math.asin(Math.max(-1, Math.min(1, sl))) / RAD, lon: wrapLon(lon / RAD) };
	}

	/** turn the globe as if the ground under the pointer moved by (dx, dy) pixels */
	function pan(dx: number, dy: number): void {
		const R = zoom * fit();
		view.lon = wrapLon(view.lon - dx / (R * Math.max(0.25, Math.cos(view.lat * RAD)) * RAD));
		view.lat = Math.max(-80, Math.min(80, view.lat + dy / (R * Math.sqrt(1 - lean(zoom) ** 2) * RAD)));
		want.lon = view.lon;
		want.lat = view.lat;
	}

	/** zoom by a factor at once, keeping the ground under (X, Y) under it */
	function zoomAt(X: number, Y: number, factor: number): void {
		geom();
		const under = unproject(X, Y);
		zoom = wantZoom = clampZoom(zoom * factor);
		if (under) {
			const c: Spot = { sl: Math.sin(under.lat * RAD), cl: Math.cos(under.lat * RAD), lon: under.lon * RAD, x: 0, y: 0, z: 0, seen: false };
			for (let i = 0; i < 8; i++) {
				geom();
				place(c);
				if (c.z <= 0 || Math.hypot(X - c.x, Y - c.y) < 0.2) break;
				pan(X - c.x, Y - c.y);
			}
		}
		kick();
	}

	// ---------- drawing ----------

	function draw(): void {
		if (!W || !H) return;
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		geom();
		const { R, gx, gy } = G;
		const k = Math.min(1.45, Math.max(0.8, Math.sqrt((2 * fit()) / 170)));
		const pxPerDeg = R * RAD;

		// space, and a thin warm haze round the globe's edge
		const sky = ctx.createLinearGradient(0, 0, 0, H);
		sky.addColorStop(0, '#191713');
		sky.addColorStop(1, '#100f0d');
		ctx.fillStyle = sky;
		ctx.fillRect(0, 0, W, H);
		const hz = 16 * k;
		const haze = ctx.createRadialGradient(gx, gy, R, gx, gy, R + hz);
		haze.addColorStop(0, 'rgba(255,222,170,0.16)');
		haze.addColorStop(1, 'rgba(255,222,170,0)');
		ctx.fillStyle = haze;
		ctx.beginPath();
		ctx.arc(gx, gy, R + hz, 0, Math.PI * 2);
		ctx.fill();

		// the ball: warm dark ink, a little lighter toward the top left
		const ball = ctx.createRadialGradient(gx - R * 0.35, gy - R * 0.4, R * 0.1, gx, gy, R);
		ball.addColorStop(0, '#36322b');
		ball.addColorStop(1, '#1d1b18');
		ctx.fillStyle = ball;
		ctx.beginPath();
		ctx.arc(gx, gy, R, 0, Math.PI * 2);
		ctx.fill();

		// the lit half: the half-disc toward the sun, and the terminator's ellipse
		const sp = { x: 0, y: 0, z: 0 };
		{
			const dl = sun.lon - G.l0;
			const cd = Math.cos(dl);
			sp.x = sun.cl * Math.sin(dl);
			sp.y = G.c0 * sun.sl - G.s0 * sun.cl * cd;
			sp.z = G.s0 * sun.sl + G.c0 * sun.cl * cd;
		}
		const phi = Math.atan2(-sp.y, sp.x);
		ctx.save();
		ctx.beginPath();
		ctx.arc(gx, gy, R, phi - Math.PI / 2, phi + Math.PI / 2);
		ctx.ellipse(gx, gy, Math.max(0.001, R * Math.abs(sp.z)), R, phi, Math.PI / 2, (3 * Math.PI) / 2, sp.z < 0);
		ctx.closePath();
		const lit = ctx.createRadialGradient(gx + sp.x * R * 0.6, gy - sp.y * R * 0.6, 0, gx, gy, R * 1.2);
		lit.addColorStop(0, 'rgba(255,226,178,0.16)');
		lit.addColorStop(1, 'rgba(255,226,178,0.06)');
		ctx.fillStyle = lit;
		ctx.fill();
		ctx.restore();

		drawLand(pxPerDeg);

		// cities: bright, amber by day and cool white at night; the ones a search leaves out stay faint.
		// The world's show as you zoom in.
		const shown = smooth((pxPerDeg - 9) / 6);
		for (const c of cities) place(c);
		if (shown > 0) for (const c of extra) place(c);
		const drawCity = (c: CityPt, big: boolean) => {
			if (!c.seen) return;
			const out = matches && !matches.has(c.city.id);
			const a0 = c.extra && !big ? shown : 1;
			const edge = a0 * (0.45 + 0.55 * Math.min(1, c.z * 1.6));
			const r = (big ? 3.1 : out ? 1.3 : c.extra ? 1.7 : 2.0) * k;
			if (!out) {
				const gs = (big ? 26 : c.extra ? 11 : 15) * k;
				ctx.globalAlpha = edge * (big ? 0.9 : 0.75);
				ctx.drawImage(c.day > 0.5 ? warm : cool, c.x - gs / 2, c.y - gs / 2, gs, gs);
			}
			ctx.globalAlpha = edge * (out ? 0.35 : 1);
			const t = c.day;
			ctx.fillStyle = `rgb(${Math.round(232 + 23 * t)},${Math.round(238 - 26 * t)},${Math.round(255 - 140 * t)})`;
			ctx.beginPath();
			ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
			ctx.fill();
			ctx.globalAlpha = 1;
		};
		let top: CityPt | null = null;
		let mine: CityPt | null = null;
		const showing = hover ?? active;
		if (shown > 0)
			for (const c of extra) {
				if (c.city.id === showing) top = c;
				else drawCity(c, false);
			}
		for (const c of cities) {
			if (c.city.id === showing) top = c;
			else if (c.city.id === chosen) mine = c;
			else drawCity(c, false);
		}
		if (mine) {
			drawCity(mine, false);
			if (mine.seen) ring(mine, 5.5, 0.55);
		}
		if (top) {
			drawCity(top, true);
			if (top.seen) ring(top, 8, 0.9);
		}
		names(top, mine, smooth((pxPerDeg - 14) / 10), shown);

		// the globe's rim, where it is in the frame
		ctx.strokeStyle = 'rgba(255,240,220,0.10)';
		ctx.lineWidth = 1;
		ctx.beginPath();
		ctx.arc(gx, gy, R, 0, Math.PI * 2);
		ctx.stroke();

		const state = `${wantZoom < maxZoom() - 1e-6}${wantZoom > 1 + 1e-6}`;
		if (state !== zoomState) {
			zoomState = state;
			zoomFn(wantZoom < maxZoom() - 1e-6, wantZoom > 1 + 1e-6);
		}

		function ring(c: CityPt, r: number, a: number) {
			ctx.strokeStyle = `rgba(255,246,232,${a})`;
			ctx.lineWidth = 1;
			ctx.beginPath();
			ctx.arc(c.x, c.y, r * k, 0, Math.PI * 2);
			ctx.stroke();
		}
	}

	/** the land's dots: rows of latitude, finer as you zoom in, only those in the frame */
	function drawLand(pxPerDeg: number): void {
		const L = Math.log2((pxPerDeg * ROW0) / gapFor(fit()));
		const step = Math.max(0, Math.min(STEPS, Math.floor(L)));
		const fade = step < STEPS ? smooth((L - step - 0.45) / 0.5) : 0;
		const kd = fade > 0.01 ? step + 1 : step;
		const rowGap = ROW0 / 2 ** kd;
		const gap = pxPerDeg * (ROW0 / 2 ** step);
		const dr = Math.max(0.6, Math.min(2.6, 0.3 * gap * (1 - fade / 2)));
		const { R, gx, gy, s0, c0, l0 } = G;
		const paths: Path2D[] = [];
		for (let i = 0; i < 64; i++) paths.push(new Path2D());
		const ss = sun.sl, sc = sun.cl, sl0 = sun.lon;

		// how far north and south, and east and west, the frame reaches: from points round its edge,
		// unless the globe's own edge is in the frame (then the whole side facing us)
		let lat0 = -90, lat1 = 90, lonA = 0, lonB = 0;
		let box = true;
		const pts: { lat: number; lon: number }[] = [];
		for (let i = 0; i <= 8 && box; i++) {
			for (const [X, Y] of [[(W * i) / 8, 0], [(W * i) / 8, H], [0, (H * i) / 8], [W, (H * i) / 8]]) {
				const p = unproject(X, Y);
				if (!p) {
					box = false;
					break;
				}
				pts.push(p);
			}
		}
		if (box) {
			lat0 = Math.min(...pts.map((p) => p.lat)) - rowGap;
			lat1 = Math.max(...pts.map((p) => p.lat)) + rowGap;
			const d = pts.map((p) => angDiff(view.lon, p.lon));
			lonA = view.lon + Math.min(...d);
			lonB = view.lon + Math.max(...d);
			// a pole in the frame: every longitude
			for (const pole of [90, -90]) {
				const z = s0 * Math.sin(pole * RAD);
				const y = gy - c0 * Math.sin(pole * RAD) * R;
				if (z > 0 && y >= 0 && y <= H) {
					lonA = -180;
					lonB = 180;
					if (pole > 0) lat1 = 90;
					else lat0 = -90;
				}
			}
		}
		const fromRow = Math.ceil(Math.max(-90, lat0) / rowGap);
		const toRow = Math.floor(Math.min(90, lat1) / rowGap);
		for (let j = fromRow; j <= toRow; j++) {
			const lat = j * rowGap;
			const sl = Math.sin(lat * RAD), cl = Math.cos(lat * RAD);
			// the step this row first shows at, its dots then, and whether they sat between the row's neighbours'
			const jj = j * 2 ** (STEPS - kd);
			let born = 0;
			if (jj !== 0) {
				let tz = 0;
				while (tz < STEPS && (Math.abs(jj) / 2 ** tz) % 2 === 0) tz++;
				born = STEPS - tz;
			}
			const n0 = Math.max(1, Math.round((360 * cl) / (ROW0 / 2 ** born)));
			const half0 = born > 0 || Math.abs(jj / 2 ** STEPS) % 2 === 1 ? 0.5 : 0;
			const n = n0 * 2 ** (kd - born);
			const off = kd === born ? half0 : 0;
			const shift = kd - 1 === born && half0 ? 1 : 0;
			const rowNew = fade > 0.01 && born === kd;
			const lonStep = 360 / n;
			// the longitudes to look at: the frame's, or the side facing us
			let a: number, b: number;
			if (box) {
				a = lonA;
				b = lonB;
			} else {
				const A = c0 * cl;
				const B = 0.02 - s0 * sl;
				if (Math.abs(A) < 1e-9) {
					if (B >= 0) continue;
					a = -180;
					b = 180;
				} else {
					const q = B / A;
					if (A > 0) {
						if (q >= 1) continue;
						const h = q <= -1 ? 180 : Math.acos(q) / RAD;
						a = view.lon - h;
						b = view.lon + h;
					} else {
						if (q <= -1) continue;
						const h = q >= 1 ? 180 : 180 - Math.acos(q) / RAD;
						a = view.lon + 180 - h;
						b = view.lon + 180 + h;
					}
				}
			}
			const m0 = Math.ceil((a + 180) / lonStep - off);
			const m1 = Math.min(m0 + n - 1, Math.floor((b + 180) / lonStep - off));
			for (let mm = m0; mm <= m1; mm++) {
				const m = ((mm % n) + n) % n;
				const lon = -180 + (m + off) * lonStep;
				if (!land.at(lat, lon)) continue;
				const dl = lon * RAD - l0;
				const cd = Math.cos(dl);
				const z = s0 * sl + c0 * cl * cd;
				if (z <= 0.02) continue;
				const x = gx + cl * Math.sin(dl) * R;
				const y = gy - (c0 * sl - s0 * cl * cd) * R;
				if (x < -dr || x > W + dr || y < -dr || y > H + dr) continue;
				const isNew = rowNew || (fade > 0.01 && born < kd && ((m - shift) & 1) === 1);
				const h = sl * ss + cl * sc * Math.cos(lon * RAD - sl0);
				const d = h < DAY_STEPS[0] ? 0 : h < DAY_STEPS[1] ? 1 : h < DAY_STEPS[2] ? 2 : 3;
				const path = paths[(isNew ? 32 : 0) + d * 8 + Math.min(7, Math.floor(z * 8))];
				path.moveTo(x + dr, y);
				path.arc(x, y, dr, 0, Math.PI * 2);
			}
		}
		paths.forEach((path, i) => {
			ctx.globalAlpha = i >= 32 ? fade : 1;
			ctx.fillStyle = LAND_STYLE[i % 32];
			ctx.fill(path);
		});
		ctx.globalAlpha = 1;
	}

	/** names: the city you are on, in a dark pill; zoomed in, the others' too, where there is room */
	function names(top: CityPt | null, mine: CityPt | null, others: number, shown: number): void {
		const k = Math.min(1.12, Math.max(0.9, Math.sqrt((2 * fit()) / 170)));
		const boxes: [number, number, number, number][] = [];
		const width = (text: string) => {
			const key = ctx.font + '|' + text;
			let w = widths.get(key);
			if (w == null) widths.set(key, (w = ctx.measureText(text).width));
			return w;
		};
		// a name goes right of its dot, else left, else over it, else under it: wherever it has room
		const spot = (c: CityPt, w: number): [number, number] | null => {
			const gap = 9;
			const at: [number, number][] = [
				[c.x + gap, c.y + 4],
				[c.x - gap - w, c.y + 4],
				[c.x - w / 2, c.y - 8],
				[c.x - w / 2, c.y + 15],
			];
			for (const [x, y] of at) {
				const bx: [number, number, number, number] = [x - 3, y - 11, x + w + 3, y + 3];
				if (bx[0] < 2 || bx[2] > W - 2 || bx[1] < 2 || bx[3] > H - 2) continue;
				if (boxes.some((o) => bx[0] < o[2] && bx[2] > o[0] && bx[1] < o[3] && bx[3] > o[1])) continue;
				boxes.push(bx);
				return [x, y];
			}
			return null;
		};
		if (top?.seen) {
			ctx.font = `500 ${Math.round(11.5 * k)}px Inter, system-ui, sans-serif`;
			const text = top.city.name;
			const w = ctx.measureText(text).width;
			const gap = 10 + 4 * k;
			const left = top.x + gap + w > W - 6;
			const x = left ? top.x - gap - w : top.x + gap;
			const y = top.y + 4;
			boxes.push([x - 5, y - 12, x + w + 5, y + 4]);
			ctx.fillStyle = 'rgba(20,18,16,0.6)';
			ctx.beginPath();
			ctx.roundRect?.(x - 5, y - 12, w + 10, 16, 8);
			ctx.fill();
			ctx.fillStyle = '#fbf6ec';
			ctx.fillText(text, x, y);
		}
		if (others < 0.02) return;
		// no name over another city's dot, so it can't read as that city's
		const dot = (c: CityPt) => boxes.push([c.x - 3.5, c.y - 3.5, c.x + 3.5, c.y + 3.5]);
		for (const c of cities) if (c.seen) dot(c);
		if (shown > 0.5) for (const c of extra) if (c.seen) dot(c);
		// the rest, most wanted first: yours, what the search found, the hand-picked, then the world's by size
		ctx.font = `500 ${Math.max(10, Math.round(10.5 * k))}px Inter, system-ui, sans-serif`;
		const want: CityPt[] = [];
		if (mine?.seen) want.push(mine);
		const fits = (c: CityPt) => c.seen && c !== top && c !== mine && (!matches || matches.has(c.city.id));
		for (const c of cities) if (fits(c) && matches) want.push(c);
		for (const c of cities) if (fits(c) && !matches) want.push(c);
		if (shown > 0.5) for (const c of extra) if (fits(c)) want.push(c);
		ctx.lineWidth = 3;
		ctx.lineJoin = 'round';
		let n = 0;
		for (const c of want) {
			if (n >= 40) break;
			const w = width(c.city.name);
			const at = spot(c, w);
			if (!at) continue;
			n++;
			ctx.globalAlpha = others * (c.extra ? shown : 1);
			ctx.strokeStyle = 'rgba(20,18,16,0.7)';
			ctx.strokeText(c.city.name, at[0], at[1]);
			ctx.fillStyle = 'rgba(251,246,236,0.86)';
			ctx.fillText(c.city.name, at[0], at[1]);
		}
		ctx.globalAlpha = 1;
	}

	function frame(t: number): void {
		raf = 0;
		const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016;
		last = t;
		let moving = false;
		const e = reduce.matches ? 1 : 1 - Math.exp(-dt * 6);
		if (!pointers.size) {
			const dLon = angDiff(view.lon, want.lon);
			const dLat = want.lat - view.lat;
			if (Math.abs(dLon) > 0.002 || Math.abs(dLat) > 0.002) {
				view.lon = wrapLon(view.lon + dLon * e);
				view.lat += dLat * e;
				moving = true;
			} else {
				view.lon = want.lon;
				view.lat = want.lat;
			}
		}
		const dz = Math.log(wantZoom / zoom);
		if (Math.abs(dz) > 0.002) {
			zoom *= Math.exp(dz * e);
			moving = true;
		} else zoom = wantZoom;
		draw();
		if (moving) kick();
		else last = 0;
	}
	function kick(): void {
		if (!raf) raf = requestAnimationFrame(frame);
	}

	// ---------- pointing, turning, zooming ----------

	function cityAt(X: number, Y: number): CityPt | null {
		geom();
		const shown = smooth((zoom * fit() * RAD - 9) / 6);
		let best: CityPt | null = null;
		let bd = (11 * Math.min(1.45, Math.max(0.8, Math.sqrt((2 * fit()) / 170)))) ** 2;
		const look = (c: CityPt) => {
			place(c);
			if (!c.seen || (matches && !matches.has(c.city.id))) return;
			const d = (c.x - X) ** 2 + (c.y - Y) ** 2;
			// the hand-picked win a near tie with the world's
			if (d < bd * (c.extra ? 0.7 : 1)) {
				bd = d;
				best = c;
			}
		};
		for (const c of cities) look(c);
		if (shown > 0.4) for (const c of extra) look(c);
		return best;
	}

	const local = (e: PointerEvent | WheelEvent) => {
		const r = canvas.getBoundingClientRect();
		return { x: e.clientX - r.left, y: e.clientY - r.top };
	};
	const pointers = new Map<number, { x: number; y: number }>();
	let drag: { x: number; y: number; moved: boolean } | null = null;
	let pinch: { d: number; x: number; y: number } | null = null;
	const two = () => {
		const [a, b] = [...pointers.values()];
		return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
	};

	canvas.addEventListener('pointerdown', (e) => {
		const p = local(e);
		pointers.set(e.pointerId, p);
		try {
			canvas.setPointerCapture(e.pointerId);
		} catch {
			/* fine */
		}
		if (pointers.size === 1) drag = { x: p.x, y: p.y, moved: false };
		else if (pointers.size === 2) {
			pinch = two();
			if (drag) drag.moved = true;
		}
	});
	canvas.addEventListener('pointermove', (e) => {
		const p = local(e);
		const was = pointers.get(e.pointerId);
		if (was) {
			pointers.set(e.pointerId, p);
			if (pinch && pointers.size >= 2) {
				const now = two();
				zoomAt(now.x, now.y, now.d / Math.max(1, pinch.d));
				pan(now.x - pinch.x, now.y - pinch.y);
				pinch = now;
				kick();
				return;
			}
			if (drag) {
				if (!drag.moved && Math.hypot(p.x - drag.x, p.y - drag.y) > 4) {
					drag.moved = true;
					canvas.classList.add('turning');
				}
				if (drag.moved) {
					pan(p.x - was.x, p.y - was.y);
					if (hover) {
						hover = null;
						hoverFn(null);
					}
					kick();
					return;
				}
			}
		}
		if (e.pointerType !== 'mouse' && !was) return;
		const c = cityAt(p.x, p.y);
		const id = c?.city.id ?? null;
		canvas.classList.toggle('on-city', !!c);
		if (id !== hover) {
			hover = id;
			hoverFn(c?.city ?? null);
			kick();
		}
	});
	const end = (e: PointerEvent) => {
		if (!pointers.delete(e.pointerId)) return;
		if (pointers.size < 2) pinch = null;
		if (pointers.size) return;
		const d = drag;
		drag = null;
		canvas.classList.remove('turning');
		if (d && !d.moved && e.type === 'pointerup') {
			const p = local(e);
			const c = cityAt(p.x, p.y);
			if (c) pickFn(c.city);
		}
		kick();
	};
	canvas.addEventListener('pointerup', end);
	canvas.addEventListener('pointercancel', end);
	canvas.addEventListener('pointerleave', () => {
		if (hover && !pointers.size) {
			hover = null;
			hoverFn(null);
			canvas.classList.remove('on-city');
			kick();
		}
	});
	// the wheel, or a trackpad's pinch (which comes as the wheel with ctrl held), zooms toward the pointer
	canvas.addEventListener(
		'wheel',
		(e) => {
			e.preventDefault();
			const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
			const p = local(e);
			zoomAt(p.x, p.y, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0025)));
		},
		{ passive: false },
	);

	const toPt = (city: City, isExtra: boolean): CityPt => ({ city, sl: Math.sin(city.lat * RAD), cl: Math.cos(city.lat * RAD), lon: city.lon * RAD, day: 1, x: 0, y: 0, z: 0, seen: false, extra: isExtra });
	const find = (id: string) => cities.find((x) => x.city.id === id) ?? extra.find((x) => x.city.id === id) ?? null;

	const api: Globe = {
		setCities(main, more = []) {
			cities = main.map((c) => toPt(c, false));
			const ids = new Set(main.map((c) => c.id));
			extra = more.filter((c) => !ids.has(c.id)).map((c) => toPt(c, true));
			for (const c of cities) c.day = dayAt(c, sun);
			for (const c of extra) c.day = dayAt(c, sun);
			kick();
		},
		setMatches(ids) {
			matches = ids;
			kick();
		},
		setActive(id) {
			active = id;
			kick();
		},
		setChosen(id) {
			chosen = id;
			kick();
		},
		focus(city, instant) {
			// zoomed in, and the city is out past the frame: back out to the start on the way there
			geom();
			const span = Math.min(W, H) / 2 / (G.R * RAD);
			const far =
				Math.acos(
					Math.max(-1, Math.min(1, Math.sin(view.lat * RAD) * Math.sin(city.lat * RAD) + Math.cos(view.lat * RAD) * Math.cos(city.lat * RAD) * Math.cos((city.lon - view.lon) * RAD))),
				) / RAD;
			if (wantZoom > ZOOM_START && far > span * 1.2) wantZoom = ZOOM_START;
			want.lon = city.lon;
			// the whole globe in view: lean toward the city's latitude, not all the way, so it keeps its tilt
			want.lat = wantZoom < 1.3 ? Math.max(-55, Math.min(55, city.lat * 0.8)) : Math.max(-80, Math.min(80, city.lat));
			if (instant) {
				view.lon = want.lon;
				view.lat = want.lat;
				zoom = wantZoom;
			}
			kick();
		},
		home(city) {
			wantZoom = zoom = ZOOM_START;
			api.focus(city, true);
		},
		zoomBy(factor) {
			wantZoom = clampZoom(wantZoom * factor);
			kick();
		},
		setTime(ms) {
			const s = subsolarPoint(ms);
			sun = { sl: Math.sin(s.lat * RAD), cl: Math.cos(s.lat * RAD), lon: s.lon * RAD };
			for (const c of cities) c.day = dayAt(c, sun);
			for (const c of extra) c.day = dayAt(c, sun);
			kick();
		},
		resize() {
			const w = Math.round(canvas.clientWidth);
			const h = Math.round(canvas.clientHeight);
			dpr = Math.min(3, window.devicePixelRatio || 1);
			if (w && h && (w !== W || h !== H || canvas.width !== Math.round(w * dpr))) {
				W = w;
				H = h;
				canvas.width = Math.round(w * dpr);
				canvas.height = Math.round(h * dpr);
				zoom = clampZoom(zoom);
				wantZoom = clampZoom(wantZoom);
			}
			kick();
		},
		onHover(fn) {
			hoverFn = fn;
		},
		onPick(fn) {
			pickFn = fn;
		},
		onZoom(fn) {
			zoomFn = fn;
			zoomState = '';
			kick();
		},
		view: () => ({ lat: view.lat, lon: view.lon, zoom, pxPerDeg: zoom * fit() * RAD, fine }),
		point(id) {
			const c = find(id);
			if (!c) return null;
			geom();
			place(c);
			if (!c.seen || c.x < 0 || c.x > W || c.y < 0 || c.y > H) return null;
			const r = canvas.getBoundingClientRect();
			return { x: r.left + c.x, y: r.top + c.y };
		},
	};
	// keep it sized to its box when the window (or the layout) changes
	if (window.ResizeObserver) new ResizeObserver(() => api.resize()).observe(canvas);
	return api;
}
