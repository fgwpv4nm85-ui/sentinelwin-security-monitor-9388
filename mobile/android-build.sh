#!/usr/bin/env bash
set -euo pipefail

# Builds a Google Play Store Android App Bundle (.aab) and testing APK
# Requirements: Node.js 20+, Java 21 (JDK), Android SDK (API 34/35)

echo "[1/3] Installing Capacitor Android and building web bundle..."
npm install
npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
npm run build

if [ ! -d "android" ]; then
  npx cap add android
fi
npx cap sync android

echo "[2/3] Building Release AAB (Google Play Store) & APK..."
cd android
./gradlew bundleRelease assembleRelease

echo "[3/3] Artifacts ready:"
echo "  Play Store AAB: android/app/build/outputs/bundle/release/app-release.aab"
echo "  Testing APK   : android/app/build/outputs/apk/release/app-release-unsigned.apk"
