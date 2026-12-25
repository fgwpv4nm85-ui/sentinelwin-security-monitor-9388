import { useMemo, useState } from 'react';
import { Check, Copy, Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  DEFAULT_MOBILE_CONFIG,
  buildAndroidBuildScript,
  buildCapacitorConfigTs,
  buildIosBuildScript,
  buildIosExportOptionsPlist,
  buildMobileGitHubWorkflow,
  buildStoreSubmissionGuide,
  validateMobileConfig,
  type MobileAppConfig,
} from '../utils/mobileConfig';

const STORAGE_MOBILE_KEY = 'sentinelwin_mobile_config_v1';

function loadMobileConfig(): MobileAppConfig {
  try {
    const raw = localStorage.getItem(STORAGE_MOBILE_KEY);
    if (!raw) return DEFAULT_MOBILE_CONFIG;
    return { ...DEFAULT_MOBILE_CONFIG, ...(JSON.parse(raw) as Partial<MobileAppConfig>) };
  } catch {
    return DEFAULT_MOBILE_CONFIG;
  }
}

const ICON_ASSETS = [
  { file: 'app-icon-1024.png', label: '1024×1024', desc: 'App Store & Play Store' },
  { file: 'pwa-512x512.png', label: '512×512', desc: 'Android Launcher' },
  { file: 'pwa-maskable-512x512.png', label: '512×512 Maskable', desc: 'Adaptive Safe Zone' },
  { file: 'pwa-192x192.png', label: '192×192', desc: 'Web App Icon' },
  { file: 'apple-touch-icon.png', label: '180×180', desc: 'iOS Home Screen' },
];

type PreviewTab = 'capacitor' | 'android' | 'ios' | 'workflow' | 'guide';

export function MobileAppsView() {
  const [config, setConfig] = useState<MobileAppConfig>(loadMobileConfig);
  const [activeTab, setActiveTab] = useState<PreviewTab>('capacitor');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const validation = useMemo(() => validateMobileConfig(config), [config]);

  const updateField = <K extends keyof MobileAppConfig>(key: K, value: MobileAppConfig[K]) => {
    setConfig((prev) => {
      const next = { ...prev, [key]: value };
      try {
        localStorage.setItem(STORAGE_MOBILE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const generated = useMemo(
    () => ({
      capacitor: buildCapacitorConfigTs(config),
      android: buildAndroidBuildScript(config),
      ios: buildIosBuildScript(config),
      plist: buildIosExportOptionsPlist(config),
      workflow: buildMobileGitHubWorkflow(config),
      guide: buildStoreSubmissionGuide(config),
    }),
    [config]
  );

  const previewContent =
    activeTab === 'capacitor'
      ? generated.capacitor
      : activeTab === 'android'
      ? generated.android
      : activeTab === 'ios'
      ? generated.ios
      : activeTab === 'workflow'
      ? generated.workflow
      : generated.guide;

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // clipboard blocked in sandbox
    }
  };

  const handleDownloadKit = async () => {
    if (!validation.valid) {
      setDownloadError('Fix the highlighted configuration fields before generating the store build kit.');
      return;
    }
    setDownloadError(null);
    setDownloading(true);
    try {
      const res = await fetch('/api/download/mobile-kit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setDownloadError(err.error || `Failed to generate mobile kit (HTTP ${res.status}).`);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `SentinelWin-Mobile-Store-Kit-v${config.version}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Unable to download mobile store kit.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Mobile Apps (Google Play & App Store)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Generate Capacitor native Android (.aab/.apk) and iOS (.xcarchive/.ipa) build kits with compliant store icons and CI workflows
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={() => void install()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#18202B] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              Install Web App
            </button>
          )}
          {!isInstalled && !isInstallable && isIOS && (
            <button
              type="button"
              onClick={() => setShowIOSGuide(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#18202B] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              Install on iOS
            </button>
          )}
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadKit()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {downloading ? 'Packaging ZIP...' : 'Download Store Kit (.zip)'}
          </button>
        </div>
      </div>

      {downloadError && (
        <div
          role="alert"
          className="px-4 py-2.5 rounded-md border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300"
        >
          {downloadError}
        </div>
      )}

      {/* Platform target summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section
          aria-label="Google Play Store target"
          className="border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg p-5 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Google Play Store (Android)
            </h2>
            <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
              .aab / .apk
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Targets Android App Bundle release format via Capacitor + Gradle (<code className="font-mono">./gradlew bundleRelease</code>). Requires Java 21, Android SDK, and a Google Play Console upload keystore to publish.
          </p>
          <div className="pt-1 text-[11px] font-mono text-slate-600 dark:text-slate-300 tabular-nums">
            Package: {config.bundleId} · versionCode {config.buildNumber} · versionName {config.version}
          </div>
        </section>

        <section
          aria-label="Apple App Store target"
          className="border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg p-5 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Apple App Store (iOS)
            </h2>
            <span className="text-[11px] font-mono text-blue-600 dark:text-blue-400">
              .xcarchive / .ipa
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Generates Xcode workspace scripts, <code className="font-mono">ExportOptions.plist</code>, and a GitHub Actions <code className="font-mono">macos-15</code> workflow. Final signing and App Store Connect upload require macOS/Xcode and an Apple Developer account.
          </p>
          <div className="pt-1 text-[11px] font-mono text-slate-600 dark:text-slate-300 tabular-nums">
            Bundle ID: {config.bundleId} · Build {config.buildNumber} · Version {config.version}
          </div>
        </section>
      </div>

      {/* Config + Generated Files */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <section
          aria-label="Mobile store metadata configuration"
          className="xl:col-span-5 border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg p-5 space-y-3.5 text-xs"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-[#242D38]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              App Identity & Release
            </h2>
            <span
              className={`text-[11px] font-medium inline-flex items-center gap-1 ${
                validation.valid
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {validation.valid && <Check className="w-3.5 h-3.5" />}
              {validation.valid ? 'Store-valid' : 'Needs fixes'}
            </span>
          </div>

          <div>
            <label htmlFor="mob-appname" className="block text-slate-600 dark:text-slate-400 mb-1">
              Store App Name
            </label>
            <input
              id="mob-appname"
              type="text"
              value={config.appName}
              onChange={(e) => updateField('appName', e.target.value)}
              className="w-full px-3 py-1.5 rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100"
            />
            {validation.errors.appName && (
              <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{validation.errors.appName}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="mob-short" className="block text-slate-600 dark:text-slate-400 mb-1">
                Launcher Short Name (≤12)
              </label>
              <input
                id="mob-short"
                type="text"
                value={config.shortName}
                onChange={(e) => updateField('shortName', e.target.value)}
                className="w-full px-3 py-1.5 rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100"
              />
              {validation.errors.shortName && (
                <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{validation.errors.shortName}</p>
              )}
            </div>

            <div>
              <label htmlFor="mob-bg" className="block text-slate-600 dark:text-slate-400 mb-1">
                Splash Background
              </label>
              <input
                id="mob-bg"
                type="text"
                value={config.backgroundColor}
                onChange={(e) => updateField('backgroundColor', e.target.value)}
                className="w-full px-3 py-1.5 font-mono rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100"
              />
              {validation.errors.backgroundColor && (
                <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{validation.errors.backgroundColor}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="mob-bundle" className="block text-slate-600 dark:text-slate-400 mb-1">
              Bundle / Package ID (reverse-DNS)
            </label>
            <input
              id="mob-bundle"
              type="text"
              value={config.bundleId}
              onChange={(e) => updateField('bundleId', e.target.value)}
              className="w-full px-3 py-1.5 font-mono rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100"
            />
            {validation.errors.bundleId && (
              <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{validation.errors.bundleId}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="mob-ver" className="block text-slate-600 dark:text-slate-400 mb-1">
                Version (SemVer)
              </label>
              <input
                id="mob-ver"
                type="text"
                value={config.version}
                onChange={(e) => updateField('version', e.target.value)}
                className="w-full px-3 py-1.5 font-mono tabular-nums rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100"
              />
              {validation.errors.version && (
                <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{validation.errors.version}</p>
              )}
            </div>

            <div>
              <label htmlFor="mob-build" className="block text-slate-600 dark:text-slate-400 mb-1">
                Build / versionCode
              </label>
              <input
                id="mob-build"
                type="number"
                min={1}
                value={config.buildNumber}
                onChange={(e) => updateField('buildNumber', Math.floor(Number(e.target.value)))}
                className="w-full px-3 py-1.5 font-mono tabular-nums rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100"
              />
              {validation.errors.buildNumber && (
                <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{validation.errors.buildNumber}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="mob-api" className="block text-slate-600 dark:text-slate-400 mb-1">
              Production API Server URL
            </label>
            <input
              id="mob-api"
              type="url"
              value={config.apiBaseUrl}
              onChange={(e) => updateField('apiBaseUrl', e.target.value)}
              placeholder="https://sentinel.yourdomain.com"
              className="w-full px-3 py-1.5 font-mono rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100"
            />
            {validation.errors.apiBaseUrl && (
              <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{validation.errors.apiBaseUrl}</p>
            )}
          </div>

          <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={config.allowCleartext}
              onChange={(e) => updateField('allowCleartext', e.target.checked)}
              className="accent-blue-600 w-4 h-4 mt-0.5 shrink-0"
            />
            <span className="text-slate-600 dark:text-slate-400 leading-snug">
              Allow HTTP cleartext traffic (only for internal LAN testing; keep disabled for store releases)
            </span>
          </label>
        </section>

        {/* Live Config / Script Preview */}
        <section
          aria-label="Generated mobile build files"
          className="xl:col-span-7 border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-slate-200 dark:border-[#242D38] flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Generated build file selector"
              className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#242D38] rounded-md overflow-x-auto max-w-full"
            >
              {(
                [
                  ['capacitor', 'capacitor.config.ts'],
                  ['android', 'android-build.sh'],
                  ['ios', 'ios-build.sh'],
                  ['workflow', 'GitHub CI'],
                  ['guide', 'Store Guide'],
                ] as Array<[PreviewTab, string]>
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === tab
                      ? 'bg-white dark:bg-[#1E2733] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleCopy(previewContent, activeTab)}
              className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {copiedKey === activeTab ? 'Copied' : 'Copy'}
            </button>
          </div>

          <pre className="p-4 bg-slate-950 dark:bg-[#080B10] text-slate-200 font-mono text-[11.5px] leading-relaxed overflow-x-auto max-h-[380px] overflow-y-auto">
            <code>{previewContent}</code>
          </pre>
        </section>
      </div>

      {/* Store Icon Assets */}
      <section
        aria-label="Generated store icon assets"
        className="border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg p-5"
      >
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Store-Ready App Icons & Manifest Assets
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Opaque PNG icons rendered for Google Play Store, Apple App Store, Android adaptive masks, and iOS home screens · included inside the downloaded ZIP kit
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {ICON_ASSETS.map((asset) => (
            <div
              key={asset.file}
              className="border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] rounded-lg p-3 flex flex-col items-center text-center gap-2"
            >
              <img
                src={`/${asset.file}`}
                alt={`SentinelWin ${asset.label} app icon`}
                className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-[#242D38]"
              />
              <div>
                <div className="text-xs font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                  {asset.label}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {asset.desc}
                </div>
              </div>
              <a
                href={`/${asset.file}`}
                download={asset.file}
                className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Download PNG
              </a>
            </div>
          ))}
        </div>
      </section>

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install on iPhone or iPad"
            className="w-full max-w-sm rounded-lg border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] p-5 shadow-xl space-y-3"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Install on iPhone / iPad
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.<br />
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full px-4 py-2 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
