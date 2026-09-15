// Shared upload validation for film video files.
// Whitelists the containers/codecs the ingest pipeline can transcode, and
// rejects bad files before they reach storage or the worker.

export const MAX_VIDEO_BYTES = 20 * 1024 * 1024 * 1024; // 20GB

// Container whitelist (ffmpeg/ffprobe supported + pipeline-proven):
//   mp4/mov — ISO-BMFF (H.264 / HEVC / ProRes)
//   mkv     — Matroska (H.264 / HEVC / VP9, DTS/AC3/EAC3 audio, embedded subs)
export const ALLOWED_VIDEO_EXTS = new Set(['mkv', 'mov', 'mp4']);

export type VideoCheckResult =
  | { ok: true; ext: string; container: string }
  | { ok: false; error: string };

function extOf(name: string): string {
  return (name.split('.').pop() || '').toLowerCase();
}

/** Fast container sniff from file header (mp4/mov family + matroska/mkv). */
export function sniffContainer(bytes: ArrayBuffer | Uint8Array): string | null {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  // ISO-BMFF (MP4/MOV): size(4) + 'ftyp'(4) at offset 4
  if (buf.length >= 12 && buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) {
    return 'mp4';
  }
  // Matroska/MKV (and WebM, which we don't whitelist): EBML magic 0x1A 0x45 0xDF 0xA3
  if (buf.length >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return 'mkv';
  }
  return null;
}

export function validateVideoFile(file: { name: string; size: number }, header?: ArrayBuffer | Uint8Array): VideoCheckResult {
  const ext = extOf(file.name);
  if (!ALLOWED_VIDEO_EXTS.has(ext)) {
    return { ok: false, error: `Unsupported container .${ext || '(none)'}. Accepted: MKV, MOV, MP4.` };
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return { ok: false, error: 'File exceeds 20GB limit.' };
  }
  if (header) {
    const container = sniffContainer(header);
    if (!container) {
      return { ok: false, error: 'File does not look like a video (bad header).' };
    }
  }
  return { ok: true, ext, container: header ? (sniffContainer(header) || 'mkv') : 'mkv' };
}

export const VIDEO_ACCEPT = 'video/mp4,video/quicktime,video/x-matroska,.mp4,.mov,.mkv';
