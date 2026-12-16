// Where the sun is, for a place and a moment: Wayside's app/src/sky/sun.ts (the NOAA model, ported from Jiyu), ported.
import * as THREE from "three";

const rad = (d: number) => (d * Math.PI) / 180, deg = (r: number) => (r * 180) / Math.PI;
const fold = (d: number) => { const w = d % 360; return w < 0 ? w + 360 : w; };
const SUNSET_ALTITUDE = -0.833;

function solarPosition(jc: number) {
  const L = fold(280.46646 + jc * (36000.76983 + jc * 0.0003032));
  const M = 357.52911 + jc * (35999.05029 - 0.0001537 * jc), a = rad(M);
  const C = Math.sin(a) * (1.914602 - jc * (0.004817 + 0.000014 * jc)) + Math.sin(2 * a) * (0.019993 - 0.000101 * jc) + Math.sin(3 * a) * 0.000289;
  const om = 125.04 - 1934.136 * jc;
  const eps0 = 23 + (26 + (21.448 - jc * (46.815 + jc * (0.00059 - jc * 0.001813))) / 60) / 60;
  const e = 0.016708634 - jc * (0.000042037 + 0.0000001267 * jc);
  const lam = fold(L + C - 0.00569 - 0.00478 * Math.sin(rad(om)));
  const eps = eps0 + 0.00256 * Math.cos(rad(om));
  const dec = deg(Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lam))));
  const y = Math.tan(rad(eps / 2)) ** 2, l = rad(L);
  const eot = deg(y * Math.sin(2 * l) - 2 * e * Math.sin(a) + 4 * e * y * Math.sin(a) * Math.cos(2 * l) - 0.5 * y * y * Math.sin(4 * l) - 1.25 * e * e * Math.sin(2 * a)) * 4;
  return { dec, eot };
}

export interface Place { lat: number; lon: number }
/** where the sun is overhead now: for the globe's day and night (Wayside's sun.ts, as the globe needs it) */
export function subsolarPoint(ms: number): Place {
  const s = solarPosition((ms / 86400000 + 2440587.5 - 2451545) / 36525);
  const sec = (ms / 1000) % 86400, utcMinutes = (sec < 0 ? sec + 86400 : sec) / 60;
  const lon = (720 - utcMinutes - s.eot) / 4;
  return { lat: s.dec, lon: ((((lon + 180) % 360) + 360) % 360) - 180 };
}
/** Wayside's fixed skies: an afternoon, and an evening after dusk */
export const DAY = { altitude: 36.7, azimuth: 232.1 }, EVENING = { altitude: -12, azimuth: 300 };
export function horizonAt(ms: number, p: Place) {
  const s = solarPosition((ms / 86400000 + 2440587.5 - 2451545) / 36525);
  let sec = (ms / 1000) % 86400;
  if (sec < 0) sec += 86400;
  const ha = rad((sec / 60 + s.eot + 4 * p.lon) / 4 - 180), lat = rad(p.lat), dec = rad(s.dec);
  const alt = Math.asin(Math.min(1, Math.max(-1, Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha))));
  const az = Math.atan2(-Math.sin(ha) * Math.cos(dec), Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(ha));
  return { altitude: deg(alt), azimuth: fold(deg(az)) };
}

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
export interface SkyLight { sun: number; night: number; glow: number; dir: THREE.Vector3 }
// The front window looks along -z and faces south (facing 0 puts north at +z).
export function skyLight(h: { altitude: number; azimuth: number }): SkyLight {
  const r = rad(h.azimuth), flat = Math.cos(rad(h.altitude));
  return {
    sun: smooth((h.altitude - SUNSET_ALTITUDE) / 4),
    night: 1 - smooth((h.altitude + 6) / 12),
    glow: smooth(1 - Math.abs(h.altitude - 1) / 9),
    dir: new THREE.Vector3(-Math.sin(r) * flat, Math.sin(rad(h.altitude)), Math.cos(r) * flat),
  };
}

