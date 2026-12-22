import { useState } from 'react';
import { Check, Copy, Download, ShieldBan, Sparkles } from 'lucide-react';
import { ZONE_META, ZONE_ORDER } from '../data/seed';
import type {
  AIAnalysisResult,
  AlertStatus,
  SecurityAlert,
  ZoneFilter,
} from '../types/security';
import { buildAlertsCsv, formatMbps } from '../utils/anomalyEngine';

interface AlertsViewProps {
  alerts: SecurityAlert[];
  zoneFilter: ZoneFilter;
  onZoneFilterChange: (zone: ZoneFilter) => void;
  selectedAlertId: string | null;
  onSelectAlert: (id: string) => void;
  onUpdateStatus: (id: string, status: AlertStatus) => void;
  onQueueRuleFromAlert: (alert: SecurityAlert) => void;
  onSaveAnalysis: (id: string, analysis: AIAnalysisResult) => void;
}

function downloadCsv(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function AlertsView({
  alerts,
  zoneFilter,
  onZoneFilterChange,
  selectedAlertId,
  onSelectAlert,
  onUpdateStatus,
  onQueueRuleFromAlert,
  onSaveAnalysis,
}: AlertsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | AlertStatus>('all');
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const filtered = alerts.filter((a) => {
    if (zoneFilter !== 'all' && a.zone !== zoneFilter) return false;
    if (statusFilter !== 'all' && a.status !== statusFilter) return false;
    return true;
  });

  const activeAlert =
    filtered.find((a) => a.id === selectedAlertId) ?? filtered[0] ?? null;

  const handleAnalyze = async (alert: SecurityAlert) => {
    setAnalyzingId(alert.id);
    setAnalysisError(null);
    try {
      const response = await fetch('/api/analyze-anomaly', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alertId: alert.id,
          title: alert.title,
          zone: ZONE_META[alert.zone].label,
          severity: alert.severity,
          metric: alert.metric,
          observedValue: alert.observedValue,
          thresholdValue: alert.thresholdValue,
          unit: alert.unit,
          sourceIp: alert.sourceIp,
          destinationIp: alert.destinationIp,
          destinationPort: alert.destinationPort,
          protocol: alert.protocol,
          hostName: alert.hostName,
          windowsBuild: alert.windowsBuild,
          anomalyScore: alert.anomalyScore,
          bytesPerSec: alert.bytesPerSec,
          packetRate: alert.packetRate,
          summary: alert.summary,
        }),
      });

      const data = (await response.json()) as {
        analysis?: AIAnalysisResult;
        analyzedAt?: string;
        model?: string;
        error?: string;
      };

      if (!response.ok || !data.analysis) {
        setAnalysisError(data.error || `Analysis request failed (HTTP ${response.status}).`);
        return;
      }

      onSaveAnalysis(alert.id, {
        ...data.analysis,
        analyzedAt: data.analyzedAt,
        model: data.model,
      });
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'Unable to reach the server analysis endpoint.'
      );
    } finally {
      setAnalyzingId(null);
    }
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCmd(key);
      window.setTimeout(() => setCopiedCmd(null), 1600);
    } catch {
      // Clipboard may be restricted in sandbox
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Security Alerts & Triage
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {alerts.filter((a) => a.status === 'active').length} active threshold breaches · {alerts.length} total recorded
          </p>
        </div>

        <button
          type="button"
          onClick={() => downloadCsv('sentinelwin-alerts.csv', buildAlertsCsv(filtered))}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#18202B] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          Export Alerts CSV
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-[#11161D] border border-slate-200 dark:border-[#242D38] rounded-md">
          {(['all', 'active', 'acknowledged', 'resolved'] as Array<'all' | AlertStatus>).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 capitalize cursor-pointer ${
                statusFilter === st
                  ? 'bg-white dark:bg-[#1E2733] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-[#11161D] border border-slate-200 dark:border-[#242D38] rounded-md">
          {(['all', ...ZONE_ORDER] as ZoneFilter[]).map((z) => (
            <button
              key={z}
              type="button"
              onClick={() => onZoneFilterChange(z)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                zoneFilter === z
                  ? 'bg-white dark:bg-[#1E2733] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {z === 'all' ? 'All Zones' : ZONE_META[z].label}
            </button>
          ))}
        </div>
      </div>

      {/* Master / Detail */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <section
          aria-label="Alert queue list"
          className="xl:col-span-5 border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg divide-y divide-slate-100 dark:divide-[#1E2631] overflow-hidden"
        >
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No alerts match the selected status and zone filters.
            </div>
          ) : (
            filtered.map((a) => {
              const selected = activeAlert?.id === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    onSelectAlert(a.id);
                    setAnalysisError(null);
                  }}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-blue-50/70 dark:bg-[#172130]'
                      : 'hover:bg-slate-50 dark:hover:bg-[#161D26]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <span
                        className={
                          a.severity === 'critical'
                            ? 'text-red-600 dark:text-red-400 font-semibold'
                            : 'text-amber-600 dark:text-amber-400 font-semibold'
                        }
                      >
                        {a.severity === 'critical' ? 'Critical' : 'Warning'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{ZONE_META[a.zone].label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{a.id}</span>
                    </div>
                    <span className="font-mono tabular-nums text-slate-400">
                      {a.timeLabel}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-1 truncate">
                    {a.title}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono tabular-nums truncate">
                      {a.hostName} · {a.observedValue}{a.unit} / {a.thresholdValue}{a.unit}
                    </span>
                    <span className="capitalize text-[11px] shrink-0">
                      {a.status}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </section>

        {/* Detail Inspector */}
        <section
          aria-label="Selected alert details"
          className="xl:col-span-7 border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg p-5 sm:p-6"
        >
          {!activeAlert ? (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              Select an alert from the queue to inspect threshold details and run triage analysis.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="pb-4 border-b border-slate-200 dark:border-[#242D38]">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span
                    className={
                      activeAlert.severity === 'critical'
                        ? 'text-red-600 dark:text-red-400 font-semibold'
                        : 'text-amber-600 dark:text-amber-400 font-semibold'
                    }
                  >
                    {activeAlert.severity === 'critical' ? 'Critical Breach' : 'Warning Breach'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{ZONE_META[activeAlert.zone].label}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{activeAlert.id}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{activeAlert.status}</span>
                </div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mt-1">
                  {activeAlert.title}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                  {activeAlert.summary}
                </p>

                <div className="flex flex-wrap items-center gap-2 mt-4">
                  <button
                    type="button"
                    disabled={analyzingId === activeAlert.id}
                    onClick={() => handleAnalyze(activeAlert)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {analyzingId === activeAlert.id ? 'Analyzing...' : activeAlert.aiAnalysis ? 'Re-run AI Analysis' : 'Analyze Threat'}
                  </button>

                  {activeAlert.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(activeAlert.id, 'acknowledged')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-[#242D38] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#18202B] transition-colors cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Acknowledge
                    </button>
                  )}

                  {activeAlert.status !== 'resolved' && (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(activeAlert.id, 'resolved')}
                      className="px-3.5 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-[#242D38] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#18202B] transition-colors cursor-pointer"
                    >
                      Resolve
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onQueueRuleFromAlert(activeAlert)}
                    disabled={activeAlert.ruleQueued}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <ShieldBan className="w-3.5 h-3.5" />
                    {activeAlert.ruleQueued ? 'Firewall Rule Queued' : 'Queue Firewall Block'}
                  </button>
                </div>
              </div>

              {/* Telemetry Snapshot */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Observed / Limit</div>
                  <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-semibold mt-0.5">
                    {activeAlert.observedValue}{activeAlert.unit} / {activeAlert.thresholdValue}{activeAlert.unit}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Anomaly Score</div>
                  <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-semibold mt-0.5">
                    {activeAlert.anomalyScore}%
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Flow Rate</div>
                  <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-semibold mt-0.5">
                    {formatMbps(activeAlert.bytesPerSec)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Packet Rate</div>
                  <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-semibold mt-0.5">
                    {activeAlert.packetRate.toLocaleString()} pps
                  </div>
                </div>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-xs pt-4 border-t border-slate-100 dark:border-[#1E2631]">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Endpoint</dt>
                  <dd className="font-mono text-slate-900 dark:text-slate-100">{activeAlert.hostName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">OS Build</dt>
                  <dd className="font-mono text-slate-900 dark:text-slate-100 truncate">{activeAlert.windowsBuild}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Source IP</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">{activeAlert.sourceIp}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Destination</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {activeAlert.destinationIp}:{activeAlert.destinationPort} ({activeAlert.protocol})
                  </dd>
                </div>
              </dl>

              {/* AI Analysis Error */}
              {analysisError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-md border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300"
                >
                  {analysisError}
                </div>
              )}

              {/* AI Analysis Results */}
              {activeAlert.aiAnalysis && (
                <div className="pt-4 border-t border-slate-200 dark:border-[#242D38] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Threat Triage Assessment
                    </h3>
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {activeAlert.aiAnalysis.verdict} · {activeAlert.aiAnalysis.confidence}% confidence
                    </span>
                  </div>

                  <div className="text-xs space-y-2">
                    <div className="text-slate-500 dark:text-slate-400">
                      MITRE ATT&CK:{' '}
                      <span className="font-mono text-slate-900 dark:text-slate-100">
                        {activeAlert.aiAnalysis.mitreTechnique}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      {activeAlert.aiAnalysis.rootCauseHypothesis}
                    </p>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                      Recommended Actions (Windows 10 Pro x64)
                    </h4>
                    <ul className="list-disc list-inside space-y-1 text-xs text-slate-700 dark:text-slate-300">
                      {activeAlert.aiAnalysis.immediateActions.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                      PowerShell Triage Commands
                    </h4>
                    <div className="space-y-2">
                      {activeAlert.aiAnalysis.windowsCommands.map((cmd, idx) => {
                        const key = `${activeAlert.id}-cmd-${idx}`;
                        return (
                          <div
                            key={key}
                            className="rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] p-2.5"
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                                {cmd.label}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopy(cmd.command, key)}
                                className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                              >
                                <Copy className="w-3 h-3" />
                                {copiedCmd === key ? 'Copied' : 'Copy'}
                              </button>
                            </div>
                            <code className="block font-mono text-[11px] text-slate-800 dark:text-slate-200 break-all">
                              {cmd.command}
                            </code>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-[#1E2631]">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Threshold guidance:{' '}
                    </span>
                    {activeAlert.aiAnalysis.thresholdRecommendation}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
