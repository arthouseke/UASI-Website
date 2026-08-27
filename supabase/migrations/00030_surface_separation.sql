-- Surface Separation
--
-- Three surfaces (Subscriber / Creator / Admin), driven by two independent
-- boolean flags on the user profile: `is_creator`, `is_admin`.
-- `role` is retained as a denormalized backward-compat column and kept in sync
-- by every write path that grants a surface. The booleans are the source of
-- truth for surface access (middleware + layouts + server-side `is_admin()`).

-- 1. Booleans
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_creator BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_admin   BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Backfill from the legacy single-valued role column.
UPDATE profiles SET is_admin   = (role = 'admin');
UPDATE profiles SET is_creator = (role = 'creator');

-- 3. New-account trigger stays explicit about both flags (subscriber by default).
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url, role, bio, is_creator, is_admin)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'display_name', SPLIT_PART(NEW.email, '@', 1)),
    NULL,
    'subscriber',
    '',
    FALSE,
    FALSE
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. RPCs now read the booleans (kept SECURITY DEFINER, owner bypasses RLS).
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN AS $$
DECLARE
  v_is_admin BOOLEAN;
BEGIN
  SELECT is_admin INTO v_is_admin FROM public.profiles WHERE id = auth.uid();
  RETURN COALESCE(v_is_admin, FALSE);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION is_creator()
RETURNS BOOLEAN AS $$
DECLARE
  v_is_creator BOOLEAN;
BEGIN
  SELECT is_creator INTO v_is_creator FROM public.profiles WHERE id = auth.uid();
  RETURN COALESCE(v_is_creator, FALSE);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;