// What's over the room, as a picture (FUN-188): the page's own HTML (name tags, slips, a chat window, cards) drawn into
// an image, to lay over the 3D frame, so a snap is exactly what you see. No library: the page is cloned with every
// element's computed style written onto it, its canvases and pictures made into data, its scrolled boxes kept where
// they're scrolled to, and the lot drawn as an SVG <foreignObject>, which the browser renders as HTML.
//
// What doesn't come through: a frosted glass's blur (backdrop-filter isn't drawn in an image). Fonts are the system's,
// which an image can use as the page does.

const SVG_NS = "http://www.w3.org/2000/svg", XHTML = "http://www.w3.org/1999/xhtml";

// the styles an element has with nothing set on it, per tag, so only what differs is written (it keeps the picture small)
let sandbox: HTMLIFrameElement | null = null;
const defaults = new Map<string, Map<string, string>>();
function defaultsOf(tag: string, ns: string | null): Map<string, string> {
  const id = (ns ?? "") + tag;
  let d = defaults.get(id);
  if (d) return d;
  d = new Map();
  if (!sandbox) {
    sandbox = document.createElement("iframe");
    sandbox.style.cssText = "position:fixed;left:-9999px;top:0;width:100px;height:100px;visibility:hidden;border:0";
    sandbox.setAttribute("aria-hidden", "true"); sandbox.tabIndex = -1;
    document.body.append(sandbox);
  }
  const doc = sandbox.contentDocument!;
  const probe = ns === SVG_NS ? doc.createElementNS(SVG_NS, tag) : doc.createElement(tag);
  const host = ns === SVG_NS ? doc.createElementNS(SVG_NS, "svg") : doc.body;
  if (host !== doc.body) doc.body.append(host);
  host.append(probe);
  const cs = sandbox.contentWindow!.getComputedStyle(probe);
  for (let i = 0; i < cs.length; i++) d.set(cs[i], cs.getPropertyValue(cs[i]));
  probe.remove(); if (host !== doc.body) host.remove();
  defaults.set(id, d);
  return d;
}

// pictures and background images, as data (an SVG image loads nothing of its own)
const asData = new Map<string, Promise<string>>();
function dataOf(url: string): Promise<string> {
  if (url.startsWith("data:")) return Promise.resolve(url);
  let p = asData.get(url);
  if (!p) {
    p = fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => new Promise<string>((done) => {
      const fr = new FileReader(); fr.onload = () => done(String(fr.result)); fr.onerror = () => done(""); fr.readAsDataURL(b);
    })).catch(() => "");
    if (asData.size > 200) asData.clear();
    asData.set(url, p);
  }
  return p;
}

const SKIP_PROPS = /^(transition|animation)/;
function styleText(src: Element, pseudo: string | null): string {
  const cs = getComputedStyle(src, pseudo);
  const base = defaultsOf(src.localName, src.namespaceURI === SVG_NS ? SVG_NS : null);
  let out = "";
  for (let i = 0; i < cs.length; i++) {
    const k = cs[i];
    if (SKIP_PROPS.test(k)) continue;
    const v = cs.getPropertyValue(k);
    if (!pseudo && base.get(k) === v) continue;
    out += `${k}:${v};`;
  }
  return out + "animation:none;transition:none;";
}

/** the page as it shows now, but `skip` (the room's own canvas, anything that mustn't be in the picture), as an image
 *  of the viewport, `scale` pixels to the CSS pixel; null if this browser won't draw it */
export async function overlayImage(skip: Element[], scale: number): Promise<HTMLCanvasElement | null> {
  const W = innerWidth, H = innerHeight;
  const waits: Promise<void>[] = [];
  const pseudo: string[] = [];
  let n = 0;
  const copy = (src: Node): Node | null => {
    if (src.nodeType === Node.TEXT_NODE) return document.createTextNode(src.textContent ?? "");
    if (src.nodeType !== Node.ELEMENT_NODE) return null;
    const e = src as Element;
    if (skip.includes(e) || e === sandbox) return null;
    const tag = e.localName;
    if (tag === "script" || tag === "style" || tag === "link" || tag === "template" || tag === "noscript") return null;
    const cs = getComputedStyle(e);
    if (cs.display === "none") return null;
    let out: Element;
    if (tag === "canvas") {
      const img = document.createElement("img");
      try { img.src = (e as HTMLCanvasElement).toDataURL(); } catch { img.src = ""; }
      out = img;
    } else if (tag === "iframe" || tag === "video" || tag === "body") {
      out = document.createElement("div");
    } else {
      out = e.cloneNode(false) as Element;
      for (const a of ["id", "class", "onclick", "onload", "onerror", "autofocus"]) out.removeAttribute(a);
    }
    (out as HTMLElement).setAttribute?.("style", styleText(e, null));
    // ::before and ::after (a slip's dot, a button's glyph): a rule of their own, by a class only the copy has
    for (const p of ["::before", "::after"]) {
      const c = getComputedStyle(e, p).content;
      if (c && c !== "none" && c !== "normal") {
        const cls = `snap-p${n++}`;
        out.setAttribute("class", ((out.getAttribute("class") ?? "") + " " + cls).trim());
        pseudo.push(`.${cls}${p}{${styleText(e, p)}}`);
      }
    }
    if (tag === "img") {
      const im = out as HTMLImageElement, s = (e as HTMLImageElement).currentSrc || (e as HTMLImageElement).src;
      im.removeAttribute("srcset");
      if (s) waits.push(dataOf(s).then((d) => { im.src = d; }));
    }
    if (tag === "input") {
      const v = (e as HTMLInputElement).value;
      if ((e as HTMLInputElement).type === "checkbox" || (e as HTMLInputElement).type === "radio") { if ((e as HTMLInputElement).checked) out.setAttribute("checked", ""); }
      else out.setAttribute("value", v);
    }
    if (tag === "textarea") out.textContent = (e as HTMLTextAreaElement).value;
    // background images, as data
    const bg = cs.backgroundImage;
    if (bg && bg.includes("url(")) {
      const urls = [...bg.matchAll(/url\("?([^")]+)"?\)/g)].map((m) => m[1]);
      waits.push(Promise.all(urls.map(dataOf)).then((ds) => {
        let v = bg; urls.forEach((u, i) => { v = v.replace(u, ds[i] || ""); });
        (out as HTMLElement).style.backgroundImage = v;
      }));
    }
    if (tag !== "canvas" && tag !== "iframe" && tag !== "video" && tag !== "textarea") {
      for (const c of e.childNodes) { const k = copy(c); if (k) out.append(k); }
    }
    // a box scrolled down (a chat's transcript): its children moved up by as much, as on screen
    const st = (e as HTMLElement).scrollTop, sl = (e as HTMLElement).scrollLeft;
    if ((st || sl) && tag !== "textarea") {
      for (const c of out.children) {
        const h = c as HTMLElement, was = h.getAttribute("style") ?? "";
        h.setAttribute("style", was + `translate:${-sl}px ${-st}px;`);
      }
    }
    return out;
  };

  const body = copy(document.body) as HTMLElement | null;
  if (!body) return null;
  await Promise.all(waits);
  const root = document.createElementNS(XHTML, "div") as HTMLElement;
  // (scaled by CSS, not by the SVG's viewBox: Safari draws a foreignObject's HTML at one pixel to the pixel, whatever the viewBox)
  root.setAttribute("style", `width:${W}px;height:${H}px;position:relative;overflow:hidden;transform:scale(${scale});transform-origin:0 0;`);
  // the body as it is, but see-through: the room's frame is under it
  const was = body.getAttribute("style") ?? "";
  body.setAttribute("style", was + "background:transparent;margin:0;width:100%;height:100%;overflow:hidden;");
  const st = document.createElementNS(XHTML, "style"); st.textContent = pseudo.join("\n");
  root.append(st, body);
  // (characters XML doesn't allow, a NUL in a data- attribute say, would make the browser refuse the whole picture)
  const xml = new XMLSerializer().serializeToString(root).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");
  const sw = Math.round(W * scale), sh = Math.round(H * scale);
  const svg = `<svg xmlns="${SVG_NS}" width="${sw}" height="${sh}"><foreignObject x="0" y="0" width="${sw}" height="${sh}">${xml}</foreignObject></svg>`;
  const img = new Image();
  img.decoding = "sync";
  const ok = await new Promise<boolean>((done) => { img.onload = () => done(true); img.onerror = () => done(false); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); });
  if (!ok) return null;
  const c = document.createElement("canvas");
  c.width = Math.round(W * scale); c.height = Math.round(H * scale);
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0, c.width, c.height);
  try { g.getImageData(0, 0, 1, 1); } catch { return null; }   // (a browser that won't let a page read such a picture back)
  return c;
}
