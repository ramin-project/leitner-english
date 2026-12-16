import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";

const DEFAULT_URL = "https://atqkftzetzekhvmneybg.supabase.co";
const DEFAULT_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF0cWtmdHpldHpla2h2bW5leWJnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxMDMzOTAsImV4cCI6MjExMjY3OTM5MH0.kMFYa5ZW9cxbaCEP8skgTIq4NCeskH4D8JP_4O--drw";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const supabaseUrl = (process.env.SUPABASE_URL || DEFAULT_URL).replace(/\/$/, "");
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || DEFAULT_ANON_KEY;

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
  define: {
    __LEITNER_SUPABASE_URL__: JSON.stringify(supabaseUrl),
    __LEITNER_SUPABASE_ANON_KEY__: JSON.stringify(supabaseAnonKey),
  },
});

const manifest = readFileSync(path.join(root, "src/manifest.json"), "utf8").replaceAll(
  `${DEFAULT_URL}/*`,
  `${supabaseUrl}/*`,
);
writeFileSync(path.join(dist, "manifest.json"), manifest);
cpSync(path.join(root, "src/popup.html"), path.join(dist, "popup.html"));
cpSync(path.join(root, "src/popup.css"), path.join(dist, "popup.css"));
cpSync(path.join(root, "icons"), path.join(dist, "icons"), { recursive: true });
console.log("Extension ready in chrome-extension/dist");
