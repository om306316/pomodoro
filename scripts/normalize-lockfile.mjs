#!/usr/bin/env node
// Rewrites package-lock.json "resolved" URLs that point at a private npm mirror
// (e.g. an Azure Artifacts upstream feed) back to the public npm registry, so
// that `npm ci` works in GitHub Actions. Tarball integrity hashes are identical
// because mirrors proxy the public packages unchanged. npm's default
// `replace-registry-host=npmjs` maps registry.npmjs.org back to whichever
// registry is configured locally.
import { readFileSync, writeFileSync } from "node:fs";

const LOCKFILE = new URL("../package-lock.json", import.meta.url);
const PUBLIC_REGISTRY = "https://registry.npmjs.org/";
const MIRROR_PATTERNS = [
  /^https:\/\/[^/]+\.pkgs\.visualstudio\.com\/.+?\/npm\/registry\//,
  /^https:\/\/pkgs\.dev\.azure\.com\/.+?\/npm\/registry\//,
  /^https:\/\/packagefeedproxy\.microsoft\.io\/npm\//,
];

const lock = JSON.parse(readFileSync(LOCKFILE, "utf8"));
let rewritten = 0;

for (const pkg of Object.values(lock.packages ?? {})) {
  if (typeof pkg.resolved !== "string") continue;
  for (const pattern of MIRROR_PATTERNS) {
    if (pattern.test(pkg.resolved)) {
      pkg.resolved = pkg.resolved.replace(pattern, PUBLIC_REGISTRY);
      rewritten += 1;
      break;
    }
  }
}

writeFileSync(LOCKFILE, `${JSON.stringify(lock, null, 2)}\n`);
console.log(`normalize-lockfile: rewrote ${rewritten} resolved URL(s)`);
