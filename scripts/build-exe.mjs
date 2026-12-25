import { execSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'build-exe');
const DIST_SRC = path.join(ROOT, 'dist');
const DIST_STAGE = path.join(OUT_DIR, 'dist');
const BUNDLE_OUT = path.join(OUT_DIR, 'app.cjs');
const EXE_NAME = 'SentinelWin-win-x64.exe';
const EXE_OUT = path.join(OUT_DIR, EXE_NAME);
const MANIFEST_OUT = path.join(OUT_DIR, 'manifest.json');
const PKG_CONFIG = path.join(OUT_DIR, 'pkg.config.json');

async function main() {
  console.log('[1/4] Building web frontend (vite build)...');
  execSync('npm run build', { cwd: ROOT, stdio: 'inherit' });

  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.cpSync(DIST_SRC, DIST_STAGE, { recursive: true });

  console.log('[2/4] Bundling standalone Windows server (esbuild CJS)...');
  await esbuild.build({
    entryPoints: [path.join(ROOT, 'desktop', 'standalone-server.ts')],
    outfile: BUNDLE_OUT,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    minify: true,
    logLevel: 'info',
  });

  // Write minimal pkg config embedding build-exe/dist/**/* alongside app.cjs
  fs.writeFileSync(
    PKG_CONFIG,
    JSON.stringify(
      {
        name: 'sentinelwin-security-monitor',
        version: '1.0.0',
        bin: 'app.cjs',
        pkg: {
          assets: ['dist/**/*'],
          targets: ['node20-win-x64'],
          outputPath: '.',
        },
      },
      null,
      2
    )
  );

  console.log('[3/4] Packaging standalone Windows 10 Pro x64 executable (@yao-pkg/pkg)...');
  execSync(
    `npx --yes @yao-pkg/pkg@6.5.0 "${BUNDLE_OUT}" --config "${PKG_CONFIG}" --targets node20-win-x64 --output "${EXE_OUT}" --compress GZip`,
    { cwd: OUT_DIR, stdio: 'inherit' }
  );

  if (!fs.existsSync(EXE_OUT)) {
    throw new Error(`Expected output binary not found at ${EXE_OUT}`);
  }

  console.log('[4/4] Computing SHA-256 checksum and manifest...');
  const stat = fs.statSync(EXE_OUT);
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(EXE_OUT, 'r');
  const buf = Buffer.alloc(1024 * 1024);
  let bytesRead = 0;
  try {
    while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(buf.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  const sha256 = hash.digest('hex');

  const manifest = {
    filename: EXE_NAME,
    target: 'Windows 10 Pro x64 (node20-win-x64)',
    sizeBytes: stat.size,
    sha256,
    builtAt: new Date().toISOString(),
  };

  fs.writeFileSync(MANIFEST_OUT, JSON.stringify(manifest, null, 2));
  console.log('Done:', manifest);
}

main().catch((err) => {
  console.error('Executable build failed:', err);
  process.exit(1);
});
