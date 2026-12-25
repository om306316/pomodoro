#!/usr/bin/env node
// Works around a Next.js static-export bug on Windows: segment prefetch files
// are written as nested folders (`__next.<seg>\<seg>\__PAGE__.txt`) because the
// exporter only replaces "/" (not "\") when building the flat file name the
// client router requests (`__next.<seg>.<seg>.__PAGE__.txt`). On Linux/macOS
// (CI and deploys) the output is already flat and this script does nothing.
import { readdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";

const OUT = new URL(
  process.env.NEXT_PUBLIC_ANDROID === "true" ? "../android/build/web/" : "../out/",
  import.meta.url,
);
const outDir = decodeURIComponent(OUT.pathname.replace(/^\/([A-Za-z]:)/, "$1"));

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function collectFiles(dir, prefix = []) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory())
      files.push(...(await collectFiles(full, [...prefix, entry.name])));
    else files.push({ full, parts: [...prefix, entry.name] });
  }
  return files;
}

let moved = 0;

async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const full = join(dir, entry.name);
    if (entry.name.startsWith("__next.")) {
      for (const file of await collectFiles(full)) {
        await rename(file.full, join(dir, [entry.name, ...file.parts].join(".")));
        moved += 1;
      }
      await rm(full, { recursive: true, force: true });
    } else if (entry.name !== "_next") {
      await walk(full);
    }
  }
}

if (await exists(outDir)) {
  await walk(outDir);
  if (moved > 0) console.log(`fix-export-segments: flattened ${moved} segment file(s)`);
}
