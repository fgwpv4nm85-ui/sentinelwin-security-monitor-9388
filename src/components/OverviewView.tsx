import { ArrowRight, Check, SlidersHorizontal } from 'lucide-react';
import { ZONE_META, ZONE_ORDER } from '../data/seed';
import type {
  HostNode,
  NavView,
  NetworkFlow,
  SecurityAlert,
  TelemetrySample,
  ThresholdConfigMap,
  ZoneFilter,
  ZoneId,
} from '../types/security';
import { formatMbps } from '../utils/anomalyEngine';
import { TrafficChart, type ChartMetricKey } from './TrafficChart';

interface OverviewViewProps {
  samples: TelemetrySample[];
  flows: NetworkFlow[];
  alerts: SecurityAlert[];
  hosts: HostNode[];
  thresholds: ThresholdConfigMap;
  zoneFilter: ZoneFilter;
  onZoneFilterChange: (zone: ZoneFilter) => void;
  chartMetric: ChartMetricKey;
  onChartMetricChange: (metric: ChartMetricKey) => void;
  onNavigate: (view: NavView) => void;
  onSelectAlert: (alertId: string) => void;
  onAcknowledgeAlert: (alertId: string) => void;
}

function severityLabel(severity: 'nominal' | 'warning' | 'critical'): {
  text: string;
  className: string;
} {
  if (severity === 'critical') {
    return { text: 'Critical', className: 'text-red-600 dark:text-red-400 font-semibold' };
  }
  if (severity === 'warning') {
    return { text: 'Warning', className: 'text-amber-600 dark:text-amber-400 font-semibold' };
  }
  return { text: 'Nominal', className: 'text-emerald-600 dark:text-emerald-400 font-medium' };
}

export function OverviewView({
  samples,
  flows,
  alerts,
  hosts,
  thresholds,
  zoneFilter,
  onZoneFilterChange,
  chartMetric,
  onChartMetricChange,
  onNavigate,
  onSelectAlert,
  onAcknowledgeAlert,
}: OverviewViewProps) {
  const latest = samples[samples.length - 1];
  const visibleZones: ZoneId[] = zoneFilter === 'all' ? ZONE_ORDER : [zoneFilter];

  const totalBandwidth = visibleZones.reduce(
    (sum, z) => sum + (latest?.zones[z].bandwidthMbps ?? 0),
    0
  );
  const totalPacketRate = visibleZones.reduce(
    (sum, z) => sum + (latest?.zones[z].packetRate ?? 0),
    0
  );
  const totalBlocked = visibleZones.reduce(
    (sum, z) => sum + (latest?.zones[z].blockedPackets ?? 0),
    0
  );
  const peakScore = Math.max(
    0,
    ...visibleZones.map((z) => latest?.zones[z].anomalyScore ?? 0)
  );

  const filteredAlerts = alerts
    .filter((a) => (zoneFilter === 'all' ? true : a.zone === zoneFilter))
    .slice(0, 5);
  const activeAlertCount = alerts.filter(
    (a) => a.status === 'active' && (zoneFilter === 'all' ? true : a.zone === zoneFilter)
  ).length;
  const criticalCount = alerts.filter(
    (a) =>
      a.status === 'active' &&
      a.severity === 'critical' &&
      (zoneFilter === 'all' ? true : a.zone === zoneFilter)
  ).length;

  const filteredFlows = flows
    .filter((f) => (zoneFilter === 'all' ? true : f.zone === zoneFilter))
    .slice(0, 7);

  const isolatedHosts = hosts.filter(
    (h) => h.isolated && (zoneFilter === 'all' ? true : h.zone === zoneFilter)
  ).length;

  return (
    <div className="space-y-5">
      {/* Zone Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Network Anomaly Monitor
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Windows 10 Pro x64 fleet · {hosts.length} monitored endpoints · {isolatedHosts} isolated
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter by network zone"
          className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-[#11161D] border border-slate-200 dark:border-[#242D38] rounded-md self-start sm:self-auto overflow-x-auto max-w-full"
        >
          {(['all', 'sector', 'intranet', 'underground'] as ZoneFilter[]).map((z) => {
            const active = zoneFilter === z;
            return (
              <button
                key={z}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onZoneFilterChange(z)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#1E2733] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {z === 'all' ? 'All Zones' : ZONE_META[z].label}
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Strip — single bordered row with hairline dividers */}
      <section
        aria-label="Key telemetry metrics"
        className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-[#242D38]"
      >
        <div className="p-4 sm:px-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Aggregate Throughput</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {totalBandwidth.toFixed(1)} <span className="text-sm font-normal text-slate-500">MB/s</span>
          </div>
          <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {totalPacketRate.toLocaleString()} pps across {visibleZones.length} {visibleZones.length === 1 ? 'zone' : 'zones'}
          </div>
        </div>

        <div className="p-4 sm:px-5 border-l lg:border-l-0 border-slate-200 dark:border-[#242D38]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Active Alerts</div>
          <div className={`mt-1.5 text-2xl font-semibold font-mono tabular-nums ${criticalCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-slate-100'}`}>
            {activeAlertCount}
          </div>
          <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {criticalCount} critical · {Math.max(0, activeAlertCount - criticalCount)} warning
          </div>
        </div>

        <div className="p-4 sm:px-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Peak Anomaly Score</div>
          <div className={`mt-1.5 text-2xl font-semibold font-mono tabular-nums ${peakScore >= 70 ? 'text-red-600 dark:text-red-400' : peakScore >= 50 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {peakScore}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {peakScore >= 70 ? 'Threshold escalation risk' : peakScore >= 50 ? 'Elevated baseline variance' : 'Within nominal envelope'}
          </div>
        </div>

        <div className="p-4 sm:px-5 border-l lg:border-l-0 border-slate-200 dark:border-[#242D38]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Packets Filtered</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {totalBlocked}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Last sampling interval (2s)
          </div>
        </div>
      </section>

      {/* Primary Chart */}
      <TrafficChart
        samples={samples}
        zoneFilter={zoneFilter}
        thresholds={thresholds}
        metric={chartMetric}
        onMetricChange={onChartMetricChange}
      />

      {/* Zone Posture Strip: Sector / Intranet / Underground */}
      <section aria-label="Zone security posture" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {ZONE_ORDER.map((zId) => {
          const meta = ZONE_META[zId];
          const snap = latest?.zones[zId];
          const cfg = thresholds[zId];
          const zoneHosts = hosts.filter((h) => h.zone === zId);
          const zoneAlerts = alerts.filter((a) => a.zone === zId && a.status === 'active').length;
          const bwRatio = snap && cfg.bandwidthMbps > 0 ? Math.min(100, Math.round((snap.bandwidthMbps / cfg.bandwidthMbps) * 100)) : 0;
          const isOver = Boolean(snap && cfg.enabled && snap.bandwidthMbps >= cfg.bandwidthMbps);
          const selected = zoneFilter === zId;

          return (
            <div
              key={zId}
              className={`border rounded-lg bg-white dark:bg-[#11161D] p-4 transition-colors ${
                selected
                  ? 'border-blue-500 dark:border-blue-500'
                  : 'border-slate-200 dark:border-[#242D38]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2 h-2 rounded-xs inline-block shrink-0"
                      style={{ backgroundColor: meta.accentHex }}
                    />
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {meta.label}
                    </h3>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {meta.subnet} · {meta.vlan}
                  </div>
                </div>
                <span
                  className={`text-xs font-medium whitespace-nowrap ${
                    !cfg.enabled
                      ? 'text-slate-400'
                      : zoneAlerts > 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {!cfg.enabled ? 'Muted' : zoneAlerts > 0 ? `${zoneAlerts} alert${zoneAlerts === 1 ? '' : 's'}` : 'Nominal'}
                </span>
              </div>

              <div className="mt-4 space-y-2.5 text-xs">
                <div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 mb-1">
                    <span>Bandwidth vs limit</span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {snap?.bandwidthMbps ?? 0} / {cfg.bandwidthMbps} MB/s
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 dark:bg-[#1B222C] rounded-full overflow-hidden">
                    <div
                      className="h-full transition-[width] duration-200"
                      style={{
                        width: `${bwRatio}%`,
                        backgroundColor: isOver ? '#EF4444' : bwRatio >= 80 ? '#F59E0B' : meta.accentHex,
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-100 dark:border-[#1E2631]">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Score</div>
                    <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-medium">
                      {snap?.anomalyScore ?? 0}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Auth fail</div>
                    <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-medium">
                      {snap?.failedAuthPerMin ?? 0}/min
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Endpoints</div>
                    <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-medium">
                      {zoneHosts.length} Win10
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-3.5 pt-2.5 border-t border-slate-100 dark:border-[#1E2631] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onZoneFilterChange(selected ? 'all' : zId)}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
                >
                  {selected ? 'Show all zones' : `Focus ${meta.label}`}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('thresholds')}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 whitespace-nowrap cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Thresholds
                </button>
              </div>
            </div>
          );
        })}
      </section>

      {/* Bottom split: Recent Alerts + Live Flow Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <section
          aria-label="Recent threshold alerts"
          className="xl:col-span-5 border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg flex flex-col"
        >
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-[#242D38]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recent Alerts
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              View queue
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-[#1E2631] flex-1">
            {filteredAlerts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No alerts recorded for the selected zone filter.
              </div>
            ) : (
              filteredAlerts.map((alert) => {
                const sev = severityLabel(alert.severity);
                return (
                  <div
                    key={alert.id}
                    className="px-5 py-3 hover:bg-slate-50 dark:hover:bg-[#161D26] transition-colors flex items-start justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectAlert(alert.id)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className={sev.className}>{sev.text}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ZONE_META[alert.zone].label}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{alert.timeLabel}</span>
                      </div>
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate mt-0.5">
                        {alert.title}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {alert.hostName} · {alert.observedValue}{alert.unit} / {alert.thresholdValue}{alert.unit} limit
                      </div>
                    </button>

                    {alert.status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => onAcknowledgeAlert(alert.id)}
                        title={`Acknowledge alert ${alert.id}`}
                        aria-label={`Acknowledge alert ${alert.id}`}
                        className="shrink-0 mt-1 p-1.5 rounded border border-slate-200 dark:border-[#242D38] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1E2733] cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 capitalize shrink-0">
                        {alert.status}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section
          aria-label="Live network flow stream"
          className="xl:col-span-7 border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg flex flex-col overflow-hidden"
        >
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-[#242D38]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Latest Flow Telemetry
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('flows')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              Full flow log
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#242D38] text-slate-500 dark:text-slate-400 font-medium">
                  <th className="py-2.5 px-4 whitespace-nowrap">Time</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Zone</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Endpoint</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Protocol</th>
                  <th className="py-2.5 px-3 whitespace-nowrap text-right">Rate</th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E2631]">
                {filteredFlows.map((f) => {
                  const sev = severityLabel(f.severity);
                  return (
                    <tr
                      key={f.id}
                      className="hover:bg-slate-50 dark:hover:bg-[#161D26] transition-colors h-10"
                    >
                      <td className="py-2 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {f.timeLabel}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {ZONE_META[f.zone].label}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {f.hostName}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {f.protocol}:{f.destinationPort}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatMbps(f.bytesPerSec)}
                      </td>
                      <td className={`py-2 px-4 font-mono tabular-nums text-right whitespace-nowrap ${sev.className}`}>
                        {f.anomalyScore}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
