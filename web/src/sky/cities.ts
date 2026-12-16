// The cities you can set the shop's sky to (the person, 11-27: "allow the user to select a city", then
// "the location selector need to be nicer, and can search the city", then "let's do the GeoNames list").
//
// - LISTED: the ~150 hand-picked ones (curated.ts), with 中文 and nicknames. They are the list you see
//   before typing and the dots always on the globe, and always there, with no loading.
// - The world: ~1,250 more from GeoNames (world-cities.ts, about 40 KB compressed), for the search.
//   Loaded only when someone opens the search (loadWorld), so the page stays as light as before.
// Each has its centre's latitude and longitude, for the sun; its time zone, for the clock beside it;
// its name in English and 中文, and its country, for the search. Within a time zone the first city is
// the one a browser in that zone starts on.
import { COUNTRIES, ROWS } from './curated';

export interface City {
	id: string;
	name: string;
	zh: string;
	country: string;
	countryZh: string;
	/** for the list before typing; '' for the world's cities */
	region: string;
	/** its country's code (ISO 3166), for the country's name in other languages; not on cities kept from before */
	cc?: string;
	lat: number;
	lon: number;
	tz: string;
	/** other names people type: SF, NYC, Saigon, Bombay, Lodz … */
	aka: string[];
	/** hand-picked: in the list before typing, and always on the globe */
	listed: boolean;
}

export const LISTED: City[] = ROWS.map(([id, name, zh, cc, lat, lon, tz, aka]) => {
	const [country, countryZh, region] = COUNTRIES[cc];
	return { id, name, zh, country, countryZh, region, cc, lat, lon, tz, aka: aka ? aka.split('|') : [], listed: true };
});
export const REGION_NAMES = [...new Set(LISTED.map((c) => c.region))];

/** The shop's own city, for a browser whose zone matches nothing. */
export const HOME_CITY = 'taipei';

// ---------- the world's cities, loaded when wanted ----------

let world: City[] | null = null;
let loading: Promise<City[]> | null = null;

/** A country's name from the browser's own data, in English or 中文 (cached). */
const countryNames = new Map<string, string>();
function countryName(cc: string, lang: 'en' | 'zh-Hant'): string {
	const key = lang + cc;
	let n = countryNames.get(key);
	if (n == null) {
		const mine = COUNTRIES[cc];
		try {
			n = mine ? mine[lang === 'en' ? 0 : 1] : (new Intl.DisplayNames([lang], { type: 'region' }).of(cc) ?? cc);
		} catch {
			n = cc;
		}
		countryNames.set(key, n);
	}
	return n;
}

export function parseWorld(text: string, zones: string[]): City[] {
	return text.split('\n').map((line) => {
		const [gid, name, lat, lon, cc, tz, zh, aka] = line.split('|');
		return {
			id: 'gn' + gid,
			name,
			zh,
			country: countryName(cc, 'en'),
			countryZh: countryName(cc, 'zh-Hant'),
			region: '',
			cc,
			lat: +lat,
			lon: +lon,
			tz: zones[+tz],
			aka: aka ? aka.split(';') : [],
			listed: false,
		};
	});
}

/** The world's cities (from GeoNames), loaded once, the first time they are wanted. */
export function loadWorld(): Promise<City[]> {
	if (world) return Promise.resolve(world);
	loading ??= import('./world-cities').then((m) => (world = parseWorld(m.WORLD, m.WORLD_TZ)));
	return loading;
}
export function worldLoaded(): boolean {
	return !!world;
}

/** Every city there is so far: the hand-picked ones, then the world's once loaded (biggest first). */
export function allCities(): City[] {
	return world ? LISTED.concat(world) : LISTED;
}

export function cityById(id: string | null | undefined): City | null {
	return allCities().find((c) => c.id === id) ?? null;
}

// ---------- finding a city by what people type ----------

/** For matching what people type: lower case, no accents (São → sao), 臺 as 台. */
export function fold(s: string): string {
	return s
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/臺/g, '台')
		.replace(/[’'.,]/g, '')
		.trim();
}

interface Keys {
	names: string[];
	words: string[];
	countries: string[];
}
const KEYS = new WeakMap<City, Keys>();
function keys(c: City): Keys {
	let k = KEYS.get(c);
	if (!k) {
		k = { names: [c.name, c.zh, ...c.aka].filter(Boolean).map(fold), words: fold(c.name).split(/[\s-]+/), countries: [c.country, c.countryZh].map(fold) };
		KEYS.set(c, k);
	}
	return k;
}

/** The cities matching what was typed, best first: a name (English, 中文 or another) that starts
 *  with it, then a word of the name, then the country, then a name that has it anywhere; within each,
 *  the hand-picked ones first, then the world's by size. Nothing typed: the hand-picked list. */
export function searchCities(query: string): City[] {
	const q = fold(query).replace(/\s+/g, ' ');
	if (!q) return LISTED.slice();
	const scored: [number, number, City][] = [];
	allCities().forEach((c, i) => {
		const k = keys(c);
		let s = -1;
		if (k.names.some((n) => n === q)) s = 0;
		else if (k.names.some((n) => n.startsWith(q))) s = 1;
		else if (k.words.some((w) => w.startsWith(q))) s = 2;
		else if (k.countries.some((n) => n.startsWith(q))) s = 3;
		else if (k.names.some((n) => n.includes(q))) s = 4;
		if (s >= 0) scored.push([s, i, c]);
	});
	return scored.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
}

// ---------- which city a browser starts on ----------

/** Minutes ahead of UTC in a time zone at an instant. */
export function offsetMinutes(tz: string, ms: number): number {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: tz,
		hourCycle: 'h23',
		year: 'numeric',
		month: 'numeric',
		day: 'numeric',
		hour: 'numeric',
		minute: 'numeric',
		second: 'numeric',
	}).formatToParts(new Date(ms));
	const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
	const wall = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
	return Math.round((wall - Math.floor(ms / 1000) * 1000) / 60_000);
}

/** The city a browser starts on: the first one in its time zone; else one whose clock reads the
 *  same right now; else Taipei. Uses the cities loaded so far. */
export function cityForZone(tz: string | undefined, ms = Date.now()): City {
	const home = LISTED.find((c) => c.id === HOME_CITY)!;
	if (!tz) return home;
	const all = allCities();
	const same = all.find((c) => c.tz === tz);
	if (same) return same;
	try {
		const off = offsetMinutes(tz, ms);
		const seen = new Map<string, number>();
		return (
			all.find((c) => {
				if (!seen.has(c.tz)) seen.set(c.tz, offsetMinutes(c.tz, ms));
				return seen.get(c.tz) === off;
			}) ?? home
		);
	} catch {
		return home;
	}
}

/** Whether a zone has a city of its own among the hand-picked ones (else the world's may have one). */
export function zoneListed(tz: string | undefined): boolean {
	return !!tz && LISTED.some((c) => c.tz === tz);
}
