export type ZoneId = 'sector' | 'intranet' | 'underground';
export type ZoneFilter = 'all' | ZoneId;

export type Severity = 'nominal' | 'warning' | 'critical';
export type AlertStatus = 'active' | 'acknowledged' | 'resolved';

export type NavView =
  | 'overview'
  | 'topology'
  | 'flows'
  | 'alerts'
  | 'thresholds'
  | 'agent'
  | 'mobile';

export type ThresholdMetric =
  | 'bandwidthMbps'
  | 'packetRate'
  | 'anomalyScore'
  | 'failedAuthPerMin'
  | 'portEntropy';

export type AttackScenarioId =
  | 'port_scan'
  | 'smb_lateral'
  | 'dns_exfil'
  | 'underground_tunnel'
  | 'rdp_bruteforce';

export interface ZoneMeta {
  id: ZoneId;
  label: string;
  shortLabel: string;
  subnet: string;
  vlan: string;
  description: string;
  accentHex: string;
}

export interface AlertChannels {
  inAppToast: boolean;
  windowsEventLog: boolean;
  audioChime: boolean;
  webhookRelay: boolean;
  autoQuarantineOnCritical: boolean;
}

export interface ZoneThresholdConfig {
  bandwidthMbps: number;
  packetRate: number;
  anomalyScore: number;
  failedAuthPerMin: number;
  portEntropy: number;
  cooldownSeconds: number;
  enabled: boolean;
  channels: AlertChannels;
}

export type ThresholdConfigMap = Record<ZoneId, ZoneThresholdConfig>;

export interface HostNode {
  id: string;
  hostName: string;
  ip: string;
  zone: ZoneId;
  role: string;
  osVersion: string;
  buildNumber: string;
  nic: string;
  isolated: boolean;
  baselineMbps: number;
  lastSeenSecAgo: number;
  mapX: number; // 0..1000 SVG coordinate
  mapY: number; // 0..420 SVG coordinate
  riskScore: number;
  activeConnections: number;
}

export interface TelemetrySample {
  timestamp: number;
  label: string;
  zones: Record<ZoneId, ZoneMetricSnapshot>;
}

export interface ZoneMetricSnapshot {
  bandwidthMbps: number;
  packetRate: number;
  anomalyScore: number;
  failedAuthPerMin: number;
  portEntropy: number;
  activeFlows: number;
  blockedPackets: number;
}

export interface NetworkFlow {
  id: string;
  timestamp: number;
  timeLabel: string;
  zone: ZoneId;
  hostId: string;
  hostName: string;
  sourceIp: string;
  destinationIp: string;
  destinationPort: number;
  protocol: 'TCP' | 'UDP' | 'SMB' | 'RDP' | 'DNS' | 'TLS' | 'ICMP' | 'WINRM';
  direction: 'Inbound' | 'Outbound' | 'Lateral';
  bytesPerSec: number;
  packetRate: number;
  processName: string;
  anomalyScore: number;
  severity: Severity;
  flaggedReason?: string;
}

export interface AIAnalysisResult {
  verdict: string;
  confidence: number;
  mitreTechnique: string;
  rootCauseHypothesis: string;
  immediateActions: string[];
  windowsCommands: Array<{ label: string; command: string }>;
  thresholdRecommendation: string;
  analyzedAt?: string;
  model?: string;
}

export interface SecurityAlert {
  id: string;
  timestamp: number;
  timeLabel: string;
  zone: ZoneId;
  severity: Exclude<Severity, 'nominal'>;
  status: AlertStatus;
  title: string;
  summary: string;
  metric: ThresholdMetric;
  observedValue: number;
  thresholdValue: number;
  unit: string;
  hostId: string;
  hostName: string;
  windowsBuild: string;
  sourceIp: string;
  destinationIp: string;
  destinationPort: number;
  protocol: NetworkFlow['protocol'];
  anomalyScore: number;
  bytesPerSec: number;
  packetRate: number;
  aiAnalysis?: AIAnalysisResult;
  ruleQueued?: boolean;
}

export interface FirewallRule {
  id: string;
  createdAt: number;
  zone: ZoneId;
  hostName: string;
  remoteIp: string;
  port: number;
  protocol: string;
  action: 'Block';
  direction: 'Inbound' | 'Outbound' | 'Both';
  reason: string;
  status: 'queued' | 'applied' | 'disabled';
  powershellCommand: string;
}

export interface ActiveScenario {
  id: AttackScenarioId;
  zone: ZoneId;
  remainingTicks: number;
}
