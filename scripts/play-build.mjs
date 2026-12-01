#!/usr/bin/env node
/**
 * Build the signed AAB/APK via Bubblewrap.
 * Pass keystore passwords via env to avoid flaky prompts when possible:
 *   PLAY_KEYSTORE_PASSWORD, PLAY_KEY_PASSWORD
 */
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "android-twa");
const manifest = join(dir, "twa-manifest.json");
const keystore = join(dir, "android.keystore");

if (!existsSync(manifest)) {
  console.error(
    "Missing android-twa/twa-manifest.json — run npm run play:init first.",
  );
  process.exit(1);
}
if (!existsSync(keystore)) {
  console.error(
    "Missing android-twa/android.keystore — run npm run play:keystore first.",
  );
  process.exit(1);
}

const args = ["--yes", "@bubblewrap/cli", "build"];
let storePass = process.env.PLAY_KEYSTORE_PASSWORD;
let keyPass = process.env.PLAY_KEY_PASSWORD || storePass;

// Fall back to local gitignored password file written by play:keystore helpers.
const passFile = join(dir, "keystore.pass");
if (!storePass && existsSync(passFile)) {
  storePass = readFileSync(passFile, "utf8").trim();
  keyPass = keyPass || storePass;
}

const env = { ...process.env };
if (storePass) {
  env.BUBBLEWRAP_KEYSTORE_PASSWORD = storePass;
  env.BUBBLEWRAP_KEY_PASSWORD = keyPass || storePass;
  env.PLAY_KEYSTORE_PASSWORD = storePass;
  env.PLAY_KEY_PASSWORD = keyPass || storePass;
}

console.log("Running Bubblewrap build in android-twa/ …");
const result = spawnSync("npx", args, {
  cwd: dir,
  stdio: "inherit",
  shell: true,
  env,
});

if (result.status !== 0) {
  process.exit(result.status || 1);
}

console.log("");
console.log("Upload android-twa/app-release-bundle.aab to Play Console.");
