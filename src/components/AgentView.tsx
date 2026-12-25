import { useEffect, useMemo, useState } from 'react';
import { Copy, Download, MonitorDown, Plus, Trash2 } from 'lucide-react';
import { ZONE_META, ZONE_ORDER } from '../data/seed';
import type { FirewallRule, ThresholdConfigMap, ZoneId } from '../types/security';
import { buildFirewallCommand, buildPowerShellAgentScript } from '../utils/anomalyEngine';

interface ExeInfo {
  exists: boolean;
  standalone?: boolean;
  filename?: string;
  target?: string;
  sizeBytes?: number;
  sha256?: string;
  builtAt?: string;
}

interface AgentViewProps {
  thresholds: ThresholdConfigMap;
  rules: FirewallRule[];
  onAddRule: (rule: Omit<FirewallRule, 'id' | 'createdAt' | 'powershellCommand'>) => void;
  onUpdateRuleStatus: (id: string, status: FirewallRule['status']) => void;
  onDeleteRule: (id: string) => void;
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function AgentView({
  thresholds,
  rules,
  onAddRule,
  onUpdateRuleStatus,
  onDeleteRule,
}: AgentViewProps) {
  const [webhookUrl, setWebhookUrl] = useState('https://soc-relay.local/api/sentinel-alerts');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [exeInfo, setExeInfo] = useState<ExeInfo | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/download/exe/info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ExeInfo | null) => {
        if (active && data) setExeInfo(data);
      })
      .catch(() => {
        if (active) setExeInfo({ exists: false });
      });
    return () => {
      active = false;
    };
  }, []);

  // Manual Firewall Rule form
  const [zone, setZone] = useState<ZoneId>('underground');
  const [hostName, setHostName] = useState('UND-RLY-01');
  const [remoteIp, setRemoteIp] = useState('');
  const [port, setPort] = useState('4443');
  const [protocol, setProtocol] = useState('UDP');
  const [direction, setDirection] = useState<'Inbound' | 'Outbound' | 'Both'>('Outbound');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const script = useMemo(
    () => buildPowerShellAgentScript(thresholds, webhookUrl),
    [thresholds, webhookUrl]
  );

  const formatBytes = (bytes?: number) => {
    if (!bytes) return '—';
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard may be blocked in headless sandbox
    }
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedIp = remoteIp.trim();
    const parsedPort = Number(port);
    if (!trimmedIp || !/^[0-9a-fA-F:./]+$/.test(trimmedIp)) {
      setFormError('Enter a valid IPv4/IPv6 address or CIDR block.');
      return;
    }
    if (!Number.isInteger(parsedPort) || parsedPort < 0 || parsedPort > 65535) {
      setFormError('Port must be an integer between 0 and 65535.');
      return;
    }
    setFormError(null);
    onAddRule({
      zone,
      hostName: hostName.trim() || 'ALL-WIN10-HOSTS',
      remoteIp: trimmedIp,
      port: parsedPort,
      protocol,
      action: 'Block',
      direction,
      reason: reason.trim() || 'Manual containment rule',
      status: 'queued',
    });
    setRemoteIp('');
    setReason('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Windows 10 Pro x64 Agent & Firewall Rules
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Export a PowerShell 5.1 monitoring script synced with your Sector, Intranet, and Underground thresholds
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() =>
              downloadFile(
                'sentinelwin-policy.json',
                JSON.stringify(thresholds, null, 2),
                'application/json'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#18202B] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() =>
              downloadFile('SentinelWin-Agent.ps1', script, 'text/plain;charset=utf-8')
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download .ps1
          </button>
        </div>
      </div>

      {/* Windows 10 Pro x64 Standalone Executable */}
      <section
        aria-label="Standalone Windows executable download"
        className="border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg p-5"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <MonitorDown className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Windows 10 Pro x64 Executable (.exe)</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {exeInfo?.standalone
                ? 'Running inside the standalone Windows executable build.'
                : exeInfo?.exists
                ? `${exeInfo.filename} · ${formatBytes(exeInfo.sizeBytes)} · ${exeInfo.target}`
                : 'Build the standalone executable with npm run build:exe to enable direct download.'}
            </p>
            {exeInfo?.sha256 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                <span className="truncate max-w-xs sm:max-w-md">
                  SHA-256: {exeInfo.sha256}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(exeInfo.sha256 ?? '', 'exe-sha256')}
                  className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
                >
                  <Copy className="w-3 h-3" />
                  {copiedKey === 'exe-sha256' ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}
          </div>

          {exeInfo?.exists && (
            <a
              href="/api/download/exe"
              download="SentinelWin-win-x64.exe"
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
            >
              <Download className="w-3.5 h-3.5" />
              Download .exe
            </a>
          )}
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-[#1E2631] text-[11px] text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            Double-click <code className="font-mono text-slate-700 dark:text-slate-300">SentinelWin-win-x64.exe</code> on Windows 10 Pro x64 — starts a local server on <code className="font-mono">127.0.0.1:3000</code> and opens your browser automatically.
          </span>
          <span className="font-mono text-slate-500 dark:text-slate-400 shrink-0">
            Rebuild: npm run build:exe
          </span>
        </div>
      </section>

      {/* PowerShell Agent Generator */}
      <section
        aria-label="PowerShell agent generator"
        className="border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#242D38] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <label
              htmlFor="webhook-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Alert Webhook Endpoint (embedded in script)
            </label>
            <input
              id="webhook-input"
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              className="w-full max-w-lg px-3 py-1.5 text-xs font-mono rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            type="button"
            onClick={() => handleCopy(script, 'agent-ps1')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-[#242D38] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#18202B] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start md:self-end"
          >
            <Copy className="w-3.5 h-3.5" />
            {copiedKey === 'agent-ps1' ? 'Copied Script' : 'Copy Script'}
          </button>
        </div>

        <pre className="p-4 bg-slate-950 dark:bg-[#080B10] text-slate-200 font-mono text-[11.5px] leading-relaxed overflow-x-auto max-h-80 overflow-y-auto">
          <code>{script}</code>
        </pre>

        <div className="px-5 py-2.5 border-t border-slate-200 dark:border-[#242D38] text-[11px] text-slate-500 dark:text-slate-400">
          Run on Windows 10 Pro x64 as Administrator:{' '}
          <code className="font-mono text-slate-800 dark:text-slate-200">
            powershell.exe -ExecutionPolicy Bypass -File .\SentinelWin-Agent.ps1 -WriteEventLog
          </code>
        </div>
      </section>

      {/* Firewall Rules Section */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <section
          aria-label="Windows Firewall rule queue"
          className="xl:col-span-8 border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#242D38]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Windows Defender Firewall Queue ({rules.length})
            </h2>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-[#1E2631]">
            {rules.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No firewall block rules queued yet. Queue one from an alert or use the form.
              </div>
            ) : (
              rules.map((rule) => {
                const cmd =
                  rule.powershellCommand ||
                  buildFirewallCommand(rule.remoteIp, rule.port, rule.protocol, rule.direction);
                return (
                  <div key={rule.id} className="p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {rule.id}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="text-slate-700 dark:text-slate-300">
                          {ZONE_META[rule.zone].label}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          Block {rule.remoteIp}:{rule.port}/{rule.protocol} ({rule.direction})
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-xs">
                        <span
                          className={`capitalize font-medium ${
                            rule.status === 'applied'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : rule.status === 'disabled'
                              ? 'text-slate-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {rule.status}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateRuleStatus(
                              rule.id,
                              rule.status === 'applied' ? 'disabled' : 'applied'
                            )
                          }
                          className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          {rule.status === 'applied' ? 'Disable' : 'Mark Applied'}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete rule ${rule.id}`}
                          onClick={() => onDeleteRule(rule.id)}
                          className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Host: <span className="font-mono">{rule.hostName}</span> · {rule.reason}
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#242D38] rounded px-3 py-2">
                      <code className="font-mono text-[11px] text-slate-700 dark:text-slate-300 truncate">
                        {cmd}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopy(cmd, rule.id)}
                        className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline shrink-0 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        {copiedKey === rule.id ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Manual Rule Form */}
        <section
          aria-label="Add manual firewall rule"
          className="xl:col-span-4 border border-slate-200 dark:border-[#242D38] bg-white dark:bg-[#11161D] rounded-lg p-5"
        >
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Add Block Rule
          </h2>
          <form onSubmit={handleCreateRule} className="space-y-3 text-xs">
            <div>
              <label htmlFor="fw-zone" className="block text-slate-600 dark:text-slate-400 mb-1">
                Zone
              </label>
              <select
                id="fw-zone"
                value={zone}
                onChange={(e) => setZone(e.target.value as ZoneId)}
                className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100"
              >
                {ZONE_ORDER.map((z) => (
                  <option key={z} value={z}>
                    {ZONE_META[z].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="fw-host" className="block text-slate-600 dark:text-slate-400 mb-1">
                Target Host
              </label>
              <input
                id="fw-host"
                type="text"
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="fw-ip" className="block text-slate-600 dark:text-slate-400 mb-1">
                Remote IP / CIDR
              </label>
              <input
                id="fw-ip"
                type="text"
                value={remoteIp}
                onChange={(e) => setRemoteIp(e.target.value)}
                placeholder="e.g. 203.0.113.42"
                className="w-full px-2.5 py-1.5 font-mono rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="fw-port" className="block text-slate-600 dark:text-slate-400 mb-1">
                  Port
                </label>
                <input
                  id="fw-port"
                  type="number"
                  min={0}
                  max={65535}
                  value={port}
                  onChange={(e) => setPort(e.target.value)}
                  className="w-full px-2 py-1.5 font-mono tabular-nums rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="fw-proto" className="block text-slate-600 dark:text-slate-400 mb-1">
                  Protocol
                </label>
                <select
                  id="fw-proto"
                  value={protocol}
                  onChange={(e) => setProtocol(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100"
                >
                  <option value="TCP">TCP</option>
                  <option value="UDP">UDP</option>
                  <option value="Any">Any</option>
                </select>
              </div>
              <div>
                <label htmlFor="fw-dir" className="block text-slate-600 dark:text-slate-400 mb-1">
                  Direction
                </label>
                <select
                  id="fw-dir"
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as 'Inbound' | 'Outbound' | 'Both')}
                  className="w-full px-2 py-1.5 rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100"
                >
                  <option value="Outbound">Outbound</option>
                  <option value="Inbound">Inbound</option>
                  <option value="Both">Both</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="fw-reason" className="block text-slate-600 dark:text-slate-400 mb-1">
                Reason
              </label>
              <input
                id="fw-reason"
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason for block"
                className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-[#242D38] bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100"
              />
            </div>

            {formError && (
              <div role="alert" className="text-red-600 dark:text-red-400 text-[11px]">
                {formError}
              </div>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 font-medium rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Queue Firewall Rule
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
