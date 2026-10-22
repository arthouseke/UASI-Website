'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import Wordmark from '@/components/Wordmark';
import { TextField } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { token as t, font as f, palette as p, alpha as a, control, radius } from '@/lib/tokens';

export default function RecoverTwoFactorPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const submit = async () => {
    setError('');
    if (!email.trim() || !password || !code.trim()) {
      setError('Enter your email, password and one recovery code.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/mfa-recover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, code: code.trim() }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(j.error || 'Could not verify that recovery code.');
        return;
      }
      setDone(true);
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: t.bg, color: t.text, fontFamily: f.body, display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '24px clamp(20px, 5vw, 56px)' }}>
        <Wordmark size={20} href="/" />
      </div>
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 20px 60px' }}>
        <div style={{ width: '100%', maxWidth: 460, background: t.surface, border: `1px solid ${a(p.newsprint, 0.12)}`, borderRadius: radius.lg, padding: '28px 26px' }}>
          {done ? (
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, borderRadius: '50%', background: a(p.protest, 0.14), color: p.protest, marginBottom: 14 }}>
                <ShieldCheck size={18} />
              </div>
              <h1 style={{ fontFamily: f.display, fontWeight: 800, fontSize: 24, margin: 0 }}>Two-factor removed</h1>
              <p style={{ fontSize: 13, lineHeight: 1.65, color: t.muted, margin: '10px 0 20px' }}>
                Your authenticator and remaining recovery codes were cleared. Sign in with your password, then set up a new authenticator from Account &amp; security.
              </p>
              <Button href="/login" full>Go to sign in</Button>
            </div>
          ) : (
            <div>
              <div style={{ fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: t.accent, fontWeight: 600 }}>Account recovery</div>
              <h1 style={{ fontFamily: f.display, fontWeight: 800, fontSize: 26, margin: '6px 0 0' }}>Use a recovery code</h1>
              <p style={{ fontSize: 13, lineHeight: 1.65, color: t.muted, margin: '8px 0 20px' }}>
                Lost your authenticator? Enter your password and one unused recovery code. This removes two-factor so you can enrol a new device.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <TextField label="Admin email" type="email" value={email} onChange={setEmail} autoComplete="email" placeholder="you@example.com" />
                <TextField label="Password" type="password" value={password} onChange={setPassword} autoComplete="current-password" />
                <TextField label="Recovery code" value={code} onChange={setCode} autoComplete="one-time-code" placeholder="XXXX-XXXX" hint="Each code works once." />
              </div>
              {error && (
                <div role="alert" style={{ marginTop: 14, padding: '10px 12px', background: control.dangerBg, border: `1px solid ${control.dangerBorder}`, borderRadius: radius.md, color: control.danger, fontSize: 12, lineHeight: 1.5 }}>
                  {error}
                </div>
              )}
              <div style={{ marginTop: 18 }}>
                <Button onClick={submit} loading={busy} full>Remove two-factor</Button>
              </div>
              <div style={{ marginTop: 14, fontSize: 12, color: t.muted, lineHeight: 1.6 }}>
                Remembered your password but lost everything else? Another super admin can reset your access from Team &amp; Access.
              </div>
              <Link href="/login" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 24, marginTop: 16, fontSize: 12, color: a(p.newsprint, 0.66), textDecoration: 'underline' }}>
                Back to sign in
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
