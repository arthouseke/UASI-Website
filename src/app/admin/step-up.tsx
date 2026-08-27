'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock } from 'lucide-react';
import Wordmark from '@/components/Wordmark';

export default function AdminStepUp({ devHint }: { devHint: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/admin/step-up', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error || 'That code didn’t work. Try again.');
        return;
      }
      router.refresh();
    } catch {
      setError('Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: '#050505', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: "'Hanken Grotesk', sans-serif" }}>
      <form onSubmit={submit}
        style={{ width: '100%', maxWidth: 400, border: '1px solid rgba(155,160,172,0.2)', background: '#1a1a1a', padding: 40 }}>
        <div style={{ marginBottom: 28 }}>
          <Wordmark size={20} />
        </div>
        <div style={{ fontSize: 10, letterSpacing: '0.18em', color: '#2D5FE8', textTransform: 'uppercase', fontWeight: 600, marginBottom: 12 }}>
          Restricted area
        </div>
        <h1 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 22, color: '#EDE6D6', margin: '0 0 10px' }}>
          Confirm it’s you
        </h1>
        <p style={{ fontSize: 13, color: 'rgba(237,230,214,0.55)', lineHeight: 1.6, margin: '0 0 24px' }}>
          Admin access requires a fresh confirmation. Enter your access code below.
        </p>

        {devHint && (
          <div style={{ fontSize: 11, color: '#9BA0AC', background: 'rgba(45,95,232,0.08)', border: '1px solid rgba(45,95,232,0.2)', padding: '10px 12px', marginBottom: 18, fontFamily: "'IBM Plex Mono', monospace" }}>
            dev build — use code <strong>000000</strong>
          </div>
        )}

        <input
          type="password"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Access code"
          aria-label="Admin access code"
          style={{
            width: '100%', padding: '12px 14px', background: '#050505', color: '#EDE6D6',
            border: '1px solid rgba(155,160,172,0.3)', fontSize: 15, boxSizing: 'border-box',
            fontFamily: "'IBM Plex Mono', monospace", letterSpacing: '0.2em', outline: 'none',
          }}
          onFocus={(e) => (e.currentTarget.style.borderColor = '#2D5FE8')}
          onBlur={(e) => (e.currentTarget.style.borderColor = 'rgba(155,160,172,0.3)')}
        />

        {error && (
          <div style={{ fontSize: 12, color: '#E05555', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.2)', padding: '10px 14px', marginTop: 14 }}>
            {error}
          </div>
        )}

        <button type="submit" disabled={busy}
          style={{
            marginTop: 24, width: '100%', padding: '13px', background: busy ? 'rgba(232,54,47,0.6)' : '#E8362F',
            border: '1.5px solid #E8362F', color: '#EDE6D6', fontSize: 12, fontWeight: 700,
            letterSpacing: '0.12em', textTransform: 'uppercase', cursor: busy ? 'not-allowed' : 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
          }}>
          <Lock size={14} /> Confirm
        </button>
      </form>
    </div>
  );
}