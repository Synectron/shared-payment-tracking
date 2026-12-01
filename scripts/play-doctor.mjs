#!/usr/bin/env node
/** Quick checks before Bubblewrap init/build. */
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const checks = [];

function run(cmd, args) {
  const result = spawnSync(cmd, args, { encoding: "utf8", shell: true });
  return {
    ok: result.status === 0,
    out: `${result.stdout || ""}${result.stderr || ""}`.trim(),
  };
}

const java = run("java", ["-version"]);
checks.push({
  name: "Java (JDK 17+ recommended)",
  ok: java.ok || /version/.test(java.out),
  detail: java.out.split("\n")[0] || "not found",
});

const keytool = run("keytool", ["-help"]);
checks.push({
  name: "keytool",
  ok: keytool.ok || /Key and Certificate/.test(keytool.out) || keytool.out.length > 0,
  detail: keytool.ok || keytool.out ? "available" : "not found — install JDK",
});

const node = run("node", ["-v"]);
checks.push({
  name: "Node.js",
  ok: node.ok,
  detail: node.out || "not found",
});

const manifest = join(root, "android-twa", "twa-manifest.json");
checks.push({
  name: "android-twa/twa-manifest.json",
  ok: existsSync(manifest),
  detail: existsSync(manifest) ? "present" : "missing",
});

const keystore = join(root, "android-twa", "android.keystore");
checks.push({
  name: "Upload keystore",
  ok: existsSync(keystore),
  detail: existsSync(keystore)
    ? "android-twa/android.keystore found"
    : "missing — run npm run play:keystore",
});

const privacy = await fetch("https://settora.opuskiln.com/privacy")
  .then((r) => r.ok)
  .catch(() => false);
checks.push({
  name: "Live privacy policy",
  ok: privacy,
  detail: privacy
    ? "https://settora.opuskiln.com/privacy"
    : "not reachable yet (deploy first)",
});

const assetlinks = await fetch(
  "https://settora.opuskiln.com/.well-known/assetlinks.json"
)
  .then(async (r) => ({ ok: r.ok, type: r.headers.get("content-type") }))
  .catch(() => ({ ok: false, type: null }));
checks.push({
  name: "Live assetlinks.json",
  ok: assetlinks.ok,
  detail: assetlinks.ok
    ? `OK (${assetlinks.type || "unknown type"})`
    : "not reachable yet (deploy first)",
});

console.log("Settora Play doctor\n");
let failed = 0;
for (const check of checks) {
  const mark = check.ok ? "PASS" : "NEED";
  if (!check.ok) failed += 1;
  console.log(`[${mark}] ${check.name}: ${check.detail}`);
}
console.log("");
if (failed) {
  console.log(`${failed} item(s) still need attention. See PLAY_STORE.md.`);
  process.exitCode = 1;
} else {
  console.log("All checks passed. You can run npm run play:init then npm run play:build.");
}
