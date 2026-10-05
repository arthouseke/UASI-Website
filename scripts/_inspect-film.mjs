// Temp inspection: dump film 636's editable metadata columns.
import { createSupabase } from './lib/ingest-core.mjs';

const supabase = createSupabase();
const { data, error } = await supabase.from('films').select(
  'id,title,slug,status,visibility,creator_id,genres,mood,themes,festivals,original_title,year,language,origin_country,tagline,synopsis,studio,movement,awards,film_type,rating,arthouse,filmmaker_notes,poster_url,distribution_countries,distribution_model,premiere_date,streaming_date,release_at,metadata'
).eq('id', 636).maybeSingle();

if (error) { console.error('ERR', error); process.exit(1); }
if (!data) { console.error('film 636 not found'); process.exit(1); }
console.log(JSON.stringify(data, null, 2));
