// A session's or a project's sites (FUN-222: "the hosted site should be accesible from here", as in an earlier hub app): found
// by the server (server/sites.ts), the tailnet's address first. A localhost one only works on this Mac, so it's left out
// when the page is opened from another (over the tailnet). Each opens in a new tab.
import "./sites.css";
import { el } from "./common.ts";

const onThisMac = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(location.hostname);
/** those this browser can open */
export const usable = (sites?: string[]) => (sites ?? []).filter((u) => onThisMac || !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(u)).slice(0, 3);
/** short: the machine's own name and the port, mini:8137 */
export const shortSite = (u: string) => { try { const x = new URL(u); return `${x.hostname.split(".")[0]}${x.port ? ":" + x.port : ""}`; } catch { return u; } };
/** a link to it, in a new tab: "↗ mini:8137", or with your own words */
export function siteLink(u: string, text = "↗ " + shortSite(u), cls = "site-link") {
  const a = el("a", cls, text) as HTMLAnchorElement;
  a.href = u; a.target = "_blank"; a.rel = "noopener"; a.title = `Open ${u} in a new tab`;
  a.addEventListener("pointerdown", (e) => e.stopPropagation());
  return a;
}
