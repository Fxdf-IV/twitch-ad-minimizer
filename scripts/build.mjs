// Empacota a extensao pros dois navegadores:
//
//   node scripts/build.mjs
//
// Gera dist/chrome-<versao>.zip (sem a chave browser_specific_settings, que o
// Chrome nao reconhece) e dist/firefox-<versao>.zip (com ela). O zip e escrito
// por scripts/zip.mjs -- ver o comentario de la sobre o Compress-Archive.

import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { makeZip } from "./zip.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = resolve(ROOT, "dist");

const PAYLOAD = ["content", "popup", "icons"];
const EXTRA_FILES = ["rules.json"];

const manifest = JSON.parse(readFileSync(resolve(ROOT, "manifest.json"), "utf8"));
const { version } = manifest;

const collect = (dir, prefix) => {
  const entries = [];
  for (const name of readdirSync(dir).sort()) {
    const full = resolve(dir, name);
    const relative = posix.join(prefix, name);
    if (statSync(full).isDirectory()) entries.push(...collect(full, relative));
    else entries.push({ name: relative, data: readFileSync(full) });
  }
  return entries;
};

const buildTarget = (target, patch) => {
  const entries = [
    {
      name: "manifest.json",
      data: Buffer.from(
        `${JSON.stringify(patch(structuredClone(manifest)), null, 2)}\n`,
        "utf8",
      ),
    },
  ];
  for (const folder of PAYLOAD) entries.push(...collect(resolve(ROOT, folder), folder));
  for (const file of EXTRA_FILES) {
    entries.push({ name: file, data: readFileSync(resolve(ROOT, file)) });
  }

  const out = resolve(DIST, `${target}-${version}.zip`);
  writeFileSync(out, makeZip(entries));
  console.log(`${out}  (${entries.length} arquivos)`);
};

rmSync(DIST, { recursive: true, force: true });
rmSync(resolve(ROOT, "build"), { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

buildTarget("chrome", (m) => {
  delete m.browser_specific_settings;
  return m;
});
buildTarget("firefox", (m) => m);
