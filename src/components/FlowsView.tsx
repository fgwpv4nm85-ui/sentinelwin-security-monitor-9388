import { useMemo, useState } from 'react';
import { Download, Search, X } from 'lucide-react';
import { ZONE_META, ZONE_ORDER } from '../data/seed';
import type { NetworkFlow, Severity, ZoneFilter } from '../types/security';
import { buildFlowsCsv, formatMbps } from '../utils/anomalyEngine';

interface FlowsViewProps {
  flows: NetworkFlow[];
  zoneFilter: ZoneFilter;
  onZoneFilterChange: (zone: ZoneFilter) => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  onQueueBlockRule: (flow: NetworkFlow) => void;
}

const PROTOCOLS = ['ALL', 'TCP', 'UDP', 'SMB', 'RDP', 'DNS', 'TLS', 'ICMP', 'WINRM'];

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function FlowsView({
  flows,
  zoneFilter,
  onZoneFilterChange,
  searchQuery,
  onSearchQueryChange,
  onQueueBlockRule,
}: FlowsViewProps) {
  const [protocolFilter, setProtocolFilter] = useState<string>('ALL');
  const [severityFilter, setSeverityFilter] = useState<'all' | Severity>('all');
  const [sortBy, setSortBy] = useState<'time' | 'score' | 'bytes'>('time');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = flows.filter((f) => {
      if (zoneFilter !== 'all' && f.zone !== zoneFilter) return false;
      if (protocolFilter !== 'ALL' && f.protocol !== protocolFilter) return false;
      if (severityFilter !== 'all' && f.severity !== severityFilter) return false;
      if (!q) return true;
      return (
        f.hostName.toLowerCase().includes(q) ||
        f.sourceIp.toLowerCase().includes(q) ||
        f.destinationIp.toLowerCase().includes(q) ||
        f.processName.toLowerCase().includes(q) ||
        f.protocol.toLowerCase().includes(q) ||
        (f.flaggedReason ?? '').toLowerCase().includes(q)
      );
    });

    if (sortBy === 'score') {
      return [...list].sort((a, b) => b.anomalyScore - a.anomalyScore);
    }
    if (sortBy === 'bytes') {
      return [...list].sort((a, b) => b.bytesPerSec - a.bytesPerSec);
    }
    return list;
  }, [flows, zoneFilter, protocolFilter, severityFilter, searchQuery, sortBy]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Live Packet & Flow Log
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Showing {filtered.length} of {flows.length} captured Windows 10 Pro x64 socket flows
          </p>
        </div>

        <button
          type="button"
          onClick={() => downloadTextFile('sentinelwin-flows.csv', buildFlowsCsv(filtered), 'text/csv;charset=utf-8')}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#18202B] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          Download CSV
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1 sm:flex-none">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder="Search host, IP, process..."
              aria-label="Search flows by host, IP, or process"
              className="w-full pl-8 pr-8 py-1.5 text-xs rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => onSearchQueryChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#242D38] rounded-md">
            {(['all', ...ZONE_ORDER] as ZoneFilter[]).map((z) => {
              const active = zoneFilter === z;
              return (
                <button
                  key={z}
                  type="button"
                  onClick={() => onZoneFilterChange(z)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#1E2733] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {z === 'all' ? 'All' : ZONE_META[z].label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Filter by protocol"
            value={protocolFilter}
            onChange={(e) => setProtocolFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-800 dark:text-slate-200"
          >
            {PROTOCOLS.map((p) => (
              <option key={p} value={p}>
                {p === 'ALL' ? 'All Protocols' : p}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'all' | Severity)}
            className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-800 dark:text-slate-200"
          >
            <option value="all">All Risk Levels</option>
            <option value="critical">Critical</option>
            <option value="warning">Warning</option>
            <option value="nominal">Nominal</option>
          </select>

          <select
            aria-label="Sort flows"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'time' | 'score' | 'bytes')}
            className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-800 dark:text-slate-200"
          >
            <option value="time">Sort: Latest</option>
            <option value="score">Sort: Anomaly Score</option>
            <option value="bytes">Sort: Bandwidth</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <section
        aria-label="Captured flow records"
        className="border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg overflow-hidden"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#242D38] text-slate-500 dark:text-slate-400 font-medium">
                <th className="py-2.5 px-4 whitespace-nowrap">Time</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Zone</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Host</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Source</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Destination</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Process</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-right">Rate</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-right">Packets</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-right">Score</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1E2631]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    No captured flows match the current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((f) => (
                  <tr
                    key={f.id}
                    className="h-10 hover:bg-slate-50 dark:hover:bg-[#161D26] transition-colors"
                  >
                    <td className="py-2 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {f.timeLabel}
                    </td>
                    <td className="py-2 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {ZONE_META[f.zone].label}
                    </td>
                    <td className="py-2 px-3 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {f.hostName}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {f.sourceIp}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {f.destinationIp}:{f.destinationPort} ({f.protocol})
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {f.processName}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatMbps(f.bytesPerSec)}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {f.packetRate.toLocaleString()} pps
                    </td>
                    <td
                      className={`py-2 px-3 font-mono tabular-nums text-right font-semibold whitespace-nowrap ${
                        f.severity === 'critical'
                          ? 'text-red-600 dark:text-red-400'
                          : f.severity === 'warning'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {f.anomalyScore}%
                    </td>
                    <td className="py-2 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onQueueBlockRule(f)}
                        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        Block IP
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
