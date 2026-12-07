'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { cn } from 'cn';

import { Button } from '@/components/shadcn/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/shadcn/field';
import { Input } from '@/components/shadcn/input';
import Turnstile, { type TurnstileHandle } from '@/components/Turnstile';
import { TURNSTILE_SITE_KEY } from '@/lib/turnstile';

export function LoginForm({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const turnstileRef = useRef<TurnstileHandle | null>(null);

  const resetTurnstile = () => {
    setTurnstileToken('');
    turnstileRef.current?.reset();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email || !password) {
      setError('Enter your email and password.');
      return;
    }
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setError('Complete the security check to continue.');
      return;
    }
    setLoading(true);
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { error: err } = await supabase.auth.signInWithPassword({
        email,
        password,
        options: TURNSTILE_SITE_KEY ? { captchaToken: turnstileToken } : undefined,
      });
      if (err) throw err;
      // Creator onboarding redirects logged-out users here with ?create=1 —
      // after a successful login, send them straight back to where they were headed.
      const createIntent =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('create') === '1';
      router.push(createIntent ? '/create' : '/dashboard');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setError(msg || 'Could not sign you in. Try again.');
      resetTurnstile();
    } finally {
      setLoading(false);
    }
  };

  const forgotPassword = async () => {
    if (!email) {
      setError('Enter your email first.');
      return;
    }
    setError('');
    try {
      const { createClient } = await import('@/lib/supabase/client');
      await createClient().auth.resetPasswordForEmail(email);
      setError('Reset link sent. Check your inbox.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setError(msg || 'Could not send the reset link.');
    }
  };

  return (
    <div className={cn('flex flex-col gap-6', className)} {...props}>
      <form onSubmit={submit}>
        <FieldGroup>
          <div className="flex flex-col items-center gap-2 text-center">
            <h1 className="text-2xl font-extrabold font-heading">Welcome back</h1>
            <FieldDescription>
              Don&apos;t have an account?{' '}
              <a href="/signup" className="hover:text-primary">
                Sign up
              </a>
            </FieldDescription>
          </div>
          <Field>
            <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoFocus
                  required
                />
              </Field>
              <Field>
                <div className="flex items-center">
                  <FieldLabel htmlFor="password">Password</FieldLabel>
                  <button
                    type="button"
                    onClick={forgotPassword}
                    className="ml-auto inline-flex min-h-6 items-center cursor-pointer text-sm underline-offset-4 hover:underline"
                  >
                    Forgot your password?
                  </button>
                </div>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </Field>
              {TURNSTILE_SITE_KEY && (
                <Field>
                  <Turnstile
                    ref={turnstileRef}
                    siteKey={TURNSTILE_SITE_KEY}
                    onToken={setTurnstileToken}
                    onExpire={() => setTurnstileToken('')}
                  />
                </Field>
              )}
              <FieldError>{error}</FieldError>
              <Field>
                <Button type="submit" disabled={loading}>
                  {loading ? 'Signing in…' : 'Sign in'}
                </Button>
              </Field>
            </FieldGroup>
          </form>
    </div>
  );
}
