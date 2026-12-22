import { ZONE_META, ZONE_ORDER } from '../data/seed';
import type {
  ActiveScenario,
  HostNode,
  NetworkFlow,
  SecurityAlert,
  Severity,
  TelemetrySample,
  ThresholdConfigMap,
  ThresholdMetric,
  ZoneId,
  ZoneMetricSnapshot,
  ZoneThresholdConfig,
} from '../types/security';

export interface MetricDefinition {
  key: ThresholdMetric;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  description: string;
}

export const METRIC_DEFINITIONS: MetricDefinition[] = [
  {
    key: 'bandwidthMbps',
    label: 'Bandwidth Spike',
    unit: 'MB/s',
    min: 5,
    max: 500,
    step: 1,
    description: 'Aggregate throughput ceiling for the zone before an alert triggers.',
  },
  {
    key: 'packetRate',
    label: 'Packet Rate',
    unit: 'pps',
    min: 500,
    max: 30000,
    step: 100,
    description: 'Packets per second threshold to detect floods and port sweeps.',
  },
  {
    key: 'anomalyScore',
    label: 'Anomaly Score',
    unit: '%',
    min: 15,
    max: 95,
    step: 1,
    description: 'Composite deviation index combining volume, entropy, and auth failures.',
  },
  {
    key: 'failedAuthPerMin',
    label: 'Failed Auth Rate',
    unit: '/min',
    min: 1,
    max: 60,
    step: 1,
    description: 'Windows Event ID 4625 / Kerberos failures tolerated per minute.',
  },
  {
    key: 'portEntropy',
    label: 'Port Entropy',
    unit: 'idx',
    min: 0.2,
    max: 0.98,
    step: 0.02,
    description: 'Normalized spread across destination ports (0.0 concentrated, 1.0 scattered).',
  },
];

export interface ThresholdBreach {
  zone: ZoneId;
  metric: ThresholdMetric;
  label: string;
  unit: string;
  observedValue: number;
  thresholdValue: number;
  ratio: number;
  severity: Exclude<Severity, 'nominal'>;
}

export function classifyBreachSeverity(observedValue: number, thresholdValue: number): Severity {
  if (thresholdValue <= 0 || observedValue < thresholdValue) {
    return 'nominal';
  }
  const ratio = observedValue / thresholdValue;
  return ratio >= 1.25 ? 'critical' : 'warning';
}

export function evaluateThresholds(
  zone: ZoneId,
  snapshot: ZoneMetricSnapshot,
  config: ZoneThresholdConfig,
  lastAlertByMetric: Record<string, number>,
  nowMs: number
): ThresholdBreach[] {
  if (!config.enabled) {
    return [];
  }

  const cooldownMs = Math.max(0, config.cooldownSeconds) * 1000;
  const breaches: ThresholdBreach[] = [];

  for (const def of METRIC_DEFINITIONS) {
    const observedValue = snapshot[def.key];
    const thresholdValue = config[def.key];
    const severity = classifyBreachSeverity(observedValue, thresholdValue);

    if (severity === 'nominal') {
      continue;
    }

    const cooldownKey = `${zone}:${def.key}`;
    const lastFired = lastAlertByMetric[cooldownKey] ?? 0;
    if (lastFired > 0 && nowMs - lastFired < cooldownMs) {
      continue;
    }

    breaches.push({
      zone,
      metric: def.key,
      label: def.label,
      unit: def.unit,
      observedValue,
      thresholdValue,
      ratio: Number((observedValue / thresholdValue).toFixed(2)),
      severity,
    });
  }

  // Highest overshoot first
  breaches.sort((a, b) => b.ratio - a.ratio);
  return breaches;
}

export function computeCompositeAnomalyScore(
  snapshot: Pick<ZoneMetricSnapshot, 'bandwidthMbps' | 'packetRate' | 'failedAuthPerMin' | 'portEntropy'>,
  baseline: Pick<ZoneMetricSnapshot, 'bandwidthMbps' | 'packetRate' | 'failedAuthPerMin' | 'portEntropy'>
): number {
  const bwRatio = Math.max(0, snapshot.bandwidthMbps / Math.max(1, baseline.bandwidthMbps) - 1);
  const ppsRatio = Math.max(0, snapshot.packetRate / Math.max(1, baseline.packetRate) - 1);
  const authRatio = Math.max(0, snapshot.failedAuthPerMin - baseline.failedAuthPerMin) / 10;
  const entropyDelta = Math.max(0, snapshot.portEntropy - baseline.portEntropy);

  const raw = 16 + bwRatio * 34 + ppsRatio * 24 + authRatio * 32 + entropyDelta * 80;
  return Math.max(5, Math.min(99, Math.round(raw)));
}

function seededWave(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function formatTime(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

const ZONE_BASELINES: Record<
  ZoneId,
  Pick<ZoneMetricSnapshot, 'bandwidthMbps' | 'packetRate' | 'failedAuthPerMin' | 'portEntropy' | 'activeFlows'>
> = {
  sector: {
    bandwidthMbps: 82,
    packetRate: 5100,
    failedAuthPerMin: 2,
    portEntropy: 0.36,
    activeFlows: 146,
  },
  intranet: {
    bandwidthMbps: 118,
    packetRate: 7100,
    failedAuthPerMin: 1,
    portEntropy: 0.32,
    activeFlows: 218,
  },
  underground: {
    bandwidthMbps: 22,
    packetRate: 1400,
    failedAuthPerMin: 0,
    portEntropy: 0.25,
    activeFlows: 34,
  },
};

export interface GeneratedTick {
  sample: TelemetrySample;
  flows: NetworkFlow[];
}

export function generateTrafficTick(
  hosts: HostNode[],
  tickIndex: number,
  nowMs: number,
  activeScenario: ActiveScenario | null
): GeneratedTick {
  const zones = {} as Record<ZoneId, ZoneMetricSnapshot>;
  const flows: NetworkFlow[] = [];

  for (let zi = 0; zi < ZONE_ORDER.length; zi++) {
    const zone = ZONE_ORDER[zi];
    const base = ZONE_BASELINES[zone];
    const noiseA = (seededWave(tickIndex * 3.1 + zi * 17) - 0.5) * 2;
    const noiseB = (seededWave(tickIndex * 7.3 + zi * 31) - 0.5) * 2;
    const zoneHosts = hosts.filter((h) => h.zone === zone);
    const isolatedRatio = zoneHosts.length
      ? zoneHosts.filter((h) => h.isolated).length / zoneHosts.length
      : 0;
    const dampening = 1 - isolatedRatio * 0.45;

    let bw = (base.bandwidthMbps + noiseA * base.bandwidthMbps * 0.22) * dampening;
    let pps = (base.packetRate + noiseB * base.packetRate * 0.2) * dampening;
    let auth = Math.max(0, Math.round(base.failedAuthPerMin + (noiseA + 0.3) * 2.1));
    let entropy = base.portEntropy + noiseB * 0.08;
    let blocked = Math.max(0, Math.round(3 + Math.abs(noiseA) * 8));

    const scenarioHit = activeScenario && activeScenario.zone === zone;
    let scenarioProtocol: NetworkFlow['protocol'] | null = null;
    let scenarioPort: number | null = null;
    let scenarioProcess: string | null = null;
    let scenarioDestIp: string | null = null;
    let scenarioReason: string | undefined;

    if (scenarioHit) {
      switch (activeScenario.id) {
        case 'underground_tunnel':
          bw = Math.max(bw, 74 + seededWave(tickIndex) * 18);
          pps = Math.max(pps, 5400 + seededWave(tickIndex + 1) * 900);
          auth = Math.max(auth, 6);
          entropy = Math.min(0.96, 0.78 + seededWave(tickIndex + 2) * 0.14);
          blocked += 62;
          scenarioProtocol = 'UDP';
          scenarioPort = 4443;
          scenarioProcess = 'relay-svc.exe';
          scenarioDestIp = '198.51.100.77';
          scenarioReason = 'High-entropy covert tunnel beacon on isolated VLAN 940';
          break;
        case 'smb_lateral':
          bw = Math.max(bw, 265 + seededWave(tickIndex) * 45);
          pps = Math.max(pps, 15200 + seededWave(tickIndex + 1) * 2200);
          auth = Math.max(auth, 15);
          entropy = Math.min(0.92, 0.74 + seededWave(tickIndex + 2) * 0.1);
          blocked += 94;
          scenarioProtocol = 'SMB';
          scenarioPort = 445;
          scenarioProcess = 'System';
          scenarioDestIp = '172.16.10.7';
          scenarioReason = 'East-west SMB lateral scan with Kerberos auth spikes';
          break;
        case 'port_scan':
          bw = Math.max(bw, 178 + seededWave(tickIndex) * 32);
          pps = Math.max(pps, 13400 + seededWave(tickIndex + 1) * 1900);
          auth = Math.max(auth, 9);
          entropy = Math.min(0.98, 0.91);
          blocked += 118;
          scenarioProtocol = 'TCP';
          scenarioPort = 1024 + ((tickIndex * 197) % 9000);
          scenarioProcess = 'nmap-probe';
          scenarioDestIp = '10.10.12.14';
          scenarioReason = 'Sequential TCP SYN port sweep detected';
          break;
        case 'dns_exfil':
          bw = Math.max(bw, 232 + seededWave(tickIndex) * 28);
          pps = Math.max(pps, 13800 + seededWave(tickIndex + 1) * 1400);
          auth = Math.max(auth, 10);
          entropy = Math.min(0.96, 0.84);
          blocked += 77;
          scenarioProtocol = 'DNS';
          scenarioPort = 53;
          scenarioProcess = 'powershell.exe';
          scenarioDestIp = '203.0.113.19';
          scenarioReason = 'Anomalous DNS TXT query entropy burst';
          break;
        case 'rdp_bruteforce':
          bw = Math.max(bw, 162 + seededWave(tickIndex) * 22);
          pps = Math.max(pps, 9900 + seededWave(tickIndex + 1) * 1200);
          auth = Math.max(auth, 24 + Math.round(seededWave(tickIndex) * 8));
          entropy = Math.min(0.88, 0.76);
          blocked += 85;
          scenarioProtocol = 'RDP';
          scenarioPort = 3389;
          scenarioProcess = 'svchost.exe';
          scenarioDestIp = '10.10.1.5';
          scenarioReason = 'Brute-force NLA authentication flood (Event 4625)';
          break;
      }
    }

    const roundedBw = Math.max(2, Math.round(bw * 10) / 10);
    const roundedPps = Math.max(120, Math.round(pps));
    const roundedEntropy = Math.max(0.12, Math.min(0.99, Math.round(entropy * 100) / 100));

    const score = computeCompositeAnomalyScore(
      {
        bandwidthMbps: roundedBw,
        packetRate: roundedPps,
        failedAuthPerMin: auth,
        portEntropy: roundedEntropy,
      },
      base
    );

    zones[zone] = {
      bandwidthMbps: roundedBw,
      packetRate: roundedPps,
      anomalyScore: score,
      failedAuthPerMin: auth,
      portEntropy: roundedEntropy,
      activeFlows: Math.max(4, Math.round(base.activeFlows * dampening + noiseB * 14)),
      blockedPackets: blocked,
    };

    const chosenHost = zoneHosts[tickIndex % Math.max(1, zoneHosts.length)] ?? hosts[0];
    const defaultProtocols: Record<ZoneId, Array<NetworkFlow['protocol']>> = {
      sector: ['TLS', 'RDP', 'TCP', 'UDP'],
      intranet: ['SMB', 'DNS', 'WINRM', 'TLS'],
      underground: ['WINRM', 'TLS', 'UDP', 'ICMP'],
    };
    const protocolList = defaultProtocols[zone];
    const protocol = scenarioProtocol ?? protocolList[Math.floor(seededWave(tickIndex + zi * 9) * protocolList.length)];
    const portMap: Record<NetworkFlow['protocol'], number> = {
      TLS: 443,
      SMB: 445,
      RDP: 3389,
      DNS: 53,
      WINRM: 5985,
      TCP: 8080,
      UDP: 514,
      ICMP: 0,
    };
    const processMap: Record<NetworkFlow['protocol'], string> = {
      TLS: 'msedge.exe',
      SMB: 'System',
      RDP: 'mstsc.exe',
      DNS: 'svchost.exe',
      WINRM: 'wsmprovhost.exe',
      TCP: 'node.exe',
      UDP: 'relay-svc.exe',
      ICMP: 'svchost.exe',
    };
    const destIpFallback =
      zone === 'sector' ? '10.10.1.5' : zone === 'intranet' ? '172.16.2.11' : '192.168.241.33';
    const sourceIp =
      scenarioHit && activeScenario?.id === 'port_scan'
        ? '203.0.113.94'
        : scenarioHit && activeScenario?.id === 'rdp_bruteforce'
        ? '203.0.113.42'
        : chosenHost.ip;

    const flowSeverity: Severity = score >= 72 ? 'critical' : score >= 52 ? 'warning' : 'nominal';

    flows.push({
      id: `flw-${tickIndex}-${zi}`,
      timestamp: nowMs,
      timeLabel: formatTime(nowMs),
      zone,
      hostId: chosenHost.id,
      hostName: chosenHost.hostName,
      sourceIp,
      destinationIp: scenarioDestIp ?? destIpFallback,
      destinationPort: scenarioPort ?? portMap[protocol],
      protocol,
      direction:
        zone === 'sector'
          ? scenarioHit
            ? 'Inbound'
            : 'Outbound'
          : zone === 'intranet'
          ? 'Lateral'
          : scenarioHit
          ? 'Outbound'
          : 'Lateral',
      bytesPerSec: Math.round((roundedBw * 1024 * 1024) / Math.max(4, zoneHosts.length * 4)),
      packetRate: Math.round(roundedPps / Math.max(2, zoneHosts.length)),
      processName: scenarioProcess ?? processMap[protocol],
      anomalyScore: score,
      severity: flowSeverity,
      flaggedReason: scenarioReason,
    });
  }

  return {
    sample: {
      timestamp: nowMs,
      label: formatTime(nowMs),
      zones,
    },
    flows,
  };
}

export function buildAlertFromBreach(
  breach: ThresholdBreach,
  flow: NetworkFlow,
  host: HostNode | undefined,
  alertSeq: number,
  nowMs: number
): SecurityAlert {
  const zoneLabel = ZONE_META[breach.zone].label;
  const titles: Record<ThresholdMetric, string> = {
    bandwidthMbps: `${zoneLabel} Bandwidth Threshold Breached`,
    packetRate: `${zoneLabel} Packet Rate Surge`,
    anomalyScore: `${zoneLabel} Anomaly Score Exceeded`,
    failedAuthPerMin: `${zoneLabel} Authentication Failure Spike`,
    portEntropy: `${zoneLabel} Port Entropy Deviation`,
  };

  return {
    id: `ALT-${alertSeq}`,
    timestamp: nowMs,
    timeLabel: formatTime(nowMs),
    zone: breach.zone,
    severity: breach.severity,
    status: 'active',
    title: flow.flaggedReason ? `${zoneLabel}: ${flow.flaggedReason.split(' ').slice(0, 4).join(' ')}` : titles[breach.metric],
    summary: `${flow.hostName} (${flow.sourceIp} -> ${flow.destinationIp}:${flow.destinationPort}/${flow.protocol}) measured ${breach.observedValue} ${breach.unit}, exceeding the ${zoneLabel} threshold of ${breach.thresholdValue} ${breach.unit} (${breach.ratio}x).`,
    metric: breach.metric,
    observedValue: breach.observedValue,
    thresholdValue: breach.thresholdValue,
    unit: breach.unit,
    hostId: flow.hostId,
    hostName: flow.hostName,
    windowsBuild: host ? `${host.osVersion} (${host.buildNumber})` : 'Windows 10 Pro x64 22H2',
    sourceIp: flow.sourceIp,
    destinationIp: flow.destinationIp,
    destinationPort: flow.destinationPort,
    protocol: flow.protocol,
    anomalyScore: flow.anomalyScore,
    bytesPerSec: flow.bytesPerSec,
    packetRate: flow.packetRate,
  };
}

export function formatMbps(bytesPerSec: number): string {
  const mbps = bytesPerSec / (1024 * 1024);
  if (mbps >= 1) return `${mbps.toFixed(1)} MB/s`;
  return `${Math.round(bytesPerSec / 1024)} KB/s`;
}

export function buildFirewallCommand(remoteIp: string, port: number, protocol: string, direction: 'Inbound' | 'Outbound' | 'Both'): string {
  const safeIp = remoteIp.replace(/[^0-9a-fA-F:./]/g, '');
  const safeProto = ['TCP', 'UDP', 'ICMPv4', 'Any'].includes(protocol.toUpperCase())
    ? protocol.toUpperCase()
    : 'TCP';
  const dirFlag = direction === 'Both' ? 'Inbound' : direction;
  const portClause = port > 0 && safeProto !== 'ICMPV4' ? ` -RemotePort ${Math.floor(port)}` : '';
  return `New-NetFirewallRule -DisplayName "SentinelWin Block ${safeIp}:${port}" -Direction ${dirFlag} -Protocol ${safeProto} -RemoteAddress ${safeIp}${portClause} -Action Block -Profile Any`;
}

export function buildPowerShellAgentScript(thresholds: ThresholdConfigMap, webhookUrl: string): string {
  const safeWebhook = webhookUrl.replace(/["$`]/g, '');
  return `<#
.SYNOPSIS
  SentinelWin Network Anomaly Monitor Agent for Windows 10 Pro x64
.DESCRIPTION
  Samples Windows interface throughput, TCP/UDP socket entropy, and Security Event Log 4625
  failures across Sector, Intranet, and Underground subnets using your configured thresholds.
  Requires PowerShell 5.1+ run as Administrator.
#>
#Requires -RunAsAdministrator
param(
  [string]$WebhookUrl = "${safeWebhook}",
  [int]$SampleSeconds = 5,
  [switch]$WriteEventLog
)

$ErrorActionPreference = "SilentlyContinue"
$EventSource = "SentinelWinMonitor"

if ($WriteEventLog -and -not [System.Diagnostics.EventLog]::SourceExists($EventSource)) {
  New-EventLog -LogName Application -Source $EventSource
}

$Zones = @{
  Sector = @{
    SubnetPrefix     = "10.10."
    Enabled          = $${thresholds.sector.enabled ? 'true' : 'false'}
    BandwidthMbps    = ${thresholds.sector.bandwidthMbps}
    PacketRate       = ${thresholds.sector.packetRate}
    AnomalyScore     = ${thresholds.sector.anomalyScore}
    FailedAuthPerMin = ${thresholds.sector.failedAuthPerMin}
    PortEntropy      = ${thresholds.sector.portEntropy}
    CooldownSec      = ${thresholds.sector.cooldownSeconds}
    AutoQuarantine   = $${thresholds.sector.channels.autoQuarantineOnCritical ? 'true' : 'false'}
  }
  Intranet = @{
    SubnetPrefix     = "172.16."
    Enabled          = $${thresholds.intranet.enabled ? 'true' : 'false'}
    BandwidthMbps    = ${thresholds.intranet.bandwidthMbps}
    PacketRate       = ${thresholds.intranet.packetRate}
    AnomalyScore     = ${thresholds.intranet.anomalyScore}
    FailedAuthPerMin = ${thresholds.intranet.failedAuthPerMin}
    PortEntropy      = ${thresholds.intranet.portEntropy}
    CooldownSec      = ${thresholds.intranet.cooldownSeconds}
    AutoQuarantine   = $${thresholds.intranet.channels.autoQuarantineOnCritical ? 'true' : 'false'}
  }
  Underground = @{
    SubnetPrefix     = "192.168.24"
    Enabled          = $${thresholds.underground.enabled ? 'true' : 'false'}
    BandwidthMbps    = ${thresholds.underground.bandwidthMbps}
    PacketRate       = ${thresholds.underground.packetRate}
    AnomalyScore     = ${thresholds.underground.anomalyScore}
    FailedAuthPerMin = ${thresholds.underground.failedAuthPerMin}
    PortEntropy      = ${thresholds.underground.portEntropy}
    CooldownSec      = ${thresholds.underground.cooldownSeconds}
    AutoQuarantine   = $${thresholds.underground.channels.autoQuarantineOnCritical ? 'true' : 'false'}
  }
}

$LastAlert = @{}

function Send-SentinelAlert([string]$ZoneName, [string]$Metric, [double]$Observed, [double]$Limit, [string]$Severity) {
  $key = "$ZoneName:$Metric"
  $cooldown = $Zones[$ZoneName].CooldownSec
  if ($LastAlert.ContainsKey($key) -and ((Get-Date) - $LastAlert[$key]).TotalSeconds -lt $cooldown) {
    return
  }
  $LastAlert[$key] = Get-Date
  $msg = "[SentinelWin][$Severity] Zone=$ZoneName Host=$env:COMPUTERNAME Metric=$Metric Observed=$Observed Threshold=$Limit"
  Write-Warning $msg

  if ($WriteEventLog) {
    $entryType = if ($Severity -eq "critical") { "Error" } else { "Warning" }
    Write-EventLog -LogName Application -Source $EventSource -EntryType $entryType -EventId 4910 -Message $msg
  }

  if ($WebhookUrl) {
    $payload = @{
      host      = $env:COMPUTERNAME
      zone      = $ZoneName.ToLower()
      metric    = $Metric
      observed  = $Observed
      threshold = $Limit
      severity  = $Severity
      timestamp = (Get-Date).ToUniversalTime().ToString("o")
    } | ConvertTo-Json -Compress
    Invoke-RestMethod -Uri $WebhookUrl -Method Post -ContentType "application/json" -Body $payload | Out-Null
  }
}

Write-Host "SentinelWin Agent started on $env:COMPUTERNAME (Windows 10 Pro x64). Monitoring Sector, Intranet, Underground..."

while ($true) {
  $since = (Get-Date).AddMinutes(-1)
  $failedAuth = (Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4625; StartTime = $since }).Count
  $conns = Get-NetTCPConnection -State Established,SynSent
  $stats = Get-NetAdapterStatistics | Where-Object { $_.ReceivedBytes -gt 0 -or $_.SentBytes -gt 0 }

  foreach ($zoneName in $Zones.Keys) {
    $cfg = $Zones[$zoneName]
    if (-not $cfg.Enabled) { continue }

    $zoneConns = $conns | Where-Object { $_.LocalAddress -like "$($cfg.SubnetPrefix)*" -or $_.RemoteAddress -like "$($cfg.SubnetPrefix)*" }
    if ($zoneConns.Count -eq 0 -and $failedAuth -eq 0) { continue }

    $totalBytes = ($stats | Measure-Object -Property ReceivedBytes,SentBytes -Sum | Measure-Object -Property Sum -Sum).Sum
    $bwMbps = [Math]::Round(($totalBytes / 1MB) / [Math]::Max(1, $SampleSeconds), 2)

    if ($bwMbps -ge $cfg.BandwidthMbps) {
      $sev = if ($bwMbps -ge ($cfg.BandwidthMbps * 1.25)) { "critical" } else { "warning" }
      Send-SentinelAlert $zoneName "bandwidthMbps" $bwMbps $cfg.BandwidthMbps $sev
    }
    if ($failedAuth -ge $cfg.FailedAuthPerMin) {
      $sev = if ($failedAuth -ge ($cfg.FailedAuthPerMin * 1.25)) { "critical" } else { "warning" }
      Send-SentinelAlert $zoneName "failedAuthPerMin" $failedAuth $cfg.FailedAuthPerMin $sev
    }
  }
  Start-Sleep -Seconds $SampleSeconds
}
`;
}

export function escapeCsvCell(value: string | number | undefined): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildFlowsCsv(flows: NetworkFlow[]): string {
  const header = [
    'ID',
    'Time',
    'Zone',
    'Host',
    'Source IP',
    'Destination IP',
    'Port',
    'Protocol',
    'Direction',
    'Process',
    'Bytes/sec',
    'Packet Rate (pps)',
    'Anomaly Score (%)',
    'Severity',
    'Flagged Reason',
  ].join(',');

  const rows = flows.map((f) =>
    [
      f.id,
      f.timeLabel,
      f.zone,
      f.hostName,
      f.sourceIp,
      f.destinationIp,
      f.destinationPort,
      f.protocol,
      f.direction,
      f.processName,
      f.bytesPerSec,
      f.packetRate,
      f.anomalyScore,
      f.severity,
      f.flaggedReason ?? '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [header, ...rows].join('\n');
}

export function buildAlertsCsv(alerts: SecurityAlert[]): string {
  const header = [
    'Alert ID',
    'Time',
    'Zone',
    'Severity',
    'Status',
    'Title',
    'Host',
    'Source IP',
    'Destination IP',
    'Port',
    'Protocol',
    'Metric',
    'Observed',
    'Threshold',
    'Unit',
    'Anomaly Score (%)',
  ].join(',');

  const rows = alerts.map((a) =>
    [
      a.id,
      a.timeLabel,
      a.zone,
      a.severity,
      a.status,
      a.title,
      a.hostName,
      a.sourceIp,
      a.destinationIp,
      a.destinationPort,
      a.protocol,
      a.metric,
      a.observedValue,
      a.thresholdValue,
      a.unit,
      a.anomalyScore,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [header, ...rows].join('\n');
}
