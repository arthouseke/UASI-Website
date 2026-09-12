'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, ArrowLeft, ChevronRight, Mail } from 'lucide-react';
import { getAllFilms } from '@/lib/films';
import Wordmark from '@/components/Wordmark';
import { palette } from '@/lib/tokens';
import Turnstile, { type TurnstileHandle } from '@/components/Turnstile';

type Stage = 'choose' | 'name' | 'credentials' | 'login' | 'success';
type Mode = 'login' | 'signup';

const FALLBACK_POSTERS = [
  '/assets/images/portraits/Interstellar.webp',
  '/assets/images/portraits/Babylon.webp',
  '/assets/images/portraits/City of God.webp',
  '/assets/images/portraits/Gladiator.webp',
  '/assets/images/portraits/Fantstic Mr. Fox.webp',
];

// Cloudflare Turnstile is host-bound — Cloudflare only verifies the widget for
// the configured hostnames, so on localhost/LAN it errors ("challenges.cloudflare.com …").
// Default: only enable in production. To keep the widget on during local dev against
// a localhost-compatible (or test-mode) site key, set NEXT_PUBLIC_TURNSTILE_ENABLED=1.
const TURNSTILE_SITE_KEY =
  process.env.NODE_ENV === 'production' || process.env.NEXT_PUBLIC_TURNSTILE_ENABLED === '1'
    ? (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '')
    : '';

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('signup');
  const [stage, setStage] = useState<Stage>('choose');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [posters, setPosters] = useState<string[]>(FALLBACK_POSTERS);
  const [backdropReady, setBackdropReady] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const turnstileRef = useRef<TurnstileHandle | null>(null);

  // Load real film portraits for the blurred backdrop.
  useEffect(() => {
    (async () => {
      try {
        const allFilms = await getAllFilms();
        const srcs = (allFilms || []).map((f: any) => f.portrait || f.hero || '').filter(Boolean).slice(0, 24);
        if (srcs.length > 0) setPosters(srcs);
      } catch {}
      setBackdropReady(true);
    })();
  }, []);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const resetTurnstile = () => {
    setTurnstileToken('');
    turnstileRef.current?.reset();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (mode === 'login') {
      if (!email || !password) { setError('Add your email and password — both are required.'); return; }
      if (TURNSTILE_SITE_KEY && !turnstileToken) { setError('Please complete the security check before continuing.'); return; }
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
        router.push('/dashboard');
      } catch (err: any) {
        setError(err.message || 'Something went wrong. Please try again.');
        resetTurnstile();
      } finally {
        setLoading(false);
      }
      return;
    }
    // signup
    if (stage === 'name' && !name.trim()) { setError('Enter your name to continue.'); return; }
    if (stage === 'credentials') {
      if (!email || !password) { setError('Add your email and password — both are required.'); return; }
      if (password.length < 6) { setError('Password is too short — use at least 6 characters.'); return; }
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
        setStage('success');
      } catch (err: any) {
        setError(err.message || 'Something went wrong. Please try again.');
        resetTurnstile();
      } finally {
        setLoading(false);
      }
    }
  };

  const pickMode = (m: Mode) => { setMode(m); setError(''); setTurnstileToken(''); };
  const goTo = (s: Stage) => { setStage(s); setError(''); setTurnstileToken(''); };
  const back = () => { if (stage === 'credentials') goTo('name'); else if (stage === 'name') goTo('choose'); else if (stage === 'login') goTo('choose'); };

  const islandPad = isMobile ? '32px 22px' : '56px 48px';

  return (
    <div className="page-fade" style={{ minHeight: '100vh', position: 'relative', overflow: 'hidden', background: palette.void, fontFamily: "'Hanken Grotesk', sans-serif", color: palette.newsprint }}>
      {/* Poster sea — un-blurred stills at low brightness (no blur-to-sharp reveal). */}
      <div aria-hidden style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gridAutoRows: 'minmax(200px, 1fr)', opacity: backdropReady ? 1 : 0, transition: 'opacity 0.5s ease' }}>
        {posters.map((src, i) => (
          <img key={i} src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.4) saturate(0.8)', transform: 'scale(1.15)' }} />
        ))}
      </div>
      {/* Void vignette */}
      <div aria-hidden style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at center, rgba(5,5,5,0.32) 0%, rgba(5,5,5,0.94) 100%)' }} />

      {/* Island */}
      <div style={{ position: 'relative', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <div style={{ width: '100%', maxWidth: 560, background: palette.void, borderRadius: isMobile ? 0 : 0, border: isMobile ? 'none' : '1px solid rgba(155,160,172,0.22)', boxShadow: isMobile ? 'none' : '0 30px 80px rgba(0,0,0,0.55)', padding: islandPad, display: 'flex', flexDirection: 'column' }}>
          {/* Riso bloodline — a thin accent rule across the top */}
          <div style={{ height: 1, background: 'rgba(232,54,47,0.7)', marginBottom: 24 }} />
          {/* Top row: brand + back */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
            <Wordmark size={20} href="/" />
            {(stage === 'name' || stage === 'credentials' || stage === 'login') ? (
              <button onClick={back} aria-label="Back" style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'rgba(237,230,214,0.4)', display: 'flex' }}>
                <ArrowLeft size={18} />
              </button>
            ) : (
              <span />
            )}
          </div>

          {stage === 'success' ? (
            <div style={{ textAlign: 'center', padding: '40px 0' }}>
              <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'rgba(155,160,172,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#E8362F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 2L11 13"/><path d="M22 2L15 22L11 13L2 9L22 2Z"/></svg>
              </div>
              <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 22, color: '#EDE6D6', margin: '0 0 8px' }}>Check your email</h2>
              <p style={{ fontSize: 13, color: 'rgba(237,230,214,0.5)', lineHeight: 1.6, maxWidth: 320, margin: '0 auto 24px' }}>
                We sent a confirmation link to <strong style={{ color: '#EDE6D6' }}>{email}</strong>. Click it to activate your account.
              </p>
              <button onClick={() => { goTo('choose'); setEmail(''); setPassword(''); setName(''); }}
                style={{ background: 'transparent', border: '1px solid rgba(155,160,172,0.3)', padding: '10px 20px', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 10, letterSpacing: '0.08em', color: '#E8362F', cursor: 'pointer', textTransform: 'uppercase' }}>
                Back to Sign In
              </button>
            </div>
          ) : (
            <>
              {stage === 'choose' && (
                <>
                  <h1 style={{ margin: '0 0 6px', fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 'clamp(26px, 4vw, 32px)', letterSpacing: '-0.02em', color: '#EDE6D6' }}>
                    {mode === 'signup' ? 'Join Arthouse' : 'Welcome back'}
                  </h1>
                  <p style={{ margin: '0 0 24px', fontSize: 13, color: 'rgba(237,230,214,0.55)', lineHeight: 1.5 }}>
                    {mode === 'signup' ? 'A curated cinema worth joining — watch free, find your next film.' : 'Pick up right where you left off.'}
                  </p>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 28 }}>
                    <button onClick={() => pickMode('login')}
                      style={{ flex: 1, padding: '13px 0', background: mode === 'login' ? '#E8362F' : 'transparent', border: '1.5px solid', borderColor: mode === 'login' ? '#E8362F' : 'rgba(155,160,172,0.3)', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: mode === 'login' ? '#050505' : 'rgba(237,230,214,0.5)', textTransform: 'uppercase', cursor: 'pointer', borderRadius: 8, transition: 'all 0.2s' }}>
                      Log in
                    </button>
                    <button onClick={() => pickMode('signup')}
                      style={{ flex: 1, padding: '13px 0', background: mode === 'signup' ? '#E8362F' : 'transparent', border: '1.5px solid', borderColor: mode === 'signup' ? '#E8362F' : 'rgba(155,160,172,0.3)', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: mode === 'signup' ? '#050505' : 'rgba(237,230,214,0.5)', textTransform: 'uppercase', cursor: 'pointer', borderRadius: 8, transition: 'all 0.2s' }}>
                      Sign up
                    </button>
                  </div>
                  <button onClick={() => goTo(mode === 'signup' ? 'name' : 'login')}
                    style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '14px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', borderRadius: 2, fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 13, fontWeight: 600, letterSpacing: '0.04em', color: '#EDE6D6', cursor: 'pointer', transition: 'all 0.2s' }}>
                    <Mail size={16} color="#E8362F" /> Continue with Email
                  </button>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '20px 0' }}>
                    <div style={{ flex: 1, height: 1, background: 'rgba(155,160,172,0.25)' }} />
                    <span style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(237,230,214,0.3)', textTransform: 'uppercase' }}>or</span>
                    <div style={{ flex: 1, height: 1, background: 'rgba(155,160,172,0.25)' }} />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <button aria-label="Continue with Google" title="Google sign-in coming soon"
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '13px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', borderRadius: 2, cursor: 'pointer', color: 'rgba(237,230,214,0.7)', transition: 'all 0.2s', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 12, fontWeight: 600 }}>
                      <svg width="16" height="16" viewBox="0 0 24 24"><path fill="#EA4335" d="M12 10v4h5.1c-.2 1.1-1.2 3.1-3.4 4.3-1.2.7-2.6 1-4.4 1-3.6 0-6.6-2.4-7.7-5.6C1.3 9.1 1.2 8.2 1.2 7.2c.1-2.9 1.3-5.6 3.2-7.6 5.2-3.2 11.6-3.2 16.8 0 .9.7 1.7 1.5 2.4 2.4l-3.2 3.1c-2.3-2.2-5.9-2.8-8.7-1.7l-3.2-3.2z"/></svg>
                      Google
                    </button>
                    <button aria-label="Continue with Apple" title="Apple sign-in coming soon"
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '13px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', borderRadius: 2, cursor: 'pointer', color: 'rgba(237,230,214,0.7)', transition: 'all 0.2s', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 12, fontWeight: 600 }}>
                      <svg width="16" height="16" viewBox="0 0 24 24"><path fill="#EDE6D6" d="M16.4 12.7c0-2 1.6-3 1.7-3.1-.9-1.4-2.4-1.6-2.9-1.6-1.2-.1-2.4.7-3 .7s-1.6-.7-2.6-.7c-1.3 0-2.6.8-3.3 2-1.4 2.4-.4 6 1 8 .7 1 1.5 2.1 2.5 2 .9-.1 1.4-.7 2.6-.7s1.6.6 2.7.6c1.1 0 1.8-1 2.5-2 .8-1.2 1.1-2.4 1.1-2.4s-1.8-.8-2-3.5zM14.2 6.5c.6-.7 1-1.7.9-2.6-.9 0-1.9.6-2.6 1.3-.6.7-1.1 1.6-1 2.6 1 .1 2-.2 2.7-1.3z"/></svg>
                      Apple
                    </button>
                  </div>
                </>
              )}
              {stage === 'name' && (
                <form onSubmit={submit}>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 24, alignItems: 'center' }}>
                    {['Choose', 'Name', 'Create'].map((s, i) => (
                      <span key={s} style={{ fontSize: 10, letterSpacing: '0.12em', color: i === 0 ? 'rgba(237,230,214,0.35)' : 'rgba(237,230,214,0.35)', textTransform: 'uppercase' }}>{s}{i < 2 ? ' →' : ''}</span>
                    ))}
                  </div>
                  <h1 style={{ margin: '0 0 6px', fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 26, color: '#EDE6D6' }}>What should we call you?</h1>
                  <p style={{ margin: '0 0 24px', fontSize: 13, color: 'rgba(237,230,214,0.55)' }}>We use this as your profile name.</p>
                  <input autoFocus type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Jordan Blake" aria-label="Your name"
                    style={{ width: '100%', padding: '13px 14px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', borderRadius: 2, color: '#EDE6D6', fontSize: 14, boxSizing: 'border-box', fontFamily: "'Hanken Grotesk', sans-serif" }} />
                  {error && <div style={{ marginTop: 14, fontSize: 12, color: '#e05555', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.2)', padding: '10px 14px' }}>{error}</div>}
                  <button type="submit" disabled={loading}
                    style={{ marginTop: 20, width: '100%', padding: '14px', background: loading ? 'rgba(232,54,47,0.6)' : '#E8362F', border: '1.5px solid #E8362F', borderRadius: 2, color: '#050505', fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                    Continue <ChevronRight size={14} />
                  </button>
                </form>
              )}
              {stage === 'credentials' && (
                <form onSubmit={submit}>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 24, alignItems: 'center' }}>
                    {['Choose', 'Name', 'Create'].map((s, i) => (
                      <span key={s} style={{ fontSize: 10, letterSpacing: '0.12em', color: i <= 1 ? 'rgba(237,230,214,0.6)' : 'rgba(237,230,214,0.35)', textTransform: 'uppercase' }}>{s}{i < 2 ? ' →' : ''}</span>
                    ))}
                  </div>
                  <h1 style={{ margin: '0 0 6px', fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 26, color: '#EDE6D6' }}>Create your account</h1>
                  <p style={{ margin: '0 0 24px', fontSize: 13, color: 'rgba(237,230,214,0.55)' }}>One last step — your email and a password.</p>
                  <input autoFocus type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your@email.com" aria-label="Email"
                    style={{ width: '100%', padding: '13px 14px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', borderRadius: 2, color: '#EDE6D6', fontSize: 14, boxSizing: 'border-box', marginBottom: 12, fontFamily: "'Hanken Grotesk', sans-serif" }} />
                  <div style={{ position: 'relative' }}>
                    <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" aria-label="Password"
                      style={{ width: '100%', padding: '13px 44px 13px 14px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', borderRadius: 2, color: '#EDE6D6', fontSize: 14, boxSizing: 'border-box', fontFamily: "'Hanken Grotesk', sans-serif" }} />
                    <button type="button" onClick={() => setShowPassword(s => !s)} style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#9BA0AC', padding: 0 }}>
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {TURNSTILE_SITE_KEY && (
                    <div style={{ marginTop: 16 }}>
                      <Turnstile ref={turnstileRef} siteKey={TURNSTILE_SITE_KEY} onToken={setTurnstileToken} onExpire={() => setTurnstileToken('')} />
                    </div>
                  )}
                  {error && <div style={{ marginTop: 14, fontSize: 12, color: '#e05555', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.2)', padding: '10px 14px' }}>{error}</div>}
                  <button type="submit" disabled={loading}
                    style={{ marginTop: 20, width: '100%', padding: '14px', background: loading ? 'rgba(232,54,47,0.6)' : '#E8362F', border: '1.5px solid #E8362F', borderRadius: 2, color: '#050505', fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                    {loading ? 'Creating…' : 'Create Account'} <ChevronRight size={14} />
                  </button>
                </form>
              )}
              {stage === 'login' && (
                <form onSubmit={submit}>
                  <h1 style={{ margin: '0 0 6px', fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 26, color: '#EDE6D6' }}>Welcome back</h1>
                  <p style={{ margin: '0 0 24px', fontSize: 13, color: 'rgba(237,230,214,0.55)' }}>Log in to keep watching.</p>
                  <input autoFocus type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your@email.com" aria-label="Email"
                    style={{ width: '100%', padding: '13px 14px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', borderRadius: 2, color: '#EDE6D6', fontSize: 14, boxSizing: 'border-box', marginBottom: 12, fontFamily: "'Hanken Grotesk', sans-serif" }} />
                  <div style={{ position: 'relative' }}>
                    <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" aria-label="Password"
                      style={{ width: '100%', padding: '13px 44px 13px 14px', background: 'rgba(155,160,172,0.06)', border: '1px solid rgba(155,160,172,0.3)', borderRadius: 2, color: '#EDE6D6', fontSize: 14, boxSizing: 'border-box', fontFamily: "'Hanken Grotesk', sans-serif" }} />
                    <button type="button" onClick={() => setShowPassword(s => !s)} style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#9BA0AC', padding: 0 }}>
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
                    <button type="button" onClick={async () => { if (!email) { setError('Enter your email first.'); return; } setError(''); try { const { createClient } = await import('@/lib/supabase/client'); await createClient().auth.resetPasswordForEmail(email); setError('Password reset link sent — check your inbox.'); } catch (err: any) { setError(err.message || 'Could not send reset link.'); } }}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 11, color: '#9BA0AC', textDecoration: 'underline' }}>
                      Forgot password?
                    </button>
                  </div>
                  {TURNSTILE_SITE_KEY && (
                    <div style={{ marginTop: 16 }}>
                      <Turnstile ref={turnstileRef} siteKey={TURNSTILE_SITE_KEY} onToken={setTurnstileToken} onExpire={() => setTurnstileToken('')} />
                    </div>
                  )}
                  {error && <div style={{ marginTop: 14, fontSize: 12, color: '#e05555', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.2)', padding: '10px 14px' }}>{error}</div>}
                  <button type="submit" disabled={loading}
                    style={{ marginTop: 20, width: '100%', padding: '14px', background: loading ? 'rgba(232,54,47,0.6)' : '#E8362F', border: '1.5px solid #E8362F', borderRadius: 2, color: '#050505', fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', cursor: 'pointer' }}>
                    {loading ? 'Logging in…' : 'Log In'}
                  </button>
                </form>
              )}
            </>
          )}

          <p style={{ textAlign: 'center', marginTop: 24, fontSize: 12, color: 'rgba(155,160,172,0.6)' }}>
            {mode === 'login' ? (
              <span onClick={() => { pickMode('signup'); goTo('choose'); }} style={{ cursor: 'pointer', color: '#E8362F', fontWeight: 600, marginRight: 4 }}>New here? Sign up</span>
            ) : (
              <span onClick={() => { pickMode('login'); goTo('choose'); }} style={{ cursor: 'pointer', color: '#E8362F', fontWeight: 600, marginRight: 4 }}>Already a member? Log in</span>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}