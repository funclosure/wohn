// The figure's wool textures, kept by the browser after the first visit (FUN-306: they took 0.86 s of every load).
// They're drawn from fixed seeds (felt-wool.js makeTextures), so they're the same every time: once made, their pixels
// are kept in IndexedDB, on this device only, and the next load puts them back instead of drawing them again. All three
// are opaque, so the pixels put back are the very ones drawn. The key is a hash of the code that draws them: a change to
// it makes new ones, and the old are replaced. A browser that won't keep them (private, full, no IndexedDB) makes them
// as before.
type Pix = { w: number; h: number; data: ArrayBuffer };
export type KeptWool = Record<string, Pix>;
type Record_ = { id: "wool"; key: string; tex: KeptWool };

const DB = "wohn", STORE = "kept";
let loaded: Record_ | null = null;

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: "id" }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error("blocked"));
  });
}
/** read what's kept, before the room is built (boot.ts); gives up after `ms`, and then the wool is just made */
export async function loadKept(ms = 300): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const read = (async () => {
    const db = await open();
    const got = await new Promise<Record_ | null>((res) => {
      const q = db.transaction(STORE, "readonly").objectStore(STORE).get("wool");
      q.onsuccess = () => res((q.result as Record_ | undefined) ?? null); q.onerror = () => res(null);
    });
    db.close();
    return got;
  })().catch(() => null);
  loaded = await Promise.race([read, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}
/** the textures kept under this key, as canvases; null if none (or kept by other code) */
export function keptWool(key: string): Record<string, HTMLCanvasElement> | null {
  if (!loaded || loaded.key !== key) return null;
  const out: Record<string, HTMLCanvasElement> = {};
  try {
    for (const [name, p] of Object.entries(loaded.tex)) {
      const c = document.createElement("canvas"); c.width = p.w; c.height = p.h;
      c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.w, p.h), 0, 0);
      out[name] = c;
    }
  } catch { return null; }
  loaded = null;                                       // (put back once; the memory let go)
  return out;
}
/** keep the textures just made, once the room is up (it's busy till then); whatever was kept before is replaced */
export function keepWool(key: string, canvases: Record<string, HTMLCanvasElement>) {
  if (typeof indexedDB === "undefined") return;
  setTimeout(async () => {
    try {
      const tex: KeptWool = {};
      for (const [name, c] of Object.entries(canvases)) {
        const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
        tex[name] = { w: c.width, h: c.height, data: d.data.buffer.slice(0) };
      }
      const db = await open();
      db.transaction(STORE, "readwrite").objectStore(STORE).put({ id: "wool", key, tex } satisfies Record_);
      db.close();
    } catch {}
  }, 5000);
}
/** a short hash of the code that draws them: a change to it is a new key */
export function codeKey(...parts: unknown[]): string {
  let h = 0x811c9dc5;
  for (const ch of parts.map(String).join("\u0000")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193); }
  return "wool-" + (h >>> 0).toString(36);
}
