'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import PasscodeInput from '@/components/ui/PasscodeInput';
import { font, token, control } from '@/lib/tokens';

export default function StudioStepUp({ devHint }: { devHint: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [invalid, setInvalid] = useState(false);
  const invalidTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (invalidTimer.current) window.clearTimeout(invalidTimer.current);
  }, []);

  const flagInvalid = (msg: string) => {
    setError(msg);
    setCode('');
    setInvalid(true);
    if (invalidTimer.current) window.clearTimeout(invalidTimer.current);
    invalidTimer.current = window.setTimeout(() => setInvalid(false), 1800);
  };

  const verify = async (c: string) => {
    setError('');
    try {
      const res = await fetch('/api/studio/step-up', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: c }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        flagInvalid(body.error || 'That code didn’t work. Try again.');
        return;
      }
      router.refresh();
    } catch {
      flagInvalid('Could not verify that code. Try again.');
    }
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    verify(code);
  };

  return (
    <div style={{ minHeight: '100vh', background: token.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: font.body }}>
      <form onSubmit={submit} style={{ width: '100%', maxWidth: 320 }}>
        <h1 style={{ fontFamily: font.display, fontWeight: 800, fontSize: 26, color: token.text, margin: '0', textAlign: 'center' }}>
          Studio passcode
        </h1>
        <div style={{ margin: '28px auto', display: 'flex', justifyContent: 'center' }}>
          <PasscodeInput
            value={code}
            onChange={(v) => { setCode(v); if (invalid) setInvalid(false); }}
            onComplete={(v) => { setCode(v); verify(v); }}
            length={6}
            invalid={invalid}
            ariaLabel="Studio access code"
          />
        </div>
        {devHint && (
          <div style={{ textAlign: 'center', fontSize: 11, color: token.muted, fontFamily: font.mono, marginTop: 4 }}>
            dev build: use code <strong>000000</strong>
          </div>
        )}
        {error && (
          <div style={{ textAlign: 'center', fontSize: 12, color: control.danger, marginTop: 14 }}>{error}</div>
        )}
      </form>
    </div>
  );
}