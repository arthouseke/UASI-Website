'use client';

import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import PasscodeInput from '@/components/ui/PasscodeInput';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { token as t, font as f, alpha as a, palette as p } from '@/lib/tokens';

// Global authenticator confirmation for sensitive admin writes.
//
// Server routes answer `403 { error: 'mfa_required' }` until the session is AAL2.
// This provider intercepts that exact response, prompts for the 6-digit code,
// verifies with Supabase (which upgrades the session cookie), then replays the
// original request. Admins without a verified factor never see the prompt —
// their writes pass through untouched.

interface Waiter {
  resolve: () => void;
  reject: (reason: Error) => void;
}

interface Factor {
  id: string;
  friendlyName: string | null;
}

export default function AdminMfaProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [factor, setFactor] = useState<Factor | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const waiters = useRef<Waiter[]>([]);

  const finish = useCallback(() => {
    setOpen(false);
    setCode('');
    setInvalid(false);
    setBusy(false);
    setError('');
    setFactor(null);
    setChallengeId(null);
    const pending = waiters.current;
    waiters.current = [];
    pending.forEach((w) => w.resolve());
  }, []);

  const cancel = useCallback(() => {
    setOpen(false);
    setCode('');
    setInvalid(false);
    setBusy(false);
    setError('');
    setFactor(null);
    setChallengeId(null);
    const pending = waiters.current;
    waiters.current = [];
    pending.forEach((w) => w.reject(new Error('Authenticator confirmation cancelled.')));
  }, []);

  useEffect(() => {
    const original = window.fetch;
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await original(input, init);
      if (response.status !== 403) return response;
      let body: { error?: string } | null = null;
      try {
        body = await response.clone().json();
      } catch {
        return response;
      }
      if (body?.error !== 'mfa_required') return response;

      await new Promise<void>((resolve, reject) => {
        waiters.current.push({ resolve, reject });
        setBusy(true);
        setError('');
        setOpen(true);
      });
      return original(input, init);
    };
    return () => {
      window.fetch = original;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/admin/mfa', { cache: 'no-store' });
        const data = await res.json();
        if (cancelled) return;
        const first: Factor | undefined = data?.factors?.[0];
        if (!first) {
          cancel();
          return;
        }
        const { createClient } = await import('@/lib/supabase/client');
        const supabase = createClient();
        const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: first.id });
        if (cancelled) return;
        if (challengeError || !challenge) {
          setError(challengeError?.message || 'Could not start the authenticator check.');
          setBusy(false);
          return;
        }
        setFactor(first);
        setChallengeId(challenge.id);
        setBusy(false);
      } catch {
        if (!cancelled) {
          setError('Could not reach the authenticator service.');
          setBusy(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [open, cancel]);

  const verify = async (value: string) => {
    if (!factor || !challengeId || busy) return;
    setBusy(true);
    setError('');
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: factor.id,
        challengeId,
        code: value,
      });
      if (verifyError) {
        setInvalid(true);
        setCode('');
        setError('That code was not accepted. Try the next one from your authenticator.');
        setBusy(false);
        window.setTimeout(() => setInvalid(false), 1800);
        return;
      }
      finish();
    } catch {
      setError('Could not verify that code. Try again.');
      setBusy(false);
    }
  };

  return (
    <>
      {children}
      <Modal
        open={open}
        onClose={cancel}
        title="Confirm it's you"
        footer={
          <>
            <Button variant="secondary" onClick={cancel}>Cancel</Button>
            <Button onClick={() => verify(code)} loading={busy} disabled={code.length !== 6}>Confirm</Button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 34, height: 34, flexShrink: 0, borderRadius: '50%', background: a(p.protest, 0.14), color: p.protest }}>
              <ShieldCheck size={17} />
            </span>
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: a(p.newsprint, 0.78) }}>
              This change is sensitive. Enter the current 6-digit code from your authenticator app to continue.
            </p>
          </div>
          <PasscodeInput
            value={code}
            onChange={setCode}
            onComplete={verify}
            length={6}
            ariaLabel="Authenticator code"
            invalid={invalid}
            disabled={busy}
          />
          {error && <div role="alert" style={{ fontSize: 12, lineHeight: 1.5, color: t.accent, fontFamily: f.body }}>{error}</div>}
          <Link href="/recover-2fa" style={{ fontSize: 12, color: a(p.newsprint, 0.62), fontFamily: f.body, textDecoration: 'underline', alignSelf: 'flex-start', minHeight: 24, display: 'inline-flex', alignItems: 'center' }}>
            Lost your authenticator? Use a recovery code
          </Link>
        </div>
      </Modal>
    </>
  );
}
