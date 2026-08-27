import {
  createReadStream, statSync, existsSync,
  readdirSync, mkdirSync, rmSync, writeFileSync, readFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { spawn } from 'child_process';
import { createClient } from '@supabase/supabase-js';
import { CopyObjectCommand, DeleteObjectsCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import ffmpegStatic from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';

// ---------------------------------------------------------------------------
// env
// ---------------------------------------------------------------------------
export function getSecret(name) {
  const env = readFileSync('.env.local', 'utf-8');
  const m = env.match(new RegExp(`^${name}=(.*)$`, 'm'));
  return m ? m[1].trim() : null;
}

export function requireEnv(name) {
  const v = getSecret(name);
  if (!v) throw new Error(`missing ${name} in .env.local`);
  return v;
}

export function createSupabase() {
  return createClient(requireEnv('NEXT_PUBLIC_SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export function createR2() {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${requireEnv('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: requireEnv('R2_ACCESS_KEY_ID'),
      secretAccessKey: requireEnv('R2_SECRET_ACCESS_KEY'),
    },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    retryMode: 'adaptive',
    maxAttempts: 3,
  });
}

export const BUCKET = requireEnv('R2_BUCKET');
export const PUBLIC_BASE = requireEnv('R2_PUBLIC_URL').replace(/\/$/, '');

// Base directory for transcode intermediates (source, rungs, audio, CMAF).
// Defaults to the OS temp dir; override with TRANSCODE_WORK_DIR (in .env.local
// or the process env) to keep large encodes off the system drive.
export function getWorkDir() {
  const base = process.env.TRANSCODE_WORK_DIR || getSecret('TRANSCODE_WORK_DIR') || tmpdir();
  try { mkdirSync(base, { recursive: true }); } catch { /* best effort */ }
  return base;
}

// ---------------------------------------------------------------------------
// subprocess helpers
// ---------------------------------------------------------------------------
export function runBin(bin, argsArr, opts = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, argsArr, opts);
    let buf = '';
    proc.stdout.on('data', (d) => { buf += d.toString(); });
    proc.stderr.on('data', (d) => { buf += d.toString(); });
    proc.on('error', reject);
    proc.on('close', (code) => (code === 0 ? resolve(buf) : reject(new Error(`exit ${code}: ${buf.slice(-2000)}`))));
  });
}

export function ffmpeg(argsArr, opts = {}) {
  return runBin(ffmpegStatic, argsArr, opts);
}

/**
 * Run ffmpeg with `-progress pipe:1` so callers can track encode progress.
 * `durationSec` lets us map out_time_us onto a 0-100 percentage; onProgress is
 * throttled internally to ~2 reports/sec (enough for a live UI, no DB burn).
 */
export function ffmpegProgress(argsArr, { cwd, durationSec, onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegStatic, [...argsArr, '-progress', 'pipe:1'], { cwd });
    let buf = '';
    let outBuf = '';
    let lastReport = 0;
    let lastPct = -1;
    const THROTTLE_MS = 450;
    proc.stdout.on('data', (d) => {
      outBuf += d.toString();
      let nl;
      while ((nl = outBuf.indexOf('\n')) >= 0) {
        const line = outBuf.slice(0, nl).trim();
        outBuf = outBuf.slice(nl + 1);
        const m = /^out_time_us=(\d+)$/.exec(line);
        if (m && durationSec > 0 && onProgress) {
          const now = Date.now();
          if (now - lastReport >= THROTTLE_MS) {
            lastReport = now;
            const pct = Math.min(100, (Number(m[1]) / 1e6 / durationSec) * 100);
            if (pct !== lastPct) { lastPct = pct; onProgress(pct); }
          }
        }
      }
    });
    proc.stderr.on('data', (d) => { buf += d.toString(); });
    proc.on('error', reject);
    proc.on('close', (code) => (code === 0 ? resolve(buf) : reject(new Error(`exit ${code}: ${buf.slice(-2000)}`))));
  });
}

export function probeRaw(input) {
  return runBin(ffprobeStatic.path, ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', input])
    .then((out) => JSON.parse(out));
}

// ---------------------------------------------------------------------------
// probeParsed: structured source metadata (video + audio) via ffprobe JSON
// ---------------------------------------------------------------------------
export function parseProbe(json) {
  const fmt = json.format || {};
  const vs = (json.streams || []).find((s) => s.codec_type === 'video');
  const as = (json.streams || []).find((s) => s.codec_type === 'audio');
  if (!vs) throw new Error('no video stream found');

  const width = vs.width || 0;
  const height = vs.height || 0;
  const cpar = `${vs.color_primaries || ''}/${vs.color_transfer || ''}/${vs.color_space || ''}`;
  const bitDepth = /p12le|p012?$/.test(vs.pix_fmt) ? 12 : /p10le|p010/.test(vs.pix_fmt) ? 10 : /p9/.test(vs.pix_fmt) ? 9 : 8;
  const fpsNum = vs.avg_frame_rate || vs.r_frame_rate || '';
  const fps = fpsNum && fpsNum !== '0/0' ? (() => { const [n, d] = fpsNum.split('/'); return d && Number(d) ? Number(n) / Number(d) : 0; })() : 0;
  const rangeTok = /^(tv|pc)\s*(?:,|$)/.exec(String(vs.color_range || ''))?.[1] ?? null;
  const colorRange = rangeTok ?? (/^yuvj/.test(vs.pix_fmt || '') ? 'pc' : 'unknown');
  const isHdr = bitDepth >= 10 && /smtpe2084|arib-std-b67|hlg/i.test(cpar) && /bt2020/.test(`${vs.color_primaries || ''} ${cpar}`);

  return {
    width,
    height,
    hasAudio: !!as,
    durationSec: Number(fmt.duration || vs.duration || 0),
    fps,
    pixFmt: vs.pix_fmt || '',
    bitDepth,
    primaries: vs.color_primaries || null,
    transfer: vs.color_transfer || null,
    colorRange,
    colorSpace: vs.color_space || null,
    isHdr,
    // rich audio spec
    audio: as ? {
      codec: as.codec_name || null,
      channels: as.channels ?? null,
      channelLayout: as.channel_layout || null,
      sampleRate: as.sample_rate ? Number(as.sample_rate) : null,
      bitrate: as.bit_rate ? Number(as.bit_rate) : null,
      language: as.tags?.language || null,
    } : null,
    // source-level
    container: fmt.format_name || null,
    sourceBitrate: fmt.bit_rate ? Number(fmt.bit_rate) : null,
    fileSize: null, // caller fills from statSync
    sha256: null, // caller fills
    videoCodec: vs.codec_name || null,
  };
}

export async function probeParsed(input) {
  const json = await probeRaw(input);
  const info = parseProbe(json);
  if (existsSync(input)) {
    info.fileSize = statSync(input).size;
  }
  return info;
}

// ---------------------------------------------------------------------------
// R2 helpers
// ---------------------------------------------------------------------------
export async function deletePrefix(r2, prefix) {
  const keys = [];
  let token;
  do {
    const r = await r2.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: prefix }));
    keys.push(...(r.Contents || []).map((o) => o.Key));
    token = r.IsTruncated ? r.NextContinuationToken : undefined;
  } while (token);
  if (keys.length) {
    await r2.send(new DeleteObjectsCommand({ Bucket: BUCKET, Delete: { Objects: keys.map((Key) => ({ Key })) } }));
  }
  return keys.length;
}

export async function listKeys(r2, prefix) {
  const keys = [];
  let token;
  do {
    const r = await r2.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: prefix }));
    keys.push(...(r.Contents || []).map((o) => o.Key));
    token = r.IsTruncated ? r.NextContinuationToken : undefined;
  } while (token);
  return keys;
}

const MIMES = {
  m3u8: 'application/vnd.apple.mpegurl',
  ts: 'video/mp2t',
  mp4: 'video/mp4',
  m4s: 'video/mp4',
  vtt: 'text/vtt',
};

export async function uploadFile(r2, key, localPath) {
  const size = statSync(localPath).size;
  const ext = key.split('.').pop();
  const cache = key.endsWith('.m3u8') ? 'public, max-age=60' : 'public, max-age=31536000, immutable';
  await r2.send(new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    Body: createReadStream(localPath),
    ContentLength: size,
    ContentType: MIMES[ext] || 'application/octet-stream',
    CacheControl: cache,
  }));
}

export async function uploadDir(r2, prefix, dir, concurrency = 4) {
  const files = [];
  const walk = (sub) => {
    for (const name of readdirSync(join(dir, sub))) {
      const abs = join(dir, sub, name);
      if (statSync(abs).isDirectory()) walk(join(sub, name));
      else files.push([`${prefix}/${sub ? sub + '/' : ''}${name}`, abs]);
    }
  };
  walk('');
  let idx = 0;
  const worker = async () => {
    while (idx < files.length) {
      const [key, abs] = files[idx++];
      await uploadFile(r2, key, abs);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, worker));
}

// ---------------------------------------------------------------------------
// codec strings from fMP4 init segments
// ---------------------------------------------------------------------------
function boxCodec(initPath, boxName, mapper) {
  const b = readFileSync(initPath);
  for (let i = 0; i < b.length - 8; i++) {
    if (b[i] === boxName.charCodeAt(0) && b[i + 1] === boxName.charCodeAt(1) &&
        b[i + 2] === boxName.charCodeAt(2) && b[i + 3] === boxName.charCodeAt(3)) {
      return mapper(b, i + 4);
    }
  }
  return null;
}

function avcCodec(initPath) {
  return boxCodec(initPath, 'avcC', (b, p) => {
    if (p + 4 > b.length) return null;
    const [profile, cons, lvl] = [b[p + 1], b[p + 2], b[p + 3]];
    return `avc1.${profile.toString(16).padStart(2, '0').toUpperCase()}${cons.toString(16).padStart(2, '0').toUpperCase()}${lvl.toString(16).padStart(2, '0').toUpperCase()}`;
  });
}

function hvcCodec(initPath) {
  return boxCodec(initPath, 'hvcC', (b, p) => {
    if (p + 13 > b.length) return null;
    const b1 = b[p + 1];
    const space = (b1 >> 6) & 0x03;
    const tier = (b1 >> 5) & 0x01;
    const profile = b1 & 0x1f;
    const compat = b.readUInt32BE(p + 2).toString(16).padStart(8, '0').toUpperCase();
    const level = b[p + 12];
    let cons = '';
    let last = 11;
    while (last >= 6 && b[p + last] === 0) last--;
    for (let i = 6; i <= last; i++) cons += b[p + i].toString(16).padStart(2, '0').toUpperCase();
    const spacePre = space === 1 ? 'A' : space === 2 ? 'B' : space === 3 ? 'C' : '';
    const lvl = level.toString(16).toUpperCase().padStart(2, '0');
    return `hvc1.${spacePre}${profile}.${compat}.${tier ? 'H' : 'L'}${lvl}${cons ? `.${cons}` : ''}`;
  });
}

function vp9Codec(h) {
  const level = h >= 2160 ? '51' : h >= 1080 ? '40' : h >= 720 ? '31' : h >= 480 ? '21' : '12';
  return `vp09.02.${level}.10.01`;
}

// ---------------------------------------------------------------------------
// encode + upload the full deliverable set (masters + ladder)
// ---------------------------------------------------------------------------
const SRC_RANGE_ENV = process.env.SRC_RANGE || '';

export function buildColorArgs(info) {
  const SRC_IS_FULL = SRC_RANGE_ENV === 'full' || info.colorRange === 'pc';
  const RANGE_SCALE = `scale=in_range=${SRC_IS_FULL ? 'full' : 'auto'}:out_range=limited:flags=lanczos`;
  const SDR_COLOR = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'limited'];
  const COLOR_ARGS = info.isHdr
    ? ['-colorspace', 'bt2020nc', '-color_primaries', 'bt2020', '-color_trc', /arib-std-b67|hlg/i.test(String(info.transfer)) ? 'arib-std-b67' : 'smpte2084', '-color_range', 'limited']
    : SDR_COLOR;
  return { SRC_IS_FULL, RANGE_SCALE, COLOR_ARGS };
}

/**
 * Transcode masters + HLS ladder for one film and upload to R2.
 * Returns { ladderMeta, videoUrl, masterHevcUrl, masterH264Url }.
 *
 * `onProgress` receives { phase, label, item, index, total, stagePct } where
 * phase ∈ encoding_masters | encoding_standard | encoding_hq | uploading and
 * stagePct is 0-100 within that phase.
 * `version` — when provided the build is STAGED under `staging/{filmId}/{version}/`
 * and nothing is written to the live `ladder/{filmId}` / `films/{filmId}*` keys.
 * Call swapStaged() afterwards to atomically-ish promote it (old assets stay
 * resolvable until the swap, so a live film is never left streamless).
 */
export async function transcode({ r2, info, filePath, filmId, ladderMode = true, onProgress, version = null }) {
  const emit = (ev) => { if (typeof onProgress === 'function') onProgress(ev); };
  const { SRC_IS_FULL, RANGE_SCALE, COLOR_ARGS } = buildColorArgs(info);
  const X265_PRESET = process.env.INGEST_PRESET || 'medium';
  const SKIP_VP9 = process.env.SKIP_VP9 === '1';
  const SKIP_4K = process.env.SKIP_4K === '1';
  const srcH = info.height || 1080;

  // versioned builds land under staging/… and swap to the live keys afterwards,
  // keeping an existing film's stream resolvable for the whole rebuild.
  const STAGED = version != null;
  const ladderDest = STAGED ? `staging/${filmId}/${version}/ladder` : `ladder/${filmId}`;
  const filmV = STAGED ? `staging/${filmId}/${version}/films` : 'films';

  const work = join(getWorkDir(), `ingest-${filmId}-${Date.now()}`);
  mkdirSync(work, { recursive: true });

  const audioFlags = info.hasAudio ? ['-map', '0:a:0'] : [];
  const audioOut = info.hasAudio ? ['-c:a', 'aac', '-b:a', '160k'] : ['-an'];

  try {
    // ---- 1) masters ----
    // 10-bit HEVC hvc1 = primary progressive master (films/<id>.mp4)
    const MASTERS_TOTAL = 2;
    emit({ phase: 'encoding_masters', label: 'Encoding masters', item: 'HEVC Master (10-bit)', index: 0, total: MASTERS_TOTAL, stagePct: 0 });
    const hevcPath = join(work, 'master-hevc.mp4');
    await ffmpegProgress(
      [
        '-y', '-i', filePath,
        '-map', '0:v:0', ...audioFlags,
        '-vf', `${RANGE_SCALE},format=yuv420p10le`,
        '-sws_flags', 'lanczos+accurate_rnd+full_chroma_int',
        '-sws_dither', 'ed',
        '-c:v', 'libx265', '-preset', X265_PRESET, '-crf', '19', '-pix_fmt', 'yuv420p10le', '-tag:v', 'hvc1',
        '-x265-params', 'log-level=error',
        ...COLOR_ARGS,
        ...audioOut,
        '-movflags', '+faststart',
        hevcPath,
      ],
      {
        durationSec: info.durationSec,
        onProgress: (p) => emit({ phase: 'encoding_masters', label: 'Encoding masters', item: 'HEVC Master (10-bit)', index: 0, total: MASTERS_TOTAL, stagePct: (p * 0.5) }),
      },
    );
    emit({ phase: 'encoding_masters', label: 'Encoding masters', item: 'HEVC Master (10-bit)', index: 0, total: MASTERS_TOTAL, stagePct: 50 });
    console.log('master hevc (10-bit) ok');

    // 8-bit H.264 Main = old-device fallback (films/<id>-h264.mp4)
    emit({ phase: 'encoding_masters', label: 'Encoding masters', item: 'H.264 Master (8-bit)', index: 1, total: MASTERS_TOTAL, stagePct: 50 });
    const h264Path = join(work, 'master-h264.mp4');
    await ffmpegProgress(
      [
        '-y', '-i', filePath,
        '-map', '0:v:0', ...audioFlags,
        '-vf', `${RANGE_SCALE},format=yuv420p`,
        '-sws_flags', 'lanczos+accurate_rnd+full_chroma_int',
        '-sws_dither', 'ed',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-profile:v', 'main',
        ...COLOR_ARGS,
        ...audioOut,
        '-movflags', '+faststart',
        h264Path,
      ],
      {
        durationSec: info.durationSec,
        onProgress: (p) => emit({ phase: 'encoding_masters', label: 'Encoding masters', item: 'H.264 Master (8-bit)', index: 1, total: MASTERS_TOTAL, stagePct: (50 + p * 0.5) }),
      },
    );
    emit({ phase: 'encoding_masters', label: 'Encoding masters', item: 'H.264 Master (8-bit)', index: 1, total: MASTERS_TOTAL, stagePct: 100 });
    console.log('master h264 (8-bit) ok');

    // ---- 2) ladder ----
    // Order: Standard (480p & 720p H.264) first, then the HQ 1080p/4K HEVC & VP9
    // rungs, so the wizard's stage labels ("480p & 720p — Standard" → "1080p &
    // 4K — HQ") match real encode order.
    const RUNG_SPECS = [
      { h: 720, codec: 'h264', pix: 'yuv420p', crf: 20 },
      { h: 480, codec: 'h264', pix: 'yuv420p', crf: 21 },
      ...(SKIP_4K ? [] : [
        { h: 2160, codec: 'hevc', pix: 'yuv420p10le', crf: 22 },
        ...(SKIP_VP9 ? [] : [{ h: 2160, codec: 'vp9', pix: 'yuv420p10le', crf: 26 }]),
      ]),
      { h: 1080, codec: 'hevc', pix: 'yuv420p10le', crf: 23 },
      ...(SKIP_VP9 ? [] : [{ h: 1080, codec: 'vp9', pix: 'yuv420p10le', crf: 26 }]),
    ];
    const rungs = ladderMode ? RUNG_SPECS.filter((r) => r.h <= srcH) : [];

    function encodeArgs(r) {
      const pf = r.pix;
      const vf = r.h >= srcH
        ? `${RANGE_SCALE},format=${pf}`
        : `scale=-2:${r.h}:flags=lanczos:in_range=${SRC_IS_FULL ? 'full' : 'auto'}:out_range=limited,format=${pf}`;
      const common = [
        '-y', '-i', filePath,
        '-map', '0:v:0', ...audioFlags,
        '-vf', vf,
        '-sws_flags', 'lanczos+accurate_rnd+full_chroma_int',
        '-sws_dither', 'ed',
        '-hls_time', '6', '-hls_playlist_type', 'vod',
        '-hls_segment_type', 'fmp4',
        '-hls_segment_filename', 'seg%04d.m4s',
        '-hls_fmp4_init_filename', 'init.mp4',
      ];
      if (r.codec === 'hevc') {
        return [
          ...common,
          '-c:v', 'libx265', '-preset', X265_PRESET, '-crf', String(r.crf), '-pix_fmt', pf, '-tag:v', 'hvc1',
          '-x265-params', 'log-level=error',
          ...COLOR_ARGS,
          ...(info.hasAudio ? ['-c:a', 'aac', '-b:a', '160k', '-ac', '2'] : ['-an']),
          'index.m3u8',
        ];
      }
      if (r.codec === 'vp9') {
        const tiles = r.h >= 1080 ? ['-tile-columns', r.h >= 2160 ? '5' : '3', '-tile-rows', r.h >= 2160 ? '2' : '1'] : [];
        return [
          ...common,
          '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', String(r.crf), '-deadline', 'good', '-cpu-used', '6', '-row-mt', '1', ...tiles, '-pix_fmt', pf,
          ...COLOR_ARGS,
          ...(info.hasAudio ? ['-c:a', 'aac', '-b:a', '160k', '-ac', '2'] : ['-an']),
          'index.m3u8',
        ];
      }
      return [
        ...common,
        '-c:v', 'libx264', '-preset', 'medium', '-crf', String(r.crf), '-pix_fmt', pf, '-profile:v', 'main',
        ...(info.hasAudio ? ['-c:a', 'aac', '-b:a', '160k', '-ac', '2'] : ['-an']),
        'index.m3u8',
      ];
    }

    const dirFor = (r) => `${r.h}p-${r.codec}`;
    const bitDepthOf = (r) => /10le/.test(r.pix) ? 10 : 8;

    const ladderMeta = [];
    if (rungs.length > 0) {
      const stdRungs = rungs.filter((r) => r.codec === 'h264');
      const hqRungs = rungs.filter((r) => r.codec !== 'h264');
      const STAGE_LABELS = {
        encoding_standard: 'Encoding 480p & 720p — Standard',
        encoding_hq: 'Encoding 1080p & 4K — HQ',
      };
      const phaseOf = (r) => (r.codec === 'h264' ? 'encoding_standard' : 'encoding_hq');

      for (const r of rungs) {
        const phase = phaseOf(r);
        const label = STAGE_LABELS[phase];
        const group = phase === 'encoding_standard' ? stdRungs : hqRungs;
        const idx = group.indexOf(r);
        const total = group.length;
        const item = `${r.h}p ${r.codec.toUpperCase()}`;
        const stageBase = (idx / total) * 100;
        emit({ phase, label, item, index: idx, total, stagePct: stageBase });

        const rungDir = join(work, 'ladder', dirFor(r));
        mkdirSync(rungDir, { recursive: true });
        console.log(`encoding ${r.h}p-${r.codec} (${r.pix}, crf ${r.crf})...`);
        await ffmpegProgress(encodeArgs(r), {
          cwd: rungDir,
          durationSec: info.durationSec,
          onProgress: (p) => emit({ phase, label, item, index: idx, total, stagePct: stageBase + (p / total) }),
        });
        emit({ phase, label, item, index: idx, total, stagePct: ((idx + 1) / total) * 100 });
        const bytes = readdirSync(rungDir)
          .filter((n) => n.endsWith('.mp4') || n.endsWith('.m4s'))
          .reduce((sum, n) => sum + statSync(join(rungDir, n)).size, 0);
        const bandwidth = Math.ceil((bytes * 8) / Math.max(info.durationSec, 0.1));
        const initPath = join(rungDir, 'init.mp4');
        const codecString =
          r.codec === 'avc1' || r.codec === 'h264' ? avcCodec(initPath) :
          r.codec === 'hevc' ? hvcCodec(initPath) :
          vp9Codec(r.h);
        ladderMeta.push({ h: r.h, codec: r.codec, bitDepth: bitDepthOf(r), bandwidth, codecString });
        console.log(`  ${r.h}p-${r.codec} done: ${(bytes / 1e6).toFixed(1)}MB, ~${(bandwidth / 1e6).toFixed(1)}Mbps, codecs="${codecString}"`);
      }

      const masterLines = ['#EXTM3U', '#EXT-X-VERSION:4'];
      for (const r of rungs) {
        const meta = ladderMeta.find((m) => m.h === r.h && m.codec === r.codec);
        const codecs = `${meta.codecString}${info.hasAudio ? ',mp4a.40.2' : ''}`;
        const rungW = Math.round(((info.width || 3840) * r.h) / Math.max(info.height || 1080, 1) / 2) * 2;
        let line = `#EXT-X-STREAM-INF:BANDWIDTH=${meta.bandwidth},AVERAGE-BANDWIDTH=${Math.round(meta.bandwidth * 0.85)}`;
        line += `,RESOLUTION=${rungW}x${r.h},FRAME-RATE=${Math.round(info.fps || 25)}`;
        if (info.isHdr) line += ',VIDEO-RANGE=PQ';
        line += `,CODECS="${codecs}"`;
        masterLines.push(line, `${dirFor(r)}/index.m3u8`);
      }
      const masterPath = join(work, 'ladder', 'master.m3u8');
      writeFileSync(masterPath, masterLines.join('\n') + '\n');
      emit({ phase: 'uploading', label: 'Uploading to CDN', item: 'HLS ladder', index: 0, total: rungs.length > 0 ? 3 : 2, stagePct: rungs.length > 0 ? 0 : 0 });
      await uploadDir(r2, ladderDest, join(work, 'ladder'));
      emit({ phase: 'uploading', label: 'Uploading to CDN', item: 'HLS ladder', index: 0, total: 3, stagePct: 100 / 3 });
      console.log(`ladder uploaded (${rungs.length} rungs)`);
    }

    // ---- 3) upload masters ----
    const mp4Key = `${filmV}/${filmId}.mp4`;
    const h264Key = `${filmV}/${filmId}-h264.mp4`;
    if (rungs.length === 0) emit({ phase: 'uploading', label: 'Uploading to CDN', item: 'HEVC Master', index: 0, total: 2, stagePct: 0 });
    await uploadFile(r2, mp4Key, hevcPath);
    emit({ phase: 'uploading', label: 'Uploading to CDN', item: 'HEVC Master', index: 0, total: rungs.length > 0 ? 3 : 2, stagePct: rungs.length > 0 ? 200 / 3 : 50 });
    console.log(`uploaded ${mp4Key} (${(statSync(hevcPath).size / 1e6).toFixed(1)}MB)`);
    await uploadFile(r2, h264Key, h264Path);
    emit({ phase: 'uploading', label: 'Uploading to CDN', item: 'H.264 Master', index: 0, total: rungs.length > 0 ? 3 : 2, stagePct: 100 });
    console.log(`uploaded ${h264Key} (${(statSync(h264Path).size / 1e6).toFixed(1)}MB)`);

    const masterKey = `${ladderDest}/master.m3u8`;
    const videoUrl = rungs.length > 0
      ? `${PUBLIC_BASE}/ladder/${filmId}/master.m3u8`
      : `${PUBLIC_BASE}/films/${filmId}.mp4`;
    return {
      ladderMeta,
      videoUrl,
      masterHevcUrl: `${PUBLIC_BASE}/films/${filmId}.mp4`,
      masterH264Url: `${PUBLIC_BASE}/films/${filmId}-h264.mp4`,
    };
  } finally {
    try { rmSync(work, { recursive: true, force: true }); } catch { /* win32 best-effort */ }
  }
}

// ---------------------------------------------------------------------------
// staged -> live promotion (no-downtime re-encode)
// ---------------------------------------------------------------------------
export async function copyObject(r2, fromKey, toKey) {
  await r2.send(new CopyObjectCommand({ Bucket: BUCKET, CopySource: `${BUCKET}/${fromKey}`, Key: toKey }));
}

/**
 * Move a versioned staging build (`staging/{filmId}/{version}/…`) onto the live
 * keys used by the app (`ladder/{filmId}/…`, `films/{filmId}*.mp4`).
 *
 * Ordering matters for zero-ish downtime:
 *   1. rung files (init + segments) are copied first — keys overlap the old
 *      build, and each PUT is atomic, so old index files keep resolving.
 *   2. each rung's index.m3u8 is copied LAST within that rung directory.
 *   3. the top-level master.m3u8 is copied last of all — readers of the old
 *      master keep resolving until the very end.
 *   4. stale keys from a previous build that are no longer referenced are
 *      garbage-collected.
 *   5. the staging prefix is deleted.
 */
export async function swapStaged(r2, filmId, version) {
  const stagePrefix = `staging/${filmId}/${version}/`;
  const staged = await listKeys(r2, stagePrefix);
  if (!staged.length) throw new Error(`swapStaged: nothing staged under ${stagePrefix}`);

  const liveLadderKeys = new Set();
  const rungDirs = new Set();

  // 1-2) rungs: segments/init first, index.m3u8 last per directory
  for (const key of staged) {
    const suffix = key.slice(stagePrefix.length);
    if (suffix.startsWith('ladder/') && !suffix.endsWith('/master.m3u8')) {
      const rel = suffix.slice('ladder/'.length);
      const slash = rel.lastIndexOf('/');
      const dir = slash >= 0 ? rel.slice(0, slash) : null;
      if (dir) rungDirs.add(dir);
    }
  }
  for (const dir of rungDirs) {
    const files = staged
      .map((k) => k.slice(stagePrefix.length))
      .filter((s) => s.startsWith(`ladder/${dir}/`))
      .sort();
    const nonMaster = files.filter((s) => !s.endsWith('/index.m3u8'));
    for (const s of nonMaster) {
      await copyObject(r2, `${stagePrefix}${s}`, `ladder/${filmId}/${s.slice('ladder/'.length)}`);
      liveLadderKeys.add(`ladder/${filmId}/${s.slice('ladder/'.length)}`);
    }
    for (const s of files.filter((f) => f.endsWith('/index.m3u8'))) {
      await copyObject(r2, `${stagePrefix}${s}`, `ladder/${filmId}/${s.slice('ladder/'.length)}`);
      liveLadderKeys.add(`ladder/${filmId}/${s.slice('ladder/'.length)}`);
    }
  }

  // ladder master last
  const stagedMaster = staged.find((k) => k.slice(stagePrefix.length) === 'ladder/master.m3u8');
  if (stagedMaster) {
    await copyObject(r2, stagedMaster, `ladder/${filmId}/master.m3u8`);
    liveLadderKeys.add(`ladder/${filmId}/master.m3u8`);
  }

  // 3) masters
  const masterMoves = [
    ['films', `${filmId}.mp4`],
    ['films', `${filmId}-h264.mp4`],
  ];
  for (const [sub, name] of masterMoves) {
    const from = `${stagePrefix}${sub}/${name}`;
    if (staged.includes(from)) {
      await copyObject(r2, from, `films/${name}`);
    }
  }

  // 4) GC stale ladder keys (previous builds' leftovers)
  const livePrefix = `ladder/${filmId}/`;
  const existing = await listKeys(r2, livePrefix);
  const stale = existing.filter((k) => !liveLadderKeys.has(k));
  if (stale.length) {
    await r2.send(new DeleteObjectsCommand({ Bucket: BUCKET, Delete: { Objects: stale.map((Key) => ({ Key })) } }));
    console.log(`swapStaged: GC'd ${stale.length} stale ladder keys`);
  }

  // 5) drop staging
  await deletePrefix(r2, stagePrefix);
  return { liveLadderKeys };
}

// ---------------------------------------------------------------------------
// film_assets + films wiring
// ---------------------------------------------------------------------------
export async function writeSourceAsset(supabase, filmId, info) {
  const { error } = await supabase.from('film_assets').insert({
    film_id: filmId,
    kind: 'source',
    codec: info.videoCodec,
    bit_depth: info.bitDepth,
    width: info.width,
    height: info.height,
    fps: info.fps || null,
    bitrate_kbps: info.sourceBitrate ? Math.round(info.sourceBitrate / 1000) : null,
    pix_fmt: info.pixFmt || null,
    color_primaries: info.primaries,
    color_transfer: info.transfer,
    color_space: info.colorSpace,
    color_range: info.colorRange,
    hdr: info.isHdr,
    audio_codec: info.audio?.codec || null,
    audio_channels: info.audio?.channels ?? null,
    audio_sample_rate: info.audio?.sampleRate ?? null,
    audio_bitrate_kbps: info.audio?.bitrate ? Math.round(info.audio.bitrate / 1000) : null,
    container: info.container,
    duration_sec: info.durationSec || null,
    file_size: info.fileSize ?? null,
    sha256: info.sha256 ?? null,
  });
  if (error) console.error(`film_assets source insert failed: ${error.message}`);
}

export async function writeRungAssets(supabase, filmId, ladderMeta) {
  if (!ladderMeta.length) return;
  const rows = ladderMeta.map((m) => ({
    film_id: filmId,
    kind: 'rung',
    codec: m.codec,
    bit_depth: m.bitDepth,
    width: Math.round(((m.height || 1080) * 16) / 9 / 2) * 2,
    height: m.h,
    bitrate_kbps: Math.round(m.bandwidth / 1000),
    url: `${PUBLIC_BASE}/ladder/${filmId}/${m.h}p-${m.codec}/index.m3u8`,
    metadata: { codecString: m.codecString },
  }));
  const { error } = await supabase.from('film_assets').insert(rows);
  if (error) console.error(`film_assets rung insert failed: ${error.message}`);
}

export async function wireFilm(supabase, filmId, { info, videoUrl, masterHevcUrl, masterH264Url, ladderMeta, title, extraMeta = {} }) {
  const srcH = info.height || 1080;
  let metadata = {};
  try {
    const { data: cur } = await supabase.from('films').select('metadata').eq('id', filmId).single();
    metadata = (cur?.metadata && typeof cur.metadata === 'object') ? cur.metadata : {};
  } catch { /* noop */ }
  if (Array.isArray(ladderMeta) && ladderMeta.length > 0) metadata.ladder = ladderMeta;
  metadata.master_hevc = masterHevcUrl;
  metadata.master_h264 = masterH264Url;
  if (info.isHdr) metadata.hdr = true;
  if (info.audio) metadata.audio = info.audio;
  Object.assign(metadata, extraMeta);

  const runtimeMinutes = Math.round(info.durationSec / 60);
  const { error } = await supabase
    .from('films')
    .update({
      video_url: videoUrl,
      runtime: runtimeMinutes > 0 ? runtimeMinutes : null,
      title,
      resolution: info.isHdr ? '4K HDR' : srcH >= 2160 ? '4K' : srcH >= 1080 ? 'HD' : 'SD',
      audio: info.hasAudio ? (info.audio?.channels && info.audio.channels > 2 ? 'Surround' : 'Stereo') : null,
      metadata,
    })
    .eq('id', filmId);
  if (error) throw new Error(`film update failed: ${error.message}`);
}
