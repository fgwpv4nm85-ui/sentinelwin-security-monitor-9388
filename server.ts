import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  DEFAULT_MOBILE_CONFIG,
  buildAndroidBuildScript,
  buildCapacitorConfigTs,
  buildIosBuildScript,
  buildIosExportOptionsPlist,
  buildMobileGitHubWorkflow,
  buildStoreSubmissionGuide,
  validateMobileConfig,
  type MobileAppConfig,
} from './src/utils/mobileConfig';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface AnalyzeAnomalyPayload {
  alertId?: string;
  title?: string;
  zone?: string;
  severity?: string;
  metric?: string;
  observedValue?: number;
  thresholdValue?: number;
  unit?: string;
  sourceIp?: string;
  destinationIp?: string;
  destinationPort?: number;
  protocol?: string;
  hostName?: string;
  windowsBuild?: string;
  anomalyScore?: number;
  bytesPerSec?: number;
  packetRate?: number;
  summary?: string;
}

function sanitizeText(value: unknown, maxLen = 200): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function sanitizeNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

const ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    verdict: {
      type: 'string',
      description: 'Short classification such as Confirmed Threat, Suspicious Activity, or Likely False Positive.',
    },
    confidence: {
      type: 'integer',
      description: 'Confidence percentage from 0 to 100.',
    },
    mitreTechnique: {
      type: 'string',
      description: 'Closest MITRE ATT&CK technique ID and name, e.g. T1046 - Network Service Discovery.',
    },
    rootCauseHypothesis: {
      type: 'string',
      description: 'Concise 2-sentence explanation of the probable root cause in the specified network zone.',
    },
    immediateActions: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 4 concrete remediation steps for a Windows 10 Pro x64 administrator.',
    },
    windowsCommands: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          command: { type: 'string' },
        },
        required: ['label', 'command'],
      },
      description: '2 to 3 safe, copy-ready Windows 10 Pro x64 PowerShell or netsh commands for triage or containment.',
    },
    thresholdRecommendation: {
      type: 'string',
      description: 'Specific advice on whether to tighten, raise, or keep the current notification threshold.',
    },
  },
  required: [
    'verdict',
    'confidence',
    'mitreTechnique',
    'rootCauseHypothesis',
    'immediateActions',
    'windowsCommands',
    'thresholdRecommendation',
  ],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'sentinelwin-api' });
  });

  const exeDir = path.resolve(__dirname, 'build-exe');
  const exePath = path.join(exeDir, 'SentinelWin-win-x64.exe');
  const manifestPath = path.join(exeDir, 'manifest.json');

  app.get('/api/download/exe/info', (_req: Request, res: Response) => {
    if (!fs.existsSync(exePath)) {
      res.json({ exists: false });
      return;
    }
    try {
      const stat = fs.statSync(exePath);
      const manifest = fs.existsSync(manifestPath)
        ? (JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Record<string, unknown>)
        : {};
      res.json({
        exists: true,
        filename: 'SentinelWin-win-x64.exe',
        target: typeof manifest.target === 'string' ? manifest.target : 'Windows 10 Pro x64',
        sizeBytes: stat.size,
        sha256: typeof manifest.sha256 === 'string' ? manifest.sha256 : undefined,
        builtAt: typeof manifest.builtAt === 'string' ? manifest.builtAt : stat.mtime.toISOString(),
      });
    } catch {
      res.status(500).json({ error: 'Unable to read executable metadata.' });
    }
  });

  app.get('/api/download/exe', (_req: Request, res: Response) => {
    if (!fs.existsSync(exePath)) {
      res.status(404).json({
        error: 'Windows executable not built yet. Run "npm run build:exe" to generate SentinelWin-win-x64.exe.',
      });
      return;
    }
    res.download(exePath, 'SentinelWin-win-x64.exe');
  });

  app.post('/api/download/mobile-kit', (req: Request, res: Response) => {
    const raw = (req.body?.config ?? {}) as Partial<MobileAppConfig>;
    const cfg: MobileAppConfig = {
      appName: sanitizeText(raw.appName, 60) || DEFAULT_MOBILE_CONFIG.appName,
      shortName: sanitizeText(raw.shortName, 16) || DEFAULT_MOBILE_CONFIG.shortName,
      bundleId: sanitizeText(raw.bundleId, 120) || DEFAULT_MOBILE_CONFIG.bundleId,
      version: sanitizeText(raw.version, 24) || DEFAULT_MOBILE_CONFIG.version,
      buildNumber: Math.floor(sanitizeNumber(raw.buildNumber)) || DEFAULT_MOBILE_CONFIG.buildNumber,
      apiBaseUrl: typeof raw.apiBaseUrl === 'string' ? raw.apiBaseUrl.trim().slice(0, 200) : DEFAULT_MOBILE_CONFIG.apiBaseUrl,
      backgroundColor: sanitizeText(raw.backgroundColor, 16) || DEFAULT_MOBILE_CONFIG.backgroundColor,
      allowCleartext: Boolean(raw.allowCleartext),
    };

    const validation = validateMobileConfig(cfg);
    if (!validation.valid) {
      res.status(400).json({ error: Object.values(validation.errors)[0] || 'Invalid mobile app configuration.' });
      return;
    }

    const manifestJson = JSON.stringify(
      {
        id: '/',
        name: cfg.appName,
        short_name: cfg.shortName,
        description: 'Real-time network anomaly detection and threshold alerting across Sector, Intranet, and Underground zones.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: cfg.backgroundColor,
        background_color: cfg.backgroundColor,
        icons: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      null,
      2
    );

    const files = {
      'capacitor.config.ts': buildCapacitorConfigTs(cfg),
      'mobile/android-build.sh': buildAndroidBuildScript(cfg),
      'mobile/ios-build.sh': buildIosBuildScript(cfg),
      'mobile/ExportOptions.plist': buildIosExportOptionsPlist(cfg),
      'mobile/STORE_SUBMISSION.md': buildStoreSubmissionGuide(cfg),
      '.github/workflows/mobile-release.yml': buildMobileGitHubWorkflow(cfg),
      'public/manifest.json': manifestJson,
    };

    const scriptPath = path.resolve(__dirname, 'scripts', 'pack-mobile-kit.py');
    const child = spawn('python3', [scriptPath], { stdio: ['pipe', 'pipe', 'pipe'] });
    const chunks: Buffer[] = [];
    let stderr = '';

    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      if (!res.headersSent) {
        res.status(500).json({ error: `Unable to start packager: ${err.message}` });
      }
    });
    child.on('close', (code) => {
      if (res.headersSent) return;
      if (code !== 0) {
        res.status(500).json({ error: stderr.trim() || 'Failed to create mobile build kit archive.' });
        return;
      }
      const zipBuffer = Buffer.concat(chunks);
      const safeVer = cfg.version.replace(/[^0-9.]/g, '');
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="SentinelWin-Mobile-Store-Kit-v${safeVer}.zip"`);
      res.setHeader('Content-Length', String(zipBuffer.length));
      res.send(zipBuffer);
    });

    child.stdin.write(JSON.stringify({ files }));
    child.stdin.end();
  });

  app.post('/api/analyze-anomaly', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as AnalyzeAnomalyPayload;
    const alertId = sanitizeText(body.alertId, 64);
    const title = sanitizeText(body.title, 160);
    const zone = sanitizeText(body.zone, 32);
    const severity = sanitizeText(body.severity, 32);
    const metric = sanitizeText(body.metric, 64);
    const unit = sanitizeText(body.unit, 24);
    const sourceIp = sanitizeText(body.sourceIp, 64);
    const destinationIp = sanitizeText(body.destinationIp, 64);
    const protocol = sanitizeText(body.protocol, 24);
    const hostName = sanitizeText(body.hostName, 80);
    const windowsBuild = sanitizeText(body.windowsBuild, 80) || 'Windows 10 Pro x64 22H2 (19045)';
    const summary = sanitizeText(body.summary, 400);

    if (!alertId || !title || !zone) {
      res.status(400).json({ error: 'Missing required anomaly fields (alertId, title, zone).' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable threat analysis.',
      });
      return;
    }

    const observedValue = sanitizeNumber(body.observedValue);
    const thresholdValue = sanitizeNumber(body.thresholdValue);
    const destinationPort = sanitizeNumber(body.destinationPort);
    const anomalyScore = sanitizeNumber(body.anomalyScore);
    const bytesPerSec = sanitizeNumber(body.bytesPerSec);
    const packetRate = sanitizeNumber(body.packetRate);

    const prompt = [
      'Analyze this real-time Windows 10 Pro x64 network anomaly alert.',
      `Alert ID: ${alertId}`,
      `Title: ${title}`,
      `Network Zone: ${zone}`,
      `Severity: ${severity}`,
      `Triggered Metric: ${metric} observed at ${observedValue} ${unit} (configured threshold: ${thresholdValue} ${unit})`,
      `Host: ${hostName} running ${windowsBuild}`,
      `Flow: ${sourceIp} -> ${destinationIp}:${destinationPort} (${protocol})`,
      `Anomaly Score: ${anomalyScore}%`,
      `Throughput: ${Math.round(bytesPerSec / 1024)} KB/s | Packet Rate: ${packetRate} pps`,
      `Context Summary: ${summary}`,
      'Provide a concise, practical incident triage focused on Windows 10 Pro x64 networking (WFP, Defender Firewall, PowerShell, ETW, SMB/RDP/DNS/TLS).',
    ].join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are a senior Windows network security engineer triaging real-time anomalies across three segmented zones: Sector (perimeter/workstation VLANs), Intranet (Active Directory, SMB, DNS, Kerberos, RDP), and Underground (air-gapped/sub-level dark-fiber relay and covert tunnel monitoring). Return precise JSON only. Never invent fake log lines outside the provided values. Keep commands safe and valid on Windows 10 Pro x64 PowerShell.',
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ANALYSIS_SCHEMA,
        },
        store: false,
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'The analysis model returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(raw);
      res.json({
        analysis: parsed,
        analyzedAt: new Date().toISOString(),
        model: 'gemini-helium',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unexpected server error during anomaly analysis.';
      const status =
        /PERMISSION_DENIED|API_KEY_INVALID|403|401/i.test(message) ? 403
        : /RESOURCE_EXHAUSTED|429/i.test(message) ? 429
        : 500;
      console.error('[analyze-anomaly] Error:', message);
      res.status(status).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SentinelWin server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
