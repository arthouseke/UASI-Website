// Preset definitions for the multi-stage transcode pipeline
// Spec: Stage 0 §0.4, Stage 1 §1.4, Stage 2 §2.4, Stage 3 §3.3

// ============================================================================
// Constants
// ============================================================================
export const SEGMENT_DURATION_SECONDS = 4; // Shared across all stages (1.4, 2.4)
export const EFFECTIVE_CAP_BYTES = 9 * 1024 ** 3; // 9 GiB effective cap (spec 0.5)
export const CONTAINER_OVERHEAD = 1.05; // 5% muxing overhead (spec 0.5)
export const ALLOW_AUTO_DOWNGRADE = process.env.ALLOW_AUTO_DOWNGRADE === '1'; // Env var override

// ============================================================================
// Preset Definitions (spec 0.4)
// ============================================================================

export const PRESETS = {
  PREMIUM: {
    name: 'premium',
    video: {
      '480p': {
        codec: 'h264',
        crf: 21,
        preset: 'medium',
        bitrate_mbps: 2.5,
        maxrate: '3750k', // VBV cap for compatibility tier
        bufsize: '7500k',
      },
      '720p': {
        codec: 'h264',
        crf: 20,
        preset: 'medium',
        bitrate_mbps: 4.5,
        maxrate: '6750k',
        bufsize: '13500k',
      },
      '1080p_hevc': {
        codec: 'hevc',
        crf: 18,
        preset: 'slow',
        bitrate_mbps: 18,
        bit_depth: 10,
      },
      '1080p_vp9': {
        codec: 'vp9',
        crf: 26,
        cpu_used: 2,
        bitrate_mbps: 16,
        bit_depth: 10,
      },
      '4k_hevc': {
        codec: 'hevc',
        crf: 18,
        preset: 'slow',
        bitrate_mbps: 65,
        bit_depth: 10,
      },
      '4k_vp9': {
        codec: 'vp9',
        crf: 26,
        cpu_used: 2,
        bitrate_mbps: 40,
        bit_depth: 10,
      },
    },
    audio: {
      primary: { codec: 'aac', bitrate_kbps: 256, channels: 2 },
      surround: { codec: 'aac', bitrate_kbps: 384, channels: 6 }, // 5.1
    },
  },

  STANDARD: {
    name: 'standard',
    video: {
      '480p': {
        codec: 'h264',
        crf: 21,
        preset: 'medium',
        bitrate_mbps: 2.5,
        maxrate: '3750k',
        bufsize: '7500k',
      },
      '720p': {
        codec: 'h264',
        crf: 20,
        preset: 'medium',
        bitrate_mbps: 4.5,
        maxrate: '6750k',
        bufsize: '13500k',
      },
      '1080p_hevc': {
        codec: 'hevc',
        crf: 18,
        preset: 'slow',
        bitrate_mbps: 18,
        bit_depth: 10,
      },
      '1080p_vp9': {
        codec: 'vp9',
        crf: 26,
        cpu_used: 2,
        bitrate_mbps: 16,
        bit_depth: 10,
      },
      // No 4K
    },
    audio: {
      primary: { codec: 'aac', bitrate_kbps: 256, channels: 2 },
      surround: { codec: 'aac', bitrate_kbps: 384, channels: 6 },
    },
  },

  COMPACT: {
    name: 'compact',
    video: {
      '480p': {
        codec: 'h264',
        crf: 21,
        preset: 'medium',
        bitrate_mbps: 2.5,
        maxrate: '3750k',
        bufsize: '7500k',
      },
      '720p': {
        codec: 'h264',
        crf: 20,
        preset: 'medium',
        bitrate_mbps: 4.5,
        maxrate: '6750k',
        bufsize: '13500k',
      },
      '1080p_hevc': {
        codec: 'hevc',
        crf: 18,
        preset: 'slow',
        bitrate_mbps: 13, // Lower than Premium/Standard
        bit_depth: 10,
      },
      // No VP9, no 4K
    },
    audio: {
      primary: { codec: 'aac', bitrate_kbps: 256, channels: 2 },
      // No 5.1 surround
    },
  },
};

// ============================================================================
// Helper: Get eligible rungs for a preset (spec 0.4 — never upscale rule)
// ============================================================================

/**
 * Returns only the video rungs eligible for encoding, filtered by source height.
 * A 1080p source never triggers 4K rungs, even in Premium preset.
 */
export function getEligibleVideoRungs(preset, sourceHeight) {
  const presetDef = PRESETS[preset.toUpperCase()];
  if (!presetDef) throw new Error(`Unknown preset: ${preset}`);

  const eligible = [];
  for (const [rungName, spec] of Object.entries(presetDef.video)) {
    const height = parseInt(rungName); // Extract numeric height (480, 720, 1080, 4k → 2160)
    const targetHeight = rungName.startsWith('4k') ? 2160 : height;

    if (sourceHeight >= targetHeight) {
      eligible.push({ name: rungName, height: targetHeight, ...spec });
    }
  }

  return eligible;
}

/**
 * Returns eligible audio tracks for a preset based on source channels.
 */
export function getEligibleAudioTracks(preset, sourceChannels) {
  const presetDef = PRESETS[preset.toUpperCase()];
  if (!presetDef) throw new Error(`Unknown preset: ${preset}`);

  const tracks = [];

  // Stereo always included
  tracks.push({ name: 'primary', ...presetDef.audio.primary });

  // 5.1 only if preset allows AND source has >= 6 channels
  if (presetDef.audio.surround && sourceChannels >= 6) {
    tracks.push({ name: '5.1', ...presetDef.audio.surround });
  }

  return tracks;
}
