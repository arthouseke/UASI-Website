import { createSupabase } from './lib/ingest-core.mjs';

const sb = createSupabase();

const { data: films, error: fe } = await sb
  .from('films')
  .select('id,title,slug,status,visibility,video_url')
  .ilike('title', '%test%')
  .order('id', { ascending: false })
  .limit(20);
console.log('=== test films ===');
console.log(fe ? `ERR ${fe.message}` : JSON.stringify(films, null, 1));

const { data: jobs, error: je } = await sb
  .from('transcode_jobs')
  .select('id,film_id,status,stage,stage_label,stage_pct,created_at,updated_at')
  .order('id', { ascending: false })
  .limit(8);
console.log('=== transcode_jobs ===');
console.log(je ? `ERR ${je.message}` : JSON.stringify(jobs, null, 1));

const { data: dirs, error: de } = await sb
  .from('films')
  .select('id,title')
  .eq('status', 'published')
  .eq('visibility', 'public')
  .not('video_url', 'is', null)
  .order('id', { ascending: false })
  .limit(10);
console.log('=== published films WITH video_url (playable) ===');
console.log(de ? `ERR ${de.message}` : JSON.stringify(dirs, null, 1));