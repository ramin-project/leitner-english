import { cpSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

await esbuild.build({
  entryPoints: {
    background: path.join(root, "src/background.ts"),
    content: path.join(root, "src/content.ts"),
    popup: path.join(root, "src/popup.ts"),
  },
  bundle: true,
  outdir: dist,
  format: "esm",
  target: "chrome120",
  logLevel: "info",
});

cpSync(path.join(root, "src/manifest.json"), path.join(dist, "manifest.json"));
cpSync(path.join(root, "src/popup.html"), path.join(dist, "popup.html"));
cpSync(path.join(root, "src/popup.css"), path.join(dist, "popup.css"));
cpSync(path.join(root, "icons"), path.join(dist, "icons"), { recursive: true });
console.log("Extension ready in chrome-extension/dist");
