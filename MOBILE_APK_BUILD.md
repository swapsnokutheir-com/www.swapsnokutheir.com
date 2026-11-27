# Play-Store-Free & App-Store-Free Mobile Distribution — Swapno Kutheir (স্বপ্নকুঠির)

Swapno Kutheir (`swapsnokutheir.com` · Android Package `com.swapsnokutheir.app`) supports direct mobile installation across Android and iOS without requiring Google Play Store or Apple App Store distribution:

---

## 1. Zero-Security-Warning Instant Installation (Live Today)

| Platform | Method | Security Warnings | Offline & App Icon |
| :--- | :--- | :--- | :--- |
| **Android (Chrome / Edge)** | 1-Tap Chrome WebAPK (`Install Mobile App`) | **Zero warnings** (signed by Google Chrome's WebAPK service) | Full-screen home screen icon, push-ready shell |
| **iPhone & iPad (iOS Safari)** | `Share (↑)` → **`Add to Home Screen`** | **Zero warnings** (Apple iOS strictly forbids `.apk` binaries; Safari Home Screen is Apple's native App-Store-free standard) | Standalone dark mode app window with `apple-touch-icon.png` |
| **Android Direct `.apk`** | GitHub Releases (`swapnokutheir-release.apk`) | Requires **Release Keystore Signing + Digital Asset Links** (see Step 2) | Native Capacitor Android wrapper (`com.swapsnokutheir.app`) |

---

## 2. Automated Signed Android `.apk` Pipeline (Zero Play Protect Warning Setup)

The repository already includes `/.github/workflows/android-apk.yml` and `/public/.well-known/assetlinks.json`.
To produce a **Play-Protect-trusted release `.apk`** directly from GitHub Actions (`swapnokutheir-release.apk`), complete this one-time signing step on your workstation:

```bash
# 1. Generate a private release keystore (keep this file safe and private!)
keytool -genkey -v -keystore swapnokutheir-release.jks \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias swapnokutheir

# 2. Extract your SHA-256 certificate fingerprint
keytool -list -v -keystore swapnokutheir-release.jks -alias swapnokutheir | grep SHA256

# 3. Copy the SHA-256 fingerprint into /public/.well-known/assetlinks.json
#    replacing REPLACE_WITH_YOUR_RELEASE_KEYSTORE_SHA256_FINGERPRINT

# 4. Base64-encode the keystore to paste into GitHub Repository Secrets
base64 -w 0 swapnokutheir-release.jks
```

Add these **4 GitHub Repository Secrets** (`Settings → Secrets and variables → Actions`):
1. `ANDROID_KEYSTORE_BASE64` — base64 output from step 4
2. `ANDROID_KEYSTORE_PASSWORD` — your keystore password
3. `ANDROID_KEY_ALIAS` — `swapnokutheir`
4. `ANDROID_KEY_PASSWORD` — your key password

Once saved, run **Actions → Build Direct Android APK (Swapno Kutheir) → Run workflow** (or push to `main`). The signed APK automatically publishes to:
`https://github.com/swapnokutheir-code/astra_aistudio_oioline/releases/latest/download/swapnokutheir-release.apk`

> You can also host the APK directly from your domain by copying the release artifact to `public/downloads/swapnokutheir-release.apk`; `/api/v1/storefront/mobile-app` automatically prefers the direct domain URL whenever that file is present.

---

## 3. Manual Local Build (Optional)

```bash
# Install Capacitor CLI & Android platform once
npm install -D @capacitor/cli
npm install @capacitor/core @capacitor/android

# Add Android project & sync production dist/
npx cap add android
npm run apk:prepare

# Build release APK locally
cd android && ./gradlew assembleRelease
```
