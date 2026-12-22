import { useEffect, useState } from 'react';
import { BellRing, RotateCcw, Save } from 'lucide-react';
import { DEFAULT_THRESHOLDS, ZONE_META, ZONE_ORDER } from '../data/seed';
import type {
  AlertChannels,
  TelemetrySample,
  ThresholdConfigMap,
  ZoneId,
} from '../types/security';
import { METRIC_DEFINITIONS } from '../utils/anomalyEngine';

interface ThresholdsViewProps {
  thresholds: ThresholdConfigMap;
  latestSample: TelemetrySample | undefined;
  onSaveThresholds: (next: ThresholdConfigMap) => void;
  onTriggerTestAlert: (zone: ZoneId) => void;
}

const CHANNEL_LABELS: Array<{ key: keyof AlertChannels; label: string; desc: string }> = [
  {
    key: 'inAppToast',
    label: 'In-App Admin Notification',
    desc: 'Display immediate non-blocking alert banner in the console when a threshold trips.',
  },
  {
    key: 'windowsEventLog',
    label: 'Windows Event Log (ID 4910)',
    desc: 'Emit Warning/Error records to Application log via the companion PowerShell agent.',
  },
  {
    key: 'audioChime',
    label: 'Audible Alert Tone',
    desc: 'Play a short subtle tone when a critical threshold breach occurs.',
  },
  {
    key: 'webhookRelay',
    label: 'Webhook Relay Dispatch',
    desc: 'Include webhook forwarding in the generated Windows 10 Pro x64 agent script.',
  },
  {
    key: 'autoQuarantineOnCritical',
    label: 'Flag for Auto-Quarantine',
    desc: 'Automatically queue a Windows Defender Firewall block rule on critical breaches.',
  },
];

export function ThresholdsView({
  thresholds,
  latestSample,
  onSaveThresholds,
  onTriggerTestAlert,
}: ThresholdsViewProps) {
  const [selectedZone, setSelectedZone] = useState<ZoneId>('underground');
  const [draft, setDraft] = useState<ThresholdConfigMap>(thresholds);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraft(thresholds);
  }, [thresholds]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(thresholds);
  const zoneCfg = draft[selectedZone];
  const zoneSnap = latestSample?.zones[selectedZone];
  const meta = ZONE_META[selectedZone];

  const updateZoneMetric = (key: string, value: number) => {
    if (!Number.isFinite(value)) return;
    setDraft((prev) => ({
      ...prev,
      [selectedZone]: {
        ...prev[selectedZone],
        [key]: value,
      },
    }));
  };

  const updateChannel = (key: keyof AlertChannels, value: boolean) => {
    setDraft((prev) => ({
      ...prev,
      [selectedZone]: {
        ...prev[selectedZone],
        channels: {
          ...prev[selectedZone].channels,
          [key]: value,
        },
      },
    }));
  };

  const handleSave = () => {
    onSaveThresholds(draft);
    setSavedNotice(`Saved notification thresholds for ${meta.label}.`);
    window.setTimeout(() => setSavedNotice(null), 2600);
  };

  const handleResetZone = () => {
    setDraft((prev) => ({
      ...prev,
      [selectedZone]: DEFAULT_THRESHOLDS[selectedZone],
    }));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Notification Thresholds
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Customize real-time alert limits separately for Sector, Intranet, and Underground segments · saved locally
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleResetZone}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#18202B] transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Zone
          </button>
          <button
            type="button"
            onClick={handleSave}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md text-white transition-colors whitespace-nowrap cursor-pointer ${
              dirty
                ? 'bg-blue-600 hover:bg-blue-700'
                : 'bg-slate-700 hover:bg-slate-600 dark:bg-blue-600 dark:hover:bg-blue-700'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            {dirty ? 'Save Thresholds' : 'Saved'}
          </button>
        </div>
      </div>

      {savedNotice && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-md border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-700 dark:text-emerald-300"
        >
          {savedNotice}
        </div>
      )}

      {/* Zone Selector Tabs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {ZONE_ORDER.map((z) => {
          const zMeta = ZONE_META[z];
          const active = selectedZone === z;
          const zCfg = draft[z];
          return (
            <button
              key={z}
              type="button"
              onClick={() => setSelectedZone(z)}
              className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                active
                  ? 'border-blue-500 bg-blue-50/40 dark:bg-[#161F2D]'
                  : 'border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] hover:bg-slate-50 dark:hover:bg-[#161D26]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <span
                    className="w-2 h-2 rounded-xs inline-block"
                    style={{ backgroundColor: zMeta.accentHex }}
                  />
                  {zMeta.label}
                </span>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {zCfg.enabled ? 'Active' : 'Muted'}
                </span>
              </div>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {zMeta.subnet} · {zCfg.bandwidthMbps} MB/s · {zCfg.anomalyScore}% score
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Editor Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <section
          aria-label={`${meta.label} metric thresholds`}
          className="xl:col-span-7 border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg"
        >
          <div className="px-5 py-4 border-b border-slate-200 dark:border-[#242D38] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {meta.label} Alert Rules
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {meta.description}
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={zoneCfg.enabled}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    [selectedZone]: { ...prev[selectedZone], enabled: e.target.checked },
                  }))
                }
                className="accent-blue-600 w-4 h-4"
              />
              Enable alerting
            </label>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-[#1E2631]">
            {METRIC_DEFINITIONS.map((def) => {
              const limit = zoneCfg[def.key];
              const current = zoneSnap?.[def.key] ?? 0;
              const willBreach = zoneCfg.enabled && current >= limit;

              return (
                <div key={def.key} className="px-5 py-4 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {def.label}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {def.description}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        aria-label={`${meta.label} ${def.label} threshold`}
                        min={def.min}
                        max={def.max}
                        step={def.step}
                        value={limit}
                        onChange={(e) => updateZoneMetric(def.key, Number(e.target.value))}
                        className="w-24 px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100 text-right"
                      />
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400 w-9">
                        {def.unit}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      aria-label={`${meta.label} ${def.label} slider`}
                      min={def.min}
                      max={def.max}
                      step={def.step}
                      value={limit}
                      onChange={(e) => updateZoneMetric(def.key, Number(e.target.value))}
                      className="flex-1 accent-blue-600 cursor-pointer"
                    />
                    <span
                      className={`text-[11px] font-mono tabular-nums whitespace-nowrap ${
                        willBreach
                          ? 'text-red-600 dark:text-red-400 font-semibold'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Now: {current} {def.unit}
                    </span>
                  </div>
                </div>
              );
            })}

            <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Alert Cooldown Window
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Minimum wait before repeating the same metric alert for this zone.
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="number"
                  aria-label={`${meta.label} cooldown seconds`}
                  min={4}
                  max={300}
                  step={1}
                  value={zoneCfg.cooldownSeconds}
                  onChange={(e) =>
                    updateZoneMetric('cooldownSeconds', Math.max(4, Math.min(300, Number(e.target.value))))
                  }
                  className="w-24 px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100 text-right"
                />
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 w-9">
                  sec
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Channels & Test Alert */}
        <section
          aria-label="Notification delivery channels"
          className="xl:col-span-5 border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg"
        >
          <div className="px-5 py-4 border-b border-slate-200 dark:border-[#242D38]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Delivery & Response Channels
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Applied when {meta.label} exceeds any enabled metric threshold.
            </p>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-[#1E2631]">
            {CHANNEL_LABELS.map((ch) => (
              <label
                key={ch.key}
                className="px-5 py-3.5 flex items-start justify-between gap-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-[#161D26] transition-colors"
              >
                <div>
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    {ch.label}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {ch.desc}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={zoneCfg.channels[ch.key]}
                  onChange={(e) => updateChannel(ch.key, e.target.checked)}
                  className="accent-blue-600 w-4 h-4 mt-0.5 shrink-0"
                />
              </label>
            ))}
          </div>

          <div className="p-5 border-t border-slate-200 dark:border-[#242D38] space-y-2">
            <button
              type="button"
              onClick={() => onTriggerTestAlert(selectedZone)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-[#242D38] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#18202B] transition-colors cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" />
              Send Test Alert for {meta.label}
            </button>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
              Tests your configured {meta.label} notification channels immediately.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
