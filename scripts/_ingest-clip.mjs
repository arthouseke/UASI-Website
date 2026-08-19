import { existsSync } from 'fs';
import { createClient } from '@supabase/supabase-js';
import {
  requireEnv, createSupabase, createR2, BUCKET, PUBLIC_BASE,
  probe, ffmpeg, deletePrefix, uploadFile,
  transcode, writeSourceAsset, writeRungAssets, wireFilm,
} from './lib/ingest-core.mjs';

// ---------------------------------------------------------------------------
// args: --file <path> --film <id|new|progressive> --title t --slug s --synopsis x
//       --sub "<lang>:<label>:<file.vtt>"  (repeatable)
// --film progressive = keep single MP4 (no ladder)
// env: INGEST_PRESET (x265 preset, default medium) | SKIP_VP9=1 | SKIP_4K=1 | SRC_RANGE=full
// ---------------------------------------------------------------------------
const args = process.argv.slice(2);
const getArg = (key) => {
  const i = args.indexOf(key);
  return i >= 0 ? args[i + 1] : undefined;
};
const getAllArgs = (key) => {
  const out = [];
  for (let i = 0; i < args.length - 1; i++) if (args[i] === key) out.push(args[i + 1]);
  return out;
};

const filePath = getArg('--file');
const filmArg = getArg('--film') ?? 'new';
const ladderMode = filmArg !== 'progressive';
const title = getArg('--title') ?? filePath?.split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
const slug = getArg('--slug') ?? `player-test-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
const synopsis = getArg('--synopsis') ?? `INGEST TEST — ${title}. Wired to the real clip pipeline for viewer demo.`;
const subsArgs = getAllArgs('--sub');

if (!filePath) {
  console.error('usage: node scripts/_ingest-clip.mjs --file <path> --film <id|new|progressive> [--title t] [--slug s] [--synopsis x] [--sub "<lang>:<label>:<file.vtt>"]');
  process.exit(1);
}
if (!existsSync(filePath)) {
  console.error(`input not found: ${filePath}`);
  process.exit(1);
}

const supabase = createSupabase();
const r2 = createR2();

// resolve or create the film row
let filmId;
if (filmArg !== 'new' && filmArg !== 'progressive') {
  filmId = Number(filmArg);
  const { data, error } = await supabase.from('films').select('id').eq('id', filmId).maybeSingle();
  if (error || !data) {
    console.error(`film ${filmId} does not exist`);
    process.exit(1);
  }
  const del = await deletePrefix(r2, `ladder/${filmId}/`);
  const del2 = await deletePrefix(r2, `subs/${filmId}/`);
  const del3 = await deletePrefix(r2, `films/${filmId}.mp4`);
  const del4 = await deletePrefix(r2, `films/${filmId}-h264.mp4`);
  console.log(`R2 cleared: ladder=${del} subs=${del2} mp4=${del3} h264=${del4}`);
} else {
  const { data, error } = await supabase
    .from('films')
    .insert({
      title,
      slug,
      year: '2026',
      genres: ['Test'],
      synopsis,
      language: 'English',
      origin_country: '—',
      arthouse: false,
      status: 'published',
      visibility: 'public',
      views: 0,
      earnings: 0,
      metadata: {},
    })
    .select('id')
    .single();
  if (error) {
    console.error(`film insert failed: ${error.message}`);
    process.exit(1);
  }
  filmId = data.id;
  await supabase.from('films').update({ title }).eq('id', filmId);
  console.log(`created film id=${filmId}`);
}

const info = await probe(filePath);
console.log(
  `probe: ${info.width}x${info.height} audio=${info.hasAudio} dur=${info.durationSec.toFixed(1)}s ` +
  `fps=${info.fps} pix=${info.pixFmt} depth=${info.bitDepth}bit transfer=${info.transfer} ` +
  `range=${info.colorRange} colorspace=${info.colorSpace} HDR=${info.isHdr} ` +
  `audio=${info.audio ? `${info.audio.codec} ${info.audio.channels ?? '?'}ch ${info.audio.sampleRate ?? '?'}Hz` : 'none'}`
);

await writeSourceAsset(supabase, filmId, info);

const { ladderMeta, videoUrl, masterHevcUrl, masterH264Url } = await transcode({
  r2,
  info,
  filePath,
  filmId,
  ladderMode,
});
await writeRungAssets(supabase, filmId, ladderMeta);

// subtitles
const subtitleList = [];
for (const raw of subsArgs) {
  const parts = raw.split(':');
  const lang = parts[0];
  const label = parts[1] || lang;
  const subFile = parts.slice(2).join(':');
  if (!existsSync(subFile)) { console.error(`sub not found: ${subFile}`); continue; }
  const key = `subs/${filmId}/${lang}.vtt`;
  await uploadFile(r2, key, subFile);
  subtitleList.push({ lang, label, url: `${PUBLIC_BASE}/${key}` });
}

// wire film row (ladder + masters + subtitles + derived fields)
const extraMeta = {};
if (subtitleList.length > 0) extraMeta.subtitles = subtitleList;
await wireFilm(supabase, filmId, {
  info,
  videoUrl,
  masterHevcUrl,
  masterH264Url,
  ladderMeta,
  title,
  extraMeta,
});

// verify
for (const url of [videoUrl, masterHevcUrl, masterH264Url]) {
  const res = await fetch(url, { headers: { Range: 'bytes=0-1023' } });
  const ar = res.headers.get('accept-ranges');
  const cors = res.headers.get('access-control-allow-origin');
  console.log(`verify ${res.status} ${url} (accept-ranges=${ar} CORS=${cors ?? 'MISSING'})`);
}
if (ladderMeta.length > 0) {
  const masterKey = `ladder/${filmId}/master.m3u8`;
  const master = await (await fetch(`${PUBLIC_BASE}/${masterKey}`)).text();
  console.log('--- master.m3u8 ---');
  console.log(master.trim());
}

console.log(`wired films/${filmId} video_url (${ladderMeta.length > 0 ? 'HLS ladder' : 'progressive MP4'})`);
console.log(`subs: ${subtitleList.map((s) => s.lang).join(', ') || 'none'}`);
console.log(`watch=/watch/${filmId}`);
