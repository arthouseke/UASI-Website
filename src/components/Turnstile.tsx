'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

export interface TurnstileHandle {
  /** Ask the widget to reset and re-issue a fresh token (after a consumed token). */
  reset: () => void;
}

interface TurnstileProps {
  siteKey: string;
  onToken: (token: string) => void;
  onExpire?: () => void;
  onError?: () => void;
}

const SCRIPT_ID = 'cf-turnstile-script';
const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let scriptPromise: Promise<void> | null = null;

function loadTurnstile(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  const w = window as any;
  if (w.turnstile) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Turnstile failed to load')));
      return;
    }
    const s = document.createElement('script');
    s.id = SCRIPT_ID;
    s.src = SCRIPT_URL;
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => {
      scriptPromise = null;
      reject(new Error('Turnstile failed to load'));
    };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

const Turnstile = forwardRef<TurnstileHandle, TurnstileProps>(function Turnstile(
  { siteKey, onToken, onExpire, onError },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const handlersRef = useRef({ onToken, onExpire, onError });
  handlersRef.current = { onToken, onExpire, onError };

  useImperativeHandle(ref, () => ({
    reset() {
      const w = window as any;
      if (widgetIdRef.current && w.turnstile) {
        try {
          w.turnstile.reset(widgetIdRef.current);
        } catch {
          /* noop */
        }
      }
    },
  }));

  useEffect(() => {
    let cancelled = false;
    loadTurnstile()
      .then(() => {
        if (cancelled || !containerRef.current) return;
        const w = window as any;
        if (!w.turnstile?.render) return;
        widgetIdRef.current = w.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          callback: (token: string) => handlersRef.current.onToken(token),
          'expired-callback': () => handlersRef.current.onExpire?.(),
          'error-callback': () => handlersRef.current.onError?.(),
        });
      })
      .catch(() => handlersRef.current.onError?.());

    return () => {
      cancelled = true;
      const w = window as any;
      if (widgetIdRef.current && w.turnstile) {
        try {
          w.turnstile.remove(widgetIdRef.current);
        } catch {
          /* noop */
        }
      }
    };
  }, [siteKey]);

  return <div ref={containerRef} />;
});

export default Turnstile;
