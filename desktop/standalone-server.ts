import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { GoogleGenAI } from '@google/genai';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

const DIST_DIR = path.join(__dirname, 'dist');
const START_PORT = Number(process.env.PORT) || 3000;
const NO_BROWSER =
  process.argv.includes('--no-browser') || process.env.NO_BROWSER === '1';

const ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string' },
    confidence: { type: 'integer' },
    mitreTechnique: { type: 'string' },
    rootCauseHypothesis: { type: 'string' },
    immediateActions: { type: 'array', items: { type: 'string' } },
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
    },
    thresholdRecommendation: { type: 'string' },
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

function sanitizeText(value: unknown, maxLen = 200): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function sanitizeNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readJsonBody(req: http.IncomingMessage, maxBytes = 65536): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        reject(new Error('Request payload too large.'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON payload.'));
      }
    });
    req.on('error', reject);
  });
}

async function handleAnalyzeAnomaly(req: http.IncomingMessage, res: http.ServerResponse) {
  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { error: err instanceof Error ? err.message : 'Invalid request body.' });
    return;
  }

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
    sendJson(res, 400, { error: 'Missing required anomaly fields (alertId, title, zone).' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    sendJson(res, 503, {
      error:
        'GEMINI_API_KEY is not set in your Windows environment. Set it before launching the executable to enable AI threat analysis.',
    });
    return;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const prompt = [
    'Analyze this real-time Windows 10 Pro x64 network anomaly alert.',
    `Alert ID: ${alertId}`,
    `Title: ${title}`,
    `Network Zone: ${zone}`,
    `Severity: ${severity}`,
    `Triggered Metric: ${metric} observed at ${sanitizeNumber(body.observedValue)} ${unit} (configured threshold: ${sanitizeNumber(body.thresholdValue)} ${unit})`,
    `Host: ${hostName} running ${windowsBuild}`,
    `Flow: ${sourceIp} -> ${destinationIp}:${sanitizeNumber(body.destinationPort)} (${protocol})`,
    `Anomaly Score: ${sanitizeNumber(body.anomalyScore)}%`,
    `Throughput: ${Math.round(sanitizeNumber(body.bytesPerSec) / 1024)} KB/s | Packet Rate: ${sanitizeNumber(body.packetRate)} pps`,
    `Context Summary: ${summary}`,
    'Provide a concise, practical incident triage focused on Windows 10 Pro x64 networking (WFP, Defender Firewall, PowerShell, ETW, SMB/RDP/DNS/TLS).',
  ].join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'You are a senior Windows network security engineer triaging real-time anomalies across three segmented zones: Sector (perimeter/workstation VLANs), Intranet (Active Directory, SMB, DNS, Kerberos, RDP), and Underground (air-gapped/sub-level dark-fiber relay and covert tunnel monitoring). Return precise JSON only. Keep commands safe and valid on Windows 10 Pro x64 PowerShell.',
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: ANALYSIS_SCHEMA,
      },
      store: false,
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      sendJson(res, 502, { error: 'The analysis model returned an empty response.' });
      return;
    }

    sendJson(res, 200, {
      analysis: JSON.parse(raw),
      analyzedAt: new Date().toISOString(),
      model: 'gemini-helium',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected server error during anomaly analysis.';
    const status =
      /PERMISSION_DENIED|API_KEY_INVALID|403|401/i.test(message) ? 403
      : /RESOURCE_EXHAUSTED|429/i.test(message) ? 429
      : 500;
    sendJson(res, status, { error: message });
  }
}

function serveStatic(reqPath: string, res: http.ServerResponse) {
  const safePath = path.normalize(reqPath.split('?')[0]).replace(/^(\.\.[/\\])+/, '');
  let target = path.join(DIST_DIR, safePath === '/' || safePath === '\\' ? 'index.html' : safePath);

  if (!target.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    target = path.join(DIST_DIR, 'index.html');
  }

  if (!fs.existsSync(target)) {
    res.writeHead(404);
    res.end('SentinelWin UI assets not found.');
    return;
  }

  const ext = path.extname(target).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const data = fs.readFileSync(target);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': data.length,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
  });
  res.end(data);
}

function openBrowser(url: string) {
  if (NO_BROWSER) return;
  try {
    if (process.platform === 'win32') {
      spawn('cmd.exe', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {
    // User can open the printed URL manually
  }
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (req.method === 'GET' && urlPath === '/api/health') {
    sendJson(res, 200, { ok: true, service: 'sentinelwin-standalone', platform: process.platform });
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/analyze-anomaly') {
    void handleAnalyzeAnomaly(req, res);
    return;
  }

  if (req.method === 'GET' && urlPath === '/api/download/exe/info') {
    sendJson(res, 200, { exists: false, standalone: true });
    return;
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    serveStatic(urlPath, res);
    return;
  }

  sendJson(res, 405, { error: 'Method not allowed.' });
});

function listenOnAvailablePort(port: number, maxPort: number) {
  server.once('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE' && port < maxPort) {
      listenOnAvailablePort(port + 1, maxPort);
      return;
    }
    console.error('Failed to start SentinelWin:', err.message);
    process.exit(1);
  });

  server.listen(port, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${port}`;
    console.log('');
    console.log('====================================================');
    console.log('  SentinelWin Security Monitor (Windows x64 Edition)');
    console.log('====================================================');
    console.log(`  Console URL : ${url}`);
    console.log(`  AI Triage   : ${process.env.GEMINI_API_KEY ? 'GEMINI_API_KEY detected' : 'Not configured (optional env var)'}`);
    console.log('  Close this window or press Ctrl+C to stop.');
    console.log('');
    openBrowser(url);
  });
}

listenOnAvailablePort(START_PORT, START_PORT + 20);
