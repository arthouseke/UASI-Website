#!/usr/bin/env node
// Skip on Vercel — Shaka Packager is only needed by the transcode worker, not
// the web app; downloading it during the Vercel build is a needless failure point.
if (process.env.VERCEL) {
  console.log('[install-packager] Skipping on Vercel (worker-only binary).');
  process.exit(0);
}
import { createWriteStream, mkdirSync, chmodSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { pipeline } from 'stream/promises';
import https from 'https';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BIN_DIR = join(__dirname, '..', 'bin');
const VERSION = 'v3.2.0'; // Latest stable as of 2024

// Platform detection
const PLATFORM_MAP = {
  win32: 'win-x64',
  linux: 'linux-x64',
  darwin: 'osx-x64',
};

const platform = PLATFORM_MAP[process.platform];
if (!platform) {
  console.error(`Unsupported platform: ${process.platform}`);
  process.exit(1);
}

const EXE = process.platform === 'win32' ? '.exe' : '';
const BINARY_NAME = `packager${EXE}`;
const DOWNLOAD_URL = `https://github.com/shaka-project/shaka-packager/releases/download/${VERSION}/packager-${platform}${EXE}`;
const DEST_PATH = join(BIN_DIR, BINARY_NAME);

console.log(`[install-packager] Installing Shaka Packager ${VERSION} for ${platform}...`);

// Skip if already exists
if (existsSync(DEST_PATH)) {
  console.log(`[install-packager] Already installed at ${DEST_PATH}`);
  process.exit(0);
}

// Create bin directory
mkdirSync(BIN_DIR, { recursive: true });

// Download
async function download() {
  return new Promise((resolve, reject) => {
    https.get(DOWNLOAD_URL, { headers: { 'User-Agent': 'arthouse-packager-installer' } }, (res) => {
      if (res.statusCode === 302 || res.statusCode === 301) {
        // Follow redirect
        https.get(res.headers.location, (redirectRes) => {
          if (redirectRes.statusCode !== 200) {
            return reject(new Error(`Download failed: ${redirectRes.statusCode}`));
          }
          const file = createWriteStream(DEST_PATH);
          pipeline(redirectRes, file)
            .then(() => resolve())
            .catch(reject);
        }).on('error', reject);
      } else if (res.statusCode === 200) {
        const file = createWriteStream(DEST_PATH);
        pipeline(res, file)
          .then(() => resolve())
          .catch(reject);
      } else {
        reject(new Error(`Download failed: ${res.statusCode}`));
      }
    }).on('error', reject);
  });
}

try {
  await download();

  // Make executable (Unix)
  if (process.platform !== 'win32') {
    chmodSync(DEST_PATH, 0o755);
  }

  console.log(`[install-packager] ✓ Downloaded to ${DEST_PATH}`);

  // Verify
  const { spawn } = await import('child_process');
  const proc = spawn(DEST_PATH, ['--version']);
  proc.stdout.on('data', d => console.log(`[install-packager] Version: ${d.toString().trim()}`));
  proc.stderr.on('data', d => console.log(`[install-packager] ${d.toString().trim()}`));
  proc.on('close', code => {
    if (code === 0) {
      console.log('[install-packager] ✓ Verified working');
    } else {
      console.warn(`[install-packager] Warning: verification exit code ${code}`);
    }
  });

} catch (err) {
  console.error(`[install-packager] Failed: ${err.message}`);
  console.error(`Tried to download from: ${DOWNLOAD_URL}`);
  process.exit(1);
}
