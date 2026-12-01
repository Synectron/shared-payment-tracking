#!/usr/bin/env node
/**
 * Generate (or inspect) the Settora Play upload keystore.
 *
 * Usage:
 *   node scripts/play-keystore.mjs
 *   node scripts/play-keystore.mjs --print-only
 *
 * Env (required to create a new keystore):
 *   PLAY_KEYSTORE_PASSWORD  — min 6 chars
 *   PLAY_KEY_PASSWORD       — defaults to PLAY_KEYSTORE_PASSWORD
 *
 * Optional:
 *   PLAY_KEYSTORE_PATH      — default android-twa/android.keystore
 *   PLAY_KEY_ALIAS          — default settora
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const keystorePath = resolve(
  process.env.PLAY_KEYSTORE_PATH || join(root, "android-twa", "android.keystore")
);
const alias = process.env.PLAY_KEY_ALIAS || "settora";
const printOnly = process.argv.includes("--print-only");

function findKeytool() {
  const direct = spawnSync("keytool", ["-help"], { encoding: "utf8" });
  if (direct.status === 0 || direct.status === 1) return "keytool";

  const javaHome = process.env.JAVA_HOME;
  if (javaHome) {
    const candidate = join(
      javaHome,
      "bin",
      process.platform === "win32" ? "keytool.exe" : "keytool"
    );
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function fingerprintFromOutput(output) {
  const match = output.match(/SHA256:\s*([0-9A-Fa-f:]+)/);
  return match?.[1]?.toUpperCase() ?? null;
}

function printFingerprint(keytool, storePass) {
  const args = [
    "-list",
    "-v",
    "-keystore",
    keystorePath,
    "-alias",
    alias,
  ];
  if (storePass) {
    args.push("-storepass", storePass);
  }
  const output = execFileSync(keytool, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const sha256 = fingerprintFromOutput(output);
  if (!sha256) {
    console.error("Could not parse SHA-256 fingerprint from keytool output.");
    process.exit(1);
  }
  console.log("");
  console.log("Upload key SHA-256 fingerprint:");
  console.log(sha256);
  console.log("");
  console.log("Set on Vercel (Production):");
  console.log(`ANDROID_SHA256_FINGERPRINTS=${sha256}`);
  console.log("");
  console.log(
    "After first Play upload, append the Play App Signing cert SHA-256 from"
  );
  console.log(
    "Play Console → App integrity (comma-separated, no spaces required)."
  );
  console.log("");
  console.log("Verify: https://settora.opuskiln.com/.well-known/assetlinks.json");
  return sha256;
}

const keytool = findKeytool();
if (!keytool) {
  console.error(
    "keytool not found. Install a JDK 17+ and ensure keytool is on PATH (or set JAVA_HOME)."
  );
  process.exit(1);
}

if (printOnly) {
  if (!existsSync(keystorePath)) {
    console.error(`No keystore at ${keystorePath}. Run without --print-only first.`);
    process.exit(1);
  }
  const storePass = process.env.PLAY_KEYSTORE_PASSWORD;
  try {
    printFingerprint(keytool, storePass);
  } catch (error) {
    console.error(
      "Failed to read keystore. Pass PLAY_KEYSTORE_PASSWORD if the store is password-protected."
    );
    console.error(String(error?.stderr || error?.message || error));
    process.exit(1);
  }
  process.exit(0);
}

if (existsSync(keystorePath)) {
  console.log(`Keystore already exists: ${keystorePath}`);
  const storePass = process.env.PLAY_KEYSTORE_PASSWORD;
  try {
    printFingerprint(keytool, storePass);
  } catch {
    console.log(
      "Could not print fingerprint automatically. Re-run with PLAY_KEYSTORE_PASSWORD and --print-only."
    );
  }
  process.exit(0);
}

const storePass = process.env.PLAY_KEYSTORE_PASSWORD;
const keyPass = process.env.PLAY_KEY_PASSWORD || storePass;
if (!storePass || storePass.length < 6) {
  console.error(
    "Set PLAY_KEYSTORE_PASSWORD (min 6 characters) to create android-twa/android.keystore."
  );
  process.exit(1);
}

const dname =
  process.env.PLAY_KEY_DNAME ||
  "CN=Settora, OU=Mobile, O=OpusKiln, L=Remote, ST=NA, C=IN";

console.log(`Creating upload keystore at ${keystorePath}`);
execFileSync(
  keytool,
  [
    "-genkeypair",
    "-v",
    "-keystore",
    keystorePath,
    "-alias",
    alias,
    "-keyalg",
    "RSA",
    "-keysize",
    "2048",
    "-validity",
    "10000",
    "-storepass",
    storePass,
    "-keypass",
    keyPass,
    "-dname",
    dname,
  ],
  { stdio: "inherit" }
);

printFingerprint(keytool, storePass);
