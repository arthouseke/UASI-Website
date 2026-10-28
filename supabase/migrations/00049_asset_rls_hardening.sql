-- 00049_asset_rls_hardening.sql
--
-- `film_assets` and `transcode_jobs` were created with a policy written as
-- `auth.uid() IS NULL` under the comment "service only". That predicate is true
-- for the service role *and* for every anonymous REST caller, because an anon
-- request has no JWT and therefore no uid. The result: any client holding the
-- public anon key could read every probe row (source paths, bitrates, codecs)
-- and every transcode job (status, error text, R2 keys) — and, with a matching
-- WITH CHECK, insert or update them.
--
-- The correct shape for "service only" is *no policy at all*: RLS enabled with
-- zero policies denies anon and authenticated, while the service role bypasses
-- RLS entirely. Every reader in the app (transcode status, studio playback,
-- wizard resume, admin analytics, the worker scripts) already uses the service
-- client, so nothing legitimate loses access.

DROP POLICY IF EXISTS "Film assets service only" ON film_assets;
DROP POLICY IF EXISTS "Transcode jobs service only" ON transcode_jobs;

NOTIFY pgrst, 'reload schema';
