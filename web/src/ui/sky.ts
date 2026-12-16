// The city and its time, bottom right, as Wayside's (FUN-172, 12-13: "the time and city should be on the bottom
// right like wayside", then, the two side by side: "I want the fully feature from wayside to here"). Wayside's sky
// button and menu, ported from its app/src/sky/control.ts as they are, less what is a shop's: no owner and guests, no
// suggestions, and one language. The round button in the corner shows the sun by day and the moon by evening; its menu
// has Wayside's three, the sun over a city now, Day and Evening. The city is a word you press: it opens the search, a
// field over the ~150 hand-picked cities (sky/curated.ts, with 中文 and nicknames) and ~1,250 more from GeoNames
// (sky/world-cities.ts, loaded the first time the search opens), each with its country, its time and a dot for day,
// dusk or night there; and beside the list, the globe of dots (sky/globe.ts), turning to the city you're on. Arrows and
// Enter pick, Esc goes back. The clock on the wall opens the menu too.
import "./sky.css";
import { el } from "./common.ts";
import type { SkyMode } from "../api.ts";
import { LISTED, allCities, loadWorld, searchCities, worldLoaded, type City } from "../sky/cities.ts";
import { createGlobe, type Globe } from "../sky/globe.ts";
import { horizonAt, skyLight } from "../scene/sun.ts";

const SUN = `<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3.3"/><path d="M10 2.6v2.1M10 15.3v2.1M2.6 10h2.1M15.3 10h2.1M4.8 4.8l1.5 1.5M13.7 13.7l1.5 1.5M4.8 15.2l1.5-1.5M13.7 6.3l1.5-1.5"/></svg>`;
const MOON = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M15.5 12.6A6.5 6.5 0 0 1 7.4 4.5a6.5 6.5 0 1 0 8.1 8.1z"/></svg>`;
const CHEV = `<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2.5 4l2.5 2.5L7.5 4"/></svg>`;
const BACK = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12 4.5L6.5 10l5.5 5.5"/></svg>`;
const PLUS = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2v8M2 6h8"/></svg>`, MINUS = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6h8"/></svg>`;

// ---------- the button and the menu (Wayside's index.html) ----------
const corner = el("div", "sky-corner"), btn = el("button", "round sky-btn");
btn.type = "button"; btn.title = "The sky"; btn.setAttribute("aria-label", "The sky"); btn.setAttribute("aria-expanded", "false");
corner.append(btn);
const menu = el("div", "sky-menu"); menu.hidden = true;
const main = el("div", "sky-main"); main.setAttribute("role", "radiogroup"); main.setAttribute("aria-label", "The room’s sky");
const row = (mode: SkyMode, ...kids: (Node | string)[]) => {
  const r = el("div", "sky-row"); r.setAttribute("role", "radio"); r.tabIndex = 0; r.dataset.mode = mode; r.setAttribute("aria-checked", "false");
  const tick = el("span", "tick", "✓"); tick.setAttribute("aria-hidden", "true");
  r.append(tick, ...kids); return r;
};
const cityBtn = el("button", "city-pick"), cityName = el("span"), time = el("span", "time");
cityBtn.type = "button"; cityBtn.setAttribute("aria-haspopup", "listbox");
cityBtn.append(cityName); cityBtn.insertAdjacentHTML("beforeend", CHEV);
main.append(row("now", el("span", "", "Now in"), cityBtn, time), row("day", el("span", "", "Day")), row("evening", el("span", "", "Evening")));

const find = el("div", "sky-find"); find.hidden = true;
const globeWrap = el("div", "globe-wrap"), frame = el("div", "globe-frame"), canvas = el("canvas", "globe");
canvas.setAttribute("aria-hidden", "true");
const zoom = el("div", "globe-zoom"), zin = el("button"), zout = el("button");
for (const [b, label, svg] of [[zin, "Zoom in", PLUS], [zout, "Zoom out", MINUS]] as const) {
  b.type = "button"; b.title = label; b.setAttribute("aria-label", label); b.innerHTML = svg;
}
zoom.append(zin, zout); frame.append(canvas, zoom); globeWrap.append(frame);
const bar = el("div", "find-bar"), back = el("button", "find-back"), search = el("input");
back.type = "button"; back.setAttribute("aria-label", "Back"); back.innerHTML = BACK;
Object.assign(search, { type: "text", placeholder: "Search a city", autocomplete: "off", spellcheck: false, enterKeyHint: "go" });
for (const [k, v] of [["role", "combobox"], ["aria-expanded", "true"], ["aria-controls", "sky-cities"], ["aria-autocomplete", "list"], ["data-1p-ignore", ""], ["data-lpignore", "true"], ["data-form-type", "other"]]) search.setAttribute(k, v);
bar.append(back, search);
const list = el("div", "city-list"); list.id = "sky-cities"; list.setAttribute("role", "listbox"); list.setAttribute("aria-label", "Cities");
const credit = el("p", "find-credit");
credit.innerHTML = `Cities from <a href="https://www.geonames.org/" target="_blank" rel="noopener">GeoNames</a> · map from <a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener">Natural Earth</a>`;
find.append(globeWrap, bar, list, credit);
menu.append(main, find);
document.body.append(menu, corner);

// ---------- what it shows ----------
let city: City = LISTED[0], mode: SkyMode = "now", onPick: (c: City | null, m: SkyMode) => void = () => {}, night = false;
const clocks = new Map<string, Intl.DateTimeFormat>();
function clock(c: City, ms: number) {
  let f = clocks.get(c.tz);
  if (!f) clocks.set(c.tz, (f = new Intl.DateTimeFormat(navigator.language || "en", { hour: "numeric", minute: "2-digit", timeZone: c.tz })));
  return f.format(ms);
}
/** day, dusk or night over a city now, for its dot */
function phase(c: City, ms: number): "day" | "dusk" | "night" {
  const n = skyLight(horizonAt(ms, c)).night;
  return n < 0.15 ? "day" : n > 0.85 ? "night" : "dusk";
}
const phaseWords = (p: "day" | "dusk" | "night") => `${p} there now`;
const MAX_SHOWN = 60;

export const skyOpen = () => !menu.hidden;
export function toggleSky(open = menu.hidden) {
  if (open) showFind(false);
  menu.hidden = !open;
  btn.setAttribute("aria-pressed", String(open)); btn.setAttribute("aria-expanded", String(open));
  renderSky();
}
/** main.ts owns the city and the mode (the light eases over) and knows whether it's night in the room */
export function skyCity(c: City, m: SkyMode, choose: (c: City | null, m: SkyMode) => void, isNight: boolean) {
  city = c; mode = m; onPick = choose;
  if (isNight !== night || !btn.innerHTML) { night = isNight; btn.innerHTML = night ? MOON : SUN; }
  renderSky();
}
export function renderSky() {
  const ms = Date.now();
  const sky = mode === "now" ? `Now in ${city.name}, ${clock(city, ms)}` : mode === "day" ? "Day" : "Evening";
  btn.title = sky; btn.setAttribute("aria-label", sky);
  if (menu.hidden) return;
  cityName.textContent = city.name; time.textContent = clock(city, ms);
  cityBtn.setAttribute("aria-label", `Choose a city: ${city.name}`);
  for (const r of main.querySelectorAll<HTMLElement>("[data-mode]")) r.setAttribute("aria-checked", String(r.dataset.mode === mode));
  if (!find.hidden) refreshTimes();
}

btn.onclick = (e) => { e.stopPropagation(); toggleSky(); };
for (const r of main.querySelectorAll<HTMLElement>("[data-mode]")) {
  const pick = (e: Event) => {
    if ((e.target as Element).closest(".city-pick")) return;      // (the city inside the first row opens the search)
    onPick(null, r.dataset.mode as SkyMode); toggleSky(false); btn.focus();
  };
  r.addEventListener("click", pick);
  r.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === r) { e.preventDefault(); pick(e); } });
}
// a tap anywhere else puts it away
addEventListener("pointerdown", (e) => {
  if (skyOpen() && !menu.contains(e.target as Node) && !corner.contains(e.target as Node)) toggleSky(false);
}, true);
// Esc: out of the search first, then out of the menu (and nothing else)
addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || menu.hidden) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (!find.hidden) { showFind(false); cityBtn.focus(); } else { toggleSky(false); btn.focus(); }
}, true);

// ---------- finding a city (Wayside's, as it is) ----------
let shown: City[] = [], active = -1, globe: Globe | null = null;
function theGlobe(): Globe {
  if (!globe) {
    globe = createGlobe(canvas);
    globe.setCities(LISTED);
    // pointing at a city on the globe finds it in the list (without turning the globe under the pointer); a click picks it
    globe.onHover((c) => { const i = c ? shown.findIndex((x) => x.id === c.id) : -1; if (i >= 0) setActive(i, "nearest", true); });
    globe.onPick((c) => pickCity(c));
    // zoom in and out, keeping the search field's focus
    for (const b of [zin, zout]) b.addEventListener("mousedown", (e) => e.preventDefault());
    zin.onclick = () => globe?.zoomBy(2); zout.onclick = () => globe?.zoomBy(0.5);
    globe.onZoom((canIn, canOut) => { zin.disabled = !canIn; zout.disabled = !canOut; });
  }
  return globe;
}
const times = new Map<string, { time: HTMLElement; dot: HTMLElement; when: HTMLElement }>();

function showFind(on: boolean) {
  find.hidden = !on; main.hidden = on;
  menu.classList.toggle("finding", on);
  if (!on) return;
  search.value = "";
  const g = theGlobe();
  g.resize(); g.setTime(Date.now()); g.setChosen(city.id); g.home(city);
  fill("");
  // the world's cities, the first time: the search covers them, and the globe shows them zoomed in, as soon as they're in
  if (!worldLoaded()) loadWorld().then(() => { if (find.hidden) return; if (search.value.trim()) fill(search.value); else paintGlobe(""); }, () => {});
  if (matchMedia("(pointer: coarse)").matches) setTimeout(() => search.focus({ preventScroll: true }), 30);
  else search.focus({ preventScroll: true });
}

function fill(query: string) {
  list.textContent = ""; times.clear();
  const q = query.trim(), found = searchCities(q);
  // nothing typed: the hand-picked list (and your own city first, if it's one of the world's); typed: the best matches
  shown = q ? found.slice(0, MAX_SHOWN) : city.listed ? found : [city, ...found];
  const more = q ? found.length - shown.length : 0;
  paintGlobe(q);
  const ms = Date.now();
  if (!shown.length) {
    const none = el("p", "city-none", `No “${q}” in the list yet. Try a city nearby, or its country.`);
    none.setAttribute("role", "presentation"); list.appendChild(none);
    active = -1; globe?.setActive(null); search.removeAttribute("aria-activedescendant");
    return;
  }
  let group0 = "";
  shown.forEach((c, i) => {
    // with nothing typed, the whole list, by region; when searching, best first
    const group = c.listed ? c.region : "Your city";
    if (!q && group !== group0) {
      group0 = group;
      const head = el("div", "city-group", group); head.setAttribute("role", "presentation"); list.appendChild(head);
    }
    const opt = el("div", "city-opt");
    opt.id = "sky-opt-" + c.id; opt.setAttribute("role", "option"); opt.setAttribute("aria-selected", String(c.id === city.id)); opt.dataset.i = String(i);
    const tick = el("span", "tick", "✓"); tick.setAttribute("aria-hidden", "true");
    const what = el("span", "what"), name = el("span", "name", c.name);
    name.appendChild(el("span", "zh", c.zh));
    what.append(name, el("span", "country", c.country));
    const when = el("span", "when"), p = phase(c, ms), dot = el("i", "dot " + p), t = el("span", "", clock(c, ms));
    when.title = phaseWords(p); when.append(dot, t);
    opt.append(tick, what, when);
    times.set(c.id, { time: t, dot, when });
    list.appendChild(opt);
  });
  if (more > 0) { const tail = el("p", "city-more", `and ${more} more: keep typing`); tail.setAttribute("role", "presentation"); list.appendChild(tail); }
  // with nothing typed, start on the city you have; when searching, on the best match
  setActive(q ? 0 : Math.max(0, shown.findIndex((c) => c.id === city.id)), "center");
}

/** the globe's cities: the hand-picked always, the ones found, and yours; the rest of the world's once zoomed in */
function paintGlobe(q: string) {
  if (!globe) return;
  const on = new Map(LISTED.map((c) => [c.id, c]));
  for (const c of shown) on.set(c.id, c);
  on.set(city.id, city);
  globe.setCities([...on.values()], worldLoaded() ? allCities() : []);
  globe.setMatches(q ? new Set(shown.map((c) => c.id)) : null);
}
function refreshTimes() {
  const ms = Date.now();
  globe?.setTime(ms);
  for (const c of shown) {
    const r = times.get(c.id); if (!r) continue;
    const p = phase(c, ms);
    r.time.textContent = clock(c, ms); r.dot.className = "dot " + p; r.when.title = phaseWords(p);
  }
}
function setActive(i: number, scroll: ScrollLogicalPosition | null = "nearest", fromGlobe = false) {
  if (!shown.length) return;
  active = Math.max(0, Math.min(shown.length - 1, i));
  globe?.setActive(shown[active].id);
  if (!fromGlobe) globe?.focus(shown[active]);
  for (const o of list.querySelectorAll(".city-opt.active")) o.classList.remove("active");
  const opt = document.getElementById("sky-opt-" + shown[active].id);
  if (!opt) return;
  opt.classList.add("active");
  search.setAttribute("aria-activedescendant", opt.id);
  if (scroll) opt.scrollIntoView({ block: scroll });
}
// a city picked: the sun over it now; back to the three lines, the new city ticked, the room's light easing over
function pickCity(c: City) { onPick(c, "now"); showFind(false); renderSky(); cityBtn.focus(); }

cityBtn.addEventListener("click", (e) => { e.stopPropagation(); showFind(true); });
back.onclick = () => { showFind(false); cityBtn.focus(); };
search.addEventListener("input", () => fill(search.value));
search.addEventListener("keydown", (e) => {
  const step = ({ ArrowDown: 1, ArrowUp: -1, PageDown: 6, PageUp: -6 } as Record<string, number>)[e.key];
  if (step) { e.preventDefault(); setActive(active + step); }
  else if (e.key === "Enter") { e.preventDefault(); if (active >= 0 && shown[active]) pickCity(shown[active]); }
});
list.addEventListener("pointermove", (e) => {
  const opt = (e.target as Element).closest<HTMLElement>(".city-opt");
  if (opt && Number(opt.dataset.i) !== active) setActive(Number(opt.dataset.i), null);
});
list.addEventListener("click", (e) => {
  const opt = (e.target as Element).closest<HTMLElement>(".city-opt");
  if (opt) pickCity(shown[Number(opt.dataset.i)]);
});
// the sun moves slowly: a look every 20 seconds keeps the times and dots true
setInterval(renderSky, 20_000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) renderSky(); });
