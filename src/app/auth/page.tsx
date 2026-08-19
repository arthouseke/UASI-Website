'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Eye, EyeOff, ArrowLeft, ChevronRight } from 'lucide-react';
import { getAllFilms } from '@/lib/films';
const FALLBACK_POSTERS = [
  { src: '/assets/images/portraits/Interstellar.webp',     title: 'Interstellar',      year: '2014' },
  { src: '/assets/images/portraits/Babylon.webp',          title: 'Babylon',           year: '2022' },
  { src: '/assets/images/portraits/City of God.webp',      title: 'City of God',       year: '2002' },
  { src: '/assets/images/portraits/Gladiator.webp',        title: 'Gladiator',         year: '2000' },
  { src: '/assets/images/portraits/Fantstic Mr. Fox.webp', title: 'Fantastic Mr. Fox', year: '2009' },
];

const LOGO = '/assets/icons/WORDMARK.png';

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'signup'>('signup');
  const [role, setRole] = useState<'member' | 'creator'>('member');
  const [posterIdx, setPosterIdx] = useState(0);
  const [fadingOut, setFadingOut] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [signUpSuccess, setSignUpSuccess] = useState(false);
  // Visible by default so the form renders even if hydration never runs
  // (stale cached JS chunks, extensions, etc.). The opacity/transform
  // transitions below simply become no-ops once loaded is true.
  const [loaded, setLoaded] = useState(true);
  const [posters, setPosters] = useState(FALLBACK_POSTERS);

  useEffect(() => { setLoaded(true); }, []);

  useEffect(() => {
    (async () => {
      try {
        const allFilms = await getAllFilms();
        if (allFilms && allFilms.length > 0) {
          const dbPosters = allFilms
            .filter(f => f.portrait)
            .slice(0, 6)
            .map(f => ({ src: f.portrait, title: f.title, year: f.year }));
          if (dbPosters.length > 0) setPosters(dbPosters);
        }
      } catch {}
    })();
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setFadingOut(true);
      setTimeout(() => {
        setPosterIdx(i => (i + 1) % posters.length);
        setFadingOut(false);
      }, 600);
    }, 4000);
    return () => clearInterval(interval);
  }, [posters.length]);

  const currentPoster = posters[posterIdx];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email || !password) { setError('Please fill in all fields.'); return; }
    if (mode === 'signup' && !name) { setError('Please enter your name.'); return; }
    if (password.length < 6) { setError('Password must be at least 6 characters.'); return; }
    setLoading(true);

    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      if (mode === 'signup') {
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { display_name: name } },
        });
        if (signUpError) throw signUpError;
        setSignUpSuccess(true);
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        router.push('/dashboard');
      }
    } catch (err: any) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = () => {
    setMode(m => m === 'login' ? 'signup' : 'login');
    setError('');
  };

  const submitLabel = () => {
    if (loading) return mode === 'login' ? 'Signing in...' : 'Creating account...';
    if (role === 'creator' && mode === 'signup') return 'Join as Creator';
    if (role === 'creator' && mode === 'login') return 'Creator Sign In';
    if (mode === 'login') return 'Log In';
    return 'Create Account';
  };

  return (
    <div className="page-fade" style={{ minHeight: '100vh', display: 'flex', background: '#111111', fontFamily: "'Inter', sans-serif", color: '#F4EFE7' }}>
      {/* Left: Poster */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden', display: 'none' }} className="auth-left">
        <img src={currentPoster.src} alt={currentPoster.title}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center', opacity: fadingOut ? 0 : 1, transition: 'opacity 0.6s ease', filter: 'brightness(0.5) saturate(0.8)' }} />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to right, transparent 50%, #111111 100%)' }} />
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '50%', background: 'linear-gradient(to top, rgba(0,0,0,0.95) 0%, transparent 100%)' }} />
        <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', fontSize: 120, fontFamily: "'Syne', sans-serif", fontWeight: 900, letterSpacing: '0.3em', color: 'rgba(244,239,231,0.025)', pointerEvents: 'none', userSelect: 'none', whiteSpace: 'nowrap' }}>A R T H O U S E</div>
        <div style={{ position: 'absolute', right: 0, top: 0, width: '40%', height: '100%', background: 'linear-gradient(160deg, rgba(109,0,26,0.3) 0%, transparent 100%)', clipPath: 'polygon(30% 0%, 100% 0%, 100% 100%, 0% 100%)', transform: loaded ? 'translateX(0)' : 'translateX(100%)', transition: 'transform 0.7s ease-out' }} />
        <div style={{ position: 'absolute', top: '25%', left: '-20%', width: '140%', height: 1, background: 'linear-gradient(to right, transparent, rgba(109,0,26,0.2), transparent)', transform: 'rotate(-3deg)', pointerEvents: 'none', opacity: loaded ? 1 : 0, transition: 'opacity 0.8s ease-out', transitionDelay: '0.4s' }} />
        <div style={{ position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center', gap: 12, writingMode: 'vertical-lr', letterSpacing: '0.28em', opacity: loaded ? 1 : 0, transition: 'opacity 0.5s ease-out', transitionDelay: '0.7s' }}>
          <div style={{ width: 2, height: 40, background: '#6d001a' }} />
          <span style={{ fontSize: 9, color: '#6d001a', textTransform: 'uppercase', fontWeight: 600 }}>Now Streaming</span>
          <div style={{ width: 2, height: 40, background: '#6d001a' }} />
        </div>
        <div style={{ position: 'absolute', top: 32, left: 36, display: 'flex', alignItems: 'center', gap: 10 }}>
          <img src={LOGO} alt="Arthouse" style={{ height: 120, objectFit: 'contain', filter: 'drop-shadow(0 2px 10px rgba(109,0,26,0.4))' }} />
        </div>
        <Link href="/"
          style={{ position: 'absolute', top: 32, right: 36, width: 40, height: 40, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <ArrowLeft size={14} color="rgba(244,239,231,0.7)" />
        </Link>
        <div style={{ position: 'absolute', bottom: 40, left: 36, opacity: fadingOut ? 0 : 1, transition: 'opacity 0.6s ease' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <div style={{ width: 20, height: 1, background: '#6d001a' }} />
            <span style={{ fontSize: 9, letterSpacing: '0.2em', color: '#6d001a', textTransform: 'uppercase', fontWeight: 600 }}>Now Streaming</span>
          </div>
          <div style={{ fontSize: 26, fontWeight: 800, color: '#F4EFE7', letterSpacing: '-0.02em', fontFamily: "'Syne', sans-serif" }}>{currentPoster.title}</div>
          <div style={{ fontSize: 11, color: 'rgba(244,239,231,0.4)', marginTop: 3, letterSpacing: '0.06em' }}>{currentPoster.year}</div>
        </div>
        <div style={{ position: 'absolute', bottom: 40, right: 36, display: 'flex', gap: 6, alignItems: 'center' }}>
          {posters.map((_, i) => (
            <div key={i} onClick={() => setPosterIdx(i)}
              style={{ width: i === posterIdx ? 24 : 6, height: 6, background: i === posterIdx ? '#6d001a' : 'rgba(255,255,255,0.15)', cursor: 'pointer', transition: 'all 0.3s' }} />
          ))}
        </div>
      </div>

      {/* Right: Form */}
      <div style={{ width: '100%', maxWidth: 480, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '48px 56px', background: '#111111', position: 'relative' }} className="auth-right">
        <div style={{ position: 'absolute', top: 0, right: 0, width: 48, height: 48, background: 'rgba(109,0,26,0.08)', clipPath: 'polygon(100% 0, 0 0, 100% 100%)', pointerEvents: 'none', opacity: loaded ? 1 : 0, transition: 'opacity 0.6s ease-out' }} />

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 40 }} className="auth-mobile-logo">
          <img src={LOGO} alt="Arthouse" style={{ height: 120, objectFit: 'contain', filter: 'drop-shadow(0 2px 8px rgba(109,0,26,0.35))' }} />
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 32, opacity: loaded ? 1 : 0, transform: loaded ? 'translateY(0)' : 'translateY(16px)', transition: 'opacity 0.5s ease-out, transform 0.5s ease-out' }}>
          <button onClick={() => setRole('member')}
            style={{ flex: 1, padding: '14px 0', background: role === 'member' ? '#6d001a' : 'transparent', border: '1.5px solid', borderColor: role === 'member' ? '#6d001a' : 'rgba(255,255,255,0.12)', fontFamily: "'Inter', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: role === 'member' ? '#F4EFE7' : 'rgba(244,239,231,0.3)', textTransform: 'uppercase', cursor: 'pointer', transition: 'all 0.25s' }}>
            Member
          </button>
          <button onClick={() => setRole('creator')}
            style={{ flex: 1, padding: '14px 0', background: role === 'creator' ? '#6d001a' : 'transparent', border: '1.5px solid', borderColor: role === 'creator' ? '#6d001a' : 'rgba(255,255,255,0.12)', fontFamily: "'Inter', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: role === 'creator' ? '#F4EFE7' : 'rgba(244,239,231,0.3)', textTransform: 'uppercase', cursor: 'pointer', transition: 'all 0.25s' }}>
            Creator
          </button>
        </div>
        {role === 'creator' && (
          <div style={{ fontSize: 9, letterSpacing: '0.1em', color: 'rgba(109,0,26,0.6)', textTransform: 'uppercase', fontWeight: 500, marginBottom: 24, marginTop: -20, paddingLeft: 2, opacity: loaded ? 1 : 0, transition: 'opacity 0.4s ease-out', transitionDelay: '0.15s' }}>
            — For filmmakers & curators
          </div>
        )}

        {signUpSuccess ? (
          <div style={{ textAlign: 'center', padding: '40px 0', opacity: loaded ? 1 : 0, transition: 'opacity 0.5s ease-out' }}>
            <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'rgba(109,0,26,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#6d001a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 2L11 13"/><path d="M22 2L15 22L11 13L2 9L22 2Z"/></svg>
            </div>
            <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 22, color: '#F4EFE7', margin: '0 0 8px' }}>Check your email</h2>
            <p style={{ fontSize: 13, color: 'rgba(244,239,231,0.5)', fontFamily: "'Inter', sans-serif", lineHeight: 1.6, maxWidth: 320, margin: '0 auto 24px' }}>
              We sent a confirmation link to <strong style={{ color: '#F4EFE7' }}>{email}</strong>. Click it to activate your account.
            </p>
            <p style={{ fontSize: 11, color: '#555', fontFamily: "'Inter', sans-serif" }}>
              Didn't receive it?{' '}
              <span style={{ color: '#6d001a', cursor: 'pointer' }}>Resend</span>
            </p>
            <button onClick={() => { setSignUpSuccess(false); setMode('login'); setEmail(''); setPassword(''); setName(''); }}
              style={{ marginTop: 24, background: 'transparent', border: '1px solid rgba(109,0,26,0.3)', padding: '10px 20px', fontFamily: "'Inter', sans-serif", fontSize: 10, letterSpacing: '0.08em', color: '#6d001a', cursor: 'pointer', textTransform: 'uppercase' }}>
              Back to Log In
            </button>
          </div>
        ) : (
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {mode === 'signup' && (
            <div style={{ opacity: loaded ? 1 : 0, transform: loaded ? 'translateY(0)' : 'translateY(12px)', transition: 'opacity 0.4s ease-out, transform 0.4s ease-out', transitionDelay: '0.2s' }}>
              <label style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.3)', textTransform: 'uppercase', display: 'block', marginBottom: 8, fontWeight: 500 }}>Full Name</label>
              <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Jordan Blake"
                style={inputStyle}
                onFocus={e => Object.assign(e.target.style, inputFocusStyle)}
                onBlur={e => Object.assign(e.target.style, inputStyle)} />
            </div>
          )}
          <div style={{ opacity: loaded ? 1 : 0, transform: loaded ? 'translateY(0)' : 'translateY(12px)', transition: 'opacity 0.4s ease-out, transform 0.4s ease-out', transitionDelay: '0.28s' }}>
            <label style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.3)', textTransform: 'uppercase', display: 'block', marginBottom: 8, fontWeight: 500 }}>Email</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="your@email.com"
              style={inputStyle}
              onFocus={e => Object.assign(e.target.style, inputFocusStyle)}
              onBlur={e => Object.assign(e.target.style, inputStyle)} />
          </div>
          <div style={{ opacity: loaded ? 1 : 0, transform: loaded ? 'translateY(0)' : 'translateY(12px)', transition: 'opacity 0.4s ease-out, transform 0.4s ease-out', transitionDelay: '0.36s' }}>
            <label style={{ fontSize: 10, letterSpacing: '0.12em', color: 'rgba(244,239,231,0.3)', textTransform: 'uppercase', display: 'block', marginBottom: 8, fontWeight: 500 }}>Password</label>
            <div style={{ position: 'relative' }}>
              <input type={showPassword ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••"
                style={inputStyle}
                onFocus={e => Object.assign(e.target.style, inputFocusStyle)}
                onBlur={e => Object.assign(e.target.style, inputStyle)} />
              <button type="button" onClick={() => setShowPassword(s => !s)}
                style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#555', padding: 0 }}>
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          {error && (
            <div style={{ fontSize: 12, color: '#e05555', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.2)', padding: '10px 14px' }}>
              {error}
            </div>
          )}

          {mode === 'signup' && (
            <p style={{ fontSize: 11, color: '#444', lineHeight: 1.6, margin: '4px 0' }}>
              By signing up you agree to our{' '}
              <span style={{ color: '#6d001a', cursor: 'pointer' }}>Terms of Service</span>
              {' '}and{' '}
              <span style={{ color: '#6d001a', cursor: 'pointer' }}>Privacy Policy</span>.
            </p>
          )}

          <button type="submit" disabled={loading}
            style={{ marginTop: 4, padding: '14px', background: loading ? 'rgba(109,0,26,0.5)' : '#6d001a', border: '1.5px solid #6d001a', color: '#F4EFE7', fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', cursor: loading ? 'not-allowed' : 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, clipPath: 'polygon(0 0, calc(100% - 6px) 0, 100% 6px, 100% 100%, 6px 100%, 0 calc(100% - 6px))' }}>
            {loading ? (
              <><div style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', animation: 'spin 0.7s linear infinite' }} /> {submitLabel()}</>
            ) : (
              <>{submitLabel()} {(role === 'creator' && mode === 'signup') || mode === 'signup' ? <ChevronRight size={13} /> : null}</>
            )}
          </button>
        </form>
        )}

        <p style={{ textAlign: 'center', marginTop: 28, fontSize: 12, color: '#555', opacity: loaded ? 1 : 0, transition: 'opacity 0.5s ease-out', transitionDelay: '0.5s' }}>
          {mode === 'login' ? "New here? " : 'Already a member? '}
          <span onClick={toggleMode} style={{ color: '#6d001a', cursor: 'pointer', fontWeight: 600 }}>
            {mode === 'login' ? 'Sign up' : 'Log in'}
          </span>
        </p>

        <style>{`
          @media (min-width: 768px) {
            .auth-left { display: block !important; }
            .auth-mobile-logo { display: none !important; }
            .auth-right { max-width: 440px !important; }
          }
        `}</style>
      </div>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '12px 14px',
  background: 'rgba(255,255,255,0.04)',
  border: '1px solid rgba(255,255,255,0.09)',
  color: '#F4EFE7',
  fontSize: 13, fontFamily: "'Inter', sans-serif",
  outline: 'none', boxSizing: 'border-box',
  transition: 'border 0.2s, background 0.2s',
};

const inputFocusStyle: React.CSSProperties = {
  ...inputStyle,
  border: '1px solid rgba(109,0,26,0.5)',
  background: 'rgba(109,0,26,0.04)',
};
