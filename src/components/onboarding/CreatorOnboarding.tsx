'use client';

import { useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, ChevronDown, ChevronRight, ShieldAlert } from 'lucide-react';
import Wordmark from '@/components/Wordmark';
import { palette as p, token as t, font as f, alpha, control, radius } from '@/lib/tokens';

export interface OnboardingPayout {
  method: 'mpesa' | 'bank';
  mpesa_phone: string;
  bank_name: string;
  bank_account_name: string;
  bank_account_number: string;
  kra_pin: string;
}

interface Props {
  email: string;
  displayName: string;
  isCreator: boolean;
  payout: OnboardingPayout;
  /** True once the Creator Agreement document is finalized (currently a draft). */
  agreementAvailable?: boolean;
}

const inputBase: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '13px 14px',
  background: alpha(t.text, 0.04),
  border: `1px solid ${alpha(t.text, 0.18)}`,
  color: t.text,
  fontFamily: f.body,
  fontSize: 14,
  borderRadius: radius.md,
};

const DEAL_FACTS: { big: string; small: string }[] = [
  { big: 'No payout minimum', small: 'paid from the first qualifying view' },
  { big: 'Standards, not gatekeepers', small: 'review protects quality, never locks you out' },
  { big: 'One login', small: 'your Subscriber account is your Creator account' },
];

export default function CreatorOnboarding({
  email,
  displayName,
  isCreator,
  payout: initialPayout,
  agreementAvailable = false,
}: Props) {
  const router = useRouter();
  const [creator, setCreator] = useState(isCreator);
  const [activating, setActivating] = useState(false);
  const [activateError, setActivateError] = useState('');

  const [openPanel, setOpenPanel] = useState<'deal' | 'payout' | null>(null);

  const [method, setMethod] = useState<'mpesa' | 'bank'>(initialPayout.method);
  const [mpesaPhone, setMpesaPhone] = useState(initialPayout.mpesa_phone);
  const [bankName, setBankName] = useState(initialPayout.bank_name);
  const [bankAccountName, setBankAccountName] = useState(initialPayout.bank_account_name);
  const [bankAccountNumber, setBankAccountNumber] = useState(initialPayout.bank_account_number);
  const [kraPin, setKraPin] = useState(initialPayout.kra_pin);
  const [agree, setAgree] = useState(false);

  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  const activate = async () => {
    setActivating(true);
    setActivateError('');
    try {
      const res = await fetch('/api/onboarding/activate', { method: 'POST' });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Could not activate your creator account.');
      setCreator(true);
    } catch (err: unknown) {
      setActivateError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setActivating(false);
    }
  };

  const savePayout = async () => {
    setSaving(true);
    setSavedMessage('');
    try {
      const body = {
        payout_method: method,
        mpesa_phone: mpesaPhone,
        bank_name: bankName,
        bank_account_name: bankAccountName,
        bank_account_number: bankAccountNumber,
        kra_pin: kraPin,
        agreement_version: agree && agreementAvailable ? '2024-DRAFT' : '',
      };
      const res = await fetch('/api/onboarding/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Could not save payout details.');
      setSavedMessage('Payout details saved — change them anytime in Studio \u2192 Settings.');
    } catch (err: unknown) {
      setSavedMessage(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  };

  const signOut = async () => {
    setSigningOut(true);
    try {
      const { createClient } = await import('@/lib/supabase/client');
      await createClient().auth.signOut();
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: t.bg, color: t.text, fontFamily: f.body }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 24px', borderBottom: `1px solid ${alpha(t.text, 0.08)}` }}>
        <Wordmark size={20} href="/" />
        <span style={{ fontFamily: f.mono, fontSize: 11, color: p.smoke }}>
          {email}
          {'\u00a0\u00b7\u00a0'}
          <button onClick={signOut} disabled={signingOut} style={{ background: 'none', border: 'none', padding: '0 2px', minHeight: 24, display: 'inline-flex', alignItems: 'center', fontFamily: f.body, fontSize: 12, color: p.smoke, textDecoration: 'underline', cursor: 'pointer' }}>
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </span>
      </header>

      <main style={{ maxWidth: 720, margin: '0 auto', padding: '64px 24px 120px' }}>
        {/* Welcome anchor — value + honest time commitment */}
        <div style={{ fontFamily: f.mono, fontSize: 11, letterSpacing: '0.18em', textTransform: 'uppercase', color: p.smoke, marginBottom: 16 }}>
          Creator onboarding
        </div>
        <h1 style={{ fontFamily: f.display, fontWeight: 800, fontSize: 'clamp(34px, 5vw, 52px)', lineHeight: 1, letterSpacing: '-0.02em', margin: '0 0 18px' }}>
          {displayName ? `Welcome, ${displayName}.` : 'Welcome to the Studio.'}
        </h1>
        <p style={{ fontSize: 15, lineHeight: 1.6, color: p.smoke, maxWidth: 560, margin: '0 0 6px' }}>
          One click to become a creator — about two minutes. Your first film is the goal;
          payout can wait until your first check.
        </p>

        {/* The door — become a creator */}
        <section style={{ marginTop: 44 }}>
          <div style={{ fontFamily: f.mono, fontSize: 10, letterSpacing: '0.16em', textTransform: 'uppercase', color: t.accent, marginBottom: 20 }}>
            Step one · Your account
          </div>

          {!creator ? (
            <>
              <button onClick={activate} disabled={activating}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 10, background: t.accent, color: t.bg, border: 'none', padding: '17px 40px', fontFamily: f.body, fontSize: 15, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer', transition: 'background 0.15s ease' }}>
                {activating ? 'Activating…' : 'Become a Creator'} <ChevronRight size={16} />
              </button>
              {activateError && <div style={{ marginTop: 12, fontSize: 13, color: control.danger }}>{activateError}</div>}
              <div style={{ marginTop: 16, fontSize: 13, lineHeight: 1.6, color: p.smoke, maxWidth: 480 }}>
                You&apos;ll land in Studio with an empty tray — ready for your first film. The deal and
                payout setup below are optional; do them now or once your work is live.
              </div>
            </>
          ) : (
            <div style={{ border: `1px solid ${alpha(t.apparatus, 0.45)}`, background: alpha(t.apparatus, 0.08), padding: '20px 22px', display: 'flex', alignItems: 'flex-start', gap: 14 }}>
              <Check size={20} color={t.apparatus} style={{ marginTop: 2, flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, color: t.text, marginBottom: 4 }}>You&apos;re a creator.</div>
                <div style={{ fontSize: 13, lineHeight: 1.6, color: p.smoke, marginBottom: 18 }}>
                  Go start your first film — the deal and payout setup can wait until you need them.
                </div>
                <Link href="/studio" style={{ display: 'inline-flex', alignItems: 'center', gap: 10, background: t.accent, color: t.bg, border: 'none', padding: '15px 34px', fontFamily: f.body, fontSize: 14, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', textDecoration: 'none' }}>
                  Enter Studio <ChevronRight size={15} />
                </Link>
              </div>
            </div>
          )}
        </section>

        {/* The Deal — optional, one money-moment band */}
        <section style={{ marginTop: 28 }}>
          <ToggleHead open={openPanel === 'deal'} label="The deal" hint="optional · ~10s" onToggle={() => setOpenPanel(openPanel === 'deal' ? null : 'deal')} />
          {openPanel === 'deal' && (
            <div style={{ borderTop: `1px solid ${alpha(t.text, 0.1)}` }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 24, padding: '20px 0', borderBottom: `1px solid ${alpha(t.text, 0.1)}` }}>
                <span style={{ fontFamily: f.display, fontWeight: 800, fontSize: 40, color: t.text, letterSpacing: '-0.02em' }}>KSh 45</span>
                <span style={{ fontSize: 13, color: p.smoke }}>per qualifying view — no follower minimum, no payout minimum</span>
              </div>
              {DEAL_FACTS.map((d) => <FactRow key={d.big} big={d.big} small={d.small} />)}
            </div>
          )}
        </section>

        {/* Payout setup — optional, before your first check */}
        <section style={{ marginTop: 28 }}>
          <ToggleHead open={openPanel === 'payout'} label="Payout setup" hint="optional · before your first check" onToggle={() => setOpenPanel(openPanel === 'payout' ? null : 'payout')} />
          {openPanel === 'payout' && (
            <div style={{ marginTop: 18 }}>
              <div style={{ display: 'flex', gap: 0 }}>
                {(['mpesa', 'bank'] as const).map((m) => (
                  <button key={m} onClick={() => setMethod(m)} style={{ flex: 1, padding: '12px 0', background: 'transparent', border: '1px solid', borderColor: method === m ? t.apparatus : alpha(t.text, 0.2), color: method === m ? t.text : p.smoke, fontFamily: f.body, fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', cursor: 'pointer' }}>
                    {m === 'mpesa' ? 'M-Pesa' : 'Bank transfer'}
                  </button>
                ))}
              </div>

              {method === 'mpesa' && (
                <div style={{ marginTop: 16 }}><Label>M-Pesa phone number</Label><input value={mpesaPhone} onChange={(e) => setMpesaPhone(e.target.value)} placeholder="+254701234567" aria-label="M-Pesa phone number" style={inputBase} /></div>
              )}
              {method === 'bank' && (
                <>
                  <div style={{ marginTop: 16 }}><Label>Bank name</Label><input value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="e.g. Equity" aria-label="Bank name" style={inputBase} /></div>
                  <div style={{ marginTop: 16 }}><Label>Account name</Label><input value={bankAccountName} onChange={(e) => setBankAccountName(e.target.value)} placeholder="Name on the account" aria-label="Account name" style={inputBase} /></div>
                  <div style={{ marginTop: 16 }}><Label>Account number</Label><input value={bankAccountNumber} onChange={(e) => setBankAccountNumber(e.target.value)} placeholder="Account number" aria-label="Account number" style={inputBase} /></div>
                </>
              )}
              <div style={{ marginTop: 16 }}><Label>KRA PIN</Label><input value={kraPin} onChange={(e) => setKraPin(e.target.value)} placeholder="A123456789Z" aria-label="KRA PIN" style={inputBase} /></div>

              {/* Agreement — locked: needed before first payout, not before first upload */}
              <div style={{ marginTop: 24, border: `1px solid ${alpha(t.text, 0.12)}`, padding: '16px 18px', display: 'flex', alignItems: 'flex-start', gap: 12, background: alpha(t.text, 0.02) }}>
                <ShieldAlert size={18} color={agreementAvailable ? t.accent : p.smoke} style={{ marginTop: 2, flexShrink: 0 }} />
                <div style={{ fontSize: 13, lineHeight: 1.6, color: p.smoke }}>
                  <b style={{ color: t.text }}>Creator Agreement</b> — {agreementAvailable
                    ? 'accept it to finish your payout setup.'
                    : 'still under legal review. It is needed before your first payout, not before your first upload — you can finish all of this later.'}
                  {agreementAvailable && (
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, marginTop: 12, cursor: 'pointer', fontSize: 13 }}>
                      <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ width: 16, height: 16, accentColor: t.accent }} /> I accept the Creator Agreement.
                    </label>
                  )}
                </div>
              </div>

              <button onClick={savePayout} disabled={saving} style={{ marginTop: 22, display: 'inline-flex', alignItems: 'center', gap: 10, background: t.accent, color: t.bg, border: 'none', padding: '14px 30px', fontFamily: f.body, fontSize: 14, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer' }}>
                {saving ? 'Saving…' : 'Save payout details'} <ChevronRight size={15} />
              </button>
              {savedMessage && <div style={{ marginTop: 12, fontSize: 13, color: p.smoke }}>{savedMessage}</div>}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function ToggleHead({ open, label, hint, onToggle }: { open: boolean; label: string; hint: string; onToggle: () => void }) {
  return (
    <button onClick={onToggle} aria-expanded={open}
      style={{ display: 'flex', alignItems: 'center', width: '100%', background: 'transparent', border: 'none', cursor: 'pointer', padding: '16px 10px', fontFamily: f.body, fontSize: 15, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: t.text, textAlign: 'left' }}>
      <span>{label}</span>
      <span style={{ flex: 1 }} />
      <span style={{ fontFamily: f.mono, fontSize: 11, color: p.smoke, marginRight: 10 }}>{hint}</span>
      <ChevronDown size={17} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
    </button>
  );
}

function FactRow({ big, small }: { big: string; small: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 24, padding: '20px 0', borderBottom: `1px solid ${alpha(t.text, 0.1)}` }}>
      <div style={{ fontFamily: f.display, fontWeight: 700, fontSize: 17, color: t.text, minWidth: 200 }}>{big}</div>
      <div style={{ fontSize: 13, lineHeight: 1.5, color: p.smoke }}>{small}</div>
    </div>
  );
}

function Label({ children }: { children: ReactNode }) {
  return (
    <label style={{ display: 'block', fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: p.smoke, marginBottom: 6, fontFamily: f.mono }}>{children}</label>
  );
}