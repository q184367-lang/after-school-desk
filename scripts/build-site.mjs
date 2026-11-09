import { cp, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { extname, join, relative, sep } from "node:path";
import { build } from "esbuild";

const outputDir = "dist";
const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
};

async function collectAssets(directory, assets) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await collectAssets(path, assets);
      continue;
    }
    const name = `/${relative(outputDir, path).split(sep).join("/")}`;
    assets[name] = {
      contentType: contentTypes[extname(path)] ?? "application/octet-stream",
      body: (await readFile(path)).toString("base64"),
    };
  }
}

const assets = {};
await collectAssets(outputDir, assets);
await writeFile(
  join(outputDir, "site-assets.mjs"),
  `export const assets = ${JSON.stringify(assets)}\n`,
);
await mkdir(join(outputDir, "server"), { recursive: true });
await build({
  entryPoints: ["scripts/site-worker.mjs"],
  outfile: join(outputDir, "server", "index.js"),
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
});
await mkdir(join(outputDir, ".openai"), { recursive: true });
await cp(".openai/hosting.json", join(outputDir, ".openai", "hosting.json"));
