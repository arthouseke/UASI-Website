-- Admin granular permissions + super_admin
-- (docs/arthouse-admin-permissions-spec.md).
--
-- Replaces the single `is_admin` boolean with:
--   * profiles.super_admin — automatic bypass for every admin page
--   * admin_permissions(user_id, permission_key) — one grant per nav destination
-- The `is_admin` column is retired as a gate (kept for trigger compatibility) and
-- the `is_admin()` RPC is rewritten to mean "any admin access": super_admin OR at
-- least one admin_permissions row. Adding a new admin page later = a new
-- permission_key VALUE, not a schema migration.

-- 1. super_admin flag; backfill today's single admin → super_admin.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS super_admin BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE profiles SET super_admin = TRUE WHERE is_admin = TRUE;

-- 2. Granular permissions (many-to-many, keyed by nav destination).
CREATE TABLE IF NOT EXISTS admin_permissions (
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  permission_key TEXT NOT NULL,
  granted_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, permission_key)
);
ALTER TABLE admin_permissions ENABLE ROW LEVEL SECURITY;

-- 3. Audit log (load-bearing per spec §7). Service-role only; immutable.
CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY,
  actor_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT,
  detail JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;

-- 4. RPCs (SECURITY DEFINER so owner bypasses RLS on profiles/admin_permissions;
--    auth.uid() still resolves to the requesting user).
CREATE OR REPLACE FUNCTION is_super_admin()
RETURNS BOOLEAN AS $$
DECLARE v BOOLEAN;
BEGIN
  SELECT super_admin INTO v FROM public.profiles WHERE id = auth.uid();
  RETURN COALESCE(v, FALSE);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION has_admin_permission(key TEXT)
RETURNS BOOLEAN AS $$
BEGIN
  IF is_super_admin() THEN RETURN TRUE; END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.admin_permissions ap
    WHERE ap.user_id = auth.uid() AND ap.permission_key = key
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- is_admin() now means "can reach /admin at all" (the baseline gate).
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  IF is_super_admin() THEN RETURN TRUE; END IF;
  RETURN EXISTS (SELECT 1 FROM public.admin_permissions ap WHERE ap.user_id = auth.uid());
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. admin_permissions RLS: admins read their own grants (nav rendering) and
--    super_admins read everyone's (team screen). Writes go through the
--    service-role API only (audited, immutable).
DROP POLICY IF EXISTS "Admin permissions read own or super" ON admin_permissions;
CREATE POLICY "Admin permissions read own or super" ON admin_permissions
  FOR SELECT USING (auth.uid() = user_id OR is_super_admin());

-- 6. Re-point every `is_admin()` admin policy to its scoped permission key.
-- Content — films & people (cast/crew)
DROP POLICY IF EXISTS "Films admin all" ON films;
CREATE POLICY "Films admin all" ON films FOR ALL USING (has_admin_permission('content.films'));
DROP POLICY IF EXISTS "Film crew admin all" ON film_crew;
CREATE POLICY "Film crew admin all" ON film_crew FOR ALL USING (has_admin_permission('content.films'));
DROP POLICY IF EXISTS "Film cast admin all" ON film_cast;
CREATE POLICY "Film cast admin all" ON film_cast FOR ALL USING (has_admin_permission('content.films'));
DROP POLICY IF EXISTS "People admin all" ON people;
CREATE POLICY "People admin all" ON people FOR ALL USING (has_admin_permission('content.films'));

-- Content — collections
DROP POLICY IF EXISTS "Collections admin all" ON collections;
CREATE POLICY "Collections admin all" ON collections FOR ALL USING (has_admin_permission('content.collections'));
DROP POLICY IF EXISTS "Film collections admin all" ON film_collections;
CREATE POLICY "Film collections admin all" ON film_collections FOR ALL USING (has_admin_permission('content.collections'));

-- Content — homepage sections
DROP POLICY IF EXISTS "Editorial sections admin all" ON editorial_sections;
CREATE POLICY "Editorial sections admin all" ON editorial_sections FOR ALL USING (has_admin_permission('content.homepage_sections'));

-- Content — hero & landing
DROP POLICY IF EXISTS "Landing config admin all" ON landing_config;
CREATE POLICY "Landing config admin all" ON landing_config FOR ALL USING (has_admin_permission('content.hero_landing'));
DROP POLICY IF EXISTS "Hero config admin all" ON hero_config;
CREATE POLICY "Hero config admin all" ON hero_config FOR ALL USING (has_admin_permission('content.hero_landing'));

-- Content — The First Draft
DROP POLICY IF EXISTS "Articles public read" ON articles;
CREATE POLICY "Articles public read" ON articles
  FOR SELECT USING (published = TRUE OR has_admin_permission('content.first_draft'));
DROP POLICY IF EXISTS "Articles admin all" ON articles;
CREATE POLICY "Articles admin all" ON articles FOR ALL USING (has_admin_permission('content.first_draft'));
DROP POLICY IF EXISTS "Newsletter subscribers admin all" ON newsletter_subscribers;
CREATE POLICY "Newsletter subscribers admin all" ON newsletter_subscribers FOR ALL USING (has_admin_permission('content.first_draft'));
DROP POLICY IF EXISTS "Newsletter issues admin all" ON newsletter_issues;
CREATE POLICY "Newsletter issues admin all" ON newsletter_issues FOR ALL USING (has_admin_permission('content.first_draft'));

-- Trust & Standards
DROP POLICY IF EXISTS "Submissions admin all" ON submissions;
CREATE POLICY "Submissions admin all" ON submissions FOR ALL USING (has_admin_permission('trust.submissions'));

-- People
DROP POLICY IF EXISTS "Profiles admin all" ON profiles;
CREATE POLICY "Profiles admin all" ON profiles FOR ALL USING (has_admin_permission('people.creators') OR has_admin_permission('people.users'));

-- Creator applications: RLS was enabled with no policies, so the anon-key client
-- could neither submit nor review them. Fill the gap, scoped to people.creators.
DROP POLICY IF EXISTS "Creator applications insert own" ON creator_applications;
CREATE POLICY "Creator applications insert own" ON creator_applications
  FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Creator applications admin all" ON creator_applications;
CREATE POLICY "Creator applications admin all" ON creator_applications
  FOR ALL USING (has_admin_permission('people.creators'));

-- Cross-cutting: admin_notifications keeps is_admin() (now = "any admin access").

