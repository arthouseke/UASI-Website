'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Check, ChevronRight, Upload, Film, User, FileText } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Checkbox } from '@/components/ui/Selection';
import { palette as p, alpha, token, font } from '@/lib/tokens';

const STEPS = [
  { label: 'About You', icon: <User size={16} /> },
  { label: 'Portfolio', icon: <Film size={16} /> },
  { label: 'Statement', icon: <FileText size={16} /> },
  { label: 'Review', icon: <Check size={16} /> },
];

export default function BecomeACreatorPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [applied, setApplied] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [bio, setBio] = useState('');
  const [portfolioLink, setPortfolioLink] = useState('');
  const [statement, setStatement] = useState('');
  const [agreed, setAgreed] = useState(false);

  const canNext = step === 0 ? name && email : step === 1 ? portfolioLink : step === 2 ? statement : true;

  if (applied) {
    return (
      <div className="page-fade" style={{ minHeight: '100vh', display: 'flex', background: p.void, color: p.newsprint, fontFamily: font.body }}>
        <div style={{ margin: 'auto', textAlign: 'center', padding: '0 24px' }}>
          <div style={{ width: 64, height: 64, borderRadius: '50%', background: alpha(p.smoke, 0.15), border: `2px solid ${p.riso}`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
            <Check size={28} color={p.riso} />
          </div>
          <h1 style={{ fontFamily: font.display, fontWeight: 800, fontSize: 32, margin: '0 0 12px' }}>Application Submitted</h1>
          <p style={{ fontSize: 14, color: alpha(p.newsprint, 0.5), maxWidth: 440, margin: '0 auto 32px', lineHeight: 1.7 }}>
            We have your application. Our curation team reviews it and replies within 5–7 business days.
          </p>
          <Link href="/dashboard"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: p.riso, border: `1px solid ${p.riso}`, padding: '12px 28px', textDecoration: 'none', fontFamily: font.body, fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: p.void, textTransform: 'uppercase' }}>
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <style>{`
        .ah-bac-shell { display: flex; flex-direction: column; }
        .ah-bac-left { width: 100%; display: flex; flex-direction: column; padding: 24px; border-right: none; }
        .ah-bac-title { font-size: 28px; }
        .ah-bac-right { flex: 1; display: flex; flex-direction: column; justify-content: center; padding: 24px; max-width: 560px; }
        @media (min-width: 768px) {
          .ah-bac-shell { flex-direction: row; }
          .ah-bac-left {
            width: 400px;
            flex-shrink: 0;
            padding: 48px;
            border-right: 1px solid ${alpha(p.smoke, 0.15)};
          }
          .ah-bac-title { font-size: 36px; }
          .ah-bac-right { padding: 48px 64px; }
        }
      `}</style>
      <div className="page-fade ah-bac-shell" style={{ minHeight: '100vh', background: p.void, color: p.newsprint, fontFamily: font.body }}>
      {/* Left Panel */}
      <div className="ah-bac-left">
        <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: alpha(p.newsprint, 0.4), textDecoration: 'none', marginBottom: 40 }}>
          <ArrowLeft size={14} /> Back
        </Link>

        <div style={{ marginBottom: 32 }}>
          <div style={{ fontSize: 9, letterSpacing: '0.22em', color: p.riso, textTransform: 'uppercase', fontWeight: 600, marginBottom: 8 }}>Become a Creator</div>
          <h1 className="ah-bac-title" style={{ fontFamily: font.display, fontWeight: 800, lineHeight: 0.95, letterSpacing: '-0.03em', margin: '0 0 12px', color: p.newsprint }}>Join Arthouse Studio</h1>
          <p style={{ fontSize: 13, color: alpha(p.newsprint, 0.45), lineHeight: 1.7, maxWidth: 340 }}>
            Share your films with an audience that came for independent cinema. You are paid for qualifying views, from the first one.
          </p>
        </div>

        {/* Step Progress */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {STEPS.map((s, i) => {
            const active = step === i;
            const done = step > i;
            return (
              <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', background: done ? alpha(token.apparatus, 0.08) : active ? alpha(p.riso, 0.05) : 'transparent', borderLeft: active ? `3px solid ${p.riso}` : done ? `3px solid ${alpha(p.riso,0.3)}` : '3px solid transparent' }}>
                <div style={{ width: 28, height: 28, borderRadius: '50%', background: done ? p.protest : active ? alpha(token.apparatus, 0.2) : alpha(token.text, 0.05), display: 'flex', alignItems: 'center', justifyContent: 'center', color: done ? p.newsprint : active ? p.riso : alpha(p.newsprint, 0.3) }}>
                  {done ? <Check size={12} /> : s.icon}
                </div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: active || done ? 600 : 400, color: active || done ? p.newsprint : alpha(p.newsprint, 0.35) }}>{s.label}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right Panel — Form */}
      <div className="ah-bac-right">
        {step === 0 && (
          <div>
            <h2 style={{ fontFamily: font.display, fontWeight: 700, fontSize: 22, color: p.newsprint, marginBottom: 24 }}>About You</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <label style={{ fontSize: 10, letterSpacing: '0.12em', color: alpha(p.newsprint, 0.35), textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Full Name</label>
                <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Your full name"
                  style={{ width: '100%', padding: '10px 12px', background: alpha(p.smoke, 0.06), border: `1px solid ${alpha(p.smoke,0.3)}`, color: p.newsprint, fontSize: 13, fontFamily: font.body,  }} />
              </div>
              <div>
                <label style={{ fontSize: 10, letterSpacing: '0.12em', color: alpha(p.newsprint, 0.35), textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Email</label>
                <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="your@email.com"
                  style={{ width: '100%', padding: '10px 12px', background: alpha(p.smoke, 0.06), border: `1px solid ${alpha(p.smoke,0.3)}`, color: p.newsprint, fontSize: 13, fontFamily: font.body,  }} />
              </div>
              <div>
                <label style={{ fontSize: 10, letterSpacing: '0.12em', color: alpha(p.newsprint, 0.35), textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Bio</label>
                <textarea value={bio} onChange={e => setBio(e.target.value)} rows={3} placeholder="Tell us about yourself as a filmmaker..."
                  style={{ width: '100%', padding: '10px 12px', background: alpha(p.smoke, 0.06), border: `1px solid ${alpha(p.smoke,0.3)}`, color: p.newsprint, fontSize: 13, fontFamily: font.body,  resize: 'vertical' }} />
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div>
            <h2 style={{ fontFamily: font.display, fontWeight: 700, fontSize: 22, color: p.newsprint, marginBottom: 24 }}>Portfolio</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <label style={{ fontSize: 10, letterSpacing: '0.12em', color: alpha(p.newsprint, 0.35), textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Portfolio Link</label>
                <input type="url" value={portfolioLink} onChange={e => setPortfolioLink(e.target.value)} placeholder="https://vimeo.com/your-portfolio"
                  style={{ width: '100%', padding: '10px 12px', background: alpha(p.smoke, 0.06), border: `1px solid ${alpha(p.smoke,0.3)}`, color: p.newsprint, fontSize: 13, fontFamily: font.body,  }} />
              </div>
              <div style={{ border: `2px dashed ${alpha(p.smoke,0.25)}`, padding: '40px 24px', textAlign: 'center' }}>
                <Upload size={24} color={alpha(p.smoke,0.5)} style={{ marginBottom: 8 }} />
                <div style={{ fontSize: 12, color: alpha(p.newsprint, 0.4), marginBottom: 4 }}>Upload sample work (optional)</div>
                <div style={{ fontSize: 10, color: alpha(p.newsprint, 0.2) }}>Max 3 files · 500MB each</div>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <h2 style={{ fontFamily: font.display, fontWeight: 700, fontSize: 22, color: p.newsprint, marginBottom: 24 }}>Filmmaker Statement</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <label style={{ fontSize: 10, letterSpacing: '0.12em', color: alpha(p.newsprint, 0.35), textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Why do you want to join Arthouse?</label>
                <textarea value={statement} onChange={e => setStatement(e.target.value)} rows={6} placeholder="Tell us about your influences and the films you make."
                  style={{ width: '100%', padding: '10px 12px', background: alpha(p.smoke, 0.06), border: `1px solid ${alpha(p.smoke,0.3)}`, color: p.newsprint, fontSize: 13, fontFamily: font.body,  resize: 'vertical' }} />
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div>
            <h2 style={{ fontFamily: font.display, fontWeight: 700, fontSize: 22, color: p.newsprint, marginBottom: 24 }}>Review & Submit</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 24, background: alpha(token.text, 0.02), border: `1px solid ${alpha(token.text, 0.06)}`, padding: 20 }}>
              {[
                { label: 'Name', value: name },
                { label: 'Email', value: email },
                { label: 'Bio', value: bio || '—' },
                { label: 'Portfolio', value: portfolioLink || '—' },
              ].map(item => (
                <div key={item.label} style={{ display: 'flex', gap: 12 }}>
                  <span style={{ fontSize: 10, letterSpacing: '0.12em', color: alpha(p.newsprint, 0.3), textTransform: 'uppercase', minWidth: 80, flexShrink: 0 }}>{item.label}</span>
                  <span style={{ fontSize: 12, color: alpha(p.newsprint, 0.7) }}>{item.value}</span>
                </div>
              ))}
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 11, color: alpha(p.newsprint, 0.5) }}>
              <Checkbox checked={agreed} onChange={setAgreed} />
              I confirm that all information provided is accurate and that I have the rights to any work I submit.
            </label>
          </div>
        )}

        {/* Navigation Buttons */}
        <div style={{ display: 'flex', gap: 12, marginTop: 32 }}>
          {step > 0 && (
            <button onClick={() => setStep(s => s - 1)}
              style={{ padding: '10px 24px', background: 'transparent', border: `1px solid ${alpha(token.text, 0.15)}`, cursor: 'pointer', fontFamily: font.body, fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', color: alpha(p.newsprint, 0.6), textTransform: 'uppercase' }}>
              Back
            </button>
          )}
          <button
            onClick={async () => {
              if (step < 3) setStep(s => s + 1);
              else {
                setSubmitting(true);
                try {
                  const supabase = createClient();
                  const { data: { user } } = await supabase.auth.getUser();
                  if (user) {
                    await (supabase.from('creator_applications') as any).insert({
                      user_id: user.id, name, email: email || user.email, bio, portfolio: portfolioLink, statement,
                    });
                  }
                  setApplied(true);
                } catch {}
                setSubmitting(false);
              }
            }}
            disabled={!canNext || (step === 3 && !agreed)}
            style={{ flex: 1, padding: '10px 24px', background: (canNext && (step < 3 || agreed)) ? p.riso : alpha(p.riso, 0.3), border: '1px solid', borderColor: (canNext && (step < 3 || agreed)) ? p.riso : alpha(p.riso, 0.2), cursor: (canNext && (step < 3 || agreed)) ? 'pointer' : 'not-allowed', fontFamily: font.body, fontWeight: 700, fontSize: 11, letterSpacing: '0.12em', color: (canNext && (step < 3 || agreed)) ? p.newsprint : alpha(p.newsprint, 0.3), textTransform: 'uppercase', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            {step < 3 ? <>Next <ChevronRight size={12} /></> : submitting ? 'Submitting...' : 'Submit Application'}
          </button>
        </div>
      </div>
    </div>
    </>
  );
}

