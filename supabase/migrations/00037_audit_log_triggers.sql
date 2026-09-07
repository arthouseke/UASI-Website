-- 00037_audit_log_triggers.sql
-- Audit-log enumeration, part 1 (permissions spec §7): capture the admin decisions
-- that run through the anon-key browser client by triggering on status transitions.
-- audit_log has RLS enabled with no policies (service-role only), so the trigger is
-- SECURITY DEFINER (owner bypasses RLS) and auth.uid() attributes the row to the
-- acting admin. Money/payout adjustments and granular editorial-content edits are
-- deferred (no write path yet / too noisy) and enumerated for a later pass.

CREATE OR REPLACE FUNCTION audit_status_change()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.audit_log (actor_id, action, entity, entity_id, detail)
    VALUES (
      auth.uid(),
      TG_TABLE_NAME || '_' || NEW.status,
      TG_TABLE_NAME,
      NEW.id::text,
      jsonb_build_object('old_status', OLD.status, 'new_status', NEW.status)
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Submission review decisions (approve / reject).
DROP TRIGGER IF EXISTS audit_submissions_status ON submissions;
CREATE TRIGGER audit_submissions_status
  AFTER UPDATE OF status ON submissions
  FOR EACH ROW EXECUTE FUNCTION audit_status_change();

-- Creator application decisions (approve / reject).
DROP TRIGGER IF EXISTS audit_creator_applications_status ON creator_applications;
CREATE TRIGGER audit_creator_applications_status
  AFTER UPDATE OF status ON creator_applications
  FOR EACH ROW EXECUTE FUNCTION audit_status_change();

-- Film lifecycle transitions (submit / approve / publish / reject).
DROP TRIGGER IF EXISTS audit_films_status ON films;
CREATE TRIGGER audit_films_status
  AFTER UPDATE OF status ON films
  FOR EACH ROW EXECUTE FUNCTION audit_status_change();
