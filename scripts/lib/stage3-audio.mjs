// Stage 3: Audio Ladder Encode (stereo + 5.1/7.1 where applicable) +
// Embedded-Subtitle Extraction (WebVTT, never burned in)
// Every source audio stream is retained as its own track so the player can
// switch between them; text-based embedded subtitles are extracted to VTT.

import { ffmpeg } from './ingest-core.mjs';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';

// ISO 639 → display labels for the player's audio/subtitle switchers.
const LANG_NAMES = {
  en: 'English', eng: 'English', es: 'Spanish', spa: 'Spanish', fr: 'French', fra: 'French',
  de: 'German', ger: 'German', deu: 'German', it: 'Italian', ita: 'Italian',
  pt: 'Portuguese', por: 'Portuguese', ja: 'Japanese', jpn: 'Japanese',
  ko: 'Korean', kor: 'Korean', zh: 'Chinese', zho: 'Chinese', chi: 'Chinese',
  ar: 'Arabic', ara: 'Arabic', hi: 'Hindi', hin: 'Hindi', sv: 'Swedish', swe: 'Swedish',
  no: 'Norwegian', nor: 'Norwegian', da: 'Danish', dan: 'Danish', fi: 'Finnish', fin: 'Finnish',
  nl: 'Dutch', nld: 'Dutch', dut: 'Dutch', pl: 'Polish', pol: 'Polish',
  ru: 'Russian', rus: 'Russian', tr: 'Turkish', tur: 'Turkish', he: 'Hebrew', heb: 'Hebrew',
  th: 'Thai', tha: 'Thai', vi: 'Vietnamese', vie: 'Vietnamese', id: 'Indonesian', ind: 'Indonesian',
  cs: 'Czech', ces: 'Czech', el: 'Greek', ell: 'Greek', hu: 'Hungarian', hun: 'Hungarian',
};

const langName = (tag) => (tag ? (LANG_NAMES[String(tag).toLowerCase()] || null) : null);

// Image-based subtitle codecs can't become WebVTT without OCR — skip them
// rather than burn them into the picture.
const IMAGE_SUB_CODECS = new Set([
  'hdmv_pgs_subtitle', 'dvd_subtitle', 'dvdsub', 'dvb_subtitle', 'dvb_teletext', 'xsub',
]);
// Text-based codecs ffmpeg can always convert to WebVTT.
const TEXT_SUB_CODECS = new Set([
  'subrip', 'srt', 'ass', 'ssa', 'mov_text', 'webvtt', 'ttxt', 'text',
  'subviewer', 'subviewer1', 'sami', 'microdvd', 'vplayer', 'pjs', 'mpl2',
  'stl', 'jacosub', 'realtext', 'smi',
]);

// Packager requires a valid ISO 639 tag. Real tags pass through; missing or
// malformed tags collapse to 'zxx' (ISO 639-2: "no linguistic content" — the
// standard tag for soundtrack/untagged audio, and accepted by Shaka Packager,
// unlike 'und'). Only the FILENAME key gets a numeric suffix when two tracks
// share a tag — the language we hand to Shaka Packager stays valid so
// packaging never fails.
const validLangOf = (track) =>
  /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(String(track.language || '').trim())
    ? String(track.language).trim().toLowerCase()
    : 'zxx';
const FALLBACK_LANGS = ['zxx', 'mul', 'mis'];
const langFor = function (track, used) {
  const raw = String(track.language || '').trim().toLowerCase();
  const real = /^[a-z]{2,3}(-[a-z0-9]{2,8})?$/.test(raw) ? raw : null;
  if (real) { used.add(real); return real; }
  const fb = FALLBACK_LANGS.find(function (l) { return !used.has(l); }) || 'zxx';
  used.add(fb);
  return fb;
};

const channelTag = (ch) => (ch >= 8 ? '7.1' : ch >= 6 ? '5.1' : ch === 2 ? 'Stereo' : ch === 1 ? 'Mono' : '');

// Friendly, watcher-facing track names: title wins; else language + channel
// layout ("English - 5.1"); else a channels-only fallback; last-resort Track N.
const labelFor = (track, n) => {
  if (track.title) return String(track.title);
  const name = langName(track.language) || (track.language ? String(track.language).toUpperCase() : null);
  const tag = channelTag(Number(track.channels) || 0);
  if (name && tag) return name + ' · ' + tag;
  if (name) return name;
  if (tag) return 'Audio ' + n + ' (' + tag + ')' + (tag === 'Mono' || tag === 'Stereo' ? '' : '');
  return 'Track ' + n;
};

// The stereo rendition of a surround source is a separate selectable track, so
// it must not reuse the surround track's name ("English · 5.1" → "English · Stereo").
const downmixLabel = (label) => {
  const s = String(label);
  if (/5\.1|7\.1/i.test(s)) {
    return s
      .replace(/\s*[·-]\s*(5\.1|7\.1)/i, ' · Stereo')
      .replace(/\s*\((5\.1|7\.1)\)/i, ' (Stereo)')
      .replace(/\s*(5\.1|7\.1)\s*$/i, ' Stereo');
  }
  return s + ' · Stereo';
};

/**
 * Run Stage 3: Encode every audio track + extract embedded text subtitles.
 * @param {number} threads - Thread cap (AAC is near-zero CPU, minimal allocation)
 * @param {Function} onPct - Optional (pct) => void progress reporter
 */
export async function runStage3(supabase, job, sourcePath, workDir, threads = 2, onPct) {
  console.log(`[stage3] job ${job.id}: encoding audio ladder + extracting subtitles (threads=${threads})`);

  try {
    const { data: assets } = await supabase.from('film_assets')
      .select('audio_channels, audio_channel_layout, audio_codec, metadata')
      .eq('film_id', job.film_id)
      .eq('kind', 'source')
      .single();
    if (!assets) throw new Error('source asset not found');

    const preset = job.selected_preset || 'premium';
    const meta = (assets.metadata && typeof assets.metadata === 'object') ? assets.metadata : {};

    // Track list: prefer Stage-0 per-stream probe data; fall back to the legacy
    // single-stream columns for old jobs.
    let audioTracks = Array.isArray(meta.audio_tracks) ? meta.audio_tracks : null;
    if (!audioTracks || audioTracks.length === 0) {
      audioTracks = (!!assets.audio_codec && Number(assets.audio_channels) > 0)
        ? [{ index: 0, codec: assets.audio_codec, channels: Number(assets.audio_channels), channel_layout: assets.audio_channel_layout || null, language: null, title: null, default: true }]
        : [];
    }
    const hasAudio = audioTracks.length > 0;
    const subtitleTracks = Array.isArray(meta.subtitle_tracks) ? meta.subtitle_tracks : [];

    // Video-only AND sub-less source — nothing to do (silent exports stay silent).
    if (!hasAudio && subtitleTracks.length === 0) {
      await supabase.from('transcode_jobs').update({ stage3_status: 'complete', stage3_pct: 100 }).eq('id', job.id);
      console.log(`[stage3] job ${job.id}: COMPLETE (video-only)`);
      return;
    }

    const audioDir = join(workDir, 'audio');
    mkdirSync(audioDir, { recursive: true });
    const subsDir = join(workDir, 'subs');
    mkdirSync(subsDir, { recursive: true });

    // Per-track plan. Multichannel (>2ch) gets a stereo downmix; discrete
    // 5.1/7.1 keeps a surround rendition on premium/standard. `lang` is the
    // packager-safe ISO 639 tag; `key` is the unique filename component.
    const surround = hasAudio && ['premium', 'standard'].includes(preset);
    const seenKeys = new Set();
    const audioPlan = [];
    const usedLangs = new Set();
    audioTracks.forEach((t, i) => {
      const ch = Number(t.channels) || 0;
      const lang = langFor(t, usedLangs);
      let key = lang;
      let n = 2;
      while (seenKeys.has(key)) key = `${lang}-${n++}`;
      seenKeys.add(key);
      const label = labelFor(t, i + 1);
      // Each source track gets its own HLS group id so Shaka exposes it as a
      // distinct selectable audio track even when two tracks share a language.
      const group = 'a-' + key;
      if (ch === 1 || ch === 2) audioPlan.push({ t, lang, key, label, group, file: `${key}_aac.mp4`, surround: false, channels: ch });
      else if (ch >= 6) audioPlan.push({ t, lang, key, label, group, file: `${key}_stereo_aac.mp4`, surround, surroundFile: `${key}_surround_aac.mp4`, channels: ch });
      else audioPlan.push({ t, lang, key, label, group, file: `${key}_aac.mp4`, surround: false, channels: ch, autoDownmix: true });
    });

    const totalSteps = audioPlan.length + (subtitleTracks.length ? 1 : 0);
    let stepsDone = 0;
    const report = () => { if (typeof onPct === 'function') onPct(Math.round((stepsDone / totalSteps) * 100)); };

    for (const p of audioPlan) {
      console.log(`[stage3] job ${job.id}: track ${p.t.index} (${p.t.codec || '?'}, ${p.channels}ch, "${p.label}") → ${p.file}`);
      if (p.channels === 1 || p.channels === 2) await encodeBasic(sourcePath, audioDir, p, threads);
      else if (p.channels === 6) await encode51(sourcePath, audioDir, p, threads);
      else if (p.channels === 8) await encode71(sourcePath, audioDir, p, threads);
      else await encodeAutoDownmix(sourcePath, audioDir, p, threads);
      stepsDone += 1;
      report();
    }

    // Embedded subtitle extraction → WebVTT (selectable text tracks, never burned).
    const subPlan = [];
    for (const s of subtitleTracks) {
      const codec = String(s.codec || '').toLowerCase();
      if (IMAGE_SUB_CODECS.has(codec)) {
        console.warn(`[stage3] job ${job.id}: skipping image-based subtitle stream ${s.index} (${codec}) — cannot convert to WebVTT without OCR`);
        continue;
      }
      if (!TEXT_SUB_CODECS.has(codec)) {
        console.warn(`[stage3] job ${job.id}: skipping unsupported subtitle codec ${codec} (stream ${s.index})`);
        continue;
      }
      const file = `sub_${s.index}.vtt`;
      await extractSubtitle(sourcePath, subsDir, s, threads);
      subPlan.push({ index: s.index, file, lang: validLangOf(s), label: s.title || langName(s.language) || `Subtitle ${s.index + 1}`, default: s.default === true, forced: s.forced === true, codec });
      console.log(`[stage3] job ${job.id}: extracted embedded sub stream ${s.index} (${codec}) → subs/${file}`);
    }
    if (subtitleTracks.length > 0) { stepsDone += 1; report(); }

    // Manifests for Stage 4 — per-track language/label for correct CMAF tagging
    // even when the worker resumes mid-pipeline on a fresh temp dir.
        // Per-file HLS groups: the stereo downmix and the discrete 5.1 each get
    // their OWN group (suffix -2 / -5) so the player can list and switch to
    // them separately, not just by language.
    const manifestRows = [];
    for (const p of audioPlan) {
      const base = 'a-t' + (p.t.index + 1);
      const fileCh = p.surroundFile ? 2 : p.channels;
      manifestRows.push({ file: p.file, lang: p.lang, label: p.surroundFile ? downmixLabel(p.label) : p.label, group: base + '-2', channels: fileCh });
      if (p.surroundFile) manifestRows.push({ file: p.surroundFile, lang: p.lang, label: p.label, group: base + '-5', channels: p.channels });
    }
    writeFileSync(join(workDir, 'audio-manifest.json'), JSON.stringify(manifestRows, null, 2));
    writeFileSync(join(workDir, 'subtitle-manifest.json'), JSON.stringify(subPlan, null, 2));

    await supabase.from('transcode_jobs').update({ stage3_status: 'complete', stage3_pct: 100 }).eq('id', job.id);
    console.log(`[stage3] job ${job.id}: COMPLETE — ${audioPlan.length} audio track(s)${subPlan.length ? `, ${subPlan.length} subtitle track(s)` : ''}`);
  } catch (err) {
    console.error(`[stage3] job ${job.id} FAILED: ${err.message}`);
    await supabase.from('transcode_jobs').update({ status: 'failed_stage3', stage3_status: 'failed', error: err.message }).eq('id', job.id);
    throw err;
  }
}

/**
 * Mono or stereo passthrough (spec 3.5)
 */
async function encodeBasic(sourcePath, audioDir, p, threads) {
  const outPath = join(audioDir, p.file);
  await ffmpeg([
    '-y', '-i', sourcePath,
    '-map', `0:a:${p.t.index}`,
    '-vn', '-sn',
    '-c:a', 'aac',
    '-b:a', p.channels === 1 ? '128k' : '256k',
    '-ar', '48000',
    '-ac', String(p.channels),
    '-threads', String(threads),
    '-f', 'mp4',
    outPath,
  ]);
  console.log(`[stage3] ${p.file} complete → ${outPath}`);
}

/**
 * 5.1 source → stereo downmix + optional 5.1 passthrough (spec 3.5)
 */
async function encode51(sourcePath, audioDir, p, threads) {
  const stereoPath = join(audioDir, p.file);
  const surroundPath = join(audioDir, p.surroundFile);
  const filter = `[0:a:${p.t.index}]pan=stereo|FL=FL+0.707*FC+0.707*BL|FR=FR+0.707*FC+0.707*BR[a2]`;
  console.log(`[stage3] encoding 5.1 source → stereo + ${p.surround ? '5.1' : 'no 5.1 (compact)'}...`);
  if (p.surround) {
    await ffmpeg([
      '-y', '-i', sourcePath,
      '-filter_complex', filter,
      '-map', '[a2]', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-threads', String(threads), stereoPath,
      '-map', `0:a:${p.t.index}`, '-c:a', 'aac', '-b:a', '384k', '-ar', '48000', '-ac', '6', '-threads', String(threads), surroundPath,
    ]);
  } else {
    await ffmpeg([
      '-y', '-i', sourcePath,
      '-filter_complex', filter,
      '-map', '[a2]', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-threads', String(threads), stereoPath,
    ]);
  }
  console.log(`[stage3] 5.1 + stereo complete`);
}

/**
 * 7.1 source → chained downmix (7.1 → 5.1 → stereo) (spec 3.5)
 */
async function encode71(sourcePath, audioDir, p, threads) {
  const stereoPath = join(audioDir, p.file);
  const surroundPath = join(audioDir, p.surroundFile);
  const filter =
    `[0:a:${p.t.index}]pan=5.1|FL=FL|FR=FR|FC=FC|LFE=LFE|BL=0.707*BL+0.707*SL|BR=0.707*BR+0.707*SR[a51]; ` +
    `[a51]pan=stereo|FL=FL+0.707*FC+0.707*BL|FR=FR+0.707*FC+0.707*BR[a2]`;
  console.log(`[stage3] encoding 7.1 source → chained downmix...`);
  if (p.surround) {
    await ffmpeg([
      '-y', '-i', sourcePath,
      '-filter_complex', filter,
      '-map', '[a51]', '-c:a', 'aac', '-b:a', '384k', '-ar', '48000', '-threads', String(threads), surroundPath,
      '-map', '[a2]', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-threads', String(threads), stereoPath,
    ]);
  } else {
    await ffmpeg([
      '-y', '-i', sourcePath,
      '-filter_complex', filter,
      '-map', '[a2]', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-threads', String(threads), stereoPath,
    ]);
  }
  console.log(`[stage3] 7.1 → 5.1 + stereo complete`);
}

/**
 * Unknown / 3-5ch layout → auto-downmix to stereo (spec 3.5)
 */
async function encodeAutoDownmix(sourcePath, audioDir, p, threads) {
  const outPath = join(audioDir, p.file);
  console.log(`[stage3] auto-downmixing ${p.channels}ch to stereo...`);
  await ffmpeg([
    '-y', '-i', sourcePath,
    '-map', `0:a:${p.t.index}`,
    '-vn', '-sn',
    '-c:a', 'aac',
    '-b:a', '256k',
    '-ar', '48000',
    '-ac', '2',
    '-threads', String(threads),
    '-f', 'mp4',
    outPath,
  ]);
  console.log(`[stage3] auto-downmix complete → ${outPath}`);
}

/**
 * Extract one embedded text subtitle stream to WebVTT.
 */
async function extractSubtitle(sourcePath, subsDir, s, threads) {
  const outPath = join(subsDir, `sub_${s.index}.vtt`);
  await ffmpeg([
    '-y', '-i', sourcePath,
    '-map', `0:s:${s.index}`,
    '-c:s', 'webvtt',
    '-threads', String(threads),
    outPath,
  ]);
  console.log(`[stage3] sub stream ${s.index} extracted → ${outPath}`);
}
