# Ship Settora to Google Play

Settora on Android is a **Trusted Web Activity (TWA)** around the live PWA at [https://settora.opuskiln.com](https://settora.opuskiln.com). Package ID: **`com.opuskiln.settora`**.

## Prerequisites

1. [Google Play Console](https://play.google.com/console) developer account ($25 one-time).
2. JDK **17+** with `java` and `keytool` on `PATH` (or `JAVA_HOME` set).
3. This repo’s production site deployed (privacy, terms, assetlinks).
4. Node.js 20+ for the helper scripts.

## 1. Confirm the website side

```bash
npm run play:doctor
```

Must be live before store review:

| URL | Why |
|-----|-----|
| https://settora.opuskiln.com/privacy | Play privacy policy |
| https://settora.opuskiln.com/terms | Terms of use |
| https://settora.opuskiln.com/manifest.webmanifest | PWA / Bubblewrap source |
| https://settora.opuskiln.com/.well-known/assetlinks.json | TWA domain verification (no redirects) |

## 2. Create the upload keystore

Never commit the keystore. Keep passwords in a password manager.

```bash
# Windows PowerShell example
$env:PLAY_KEYSTORE_PASSWORD="choose-a-long-secret"
npm run play:keystore
```

This writes `android-twa/android.keystore` (gitignored) and prints the **SHA-256** fingerprint.

Set the fingerprint on Vercel → Project → Settings → Environment Variables → **Production**:

```text
ANDROID_SHA256_FINGERPRINTS=<upload-key-sha256>
```

Redeploy so `/.well-known/assetlinks.json` returns the real fingerprint (not the placeholder zeros).

Re-print later:

```bash
$env:PLAY_KEYSTORE_PASSWORD="…"
npm run play:fingerprint
```

## 3. Generate & build the Android project

```bash
npm run play:init    # Bubblewrap update from android-twa/twa-manifest.json
npm run play:build   # prompts for keystore passwords; outputs AAB + APK
```

Artifacts (local, gitignored):

- `android-twa/app-release-bundle.aab` — upload this to Play
- `android-twa/app-release-signed.apk` — sideload / device test

If `play:init` fails the first time, install Bubblewrap deps when prompted and accept Android SDK licenses. You can also open `android-twa/` in Android Studio after generation.

Bump versions in `android-twa/twa-manifest.json` before each store release:

- `appVersionCode` — integer, must increase every upload
- `appVersionName` — user-visible string (e.g. `"1.0.1"`)

Then re-run `npm run play:init` and `npm run play:build`.

## 4. Create the Play app

1. Play Console → **Create app** → name **Settora**, language English (India or US), free, declarations as appropriate.
2. Enable **Play App Signing** (required).
3. Complete **Dashboard** tasks: privacy policy URL `https://settora.opuskiln.com/privacy`, store listing, graphics, content rating, data safety, target audience, news apps / COVID / Data safety questionnaires.

Copy/paste helpers in this repo:

- [`play/listing.md`](play/listing.md) — title & descriptions
- [`play/data-safety.md`](play/data-safety.md) — Data safety answers
- [`play/content-rating.md`](play/content-rating.md) — questionnaire guide
- [`play/assets/CHECKLIST.md`](play/assets/CHECKLIST.md) — icons & screenshots
- [`play/assets/feature-graphic.svg`](play/assets/feature-graphic.svg) — export to 1024×500 PNG

## 5. Upload an internal testing build

1. **Release → Testing → Internal testing → Create new release**
2. Upload `app-release-bundle.aab`
3. Save → Review → Start rollout to internal testing
4. Add your Google account as a tester

## 6. Add Play App Signing fingerprint to assetlinks

After the first signed upload, Play shows the **App signing key certificate** SHA-256:

**Release → Setup → App integrity** (or App signing)

Update Vercel env to **both** fingerprints (comma-separated):

```text
ANDROID_SHA256_FINGERPRINTS=<upload-sha256>,<play-app-signing-sha256>
```

Redeploy production. Confirm:

```bash
curl -s https://settora.opuskiln.com/.well-known/assetlinks.json
```

Without the Play signing fingerprint, devices may show a Chrome URL bar instead of a pure TWA.

Verify with Google’s statement list tool or Digital Asset Links API once published.

## 7. Production rollout

1. Promote the internal release to Closed / Open testing, then Production when ready.
2. Optionally set web manifest `prefer_related_applications` to `true` in [`app/manifest.ts`](app/manifest.ts) after the Play listing is public (already declares `related_applications` for `com.opuskiln.settora`).

## npm scripts

| Script | Purpose |
|--------|---------|
| `npm run play:doctor` | JDK / keystore / live URL checks |
| `npm run play:keystore` | Create upload keystore + print SHA-256 |
| `npm run play:fingerprint` | Print SHA-256 for existing keystore |
| `npm run play:init` | Generate/update Android project (Bubblewrap) |
| `npm run play:build` | Build signed AAB/APK |

## Support contacts for Play forms

- Privacy / support email: **hello@opuskiln.com**
- Website: **https://settora.opuskiln.com**
