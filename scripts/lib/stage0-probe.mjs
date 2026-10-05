// Stage 0: Probe & Budget Check
// Spec: Stage 0 (all sections)
// Extracts metadata, populates detail page fields, selects preset, validates budget

import { probeRaw } from './ingest-core.mjs';
import { selectPreset } from './budget.mjs';

/**
 * Validate upload source format before probe (rejects problematic sources early)
 */
function validateUploadSource(probeJson) {
  const ALLOWED_CONTAINERS = new Set(['mov', 'mp4', 'matroska', 'mxf']);
  const BANNED_CODECS = new Set(['wmv1', 'wmv2', 'wmv3', 'rv30', 'rv40', 'flv1', 'h263']);
  
  const fmt = probeJson.format || {};
  const vs = (probeJson.streams || []).find(s => s.codec_type === 'video');
  
  if (!vs) throw new Error('No video stream found');
  
  // Container check
  const formatNames = String(fmt.format_name || '').toLowerCase().split(',');
  const container = formatNames[0] || '';
  if (!ALLOWED_CONTAINERS.has(container) && !formatNames.some(n => ALLOWED_CONTAINERS.has(n))) {
    throw new Error(`Unsupported container: ${container}. Upload ProRes/DNxHR (MOV/MXF) or high-quality MP4/MKV.`);
  }
  
  // Codec check
  const codec = String(vs.codec_name || '').toLowerCase();
  if (BANNED_CODECS.has(codec)) {
    throw new Error(`Codec ${codec} not accepted — already-compressed consumer formats can't reach the platform's quality tier.`);
  }
  
  // VFR check (breaks GOP math in Stage 1/2)
  const avgFps = vs.avg_frame_rate || '';
  const rFps = vs.r_frame_rate || '';
  if (avgFps && rFps && avgFps !== rFps) {
    console.warn(`[stage0-validate] VFR source detected (avg_frame_rate=${avgFps}, r_frame_rate=${rFps}) — may cause segment misalignment`);
  }
  
  // Resolution floor (can't reach HQ tier below 1080p)
  const height = vs.height || 0;
  if (height < 1080) {
    throw new Error(`Source resolution ${height}p is below the 1080p minimum — the platform's quality tier requires at least Full HD.`);
  }
  
  // Bitrate floor (guards against already-compressed sources)
  // Only enforce if bitrate is actually reported (some containers don't expose it)
  const bitrate = Number(fmt.bit_rate || vs.bit_rate || 0);
  if (bitrate > 0) {
    const fpsVal = avgFps ? eval(avgFps) : 24; // eslint-disable-line no-eval
    const pixels = (vs.width || 1920) * height * fpsVal;
    const bitsPerPixel = bitrate / pixels;
    if (bitsPerPixel < 0.08) {
      console.warn(`[stage0-validate] Low bitrate detected: ${(bitrate/1e6).toFixed(1)} Mbps (${bitsPerPixel.toFixed(3)} bits/pixel) — source may already be compressed`);
    }
  }
}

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

  // Transfer characteristic — some sources (notably certain ProRes/DaVinci
  // Resolve exports) omit this tag even when primaries/space are fully
  // specified as bt709. Passing an empty transfer through to Stage 2 means
  // ffmpeg's -color_trc and x265's transfer= param get an undefined value,
  // producing incorrect color signaling on the encoded output — this is the
  // root cause behind the "blacks too bright, grey introduced" bug. If
  // primaries and space both explicitly say bt709, transfer is bt709 too by
  // real-world convention — infer it rather than pass it through blank.
  // Anything else missing is genuinely ambiguous and should stop the job
  // rather than guess.
  let transfer = vs.color_transfer || '';
  let transferInferred = false;
  if (!transfer && vs.color_primaries === 'bt709' && vs.color_space === 'bt709') {
    transfer = 'bt709';
    transferInferred = true;
    console.warn(`[stage0-probe] color_transfer missing on source; inferred bt709 from primaries+space`);
  }
  if (!transfer) {
    throw new Error('Cannot determine color transfer characteristic — primaries/space ambiguous or missing');
  }

  // HDR detection (spec 0.3)
  const hdrFormat =
    transfer === 'smpte2084' ? 'hdr10' :
    transfer === 'arib-std-b67' ? 'hlg' : 'sdr';

  // Resolution label (spec 0.3)
  const resolutionLabel =
    height >= 2000 ? '4K UHD' :
    height >= 1000 ? '1080p HD' :
    height >= 700 ? '720p HD' : 'SD';

  // Audio label (spec 0.3) — primary stream (default-flagged or first)
  const audioChannels = as?.channels || 0;
  const audioLabel =
    audioChannels === 1 ? 'Mono' :
    audioChannels === 2 ? 'Stereo' :
    audioChannels === 6 ? '5.1 Surround' :
    audioChannels === 8 ? '7.1 Surround' : 'Stereo';

  // Aspect ratio (spec 0.3)
  const aspectRatio = width && height ? `${(width / height).toFixed(2)}:1` : null;

  // All audio streams — the player can switch between them, and Stage 3 keeps
  // every one (not just the primary). language == null means ffprobe found no
  // usable tag (or 'und'); the pipeline synthesizes a switch key later.
  const languageOf = (s) => {
    const t = s.tags || {};
    const lang = String(t.language || '').trim().toLowerCase();
    return lang && lang !== 'und' ? lang : null;
  };
  const audio_tracks = audioStreams.map((s, i) => ({
    index: i,
    codec: s.codec_name || null,
    channels: s.channels || 0,
    channel_layout: s.channel_layout || null,
    sample_rate: s.sample_rate ? Number(s.sample_rate) : null,
    bitrate_kbps: s.bit_rate ? Math.round(Number(s.bit_rate) / 1000) : null,
    language: languageOf(s),
    title: (s.tags || {}).title || null,
    default: s.disposition?.default === 1,
  }));

  // All embedded subtitle streams — Stage 3 extracts text-capable ones to
  // WebVTT and Stage 4 packages them as selectable text tracks (never burned in).
  const subtitleStreams = (json.streams || []).filter(s => s.codec_type === 'subtitle');

  // Chapters from the source container (MKV timecodes etc.).
  const chapters = (json.chapters || []).map(function (c) {
    return { start_sec: Number(c.start_time) || 0, end_sec: Number(c.end_time) || 0, title: String((c.tags || {}).title || '').trim() };
  }).filter(function (c) { return c.end_sec > c.start_sec; });
  const subtitle_tracks = subtitleStreams.map((s, i) => ({
    index: i,
    codec: s.codec_name || null,
    language: languageOf(s),
    title: (s.tags || {}).title || null,
    default: s.disposition?.default === 1,
    forced: s.disposition?.forced === 1,
  }));

  return {
    width,
    height,
    duration_sec: Number(fmt.duration || vs.duration || 0),
    fps,
    pix_fmt: vs.pix_fmt || '',
    bit_depth: bitDepth,
    color_primaries: vs.color_primaries || null,
    color_transfer: transfer || null,
    color_transfer_inferred: transferInferred,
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
    hasAudio: audioChannels > 0,
    has_subtitles: subtitle_tracks.length > 0,
    chapters,
    audio_tracks,
    subtitle_tracks,
  };
}

/**
 * Run Stage 0: Probe source, populate film_assets, select preset, check budget
 * Spec: Stage 0 §0.2, 0.3, 0.4, 0.5, 0.9
 */
export async function runStage0(supabase, job, sourcePath) {
  console.log(`[stage0] job ${job.id}: probing ${sourcePath}`);

  try {
    // Run ffprobe (raw JSON — stage0's parseProbe expects the raw shape)
    const probeJson = await probeRaw(sourcePath);
    
    // Validate upload format before proceeding
    validateUploadSource(probeJson);
    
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
      audio_codec: sourceMeta.audio_codec,
      audio_label: sourceMeta.audio_label,
      // Full per-track lists drive Stage 3 (multi-audio retention + subtitle
      // extraction) and the wizard's ProbeReadout. No schema change needed —
      // film_assets.metadata is JSONB.
      metadata: {
        audio_tracks: sourceMeta.audio_tracks || [],
        subtitle_tracks: sourceMeta.subtitle_tracks || [],
        chapters: sourceMeta.chapters || [],
      },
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

    // Fetch film & creator role to determine if we bypass manual review
    const { data: filmObj } = await supabase.from('films').select('title, creator_id').eq('id', job.film_id).single();
    const creatorId = filmObj?.creator_id;
    let isCreatorRole = false;
    if (creatorId) {
      const { data: profile } = await supabase.from('profiles').select('is_creator').eq('id', creatorId).single();
      isCreatorRole = profile?.is_creator === true;
    }

    if (selection.pending_review && isCreatorRole) {
      // Force auto-downgrade for creators
      selection.pending_review = false;
      selection.decision.selected_preset = selection.selected;
      selection.decision.auto_downgraded = true;
      selection.decision.reason += ' (forced auto-downgrade for creator)';

      // Notify admins without blocking the transcode if notification delivery fails.
      const { error: notifyError } = await supabase.from('admin_notifications').insert({
        film_id: job.film_id,
        creator_id: creatorId,
        type: 'auto_downgrade',
        message: `Creator's film "${filmObj?.title || 'Unknown'}" was auto-downgraded from ${job.requested_preset} to ${selection.selected} due to budget limits.`,
      });
      if (notifyError) {
        console.error(`[stage0] admin notification insert failed: ${notifyError.message}`);
      }

      console.log(`[stage0] job ${job.id}: FORCED AUTO-DOWNGRADE for creator role (bypassed pending review)`);
    }

    // Handle pending review (spec 0.5 step 7, ALLOW_AUTO_DOWNGRADE = false)
    if (selection.pending_review) {
      await supabase.from('transcode_jobs').update({
        status: 'pending_manual_review',
        stage0_status: 'complete',
        suggested_preset: selection.selected,
        estimated_bytes: selection.estimated_bytes,
      }).eq('id', job.id);

      console.log(`[stage0] job ${job.id}: PENDING REVIEW � downgrade from ${job.requested_preset} to ${selection.selected} required`);
      console.log(`[stage0]   Set ALLOW_AUTO_DOWNGRADE=1 to enable automatic downgrade`);
      // Surface an actionable notification to admins so they can approve the
      // downgrade or wait for more storage (spec 0.5 step 7).
      const { error: reviewNotifyError } = await supabase.from('admin_notifications').insert({
        film_id: job.film_id,
        creator_id: creatorId,
        type: 'manual_review',
        message: `${filmObj?.title || 'Unknown'}: requested ${job.requested_preset} won't fit remaining storage. Approve downgrade to ${selection.selected} to continue, or wait for more storage.`,
      });
      if (reviewNotifyError) {
        console.error(`[stage0] review notification insert failed: ${reviewNotifyError.message}`);
      }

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

    // Surface chapters on the film row so the watch page can render them.
    if (Array.isArray(sourceMeta.chapters) && sourceMeta.chapters.length) {
      try {
        const { data: curFilm } = await supabase.from('films').select('metadata').eq('id', job.film_id).single();
        const fmeta = (curFilm?.metadata && typeof curFilm.metadata === 'object') ? { ...curFilm.metadata } : {};
        fmeta.chapters = sourceMeta.chapters;
        await supabase.from('films').update({ metadata: fmeta }).eq('id', job.film_id);
      } catch { /* best effort */ }
    }

    return { status: 'queued_for_encode', sourceMeta };

  } catch (err) {
    console.error(`[stage0] job ${job.id} FAILED: ${err.message}`);
    await supabase.from('transcode_jobs').update({
      status: 'failed_probe',
      stage0_status: 'failed',
      error: err.message,
    }).eq('id', job.id);

    throw err;
  }
}

