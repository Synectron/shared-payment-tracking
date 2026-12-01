import { NextResponse } from "next/server";

/**
 * Digital Asset Links for the Settora TWA (`com.opuskiln.settora`).
 *
 * Set ANDROID_SHA256_FINGERPRINTS to a comma-separated list of cert fingerprints
 * (upload key + Play App Signing key). Example:
 * ANDROID_SHA256_FINGERPRINTS=AB:CD:...,12:34:...
 *
 * Must be served at https://settora.opuskiln.com/.well-known/assetlinks.json
 * with Content-Type application/json and no redirects.
 */
export const dynamic = "force-dynamic";

const PACKAGE_NAME = "com.opuskiln.settora";

function fingerprints(): string[] {
  const raw = process.env.ANDROID_SHA256_FINGERPRINTS ?? "";
  return raw
    .split(",")
    .map((value) => value.trim().toUpperCase())
    .filter(Boolean);
}

export function GET() {
  const sha256_cert_fingerprints = fingerprints();

  const body = [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: PACKAGE_NAME,
        sha256_cert_fingerprints:
          sha256_cert_fingerprints.length > 0
            ? sha256_cert_fingerprints
            : [
                // Placeholder until upload / Play App Signing fingerprints are set.
                // Replace via ANDROID_SHA256_FINGERPRINTS env (see PLAY_STORE.md).
                "00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00",
              ],
      },
    },
  ];

  return NextResponse.json(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}
