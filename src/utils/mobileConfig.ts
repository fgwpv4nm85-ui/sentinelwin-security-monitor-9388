export interface MobileAppConfig {
  appName: string;
  shortName: string;
  bundleId: string;
  version: string;
  buildNumber: number;
  apiBaseUrl: string;
  backgroundColor: string;
  allowCleartext: boolean;
}

export const DEFAULT_MOBILE_CONFIG: MobileAppConfig = {
  appName: 'SentinelWin Security Monitor',
  shortName: 'SentinelWin',
  bundleId: 'com.sentinelwin.monitor',
  version: '1.0.0',
  buildNumber: 1,
  apiBaseUrl: 'https://sentinel.example.local',
  backgroundColor: '#0B0F14',
  allowCleartext: false,
};

export interface MobileConfigValidation {
  valid: boolean;
  errors: Partial<Record<keyof MobileAppConfig, string>>;
}

export function validateMobileConfig(cfg: MobileAppConfig): MobileConfigValidation {
  const errors: Partial<Record<keyof MobileAppConfig, string>> = {};

  if (!cfg.appName.trim() || cfg.appName.trim().length > 50) {
    errors.appName = 'App name must be between 1 and 50 characters.';
  }

  if (!cfg.shortName.trim() || cfg.shortName.trim().length > 12) {
    errors.shortName = 'Home-screen short name must be 1–12 characters.';
  }

  if (!/^[a-zA-Z][a-zA-Z0-9]*(\.[a-zA-Z][a-zA-Z0-9_]*){2,}$/.test(cfg.bundleId.trim())) {
    errors.bundleId = 'Use reverse-DNS format with at least 3 segments (e.g. com.sentinelwin.monitor).';
  }

  if (!/^\d+\.\d+\.\d+$/.test(cfg.version.trim())) {
    errors.version = 'Use semantic version format X.Y.Z (e.g. 1.0.0).';
  }

  if (!Number.isInteger(cfg.buildNumber) || cfg.buildNumber < 1 || cfg.buildNumber > 2147483647) {
    errors.buildNumber = 'Build number must be a positive integer.';
  }

  if (cfg.apiBaseUrl.trim()) {
    try {
      const parsed = new URL(cfg.apiBaseUrl.trim());
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        errors.apiBaseUrl = 'Backend URL must start with https:// or http://.';
      }
      if (!cfg.allowCleartext && parsed.protocol === 'http:') {
        errors.apiBaseUrl = 'Google Play & App Store require https:// unless cleartext is enabled for LAN testing.';
      }
    } catch {
      errors.apiBaseUrl = 'Enter a valid URL (e.g. https://sentinel.example.local).';
    }
  }

  if (!/^#[0-9a-fA-F]{6}$/.test(cfg.backgroundColor.trim())) {
    errors.backgroundColor = 'Use a 6-digit hex color (e.g. #0B0F14).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function buildCapacitorConfigTs(cfg: MobileAppConfig): string {
  const safeName = cfg.appName.replace(/'/g, "\\'").trim();
  const safeId = cfg.bundleId.trim();
  const safeBg = cfg.backgroundColor.trim();
  const safeUrl = cfg.apiBaseUrl.trim();
  return `import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: '${safeId}',
  appName: '${safeName}',
  webDir: 'dist',
  backgroundColor: '${safeBg}',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
    cleartext: ${cfg.allowCleartext ? 'true' : 'false'},${safeUrl ? `\n    // Production API backend (optional override for live server)\n    // allowNavigation: ['${safeUrl.replace(/^https?:\/\//, '').split('/')[0]}'],` : ''}
  },
  android: {
    buildOptions: {
      releaseType: 'AAB',
    },
  },
  ios: {
    contentInset: 'always',
    scheme: 'App',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '${safeBg}',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '${safeBg}',
    },
  },
};

export default config;
`;
}

export function buildAndroidBuildScript(cfg: MobileAppConfig): string {
  return `#!/usr/bin/env bash
set -euo pipefail

# Builds a Google Play Store Android App Bundle (.aab) and testing APK
# Requirements: Node.js 20+, Java 21 (JDK), Android SDK (API 34/35)

echo "[1/4] Installing dependencies & Capacitor Android..."
npm install
npm install @capacitor/core @capacitor/cli @capacitor/android
npm run build

if [ ! -d "android" ]; then
  npx cap add android
fi
npx cap sync android

echo "[2/4] Updating versionCode (${cfg.buildNumber}) and versionName (${cfg.version})..."
GRADLE="android/app/build.gradle"
if [ -f "$GRADLE" ]; then
  sed -i.bak -E "s/versionCode [0-9]+/versionCode ${cfg.buildNumber}/" "$GRADLE"
  sed -i.bak -E "s/versionName \"[^\"]+\"/versionName \"${cfg.version}\"/" "$GRADLE"
  rm -f "$GRADLE.bak"
fi

echo "[3/4] Building Release AAB (Google Play Store) & APK..."
cd android
./gradlew bundleRelease assembleRelease

echo "[4/4] Done!"
echo "  Play Store AAB: android/app/build/outputs/bundle/release/app-release.aab"
echo "  Direct APK    : android/app/build/outputs/apk/release/app-release-unsigned.apk"
echo "Next: Sign the AAB with your upload keystore (jarsigner / Android Studio) and upload to Google Play Console."
`;
}

export function buildIosBuildScript(cfg: MobileAppConfig): string {
  return `#!/usr/bin/env bash
set -euo pipefail

# Builds an Apple App Store archive (.xcarchive) and .ipa (requires macOS + Xcode 16+)

if [ "$(uname)" != "Darwin" ]; then
  echo "Error: Apple iOS archives (.ipa) must be built on macOS with Xcode." >&2
  exit 1
fi

echo "[1/4] Installing dependencies & Capacitor iOS..."
npm install
npm install @capacitor/core @capacitor/cli @capacitor/ios
npm run build

if [ ! -d "ios" ]; then
  npx cap add ios
fi
npx cap sync ios

echo "[2/4] Updating version (${cfg.version}) and build number (${cfg.buildNumber})..."
cd ios/App
agvtool new-marketing-version "${cfg.version}"
agvtool new-version -all "${cfg.buildNumber}"

echo "[3/4] Archiving Xcode workspace..."
xcodebuild -workspace App.xcworkspace \\
  -scheme App \\
  -configuration Release \\
  -archivePath build/SentinelWin.xcarchive \\
  archive

echo "[4/4] Archive created at ios/App/build/SentinelWin.xcarchive"
echo "Open Xcode Organizer or run xcodebuild -exportArchive with ExportOptions.plist to generate the signed .ipa for App Store Connect."
`;
}

export function buildIosExportOptionsPlist(cfg: MobileAppConfig): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key>
  <string>app-store-connect</string>
  <key>destination</key>
  <string>export</string>
  <key>signingStyle</key>
  <string>automatic</string>
  <key>stripSwiftSymbols</key>
  <true/>
  <key>uploadSymbols</key>
  <true/>
  <key>compileBitcode</key>
  <false/>
  <key>provisioningProfiles</key>
  <dict>
    <key>${cfg.bundleId.trim()}</key>
    <string>SentinelWin AppStore</string>
  </dict>
</dict>
</plist>
`;
}

export function buildMobileGitHubWorkflow(cfg: MobileAppConfig): string {
  return `name: Build Mobile Releases (Play Store & App Store)

on:
  workflow_dispatch:
  push:
    tags:
      - 'v*'

jobs:
  android-aab:
    name: Android Release (.aab / .apk)
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 21
      - name: Install & Build Web Assets
        run: |
          npm ci
          npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
          npm run build
      - name: Sync Capacitor Android
        run: |
          if [ ! -d "android" ]; then npx cap add android; fi
          npx cap sync android
          sed -i -E "s/versionCode [0-9]+/versionCode ${cfg.buildNumber}/" android/app/build.gradle
          sed -i -E "s/versionName \\"[^\\"]+\\"/versionName \\"${cfg.version}\\"/" android/app/build.gradle
      - name: Build Android App Bundle (.aab)
        working-directory: android
        run: ./gradlew bundleRelease assembleRelease
      - uses: actions/upload-artifact@v4
        with:
          name: sentinelwin-android-release
          path: |
            android/app/build/outputs/bundle/release/*.aab
            android/app/build/outputs/apk/release/*.apk

  ios-archive:
    name: iOS Release (.xcarchive / .ipa)
    runs-on: macos-15
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - name: Install & Build Web Assets
        run: |
          npm ci
          npm install --no-save @capacitor/core @capacitor/cli @capacitor/ios
          npm run build
      - name: Sync Capacitor iOS
        run: |
          if [ ! -d "ios" ]; then npx cap add ios; fi
          npx cap sync ios
      - name: Build Unsigned iOS Archive
        working-directory: ios/App
        run: |
          xcodebuild -workspace App.xcworkspace \\
            -scheme App \\
            -configuration Release \\
            -destination 'generic/platform=iOS' \\
            -archivePath build/SentinelWin.xcarchive \\
            CODE_SIGNING_ALLOWED=NO \\
            archive
      - uses: actions/upload-artifact@v4
        with:
          name: sentinelwin-ios-xcarchive
          path: ios/App/build/SentinelWin.xcarchive
`;
}

export function buildStoreSubmissionGuide(cfg: MobileAppConfig): string {
  return `# ${cfg.appName} — Google Play Store & Apple App Store Build Guide

- **App Name**: ${cfg.appName}
- **Short Name**: ${cfg.shortName}
- **Bundle / Package ID**: \`${cfg.bundleId}\`
- **Version**: \`${cfg.version}\` (build \`${cfg.buildNumber}\`)
- **Backend API URL**: \`${cfg.apiBaseUrl || 'Configure before store release'}\`

## 1. Prerequisites
- **Google Play Store (Android \`.aab\`)**: Node.js 20+, JDK 21, Android Studio / Android SDK, and a Google Play Console developer account ($25 one-time).
- **Apple App Store (iOS \`.ipa\`)**: macOS with Xcode 16+ (or the included GitHub Actions \`macos-15\` workflow) and an Apple Developer Program membership ($99/year).

## 2. Quick Build Steps
### Android (Google Play Store)
\`\`\`bash
chmod +x mobile/android-build.sh
./mobile/android-build.sh
\`\`\`
Upload \`android/app/build/outputs/bundle/release/app-release.aab\` (signed with your release keystore) in **Google Play Console → Testing / Production → Create new release**.

### iOS (Apple App Store)
\`\`\`bash
chmod +x mobile/ios-build.sh
./mobile/ios-build.sh
\`\`\`
Open \`ios/App/App.xcworkspace\` in Xcode, select your Team under **Signing & Capabilities**, then run **Product → Archive → Distribute App → App Store Connect**.

### Automated Cloud Builds (GitHub Actions)
Push this repository to GitHub with \`.github/workflows/mobile-release.yml\` included. Run the **Build Mobile Releases** workflow from the Actions tab (or push a tag like \`v${cfg.version}\`) to build both Android \`.aab\` and iOS \`.xcarchive\` artifacts automatically.

## 3. Store Assets Included
- \`public/app-icon-1024.png\` — 1024×1024 opaque RGB store icon (App Store & Google Play)
- \`public/pwa-512x512.png\` — 512×512 launcher icon
- \`public/pwa-maskable-512x512.png\` — 512×512 Android adaptive/maskable icon (with safe-zone margin)
- \`public/pwa-192x192.png\` — 192×192 icon
- \`public/apple-touch-icon.png\` — 180×180 iOS Safari touch icon
- \`public/manifest.json\` — Web App Manifest

## 4. Security Checklist Before Submission
1. Never embed \`GEMINI_API_KEY\` inside the mobile app bundle — always point the mobile app to your own HTTPS backend proxy (\`/api/analyze-anomaly\`).
2. Add a privacy policy URL in both Play Console and App Store Connect.
3. Disclose simulated vs. live telemetry clearly in store review notes so reviewers understand demo data vs. connected host agents.
`;
}
