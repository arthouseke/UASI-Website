'use client';

import { useRef, useState } from 'react';
import { cn } from 'cn';

import { Button } from "@/components/shadcn/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/shadcn/field"
import { Input } from "@/components/shadcn/input"
import Turnstile, { type TurnstileHandle } from '@/components/Turnstile';
import { TURNSTILE_SITE_KEY } from '@/lib/turnstile';

export function SignupForm({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const turnstileRef = useRef<TurnstileHandle | null>(null);

  const resetTurnstile = () => {
    setTurnstileToken('');
    turnstileRef.current?.reset();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) { setError('Enter your name to continue.'); return; }
    if (!email || !password) { setError('Add your email and password — both are required.'); return; }
    if (password.length < 6) { setError('Password is too short — use at least 6 characters.'); return; }
    if (password !== confirm) { setError('Passwords do not match.'); return; }
    if (TURNSTILE_SITE_KEY && !turnstileToken) { setError('Please complete the security check before continuing.'); return; }
    setLoading(true);
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { error: err } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: name.trim() },
          ...(TURNSTILE_SITE_KEY ? { captchaToken: turnstileToken } : {}),
        },
      });
      if (err) throw err;
      setDone(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setError(msg || 'Something went wrong. Please try again.');
      resetTurnstile();
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div className={cn('flex flex-col gap-6', className)} {...props}>
        <div className="flex flex-col items-center gap-2 text-center">
          <h1 className="text-2xl font-extrabold font-heading">Check your email</h1>
          <FieldDescription>
            We sent a confirmation link to <strong>{email}</strong>. Click it to
            finish creating your account.
          </FieldDescription>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col gap-6', className)} {...props}>
      <form onSubmit={submit}>
        <FieldGroup>
          <div className="flex flex-col items-center gap-2 text-center">
            <h1 className="text-2xl font-extrabold font-heading">
              Create your account
            </h1>
            <FieldDescription>
              Already have an account?{' '}
              <a href="/login" className="hover:text-primary">
                Sign in
              </a>
            </FieldDescription>
          </div>
          <Field>
            <FieldLabel htmlFor="name">Full Name</FieldLabel>
                <Input
                  id="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Jane Doe"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoFocus
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="m@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </Field>
              <Field className="grid grid-cols-2 gap-4">
                <Field>
                  <FieldLabel htmlFor="password">Password</FieldLabel>
                  <Input
                    id="password"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="confirm-password">
                    Confirm Password
                  </FieldLabel>
                  <Input
                    id="confirm-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    required
                  />
                </Field>
                <FieldDescription>
                  Must be at least 6 characters long.
                </FieldDescription>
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
                  {loading ? 'Creating…' : 'Create Account'}
                </Button>
              </Field>
            </FieldGroup>
          </form>
      <FieldDescription className="px-6 text-center">
        By clicking continue, you agree to our{' '}
        <a href="#" className="hover:text-primary">
          Terms of Service
        </a>{' '}
        and{' '}
        <a href="#" className="hover:text-primary">
          Privacy Policy
        </a>
        .
      </FieldDescription>
    </div>
  );
}
