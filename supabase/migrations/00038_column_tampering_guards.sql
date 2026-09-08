-- Column-level tampering guards (deploy security hardening).
-- Supabase RLS is row-level only: it cannot stop an authenticated owner from
-- writing privileged columns on rows they are allowed to touch. These SECURITY
-- DEFINER triggers close that gap for account privilege fields (profiles) and
-- financial/ownership + lifecycle fields (films). The service role bypasses
-- both (server routes + worker), and auth.uid()/auth.role() keep resolving to
-- the requesting user.

-- ---------------------------------------------------------------------------
-- profiles: privilege flags are service-role only.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION guard_profile_privilege_columns()
RETURNS TRIGGER AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    IF NEW.super_admin IS DISTINCT FROM OLD.super_admin
       OR NEW.is_admin IS DISTINCT FROM OLD.is_admin
       OR NEW.is_creator IS DISTINCT FROM OLD.is_creator
       OR NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Not permitted to change account privilege fields';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS guard_profile_privilege_columns ON profiles;
CREATE TRIGGER guard_profile_privilege_columns
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION guard_profile_privilege_columns();

-- ---------------------------------------------------------------------------
-- films: earnings/views/creator_id are service-role only; status transitions
-- follow the review contract (creators submit; admins publish/reject).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION guard_film_columns()
RETURNS TRIGGER AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    IF NEW.earnings IS DISTINCT FROM OLD.earnings
       OR NEW.views IS DISTINCT FROM OLD.views
       OR NEW.creator_id IS DISTINCT FROM OLD.creator_id THEN
      RAISE EXCEPTION 'Not permitted to change earnings, views or creator_id';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF NOT (
        is_admin()
        OR (OLD.status IN ('draft', 'rejected') AND NEW.status = 'submitted')
        OR (OLD.status IN ('approved', 'published') AND NEW.status IN ('approved', 'published', 'submitted'))
      ) THEN
        RAISE EXCEPTION 'Not permitted to move film to % status', NEW.status;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS guard_film_columns ON films;
CREATE TRIGGER guard_film_columns
  BEFORE UPDATE ON films
  FOR EACH ROW EXECUTE FUNCTION guard_film_columns();
