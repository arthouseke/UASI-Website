-- Brute-force throttle for sensitive actions (admin/studio step-up PIN entry).
-- RLS enabled with no policies = service-role only; the step-up routes record
-- failures via the service role.
CREATE TABLE IF NOT EXISTS security_rate_limits (
  key TEXT PRIMARY KEY,
  failures INT NOT NULL DEFAULT 0,
  window_start TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_until TIMESTAMPTZ
);
ALTER TABLE security_rate_limits ENABLE ROW LEVEL SECURITY;
