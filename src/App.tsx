import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { AgentView } from './components/AgentView';
import { AlertsView } from './components/AlertsView';
import { FlowsView } from './components/FlowsView';
import { MobileAppsView } from './components/MobileAppsView';
import { OverviewView } from './components/OverviewView';
import { Sidebar } from './components/Sidebar';
import { ThresholdsView } from './components/ThresholdsView';
import { TopBar } from './components/TopBar';
import { TopologyView } from './components/TopologyView';
import type { ChartMetricKey } from './components/TrafficChart';
import {
  DEFAULT_THRESHOLDS,
  INITIAL_FIREWALL_RULES,
  INITIAL_HOSTS,
  SCENARIO_CATALOG,
  ZONE_META,
  ZONE_ORDER,
  createInitialAlerts,
  createInitialFlows,
  createInitialTelemetry,
} from './data/seed';
import type {
  AIAnalysisResult,
  ActiveScenario,
  AlertStatus,
  AttackScenarioId,
  FirewallRule,
  HostNode,
  NavView,
  NetworkFlow,
  SecurityAlert,
  TelemetrySample,
  ThresholdConfigMap,
  ZoneFilter,
  ZoneId,
} from './types/security';
import {
  buildAlertFromBreach,
  buildFirewallCommand,
  evaluateThresholds,
  generateTrafficTick,
} from './utils/anomalyEngine';

const STORAGE_THRESHOLDS_KEY = 'sentinelwin_thresholds_v1';
const STORAGE_RULES_KEY = 'sentinelwin_rules_v1';
const STORAGE_THEME_KEY = 'sentinelwin_theme_v1';

interface ToastNotice {
  id: string;
  title: string;
  detail: string;
  severity: 'warning' | 'critical' | 'info';
  alertId?: string;
}

function loadThresholds(): ThresholdConfigMap {
  try {
    const raw = localStorage.getItem(STORAGE_THRESHOLDS_KEY);
    if (!raw) return DEFAULT_THRESHOLDS;
    const parsed = JSON.parse(raw) as Partial<ThresholdConfigMap>;
    const merged = { ...DEFAULT_THRESHOLDS };
    for (const z of ZONE_ORDER) {
      if (parsed[z]) {
        merged[z] = {
          ...DEFAULT_THRESHOLDS[z],
          ...parsed[z],
          channels: {
            ...DEFAULT_THRESHOLDS[z].channels,
            ...(parsed[z]?.channels ?? {}),
          },
        };
      }
    }
    return merged;
  } catch {
    return DEFAULT_THRESHOLDS;
  }
}

function loadRules(): FirewallRule[] {
  try {
    const raw = localStorage.getItem(STORAGE_RULES_KEY);
    if (!raw) return INITIAL_FIREWALL_RULES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FirewallRule[]) : INITIAL_FIREWALL_RULES;
  } catch {
    return INITIAL_FIREWALL_RULES;
  }
}

function loadInitialDark(): boolean {
  try {
    const saved = localStorage.getItem(STORAGE_THEME_KEY);
    if (saved === 'light') return false;
    if (saved === 'dark') return true;
  } catch {
    // ignore storage errors
  }
  return true;
}

function playAlertTone(severity: 'warning' | 'critical') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = severity === 'critical' ? 660 : 480;
    gain.gain.value = 0.03;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.14);
  } catch {
    // Web Audio may be blocked prior to user interaction
  }
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(loadInitialDark);
  const [activeView, setActiveView] = useState<NavView>('overview');
  const [zoneFilter, setZoneFilter] = useState<ZoneFilter>('all');
  const [chartMetric, setChartMetric] = useState<ChartMetricKey>('bandwidthMbps');
  const [streaming, setStreaming] = useState<boolean>(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [flowSearch, setFlowSearch] = useState<string>('');

  const [thresholds, setThresholds] = useState<ThresholdConfigMap>(loadThresholds);
  const [hosts, setHosts] = useState<HostNode[]>(INITIAL_HOSTS);
  const [samples, setSamples] = useState<TelemetrySample[]>(() => createInitialTelemetry(Date.now()));
  const [flows, setFlows] = useState<NetworkFlow[]>(() => createInitialFlows(Date.now()));
  const [alerts, setAlerts] = useState<SecurityAlert[]>(() => createInitialAlerts(Date.now()));
  const [rules, setRules] = useState<FirewallRule[]>(loadRules);
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>('ALT-9041');
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const thresholdsRef = useRef(thresholds);
  const hostsRef = useRef(hosts);
  const rulesRef = useRef(rules);
  const activeScenarioRef = useRef<ActiveScenario | null>(null);
  const lastAlertByMetricRef = useRef<Record<string, number>>({});
  const tickIndexRef = useRef<number>(100);
  const alertSeqRef = useRef<number>(9042);
  const ruleSeqRef = useRef<number>(102);

  useEffect(() => {
    thresholdsRef.current = thresholds;
  }, [thresholds]);

  useEffect(() => {
    hostsRef.current = hosts;
  }, [hosts]);

  useEffect(() => {
    rulesRef.current = rules;
  }, [rules]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_THRESHOLDS_KEY, JSON.stringify(thresholds));
    } catch {
      // ignore
    }
  }, [thresholds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_RULES_KEY, JSON.stringify(rules));
    } catch {
      // ignore
    }
  }, [rules]);

  const pushToast = useCallback((notice: Omit<ToastNotice, 'id'> & { dedupeKey?: string }) => {
    const id = notice.dedupeKey || `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => {
      const withoutDup = notice.dedupeKey ? prev.filter((t) => t.id !== notice.dedupeKey) : prev;
      return [{ title: notice.title, detail: notice.detail, severity: notice.severity, alertId: notice.alertId, id }, ...withoutDup].slice(0, 2);
    });
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const queueRule = useCallback(
    (
      rule: Omit<FirewallRule, 'id' | 'createdAt' | 'powershellCommand'>,
      dedupe = false
    ): { rule: FirewallRule; created: boolean } => {
      if (dedupe) {
        const existing = rulesRef.current.find(
          (r) =>
            r.zone === rule.zone &&
            r.remoteIp === rule.remoteIp &&
            r.port === rule.port &&
            r.protocol.toUpperCase() === rule.protocol.toUpperCase() &&
            r.status !== 'disabled'
        );
        if (existing) {
          return { rule: existing, created: false };
        }
      }
      const id = `FW-${ruleSeqRef.current++}`;
      const nextRule: FirewallRule = {
        ...rule,
        id,
        createdAt: Date.now(),
        powershellCommand: buildFirewallCommand(rule.remoteIp, rule.port, rule.protocol, rule.direction),
      };
      rulesRef.current = [nextRule, ...rulesRef.current];
      setRules((prev) => [nextRule, ...prev]);
      return { rule: nextRule, created: true };
    },
    []
  );

  const runTick = useCallback(() => {
    const nowMs = Date.now();
    const tickIdx = tickIndexRef.current++;
    const scenario = activeScenarioRef.current;

    const { sample, flows: newFlows } = generateTrafficTick(
      hostsRef.current,
      tickIdx,
      nowMs,
      scenario
    );

    if (scenario) {
      activeScenarioRef.current =
        scenario.remainingTicks > 1
          ? { ...scenario, remainingTicks: scenario.remainingTicks - 1 }
          : null;
    }

    setSamples((prev) => [...prev.slice(-27), sample]);
    setFlows((prev) => [...newFlows, ...prev].slice(0, 90));

    // Update endpoint risk scores gently
    setHosts((prev) =>
      prev.map((h) => {
        if (h.isolated) return { ...h, riskScore: Math.max(8, h.riskScore - 2) };
        const zoneScore = sample.zones[h.zone].anomalyScore;
        const blended = Math.round(h.riskScore * 0.65 + zoneScore * 0.35);
        return { ...h, riskScore: blended, lastSeenSecAgo: 0 };
      })
    );

    // Evaluate per-zone thresholds
    const newAlerts: SecurityAlert[] = [];
    for (const zone of ZONE_ORDER) {
      const zoneCfg = thresholdsRef.current[zone];
      const breaches = evaluateThresholds(
        zone,
        sample.zones[zone],
        zoneCfg,
        lastAlertByMetricRef.current,
        nowMs
      );
      if (breaches.length === 0) continue;

      const topBreach = breaches[0];
      lastAlertByMetricRef.current[`${zone}:${topBreach.metric}`] = nowMs;
      const matchingFlow = newFlows.find((f) => f.zone === zone) ?? newFlows[0];
      const matchingHost = hostsRef.current.find((h) => h.id === matchingFlow.hostId);
      const alert = buildAlertFromBreach(
        topBreach,
        matchingFlow,
        matchingHost,
        alertSeqRef.current++,
        nowMs
      );
      newAlerts.push(alert);

      if (zoneCfg.channels.inAppToast) {
        pushToast({
          dedupeKey: `zone-breach-${zone}`,
          title: alert.title,
          detail: `${alert.observedValue}${alert.unit} vs ${alert.thresholdValue}${alert.unit} limit`,
          severity: alert.severity,
          alertId: alert.id,
        });
      }
      if (zoneCfg.channels.audioChime && alert.severity === 'critical') {
        playAlertTone('critical');
      }
      if (zoneCfg.channels.autoQuarantineOnCritical && alert.severity === 'critical') {
        queueRule(
          {
            zone: alert.zone,
            hostName: alert.hostName,
            remoteIp: alert.destinationIp,
            port: alert.destinationPort,
            protocol: alert.protocol,
            action: 'Block',
            direction: 'Outbound',
            reason: `Auto-queued from critical breach ${alert.id}`,
            status: 'queued',
          },
          true
        );
        alert.ruleQueued = true;
      }
    }

    if (newAlerts.length > 0) {
      setAlerts((prev) => [...newAlerts, ...prev].slice(0, 60));
    }
  }, [pushToast, queueRule]);

  useEffect(() => {
    if (!streaming) return;
    const timer = window.setInterval(runTick, 2000);
    return () => window.clearInterval(timer);
  }, [streaming, runTick]);

  const handleTriggerScenario = (scenarioId: AttackScenarioId) => {
    const meta = SCENARIO_CATALOG.find((s) => s.id === scenarioId);
    if (!meta) return;
    activeScenarioRef.current = {
      id: scenarioId,
      zone: meta.zone,
      remainingTicks: meta.durationTicks,
    };
    // Bypass cooldown for manual simulation so user sees immediate threshold evaluation
    for (const key of Object.keys(lastAlertByMetricRef.current)) {
      if (key.startsWith(`${meta.zone}:`)) {
        delete lastAlertByMetricRef.current[key];
      }
    }
    runTick();
  };

  const handleTriggerTestAlert = (zone: ZoneId) => {
    const nowMs = Date.now();
    const cfg = thresholds[zone];
    const host = hosts.find((h) => h.zone === zone) ?? hosts[0];
    const testValue = Math.round(cfg.bandwidthMbps * 1.32);
    const alert: SecurityAlert = {
      id: `ALT-${alertSeqRef.current++}`,
      timestamp: nowMs,
      timeLabel: new Date(nowMs).toLocaleTimeString('en-US', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      zone,
      severity: 'critical',
      status: 'active',
      title: `${ZONE_META[zone].label} Test Threshold Alert`,
      summary: `Synthetic verification breach triggered for ${ZONE_META[zone].label} (${testValue} MB/s against configured limit of ${cfg.bandwidthMbps} MB/s).`,
      metric: 'bandwidthMbps',
      observedValue: testValue,
      thresholdValue: cfg.bandwidthMbps,
      unit: 'MB/s',
      hostId: host.id,
      hostName: host.hostName,
      windowsBuild: `${host.osVersion} (${host.buildNumber})`,
      sourceIp: host.ip,
      destinationIp: '198.51.100.200',
      destinationPort: 443,
      protocol: 'TLS',
      anomalyScore: 84,
      bytesPerSec: testValue * 1024 * 1024,
      packetRate: 9200,
    };

    setAlerts((prev) => [alert, ...prev]);
    setSelectedAlertId(alert.id);
    if (cfg.channels.inAppToast) {
      pushToast({
        title: alert.title,
        detail: `${testValue} MB/s vs ${cfg.bandwidthMbps} MB/s limit`,
        severity: 'critical',
        alertId: alert.id,
      });
    }
    if (cfg.channels.audioChime) {
      playAlertTone('critical');
    }
  };

  const handleToggleIsolate = (hostId: string) => {
    setHosts((prev) =>
      prev.map((h) => {
        if (h.id !== hostId) return h;
        const nextIsolated = !h.isolated;
        pushToast({
          title: nextIsolated ? `${h.hostName} isolated` : `${h.hostName} restored`,
          detail: `${ZONE_META[h.zone].label} endpoint network containment updated.`,
          severity: 'info',
        });
        return { ...h, isolated: nextIsolated };
      })
    );
  };

  const handleUpdateAlertStatus = (id: string, status: AlertStatus) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
  };

  const handleQueueRuleFromAlert = (alert: SecurityAlert) => {
    if (alert.ruleQueued) return;
    const { rule, created } = queueRule(
      {
        zone: alert.zone,
        hostName: alert.hostName,
        remoteIp: alert.destinationIp,
        port: alert.destinationPort,
        protocol: alert.protocol,
        action: 'Block',
        direction: 'Outbound',
        reason: `Mitigation for ${alert.id}: ${alert.title}`,
        status: 'queued',
      },
      true
    );
    setAlerts((prev) => prev.map((a) => (a.id === alert.id ? { ...a, ruleQueued: true } : a)));
    pushToast({
      dedupeKey: `rule-${rule.id}`,
      title: created ? `Firewall rule ${rule.id} queued` : `Existing rule ${rule.id} covers target`,
      detail: `Block ${alert.destinationIp}:${alert.destinationPort}/${alert.protocol} on ${alert.hostName}`,
      severity: 'info',
    });
  };

  const handleQueueRuleFromFlow = (flow: NetworkFlow) => {
    const { rule, created } = queueRule(
      {
        zone: flow.zone,
        hostName: flow.hostName,
        remoteIp: flow.destinationIp,
        port: flow.destinationPort,
        protocol: flow.protocol,
        action: 'Block',
        direction: flow.direction === 'Inbound' ? 'Inbound' : 'Outbound',
        reason: flow.flaggedReason || `Manual block from flow ${flow.id}`,
        status: 'queued',
      },
      true
    );
    pushToast({
      dedupeKey: `rule-${rule.id}`,
      title: created ? `Firewall rule ${rule.id} queued` : `Existing rule ${rule.id} covers target`,
      detail: `Block ${flow.destinationIp}:${flow.destinationPort} (${flow.protocol})`,
      severity: 'info',
    });
  };

  const handleSaveAnalysis = (id: string, analysis: AIAnalysisResult) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, aiAnalysis: analysis } : a)));
  };

  const activeAlertCount = alerts.filter((a) => a.status === 'active').length;

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-[#E6EDF3]">
      <Sidebar
        activeView={activeView}
        onNavigate={setActiveView}
        activeAlertCount={activeAlertCount}
        zoneFilter={zoneFilter}
        onZoneFilterChange={setZoneFilter}
        openMobile={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeView={activeView}
          zoneFilter={zoneFilter}
          streaming={streaming}
          onToggleStreaming={() => setStreaming((v) => !v)}
          onTriggerScenario={handleTriggerScenario}
          isDark={isDark}
          onToggleTheme={() => setIsDark((v) => !v)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeView === 'overview' && (
            <OverviewView
              samples={samples}
              flows={flows}
              alerts={alerts}
              hosts={hosts}
              thresholds={thresholds}
              zoneFilter={zoneFilter}
              onZoneFilterChange={setZoneFilter}
              chartMetric={chartMetric}
              onChartMetricChange={setChartMetric}
              onNavigate={setActiveView}
              onSelectAlert={(id) => {
                setSelectedAlertId(id);
                setActiveView('alerts');
              }}
              onAcknowledgeAlert={(id) => handleUpdateAlertStatus(id, 'acknowledged')}
            />
          )}

          {activeView === 'topology' && (
            <TopologyView
              hosts={hosts}
              zoneFilter={zoneFilter}
              onZoneFilterChange={setZoneFilter}
              onToggleIsolate={handleToggleIsolate}
              onInspectHostFlows={(hostName) => {
                setFlowSearch(hostName);
                setActiveView('flows');
              }}
            />
          )}

          {activeView === 'flows' && (
            <FlowsView
              flows={flows}
              zoneFilter={zoneFilter}
              onZoneFilterChange={setZoneFilter}
              searchQuery={flowSearch}
              onSearchQueryChange={setFlowSearch}
              onQueueBlockRule={handleQueueRuleFromFlow}
            />
          )}

          {activeView === 'alerts' && (
            <AlertsView
              alerts={alerts}
              zoneFilter={zoneFilter}
              onZoneFilterChange={setZoneFilter}
              selectedAlertId={selectedAlertId}
              onSelectAlert={setSelectedAlertId}
              onUpdateStatus={handleUpdateAlertStatus}
              onQueueRuleFromAlert={handleQueueRuleFromAlert}
              onSaveAnalysis={handleSaveAnalysis}
            />
          )}

          {activeView === 'thresholds' && (
            <ThresholdsView
              thresholds={thresholds}
              latestSample={samples[samples.length - 1]}
              onSaveThresholds={setThresholds}
              onTriggerTestAlert={handleTriggerTestAlert}
            />
          )}

          {activeView === 'agent' && (
            <AgentView
              thresholds={thresholds}
              rules={rules}
              onAddRule={(rule) => {
                const { rule: created } = queueRule(rule, false);
                pushToast({
                  title: `Firewall rule ${created.id} queued`,
                  detail: `Block ${created.remoteIp}:${created.port}/${created.protocol}`,
                  severity: 'info',
                });
              }}
              onUpdateRuleStatus={(id, status) =>
                setRules((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)))
              }
              onDeleteRule={(id) => setRules((prev) => prev.filter((r) => r.id !== id))}
            />
          )}

          {activeView === 'mobile' && <MobileAppsView />}
        </main>
      </div>

      {/* Non-blocking notification toasts */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 left-4 lg:left-[260px] z-40 flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)] pointer-events-none"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto border rounded-lg p-3 shadow-xl bg-white dark:bg-[#161D26] flex items-start justify-between gap-2 text-xs ${
                t.severity === 'critical'
                  ? 'border-red-300 dark:border-red-700/90'
                  : t.severity === 'warning'
                  ? 'border-amber-300 dark:border-amber-700/90'
                  : 'border-slate-200 dark:border-[#2C3745]'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  if (t.alertId) {
                    setSelectedAlertId(t.alertId);
                    setActiveView('alerts');
                  }
                  setToasts((prev) => prev.filter((x) => x.id !== t.id));
                }}
                className="text-left min-w-0 flex-1 cursor-pointer"
              >
                <div
                  className={`font-semibold truncate ${
                    t.severity === 'critical'
                      ? 'text-red-600 dark:text-red-400'
                      : t.severity === 'warning'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {t.title}
                </div>
                <div className="text-slate-600 dark:text-slate-400 mt-0.5 truncate font-mono text-[11px]">
                  {t.detail}
                </div>
              </button>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
