#!/usr/bin/env bash
set -euo pipefail

# Builds an Apple App Store archive (.xcarchive) and .ipa (requires macOS + Xcode 16+)

if [ "$(uname)" != "Darwin" ]; then
  echo "Error: Apple iOS archives (.ipa) must be built on macOS with Xcode." >&2
  exit 1
fi

echo "[1/3] Installing Capacitor iOS and building web bundle..."
npm install
npm install --no-save @capacitor/core @capacitor/cli @capacitor/ios
npm run build

if [ ! -d "ios" ]; then
  npx cap add ios
fi
npx cap sync ios

echo "[2/3] Archiving Xcode workspace..."
cd ios/App
xcodebuild -workspace App.xcworkspace \
  -scheme App \
  -configuration Release \
  -archivePath build/SentinelWin.xcarchive \
  archive

echo "[3/3] Archive ready at ios/App/build/SentinelWin.xcarchive"
echo "Export signed .ipa using Xcode Organizer or mobile/ExportOptions.plist."
