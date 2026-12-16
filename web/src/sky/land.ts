// Land or sea, anywhere, for the globe's dots. Two maps from Natural Earth (scripts/make-land.mjs):
// a coarse one, half a degree a cell, always there; and a fine one, a tenth of a degree, loaded when the
// globe first shows, for zooming in (the person, 11-28: close-set cities were hard to see and select).
import { LAND_COARSE } from './land-coarse';

export interface Land {
	/** degrees a cell */
	res: number;
	at(lat: number, lon: number): boolean;
}

/** A map from its runs: per row from the north, how many runs, then sea, land, sea … cells (7-bit groups, base64). */
export function decodeLand(res: number, runs: string): Land {
	const W = Math.round(360 / res);
	const H = Math.round(180 / res);
	const bits = new Uint8Array(Math.ceil((W * H) / 8));
	const bin = atob(runs);
	let p = 0;
	const next = () => {
		let n = 0;
		let s = 0;
		let b: number;
		do {
			b = bin.charCodeAt(p++);
			n |= (b & 127) << s;
			s += 7;
		} while (b & 128);
		return n;
	};
	const fill = (a: number, b: number) => {
		for (; a < b && a & 7; a++) bits[a >> 3] |= 1 << (a & 7);
		for (; a + 8 <= b; a += 8) bits[a >> 3] = 255;
		for (; a < b; a++) bits[a >> 3] |= 1 << (a & 7);
	};
	for (let r = 0; r < H; r++) {
		const k = next();
		let c = r * W;
		for (let i = 0; i < k; i++) {
			const n = next();
			if (i & 1) fill(c, c + n);
			c += n;
		}
	}
	return {
		res,
		at(lat, lon) {
			const r = Math.min(H - 1, Math.max(0, Math.floor((90 - lat) / res)));
			let c = Math.floor((lon + 180) / res) % W;
			if (c < 0) c += W;
			const i = r * W + c;
			return ((bits[i >> 3] >> (i & 7)) & 1) === 1;
		},
	};
}

let coarse: Land | null = null;
/** The coarse map, half a degree a cell. */
export function coarseLand(): Land {
	return (coarse ??= decodeLand(LAND_COARSE.res, LAND_COARSE.runs));
}

let fine: Promise<Land> | null = null;
/** The fine map, a tenth of a degree a cell, loaded once (about 50 KB over the wire). */
export function loadFineLand(): Promise<Land> {
	return (fine ??= import('./land-fine').then((m) => decodeLand(m.LAND_FINE.res, m.LAND_FINE.runs)));
}
