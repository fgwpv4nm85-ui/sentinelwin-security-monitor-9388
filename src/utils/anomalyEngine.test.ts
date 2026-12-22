import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_THRESHOLDS, INITIAL_HOSTS } from '../data/seed';
import {
  buildAlertsCsv,
  buildFirewallCommand,
  buildFlowsCsv,
  buildPowerShellAgentScript,
  classifyBreachSeverity,
  computeCompositeAnomalyScore,
  evaluateThresholds,
  generateTrafficTick,
} from './anomalyEngine';

test('classifyBreachSeverity distinguishes nominal, warning, and critical thresholds', () => {
  assert.equal(classifyBreachSeverity(45, 50), 'nominal');
  assert.equal(classifyBreachSeverity(50, 50), 'warning');
  assert.equal(classifyBreachSeverity(62, 50), 'warning');
  assert.equal(classifyBreachSeverity(62.5, 50), 'critical');
  assert.equal(classifyBreachSeverity(100, 0), 'nominal');
});

test('evaluateThresholds enforces disabled flag and cooldown window', () => {
  const snapshot = {
    bandwidthMbps: 80,
    packetRate: 5200,
    anomalyScore: 76,
    failedAuthPerMin: 9,
    portEntropy: 0.81,
    activeFlows: 44,
    blockedPackets: 12,
  };

  const disabledBreaches = evaluateThresholds(
    'underground',
    snapshot,
    { ...DEFAULT_THRESHOLDS.underground, enabled: false },
    {},
    10_000
  );
  assert.equal(disabledBreaches.length, 0);

  const initialBreaches = evaluateThresholds(
    'underground',
    snapshot,
    DEFAULT_THRESHOLDS.underground,
    {},
    10_000
  );
  assert.ok(initialBreaches.length >= 4);
  assert.equal(initialBreaches[0].metric, 'failedAuthPerMin'); // 9 / 3 = 3x highest ratio

  // Within cooldown window (12s)
  const cooldownBreaches = evaluateThresholds(
    'underground',
    snapshot,
    DEFAULT_THRESHOLDS.underground,
    { 'underground:failedAuthPerMin': 5_000 },
    10_000
  );
  assert.equal(
    cooldownBreaches.some((b) => b.metric === 'failedAuthPerMin'),
    false
  );

  // After cooldown window expires
  const postCooldownBreaches = evaluateThresholds(
    'underground',
    snapshot,
    DEFAULT_THRESHOLDS.underground,
    { 'underground:failedAuthPerMin': 5_000 },
    20_000
  );
  assert.equal(
    postCooldownBreaches.some((b) => b.metric === 'failedAuthPerMin'),
    true
  );
});

test('computeCompositeAnomalyScore stays bounded between 5 and 99', () => {
  const baseline = {
    bandwidthMbps: 100,
    packetRate: 5000,
    failedAuthPerMin: 1,
    portEntropy: 0.3,
  };

  const calm = computeCompositeAnomalyScore(baseline, baseline);
  assert.ok(calm >= 5 && calm <= 25);

  const severe = computeCompositeAnomalyScore(
    { bandwidthMbps: 900, packetRate: 45000, failedAuthPerMin: 55, portEntropy: 0.99 },
    baseline
  );
  assert.equal(severe, 99);
});

test('generateTrafficTick injects scenario spikes into the target zone', () => {
  const tick = generateTrafficTick(INITIAL_HOSTS, 12, 1_700_000_000_000, {
    id: 'underground_tunnel',
    zone: 'underground',
    remainingTicks: 3,
  });

  assert.ok(tick.sample.zones.underground.bandwidthMbps >= 70);
  assert.ok(tick.sample.zones.underground.anomalyScore >= 60);
  assert.equal(tick.flows.length, 3);
  const ugFlow = tick.flows.find((f) => f.zone === 'underground');
  assert.ok(ugFlow);
  assert.equal(ugFlow.destinationPort, 4443);
  assert.equal(ugFlow.protocol, 'UDP');
});

test('buildFirewallCommand sanitizes input and formats valid PowerShell rule', () => {
  const cmd = buildFirewallCommand('198.51.100.77', 4443, 'udp', 'Outbound');
  assert.ok(cmd.includes('New-NetFirewallRule'));
  assert.ok(cmd.includes('-Protocol UDP'));
  assert.ok(cmd.includes('-RemoteAddress 198.51.100.77'));
  assert.ok(cmd.includes('-RemotePort 4443'));
  assert.ok(cmd.includes('-Action Block'));
});

test('buildPowerShellAgentScript reflects customized zone thresholds', () => {
  const custom = {
    ...DEFAULT_THRESHOLDS,
    underground: {
      ...DEFAULT_THRESHOLDS.underground,
      bandwidthMbps: 33,
      failedAuthPerMin: 2,
    },
  };
  const script = buildPowerShellAgentScript(custom, 'https://sentinel.example.local/api/alerts');
  assert.ok(script.includes('#Requires -RunAsAdministrator'));
  assert.ok(script.includes('BandwidthMbps    = 33'));
  assert.ok(script.includes('FailedAuthPerMin = 2'));
  assert.ok(script.includes('Sector'));
  assert.ok(script.includes('Intranet'));
  assert.ok(script.includes('Underground'));
});

test('CSV builders safely quote commas and double quotes', () => {
  const flowsCsv = buildFlowsCsv([
    {
      id: 'f1',
      timestamp: 1,
      timeLabel: '12:00:00',
      zone: 'sector',
      hostId: 'sec-01',
      hostName: 'SEC-WS-014',
      sourceIp: '10.10.12.14',
      destinationIp: '10.10.1.5',
      destinationPort: 443,
      protocol: 'TLS',
      direction: 'Outbound',
      bytesPerSec: 12000,
      packetRate: 100,
      processName: 'msedge.exe',
      anomalyScore: 12,
      severity: 'nominal',
      flaggedReason: 'Burst, "high" entropy',
    },
  ]);
  assert.ok(flowsCsv.includes('"Burst, ""high"" entropy"'));

  const alertsCsv = buildAlertsCsv([]);
  assert.equal(alertsCsv.split('\n').length, 1);
});
