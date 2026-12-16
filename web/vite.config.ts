import { defineConfig, type Plugin } from "vite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// The tab's icons are linked with a hash of their own bytes (FUN-170: a browser held on to the old icon with the dot cut
// off), so a changed icon is a new address and shows at once, with nothing to clear.
const iconVersions = (): Plugin => ({
  name: "wohn-icon-versions",
  transformIndexHtml: (html) => html.replace(/href="\/(favicon\.svg|apple-touch-icon\.png)"/g, (_, f: string) =>
    `href="/${f}?v=${createHash("sha1").update(readFileSync(`${import.meta.dirname}/public/${f}`)).digest("hex").slice(0, 8)}"`),
});

// The page. In dev, Vite serves it on 5173 and passes /api (HTTP and WebSocket) to Wohn's server on 5180.
export default defineConfig({
  root: import.meta.dirname,
  plugins: [iconVersions()],
  build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 1200 },
  server: {
    port: 5173,
    allowedHosts: [".ts.net"],
    proxy: { "/api": { target: "http://127.0.0.1:5180", ws: true } },
  },
});
