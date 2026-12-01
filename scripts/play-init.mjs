#!/usr/bin/env node
/**
 * Generate / refresh the Bubblewrap Android project from android-twa/twa-manifest.json.
 */
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "android-twa");
const manifest = join(dir, "twa-manifest.json");

if (!existsSync(manifest)) {
  console.error("Missing android-twa/twa-manifest.json");
  process.exit(1);
}

console.log("Running Bubblewrap update in android-twa/ …");
const result = spawnSync(
  "npx",
  ["--yes", "@bubblewrap/cli", "update", "--skipVersionUpgrade"],
  {
    cwd: dir,
    stdio: "inherit",
    shell: true,
  },
);

if (result.status !== 0) {
  console.error("");
  console.error(
    "Bubblewrap update failed. Ensure JDK 17+ is installed, then retry.",
  );
  console.error(
    "First-time setup may prompt for Android SDK / JDK paths — accept licenses.",
  );
  process.exit(result.status || 1);
}

console.log("");
console.log("Android project ready. Next: npm run play:build");
