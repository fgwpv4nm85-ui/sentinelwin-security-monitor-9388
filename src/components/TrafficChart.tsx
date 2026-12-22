import { useMemo, useState } from 'react';
import { ZONE_META, ZONE_ORDER } from '../data/seed';
import type {
  TelemetrySample,
  ThresholdConfigMap,
  ZoneFilter,
  ZoneId,
} from '../types/security';

export type ChartMetricKey = 'bandwidthMbps' | 'packetRate' | 'anomalyScore';

interface TrafficChartProps {
  samples: TelemetrySample[];
  zoneFilter: ZoneFilter;
  thresholds: ThresholdConfigMap;
  metric: ChartMetricKey;
  onMetricChange: (metric: ChartMetricKey) => void;
}

const METRIC_LABELS: Record<ChartMetricKey, { label: string; unit: string; short: string }> = {
  bandwidthMbps: { label: 'Bandwidth Throughput', unit: 'MB/s', short: 'MB/s' },
  packetRate: { label: 'Packet Rate', unit: 'pps', short: 'pps' },
  anomalyScore: { label: 'Anomaly Score', unit: '%', short: '%' },
};

const SVG_W = 920;
const SVG_H = 290;
const PAD_L = 56;
const PAD_R = 20;
const PAD_T = 20;
const PAD_B = 34;

export function TrafficChart({
  samples,
  zoneFilter,
  thresholds,
  metric,
  onMetricChange,
}: TrafficChartProps) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const visibleZones: ZoneId[] = useMemo(
    () => (zoneFilter === 'all' ? ZONE_ORDER : [zoneFilter]),
    [zoneFilter]
  );

  const plotW = SVG_W - PAD_L - PAD_R;
  const plotH = SVG_H - PAD_T - PAD_B;

  const { maxY, ticks } = useMemo(() => {
    let peak = metric === 'anomalyScore' ? 100 : 10;
    for (const s of samples) {
      for (const z of visibleZones) {
        const val = s.zones[z][metric];
        if (val > peak) peak = val;
      }
    }
    if (metric !== 'anomalyScore') {
      for (const z of visibleZones) {
        const t = thresholds[z][metric];
        if (t > peak) peak = t;
      }
      peak = Math.ceil((peak * 1.15) / 10) * 10;
    }
    const tickCount = 4;
    const step = peak / tickCount;
    const tickValues = Array.from({ length: tickCount + 1 }, (_, i) => Math.round(i * step));
    return { maxY: Math.max(peak, 1), ticks: tickValues };
  }, [samples, visibleZones, thresholds, metric]);

  const xFor = (idx: number) => {
    if (samples.length <= 1) return PAD_L;
    return PAD_L + (idx / (samples.length - 1)) * plotW;
  };

  const yFor = (val: number) => {
    const clamped = Math.max(0, Math.min(maxY, val));
    return PAD_T + plotH - (clamped / maxY) * plotH;
  };

  const buildPath = (zone: ZoneId) => {
    if (samples.length === 0) return '';
    return samples
      .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(s.zones[zone][metric]).toFixed(1)}`)
      .join(' ');
  };

  const buildArea = (zone: ZoneId) => {
    if (samples.length === 0) return '';
    const line = buildPath(zone);
    const lastX = xFor(samples.length - 1).toFixed(1);
    const firstX = xFor(0).toFixed(1);
    const baseY = (PAD_T + plotH).toFixed(1);
    return `${line} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  };

  const hoveredSample = hoverIndex !== null ? samples[hoverIndex] : null;
  const hoverX = hoverIndex !== null ? xFor(hoverIndex) : 0;

  const formatTick = (v: number) => {
    if (metric === 'packetRate' && v >= 1000) return `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`;
    return String(v);
  };

  const meta = METRIC_LABELS[metric];

  return (
    <section
      aria-label="Real-time network telemetry chart"
      className="border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-[#242D38]">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {meta.label}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {zoneFilter === 'all'
              ? 'Live stream across Sector, Intranet, and Underground · dashed lines mark configured alert thresholds'
              : `Isolated telemetry for ${ZONE_META[zoneFilter].label} (${ZONE_META[zoneFilter].subnet}) · threshold at ${thresholds[zoneFilter][metric]} ${meta.unit}`}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Chart metric selector"
          className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#242D38] rounded-md self-start sm:self-auto"
        >
          {(['bandwidthMbps', 'packetRate', 'anomalyScore'] as ChartMetricKey[]).map((key) => {
            const active = metric === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onMetricChange(key)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#1C2430] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {key === 'bandwidthMbps' ? 'Bandwidth' : key === 'packetRate' ? 'Packets' : 'Score'}
              </button>
            );
          })}
        </div>
      </div>

      <div className="px-2 sm:px-4 pt-3 pb-2 relative">
        <svg
          data-testid="traffic-chart-svg"
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="w-full h-auto min-h-[180px] sm:min-h-[240px] block select-none"
          onMouseLeave={() => setHoverIndex(null)}
          onMouseMove={(e) => {
            if (samples.length < 2) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * SVG_W;
            const clamped = Math.max(PAD_L, Math.min(PAD_L + plotW, relX));
            const idx = Math.round(((clamped - PAD_L) / plotW) * (samples.length - 1));
            setHoverIndex(idx);
          }}
        >
          <defs>
            {ZONE_ORDER.map((z) => (
              <linearGradient key={z} id={`grad-${z}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={ZONE_META[z].accentHex} stopOpacity="0.16" />
                <stop offset="100%" stopColor={ZONE_META[z].accentHex} stopOpacity="0.01" />
              </linearGradient>
            ))}
          </defs>

          {/* Horizontal gridlines */}
          {ticks.map((t) => {
            const y = yFor(t);
            return (
              <g key={t}>
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={PAD_L + plotW}
                  y2={y}
                  className="stroke-slate-200 dark:stroke-[#1E2631]"
                  strokeWidth="1"
                />
                <text
                  x={PAD_L - 10}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono tabular-nums"
                >
                  {formatTick(t)}
                </text>
              </g>
            );
          })}

          {/* Threshold reference lines */}
          {visibleZones.map((z) => {
            const limit = thresholds[z][metric];
            const y = yFor(limit);
            const labelText =
              zoneFilter === 'all'
                ? `${ZONE_META[z].shortLabel} limit ${limit}${meta.short}`
                : `Alert threshold ${limit} ${meta.unit}`;
            return (
              <g key={`th-${z}`}>
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={PAD_L + plotW}
                  y2={y}
                  stroke={ZONE_META[z].accentHex}
                  strokeWidth="1.2"
                  strokeDasharray="5 5"
                  strokeOpacity={thresholds[z].enabled ? 0.65 : 0.25}
                />
                <text
                  x={PAD_L + plotW - 4}
                  y={Math.max(PAD_T + 10, y - 5)}
                  textAnchor="end"
                  fill={ZONE_META[z].accentHex}
                  fillOpacity={thresholds[z].enabled ? 0.92 : 0.45}
                  className="hidden sm:block text-[10.5px] font-mono tabular-nums"
                >
                  {labelText}
                </text>
              </g>
            );
          })}

          {/* Area fills for single zone focus */}
          {visibleZones.length === 1 && (
            <path
              d={buildArea(visibleZones[0])}
              fill={`url(#grad-${visibleZones[0]})`}
            />
          )}

          {/* Zone series paths */}
          {visibleZones.map((z) => (
            <path
              key={`line-${z}`}
              d={buildPath(z)}
              fill="none"
              stroke={ZONE_META[z].accentHex}
              strokeWidth={zoneFilter === 'all' ? 2 : 2.25}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}

          {/* Breach highlight dots */}
          {samples.map((s, idx) =>
            visibleZones.map((z) => {
              const val = s.zones[z][metric];
              const limit = thresholds[z][metric];
              if (!thresholds[z].enabled || val < limit) return null;
              const isCritical = val >= limit * 1.25;
              return (
                <circle
                  key={`b-${z}-${s.timestamp}`}
                  cx={xFor(idx)}
                  cy={yFor(val)}
                  r={isCritical ? 3.8 : 2.8}
                  fill={isCritical ? '#EF4444' : '#F59E0B'}
                  className="stroke-white dark:stroke-[#11161D]"
                  strokeWidth="1.2"
                />
              );
            })
          )}

          {/* X-axis timestamps */}
          {samples.map((s, idx) => {
            const stride = Math.max(1, Math.floor(samples.length / 6));
            if (idx % stride !== 0 && idx !== samples.length - 1) return null;
            return (
              <text
                key={`x-${s.timestamp}`}
                x={xFor(idx)}
                y={SVG_H - 10}
                textAnchor={idx === 0 ? 'start' : idx === samples.length - 1 ? 'end' : 'middle'}
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
              >
                {s.label}
              </text>
            );
          })}

          {/* Hover crosshair */}
          {hoveredSample && (
            <g>
              <line
                x1={hoverX}
                y1={PAD_T}
                x2={hoverX}
                y2={PAD_T + plotH}
                className="stroke-slate-400 dark:stroke-slate-500"
                strokeWidth="1"
                strokeDasharray="2 3"
              />
              {visibleZones.map((z) => (
                <circle
                  key={`hc-${z}`}
                  cx={hoverX}
                  cy={yFor(hoveredSample.zones[z][metric])}
                  r="4"
                  fill={ZONE_META[z].accentHex}
                  className="stroke-white dark:stroke-[#11161D]"
                  strokeWidth="1.5"
                />
              ))}
            </g>
          )}
        </svg>

        {hoveredSample && (
          <div
            className="pointer-events-none absolute top-4 left-16 bg-white/95 dark:bg-[#0B0F14]/95 border border-slate-200 dark:border-[#242D38] rounded-md px-3 py-2 text-xs shadow-sm"
          >
            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mb-1 tabular-nums">
              {hoveredSample.label}
            </div>
            <div className="space-y-1">
              {visibleZones.map((z) => {
                const v = hoveredSample.zones[z][metric];
                const lim = thresholds[z][metric];
                const over = thresholds[z].enabled && v >= lim;
                return (
                  <div key={z} className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                      <span
                        className="w-2 h-0.5 inline-block"
                        style={{ backgroundColor: ZONE_META[z].accentHex }}
                      />
                      {ZONE_META[z].label}
                    </span>
                    <span
                      className={`font-mono tabular-nums font-medium ${
                        over ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {v} {meta.short}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Clean legend row */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 border-t border-slate-100 dark:border-[#1E2631] text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          {visibleZones.map((z) => {
            const latest = samples[samples.length - 1]?.zones[z][metric] ?? 0;
            return (
              <span key={z} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-0.5 inline-block"
                  style={{ backgroundColor: ZONE_META[z].accentHex }}
                />
                <span className="text-slate-700 dark:text-slate-300 font-medium">
                  {ZONE_META[z].label}
                </span>
                <span className="font-mono tabular-nums">
                  {latest} {meta.short}
                </span>
              </span>
            );
          })}
        </div>
        <span className="font-mono text-[11px] tabular-nums">
          Amber = warning breach · Crimson = ≥125% critical
        </span>
      </div>
    </section>
  );
}
