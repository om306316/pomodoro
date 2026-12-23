#!/usr/bin/env node
// Runs the project-local Firebase CLI with two conveniences:
//  * if JAVA_HOME is set, its bin/ is put first on PATH (the Firestore emulator
//    needs a JDK and the CLI only looks on PATH);
//  * `--persist-data` expands to import/export of ./.emulator-data, importing
//    only when a previous export exists (the CLI fails on a missing directory).
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { delimiter, dirname, join } from "node:path";

const DATA_DIR = ".emulator-data";
const args = process.argv.slice(2);
const persistIndex = args.indexOf("--persist-data");
if (persistIndex !== -1) {
  args.splice(persistIndex, 1, "--export-on-exit", DATA_DIR);
  if (existsSync(join(DATA_DIR, "firebase-export-metadata.json"))) {
    args.push("--import", DATA_DIR);
  }
}

const env = { ...process.env };
if (env.JAVA_HOME) {
  const pathKey = Object.keys(env).find((key) => key.toUpperCase() === "PATH") ?? "PATH";
  env[pathKey] = `${join(env.JAVA_HOME, "bin")}${delimiter}${env[pathKey] ?? ""}`;
}

// Launch the CLI's JS entry with the current Node binary: no shell, no quoting issues.
const require = createRequire(import.meta.url);
const pkgPath = require.resolve("firebase-tools/package.json");
const cli = join(dirname(pkgPath), require(pkgPath).bin.firebase);

const child = spawn(process.execPath, [cli, ...args], { stdio: "inherit", env });
child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 1);
});
