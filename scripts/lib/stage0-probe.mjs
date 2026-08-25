// Stage 0: Probe & Budget Check
// Spec: Stage 0 (all sections)
// Extracts metadata, populates detail page fields, selects preset, validates budget

import { probe as ffprobeJson } from './ingest-core.mjs';
import { selectPreset } from './budget.mjs';

/**
 * Parse ffprobe JSON into structured source metadata (spec 0.3)
 */
function parseProbe(json) {
  const fmt = json.format || {};
  const vs = (json.streams || []).find(s => s.codec_type === 'video');
  const audioStreams = (json.streams || []).filter(s => s.codec_type === 'audio');

  // Primary audio: prefer default-flagged, else first audio stream
  const as = audioStreams.find(s => s.disposition?.default === 1) || audioStreams[0];

  if (!vs) throw new Error('no video stream found');

  const width = vs.width || 0;
  const height = vs.height || 0;
  const fpsStr = vs.avg_frame_rate || vs.r_frame_rate || '24/1';
  const [fpsNum, fpsDen] = fpsStr.split('/').map(Number);
  const fps = fpsDen && fpsDen !== 0 ? fpsNum / fpsDen : 24;

  const bitDepth = /p12le|p012?$/.test(vs.pix_fmt) ? 12 : /p10le|p010/.test(vs.pix_fmt) ? 10 : 8;

  // HDR detection (spec 0.3)
  const transfer = vs.color_transfer || '';
  const hdrFormat =
    transfer === 'smpte2084' ? 'hdr10' :
    transfer === 'arib-std-b67' ? 'hlg' : 'sdr';

  // Resolution label (spec 0.3)
  const resolutionLabel =
    height >= 2000 ? '4K UHD' :
    height >= 1000 ? '1080p HD' :
    height >= 700 ? '720p HD' : 'SD';

  // Audio label (spec 0.3)
  const audioChannels = as?.channels || 0;
  const audioLabel =
    audioChannels === 1 ? 'Mono' :
    audioChannels === 2 ? 'Stereo' :
    audioChannels === 6 ? '5.1 Surround' :
    audioChannels === 8 ? '7.1 Surround' : 'Stereo';

  // Aspect ratio (spec 0.3)
  const aspectRatio = width && height ? `${(width / height).toFixed(2)}:1` : null;

  return {
    width,
    height,
    duration_sec: Number(fmt.duration || vs.duration || 0),
    fps,
    pix_fmt: vs.pix_fmt || '',
    bit_depth: bitDepth,
    color_primaries: vs.color_primaries || null,
    color_transfer: transfer || null,
    color_space: vs.color_space || null,
    color_range: vs.color_range || null,
    hdr_format: hdrFormat,
    source_bitrate_kbps: fmt.bit_rate ? Math.round(Number(fmt.bit_rate) / 1000) : null,

    // Audio
    audio_channels: audioChannels,
    audio_channel_layout: as?.channel_layout || null,
    audio_codec: as?.codec_name || null,
    audio_sample_rate: as?.sample_rate ? Number(as.sample_rate) : null,
    audio_bitrate_kbps: as?.bit_rate ? Math.round(Number(as.bit_rate) / 1000) : null,

    // Display fields
    resolution_label: resolutionLabel,
    audio_label: audioLabel,
    aspect_ratio: aspectRatio,
  };
}

/**
 * Run Stage 0: Probe source, populate film_assets, select preset, check budget
 * Spec: Stage 0 §0.2, 0.3, 0.4, 0.5, 0.9
 */
export async function runStage0(supabase, job, sourcePath) {
  console.log(`[stage0] job ${job.id}: probing ${sourcePath}`);

  try {
    // Run ffprobe
    const probeJson = await ffprobeJson(sourcePath);
    const sourceMeta = parseProbe(probeJson);

    console.log(`[stage0] job ${job.id}: ${sourceMeta.width}x${sourceMeta.height}, ${sourceMeta.duration_sec.toFixed(1)}s, ${sourceMeta.hdr_format}, ${sourceMeta.audio_channels}ch`);

    // Store raw probe JSON (spec 0.2)
    await supabase.from('transcode_jobs').update({
      probe_metadata: probeJson,
    }).eq('id', job.id);

    // Write film_assets row (spec 0.4)
    const { error: assetError } = await supabase.from('film_assets').insert({
      film_id: job.film_id,
      kind: 'source',
      source_width: sourceMeta.width,
      source_height: sourceMeta.height,
      resolution_label: sourceMeta.resolution_label,
      runtime_seconds: sourceMeta.duration_sec,
      aspect_ratio: sourceMeta.aspect_ratio,
      frame_rate: sourceMeta.fps,
      pix_fmt: sourceMeta.pix_fmt,
      source_bit_depth: sourceMeta.bit_depth,
      color_primaries: sourceMeta.color_primaries,
      color_transfer: sourceMeta.color_transfer,
      color_space: sourceMeta.color_space,
      hdr_format: sourceMeta.hdr_format,
      source_bitrate_kbps: sourceMeta.source_bitrate_kbps,
      audio_channels: sourceMeta.audio_channels,
      audio_channel_layout: sourceMeta.audio_channel_layout,
      audio_label: sourceMeta.audio_label,
    });

    if (assetError) {
      console.error(`[stage0] film_assets insert failed: ${assetError.message}`);
      throw assetError;
    }

    // Budget check & preset selection (spec 0.5)
    const selection = await selectPreset(supabase, job, sourceMeta);

    // Handle rejection (spec 0.5 step 5)
    if (selection.rejected) {
      await supabase.from('transcode_jobs').update({
        status: 'rejected_budget',
        stage0_status: 'complete',
        estimated_bytes: null,
        selected_preset: null,
      }).eq('id', job.id);

      console.log(`[stage0] job ${job.id}: REJECTED — no preset fits budget`);
      console.log(`[stage0]   Projected: Premium ${(selection.decision.projected_bytes.premium / 1e9).toFixed(2)}GB, Standard ${(selection.decision.projected_bytes.standard / 1e9).toFixed(2)}GB, Compact ${(selection.decision.projected_bytes.compact / 1e9).toFixed(2)}GB`);
      console.log(`[stage0]   Remaining: ${(selection.decision.remaining_budget_bytes / 1e9).toFixed(2)}GB`);
      return { status: 'rejected_budget' };
    }

    // Handle pending review (spec 0.5 step 7, ALLOW_AUTO_DOWNGRADE = false)
    if (selection.pending_review) {
      await supabase.from('transcode_jobs').update({
        status: 'pending_manual_review',
        stage0_status: 'complete',
        suggested_preset: selection.selected,
        estimated_bytes: selection.estimated_bytes,
      }).eq('id', job.id);

      console.log(`[stage0] job ${job.id}: PENDING REVIEW — downgrade from ${job.requested_preset} to ${selection.selected} required`);
      console.log(`[stage0]   Set ALLOW_AUTO_DOWNGRADE=1 to enable automatic downgrade`);
      return { status: 'pending_manual_review' };
    }

    // Success — advance to encoding (spec 0.5 step 9)
    await supabase.from('transcode_jobs').update({
      status: 'queued_for_encode',
      stage0_status: 'complete',
      selected_preset: selection.selected,
      estimated_bytes: selection.estimated_bytes,
    }).eq('id', job.id);

    // Update film_assets with preset decision
    await supabase.from('film_assets').update({
      encode_preset: selection.selected,
      preset_downgraded: selection.downgraded,
      preset_decision: selection.decision,
    }).eq('film_id', job.film_id).eq('kind', 'source');

    console.log(`[stage0] job ${job.id}: COMPLETE — preset ${selection.selected}, estimated ${(selection.estimated_bytes / 1e9).toFixed(2)}GB`);
    if (selection.downgraded) {
      console.log(`[stage0]   AUTO-DOWNGRADED from ${job.requested_preset}`);
    }

    return { status: 'queued_for_encode', sourceMeta };

  } catch (err) {
    console.error(`[stage0] job ${job.id} FAILED: ${err.message}`);
    await supabase.from('transcode_jobs').update({
      status: 'failed_stage0',
      stage0_status: 'failed',
      error: err.message,
    }).eq('id', job.id);

    throw err;
  }
}
