import { useState } from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { TOPOLOGY_LINKS, ZONE_META, ZONE_ORDER } from '../data/seed';
import type { HostNode, ZoneFilter, ZoneId } from '../types/security';

interface TopologyViewProps {
  hosts: HostNode[];
  zoneFilter: ZoneFilter;
  onZoneFilterChange: (zone: ZoneFilter) => void;
  onToggleIsolate: (hostId: string) => void;
  onInspectHostFlows: (hostName: string) => void;
}

const BANDS: Array<{ zone: ZoneId; x: number; width: number }> = [
  { zone: 'sector', x: 30, width: 290 },
  { zone: 'intranet', x: 355, width: 290 },
  { zone: 'underground', x: 680, width: 290 },
];

export function TopologyView({
  hosts,
  zoneFilter,
  onZoneFilterChange,
  onToggleIsolate,
  onInspectHostFlows,
}: TopologyViewProps) {
  const [selectedHostId, setSelectedHostId] = useState<string>(hosts[6]?.id ?? hosts[0]?.id ?? '');
  const selectedHost = hosts.find((h) => h.id === selectedHostId) ?? hosts[0];

  const hostById = new Map(hosts.map((h) => [h.id, h]));
  const visibleHosts = hosts.filter((h) => (zoneFilter === 'all' ? true : h.zone === zoneFilter));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Zone Topology & Endpoints
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Segmentation across Sector, Intranet, and Underground VLANs · click any Windows 10 Pro x64 host to inspect or isolate
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter topology zone"
          className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-[#11161D] border border-slate-200 dark:border-[#242D38] rounded-md self-start sm:self-auto"
        >
          {(['all', ...ZONE_ORDER] as ZoneFilter[]).map((z) => {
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

      {/* Topology Canvas + Host Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <section
          aria-label="Interactive network topology diagram"
          className="xl:col-span-8 border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#242D38] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Segment Map
            </h2>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Red outline = elevated risk or isolated
            </span>
          </div>

          <div className="p-4">
            <svg
              viewBox="0 0 1000 410"
              className="w-full h-auto block select-none"
              role="img"
              aria-label="Network topology map connecting Sector, Intranet, and Underground Windows 10 Pro x64 hosts"
            >
              {/* Zone bands */}
              {BANDS.map((band) => {
                const meta = ZONE_META[band.zone];
                const dimmed = zoneFilter !== 'all' && zoneFilter !== band.zone;
                return (
                  <g key={band.zone} opacity={dimmed ? 0.35 : 1}>
                    <rect
                      x={band.x}
                      y={16}
                      width={band.width}
                      height={376}
                      rx={8}
                      className="fill-slate-50 dark:fill-[#0B0F14] stroke-slate-200 dark:stroke-[#242D38]"
                      strokeWidth="1"
                    />
                    <text
                      x={band.x + 16}
                      y={42}
                      className="fill-slate-900 dark:fill-slate-100 text-[13px] font-semibold"
                    >
                      {meta.label}
                    </text>
                    <text
                      x={band.x + 16}
                      y={59}
                      className="fill-slate-500 dark:fill-slate-400 text-[10.5px] font-mono"
                    >
                      {meta.subnet} · {meta.vlan}
                    </text>
                  </g>
                );
              })}

              {/* Links */}
              {TOPOLOGY_LINKS.map((link) => {
                const src = hostById.get(link.from);
                const dst = hostById.get(link.to);
                if (!src || !dst) return null;
                const severed = src.isolated || dst.isolated;
                const crossZone = src.zone !== dst.zone;
                const active =
                  zoneFilter === 'all' || src.zone === zoneFilter || dst.zone === zoneFilter;
                const midX = (src.mapX + dst.mapX) / 2;
                const midY = (src.mapY + dst.mapY) / 2;

                return (
                  <g key={`${link.from}-${link.to}`} opacity={active ? 1 : 0.2}>
                    <line
                      x1={src.mapX}
                      y1={src.mapY}
                      x2={dst.mapX}
                      y2={dst.mapY}
                      stroke={severed ? '#EF4444' : crossZone ? '#64748B' : '#334155'}
                      strokeWidth={severed ? 1.5 : crossZone ? 1.75 : 1.25}
                      strokeDasharray={severed ? '4 4' : undefined}
                      className={severed ? '' : 'stroke-slate-300 dark:stroke-[#334155]'}
                    />
                    <rect
                      x={midX - 21}
                      y={midY - 8}
                      width="42"
                      height="16"
                      rx="3"
                      className="fill-white dark:fill-[#11161D] stroke-slate-200 dark:stroke-[#242D38]"
                      strokeWidth="0.75"
                    />
                    <text
                      x={midX}
                      y={midY + 3.5}
                      textAnchor="middle"
                      className={`text-[9.5px] font-mono ${
                        severed ? 'fill-red-500' : 'fill-slate-500 dark:fill-slate-400'
                      }`}
                    >
                      {severed ? 'CUT' : link.label}
                    </text>
                  </g>
                );
              })}

              {/* Host nodes */}
              {hosts.map((host) => {
                const meta = ZONE_META[host.zone];
                const isSelected = selectedHost?.id === host.id;
                const dimmed = zoneFilter !== 'all' && zoneFilter !== host.zone;
                const strokeColor = host.isolated
                  ? '#EF4444'
                  : host.riskScore >= 60
                  ? '#EF4444'
                  : host.riskScore >= 40
                  ? '#F59E0B'
                  : isSelected
                  ? '#3B82F6'
                  : meta.accentHex;

                return (
                  <g
                    key={host.id}
                    opacity={dimmed ? 0.28 : 1}
                    className="cursor-pointer"
                    onClick={() => setSelectedHostId(host.id)}
                    role="button"
                    tabIndex={0}
                    aria-label={`Select host ${host.hostName} in ${meta.label}`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedHostId(host.id);
                      }
                    }}
                  >
                    <rect
                      x={host.mapX - 66}
                      y={host.mapY - 27}
                      width="132"
                      height="54"
                      rx="6"
                      className={`${
                        isSelected
                          ? 'fill-blue-50 dark:fill-[#182230]'
                          : 'fill-white dark:fill-[#151C25]'
                      }`}
                      stroke={strokeColor}
                      strokeWidth={isSelected ? 2 : 1.25}
                    />
                    <text
                      x={host.mapX}
                      y={host.mapY - 6}
                      textAnchor="middle"
                      className="fill-slate-900 dark:fill-slate-100 text-[11.5px] font-mono font-semibold"
                    >
                      {host.hostName}
                    </text>
                    <text
                      x={host.mapX}
                      y={host.mapY + 11}
                      textAnchor="middle"
                      className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
                    >
                      {host.isolated ? 'ISOLATED' : `${host.ip} · ${host.riskScore}%`}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        {/* Selected Host Inspector */}
        <section
          aria-label="Selected host details"
          className="xl:col-span-4 border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg p-5 flex flex-col justify-between"
        >
          {selectedHost && (
            <>
              <div>
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-[#1E2631]">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {ZONE_META[selectedHost.zone].label} · {selectedHost.role}
                    </div>
                    <h3 className="text-lg font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {selectedHost.hostName}
                    </h3>
                  </div>
                  <span
                    className={`text-xs font-medium whitespace-nowrap ${
                      selectedHost.isolated
                        ? 'text-red-600 dark:text-red-400'
                        : selectedHost.riskScore >= 50
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {selectedHost.isolated ? 'Isolated' : selectedHost.riskScore >= 50 ? 'Elevated' : 'Online'}
                  </span>
                </div>

                <dl className="mt-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500 dark:text-slate-400">Operating System</dt>
                    <dd className="text-slate-900 dark:text-slate-100 font-medium text-right">
                      {selectedHost.osVersion}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500 dark:text-slate-400">Build</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {selectedHost.buildNumber}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500 dark:text-slate-400">IPv4 Address</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {selectedHost.ip}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500 dark:text-slate-400">Network Adapter</dt>
                    <dd className="text-slate-900 dark:text-slate-100 text-right">
                      {selectedHost.nic}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500 dark:text-slate-400">Baseline Throughput</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {selectedHost.baselineMbps} MB/s
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500 dark:text-slate-400">Active Sockets</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {selectedHost.isolated ? 0 : selectedHost.activeConnections}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500 dark:text-slate-400">Current Risk Score</dt>
                    <dd
                      className={`font-mono tabular-nums font-semibold ${
                        selectedHost.riskScore >= 60
                          ? 'text-red-600 dark:text-red-400'
                          : selectedHost.riskScore >= 40
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {selectedHost.riskScore}%
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-[#1E2631] flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => onToggleIsolate(selectedHost.id)}
                  className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    selectedHost.isolated
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-red-600 hover:bg-red-700 text-white'
                  }`}
                >
                  {selectedHost.isolated ? (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      Restore Endpoint Network
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="w-4 h-4" />
                      Isolate Endpoint
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onInspectHostFlows(selectedHost.hostName)}
                  className="w-full px-4 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-[#242D38] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#18202B] transition-colors cursor-pointer"
                >
                  Inspect Endpoint Flows
                </button>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Host Inventory Table */}
      <section
        aria-label="Monitored Windows 10 Pro x64 hosts"
        className="border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#242D38]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Endpoint Inventory
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#242D38] text-slate-500 dark:text-slate-400 font-medium">
                <th className="py-2.5 px-4 whitespace-nowrap">Hostname</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Zone</th>
                <th className="py-2.5 px-3 whitespace-nowrap">IP Address</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Role</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Windows Build</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-right">Risk</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1E2631]">
              {visibleHosts.map((h) => (
                <tr
                  key={h.id}
                  className={`h-10 hover:bg-slate-50 dark:hover:bg-[#161D26] transition-colors ${
                    selectedHost?.id === h.id ? 'bg-blue-50/50 dark:bg-blue-500/5' : ''
                  }`}
                >
                  <td className="py-2 px-4 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setSelectedHostId(h.id)}
                      className="hover:underline cursor-pointer"
                    >
                      {h.hostName}
                    </button>
                  </td>
                  <td className="py-2 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {ZONE_META[h.zone].label}
                  </td>
                  <td className="py-2 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {h.ip}
                  </td>
                  <td className="py-2 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {h.role}
                  </td>
                  <td className="py-2 px-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {h.buildNumber}
                  </td>
                  <td
                    className={`py-2 px-3 font-mono tabular-nums text-right whitespace-nowrap ${
                      h.isolated
                        ? 'text-red-600 dark:text-red-400'
                        : h.riskScore >= 50
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {h.isolated ? 'Isolated' : `${h.riskScore}%`}
                  </td>
                  <td className="py-2 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onToggleIsolate(h.id)}
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {h.isolated ? 'Restore' : 'Isolate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
