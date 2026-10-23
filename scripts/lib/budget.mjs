// Budget validation helpers for the multi-stage transcode pipeline
// Spec: Stage 0 §0.5

import { PRESETS, EFFECTIVE_CAP_BYTES, CONTAINER_OVERHEAD, ALLOW_AUTO_DOWNGRADE } from './presets.mjs';

/**
 * Project estimated output size for a given preset (spec 0.5)
 *
 * @param {string} preset - 'premium' | 'standard' | 'compact'
 * @param {object} sourceMeta - { height, duration_sec, audio_channels }
 * @returns {number} Projected bytes
 */
export function projectBytes(preset, sourceMeta) {
  const presetDef = PRESETS[preset.toUpperCase()];
  if (!presetDef) throw new Error(`Unknown preset: ${preset}`);

  const { height: sourceHeight, duration_sec: durationSec, audio_channels: audioChannels } = sourceMeta;

  let totalBitrate = 0; // bits per second

  // Sum eligible video rungs (never upscale)
  for (const [rungName, spec] of Object.entries(presetDef.video)) {
    const targetHeight = rungName.startsWith('4k') ? 2160 : parseInt(rungName);
    if (sourceHeight >= targetHeight) {
      totalBitrate += spec.bitrate_mbps * 1e6; // Mbps to bps
    }
  }

  // Sum audio tracks
  totalBitrate += presetDef.audio.primary.bitrate_kbps * 1000; // kbps to bps

  if (presetDef.audio.surround && audioChannels >= 6) {
    totalBitrate += presetDef.audio.surround.bitrate_kbps * 1000;
  }

  // Duration * bitrate / 8 (bits to bytes) * overhead
  const projectedBytes = Math.ceil(durationSec * (totalBitrate / 8) * CONTAINER_OVERHEAD);

  return projectedBytes;
}

/**
 * Select the best-fit preset based on budget and source metadata (spec 0.5)
 *
 * @param {object} supabase - Supabase client
 * @param {object} job - transcode_jobs row
 * @param {object} sourceMeta - { height, duration_sec, audio_channels }
 * @returns {object} { selected, downgraded, rejected, estimated_bytes, decision }
 */
export async function selectPreset(supabase, job, sourceMeta) {
  // Read current budget
  const { data: budget } = await supabase.from('storage_budget').select('used_bytes').eq('id', 1).single();
  const usedBytes = budget?.used_bytes || 0;
  const remaining = EFFECTIVE_CAP_BYTES - usedBytes;

  const requested = job.requested_preset || 'premium';

  // Project all three presets
  const projected = {
    premium: projectBytes('premium', sourceMeta),
    standard: projectBytes('standard', sourceMeta),
    compact: projectBytes('compact', sourceMeta),
  };

  // First-fit algorithm (spec 0.5 step 4)
  let firstFit = null;
  for (const preset of ['premium', 'standard', 'compact']) {
    if (projected[preset] <= remaining) {
      firstFit = preset;
      break;
    }
  }

  // No preset fits (spec 0.5 step 5)
  if (!firstFit) {
    return {
      selected: null,
      rejected: true,
      decision: {
        requested_preset: requested,
        selected_preset: null,
        reason: 'no preset fits remaining budget',
        projected_bytes: projected,
        remaining_budget_bytes: remaining,
        decided_at: new Date().toISOString(),
      },
    };
  }

  // Check if downgrade required (spec 0.5 steps 6-7)
  const PRESET_ORDER = ['premium', 'standard', 'compact'];
  const requestedIdx = PRESET_ORDER.indexOf(requested);
  const firstFitIdx = PRESET_ORDER.indexOf(firstFit);
  const downgraded = firstFitIdx > requestedIdx; // lower quality = higher index

  if (downgraded && !ALLOW_AUTO_DOWNGRADE) {
    // Manual review required (spec 0.5 step 7, ALLOW_AUTO_DOWNGRADE = false)
    return {
      selected: firstFit,
      downgraded: true,
      pending_review: true,
      estimated_bytes: projected[firstFit],
      decision: {
        requested_preset: requested,
        selected_preset: null,
        suggested_preset: firstFit,
        auto_downgraded: false,
        reason: `${requested} projected ${(projected[requested] / 1e9).toFixed(1)}GB exceeds remaining budget of ${(remaining / 1e9).toFixed(1)}GB`,
        projected_bytes: projected,
        remaining_budget_bytes: remaining,
        decided_at: new Date().toISOString(),
      },
    };
  }

  // Success (either no downgrade, or auto-downgrade enabled)
  return {
    selected: firstFit,
    downgraded,
    estimated_bytes: projected[firstFit],
    decision: {
      requested_preset: requested,
      selected_preset: firstFit,
      auto_downgraded: downgraded && ALLOW_AUTO_DOWNGRADE,
      reason: downgraded
        ? `${requested} projected ${(projected[requested] / 1e9).toFixed(1)}GB exceeds remaining budget of ${(remaining / 1e9).toFixed(1)}GB — auto-downgraded to ${firstFit}`
        : 'fits budget',
      projected_bytes: projected,
      remaining_budget_bytes: remaining,
      decided_at: new Date().toISOString(),
    },
  };
}

/**
 * Legacy non-atomic increment. Stage 4 now uses
 * finalize_transcode_stage4 (migration 00046); do not use for new packaging.
 */
export async function incrementBudget(supabase, actualBytes) {
  const { data: budget } = await supabase.from('storage_budget').select('used_bytes').eq('id', 1).single();
  const newUsed = (budget?.used_bytes || 0) + actualBytes;

  await supabase.from('storage_budget').update({
    used_bytes: newUsed,
    updated_at: new Date().toISOString(),
  }).eq('id', 1);

  console.log(`[budget] incremented: +${(actualBytes / 1e9).toFixed(2)}GB → ${(newUsed / 1e9).toFixed(2)}GB used`);
}

/**
 * Decrement storage budget when deleting film assets (spec 0.5)
 */
export async function decrementBudget(supabase, deletedBytes) {
  const { data: budget } = await supabase.from('storage_budget').select('used_bytes').eq('id', 1).single();
  const newUsed = Math.max(0, (budget?.used_bytes || 0) - deletedBytes);

  await supabase.from('storage_budget').update({
    used_bytes: newUsed,
    updated_at: new Date().toISOString(),
  }).eq('id', 1);

  console.log(`[budget] decremented: -${(deletedBytes / 1e9).toFixed(2)}GB → ${(newUsed / 1e9).toFixed(2)}GB used`);
}
