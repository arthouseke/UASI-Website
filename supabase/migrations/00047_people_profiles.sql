-- TMDB-style person profile fields for the admin People editor.
-- Dates are TEXT so partial dates (year-only) remain valid.

alter table public.people
  add column if not exists known_for_department text,
  add column if not exists birthday text,
  add column if not exists deathday text,
  add column if not exists place_of_birth text,
  add column if not exists also_known_as text[] not null default '{}',
  add column if not exists homepage text,
  add column if not exists tmdb_id integer,
  add column if not exists imdb_id text;

create unique index if not exists people_tmdb_id_key
  on public.people (tmdb_id)
  where tmdb_id is not null;

create index if not exists people_known_for_department_idx
  on public.people (known_for_department);

notify pgrst, 'reload schema';
