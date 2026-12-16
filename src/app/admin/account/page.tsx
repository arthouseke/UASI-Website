'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle, Check, Clock, Copy, KeyRound, LogOut, ShieldCheck,
  Smartphone, UserRound,
} from 'lucide-react';
import PasscodeInput from '@/components/ui/PasscodeInput';
import { Modal, ConfirmModal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { PERMISSION_LABELS } from '@/lib/adminPermissions';
import { token as t, font as f, palette as p, alpha as a, control, radius } from '@/lib/tokens';

interface AuditRow {
  id: string;
  action: string;
  entity: string;
  entity_id: string;
  detail: string | null;
  created_at: string;
}
interface Factor {
  id: string;
  friendlyName: string | null;
  status: 'verified' | 'unverified';
  createdAt: string | null;
}
interface AccountData {
  email: string;
  display_name: string;
  avatar_url: string | null;
  created_at: string | null;
  last_sign_in_at: string | null;
  super_admin: boolean;
  permissions: string[];
  has_pin: boolean;
  mfa: {
    enabled: boolean;
    verified: Factor[];
    pending: Factor[];
    recovery_remaining: number;
  };
  audit: AuditRow[];
}

const card: React.CSSProperties = { border: `1px solid ${t.hairline}`, background: t.surface, borderRadius: radius.md, padding: '20px 22px' };
const eyebrow: React.CSSProperties = { fontSize: 9, letterSpacing: '0.16em', color: t.text, textTransform: 'uppercase', fontWeight: 600 };
const sectionTitle: React.CSSProperties = { fontFamily: f.display, fontWeight: 800, fontSize: 18, margin: '5px 0 0' };
const hint: React.CSSProperties = { fontSize: 12, lineHeight: 1.6, color: t.muted };
const mono: React.CSSProperties = { fontFamily: f.mono, fontSize: 10, color: t.muted };

const ACTION_LABELS: Record<string, string> = {
  admin_change_email: 'Changed email',
  admin_change_password: 'Changed password',
  admin_change_display_name: 'Changed display name',
  admin_change_avatar: 'Updated profile photo',
  admin_change_pin: 'Rotated gate PIN',
  admin_pin_adopt: 'Adopted gate PIN',
  admin_mfa_recovery_generated: 'Generated recovery codes',
  admin_mfa_disabled: 'Turned off two-factor',
  admin_mfa_pending_removed: 'Cleared a pending authenticator',
  admin_signout_all: 'Signed out of all devices',
  admin_step_up: 'Confirmed admin passcode',
};

function dateLabel(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function dateTimeLabel(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export default function AdminAccountPage() {
  const router = useRouter();
  const [data, setData] = useState<AccountData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [name, setName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [pw, setPw] = useState('');
  const [curPin, setCurPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [busy, setBusy] = useState('');
  const [avatarBusy, setAvatarBusy] = useState(false);

  const [enrollment, setEnrollment] = useState<{ factorId: string; qr: string; secret: string } | null>(null);
  const [enrollCode, setEnrollCode] = useState('');
  const [enrollError, setEnrollError] = useState('');
  const [enrollInvalid, setEnrollInvalid] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);
  const [disableOpen, setDisableOpen] = useState(false);
  const [disablePin, setDisablePin] = useState('');
  const [regenOpen, setRegenOpen] = useState(false);
  const [signoutOpen, setSignoutOpen] = useState(false);

  const avatarInput = useRef<HTMLInputElement>(null);

  const load = async () => {
    try {
      const res = await fetch('/api/admin/account', { cache: 'no-store' });
      if (!res.ok) { setError('Could not load your account. Try again.'); return; }
      const j: AccountData = await res.json();
      setData(j);
      setName((current) => current || j.display_name);
    } catch {
      setError('Could not load your account. Try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch('/api/admin/account', { cache: 'no-store' });
        if (!alive) return;
        if (!res.ok) { setError('Could not load your account. Try again.'); return; }
        const j: AccountData = await res.json();
        if (!alive) return;
        setData(j);
        setName((current) => current || j.display_name);
      } catch {
        if (alive) setError('Could not load your account. Try again.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const post = async (action: string, body: Record<string, string> = {}) => {
    setError('');
    setMsg('');
    try {
      const res = await fetch('/api/admin/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...body }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setError(j.message || j.error || 'Could not save that change. Try again.'); return null; }
      return j;
    } catch {
      setError('Could not save that change. Try again.');
      return null;
    }
  };

  const saveName = async () => {
    if (!name.trim()) { setError('A display name is required.'); return; }
    setBusy('name');
    if (await post('display_name', { display_name: name })) {
      setMsg('Display name updated.');
      setData((d) => d ? { ...d, display_name: name.trim() } : d);
    }
    setBusy('');
  };

  const saveEmail = async () => {
    if (!newEmail.trim()) { setError('Enter a new email.'); return; }
    setBusy('email');
    const result = await post('email', { email: newEmail.trim() });
    if (result) {
      setMsg('Admin email updated.');
      setData((d) => d ? { ...d, email: newEmail.trim().toLowerCase() } : d);
      setNewEmail('');
    }
    setBusy('');
  };

  const savePw = async () => {
    if (pw.length < 6) { setError('Use at least 6 characters.'); return; }
    setBusy('password');
    if (await post('password', { password: pw })) { setMsg('Password updated.'); setPw(''); }
    setBusy('');
  };

  const savePin = async () => {
    if (newPin.length < 4) { setError('Use at least 4 characters for your gate PIN.'); return; }
    if (newPin !== pinConfirm) { setError('The new gate PINs do not match.'); return; }
    setBusy('pin');
    if (await post('pin', { current: curPin, pin: newPin })) {
      setMsg('Gate PIN rotated.');
      setCurPin(''); setNewPin(''); setPinConfirm('');
      setData((d) => d ? { ...d, has_pin: true } : d);
    }
    setBusy('');
  };

  const uploadAvatar = async (file: File) => {
    setAvatarBusy(true);
    setError('');
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setError('Your session expired. Sign in again.'); return; }
      if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') { setError('Use a JPG, PNG or WebP image.'); return; }
      if (file.size > 10 * 1024 * 1024) { setError('Image too large. 10MB maximum.'); return; }
      const ext = (file.name.split('.').pop() || 'png').toLowerCase();
      const filePath = `${user.id}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('avatars').upload(filePath, file, { upsert: true });
      if (upErr) { setError(upErr.message); return; }
      const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(filePath);
      const result = await post('avatar', { avatar_url: publicUrl });
      if (result) {
        setMsg('Profile photo updated.');
        setData((d) => d ? { ...d, avatar_url: publicUrl } : d);
      }
    } finally {
      setAvatarBusy(false);
    }
  };

  const startEnrollment = async () => {
    setError('');
    setEnrollError('');
    setBusy('enroll');
    try {
      await fetch('/api/admin/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mfa_remove_pending' }),
      });
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { data: factor, error: enrollErr } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Arthouse Admin',
      });
      if (enrollErr || !factor) {
        setError(enrollErr?.message || 'Could not start two-factor setup.');
        return;
      }
      setEnrollment({ factorId: factor.id, qr: factor.totp.qr_code, secret: factor.totp.secret });
      setEnrollCode('');
    } finally {
      setBusy('');
    }
  };

  const cancelEnrollment = async () => {
    if (enrollment) {
      const { createClient } = await import('@/lib/supabase/client');
      await createClient().auth.mfa.unenroll({ factorId: enrollment.factorId }).catch(() => null);
    }
    setEnrollment(null);
    setEnrollCode('');
    setEnrollError('');
    setEnrollInvalid(false);
  };

  const verifyEnrollment = async (value: string) => {
    if (!enrollment) return;
    setBusy('verify');
    setEnrollError('');
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { data: challenge, error: challengeErr } = await supabase.auth.mfa.challenge({ factorId: enrollment.factorId });
      if (challengeErr || !challenge) {
        setEnrollError(challengeErr?.message || 'Could not start the code check.');
        return;
      }
      const { error: verifyErr } = await supabase.auth.mfa.verify({
        factorId: enrollment.factorId,
        challengeId: challenge.id,
        code: value,
      });
      if (verifyErr) {
        setEnrollInvalid(true);
        setEnrollCode('');
        setEnrollError('That code was not accepted. Try the next one.');
        window.setTimeout(() => setEnrollInvalid(false), 1800);
        return;
      }
      setEnrollment(null);
      const result = await post('mfa_recovery_generate');
      setMsg('Two-factor authentication is on.');
      if (result?.codes) setRecoveryCodes(result.codes);
      await load();
    } finally {
      setBusy('');
    }
  };

  const generateRecovery = async () => {
    setBusy('recovery');
    const result = await post('mfa_recovery_generate');
    if (result?.codes) {
      setRecoveryCodes(result.codes);
      setRegenOpen(false);
      setMsg('New recovery codes generated. The previous set no longer works.');
      await load();
    }
    setBusy('');
  };

  const disableMfa = async () => {
    setBusy('disable');
    if (await post('mfa_disable', { current_pin: disablePin })) {
      setDisableOpen(false);
      setDisablePin('');
      setMsg('Two-factor authentication is off.');
      await load();
    }
    setBusy('');
  };

  const signOutAll = async () => {
    setBusy('signout');
    const result = await post('signout_all');
    if (result) router.push('/login');
    setBusy('');
  };

  const copyCodes = async () => {
    if (!recoveryCodes) return;
    try {
      await navigator.clipboard.writeText(recoveryCodes.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Could not copy. Select the codes and copy them manually.');
    }
  };

  const scope = data
    ? (data.super_admin ? 'Full access' : (data.permissions.map((key) => PERMISSION_LABELS[key] || key).join(' · ') || 'No access'))
    : '';
  const initial = (data?.display_name?.[0] || data?.email?.[0] || 'A').toUpperCase();

  return (
    <div style={{ maxWidth: 1180 }}>
      <style>{`
        .ah-acct-cols { display: grid; grid-template-columns: 1fr; gap: 16px; align-items: start; }
        .ah-acct-pin-grid { display: grid; grid-template-columns: 1fr; gap: 10px; }
        @media (min-width: 768px) {
          .ah-acct-cols { grid-template-columns: minmax(0, 1fr) 330px; }
          .ah-acct-pin-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        }
      `}</style>
      <div style={{ marginBottom: 22 }}>
        <div style={{ ...eyebrow, color: t.accent }}>Account &amp; security</div>
        <h2 style={{ fontFamily: f.display, fontWeight: 800, fontSize: 26, margin: '6px 0 0' }}>Your admin identity</h2>
        <p style={{ ...hint, margin: '6px 0 0', maxWidth: 620 }}>
          One login across Arthouse. Everything you change here is attributed to you in the audit log.
        </p>
      </div>

      {error && (
        <div role="alert" style={{ marginBottom: 16, padding: '10px 14px', background: control.dangerBg, border: `1px solid ${control.dangerBorder}`, color: control.danger, fontSize: 12, borderRadius: radius.md }}>
          {error}
        </div>
      )}
      {msg && (
        <div role="status" style={{ marginBottom: 16, padding: '10px 14px', background: a(p.protest, 0.08), border: `1px solid ${a(p.protest, 0.24)}`, color: t.text, fontSize: 12, borderRadius: radius.md }}>
          {msg}
        </div>
      )}

      {loading && !data && <div style={{ ...hint, padding: '24px 0' }}>Loading your account…</div>}

      {data && (
        <div className="ah-acct-cols">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '22px 22px 18px', display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', width: 72, height: 72, flexShrink: 0 }}>
                  {data.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={data.avatar_url} alt="" style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover', border: `1px solid ${a(p.newsprint, 0.18)}` }} />
                  ) : (
                    <span style={{ width: 72, height: 72, borderRadius: '50%', background: a(p.protest, 0.16), color: t.text, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, fontWeight: 700, fontFamily: f.mono }}>{initial}</span>
                  )}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ fontFamily: f.display, fontWeight: 800, fontSize: 22 }}>{data.display_name || 'Admin'}</div>
                    <span style={{ fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase', color: t.text, border: `1px solid ${a(p.newsprint, 0.24)}`, borderRadius: radius.pill, padding: '3px 8px', fontFamily: f.mono }}>
                      {data.super_admin ? 'Super admin' : 'Admin'}
                    </span>
                  </div>
                  <div style={{ ...mono, fontSize: 11, marginTop: 4 }}>{data.email}</div>
                  <div style={{ ...hint, marginTop: 5 }}>{scope}</div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <input
                    ref={avatarInput}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) uploadAvatar(file);
                      e.currentTarget.value = '';
                    }}
                  />
                  <Button variant="secondary" size="sm" onClick={() => avatarInput.current?.click()} loading={avatarBusy}>
                    {data.avatar_url ? 'Replace photo' : 'Add photo'}
                  </Button>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap', padding: '12px 22px', borderTop: `1px solid ${a(t.text, 0.06)}`, background: a(p.newsprint, 0.015) }}>
                <div><div style={eyebrow}>Admin since</div><div style={{ ...mono, fontSize: 11, marginTop: 4 }}>{dateLabel(data.created_at)}</div></div>
                <div><div style={eyebrow}>Last sign-in</div><div style={{ ...mono, fontSize: 11, marginTop: 4 }}>{dateTimeLabel(data.last_sign_in_at)}</div></div>
                <div><div style={eyebrow}>2FA</div><div style={{ ...mono, fontSize: 11, marginTop: 4, color: data.mfa.enabled ? t.text : t.muted }}>{data.mfa.enabled ? 'Authenticator on' : 'Not enabled'}</div></div>
              </div>
            </div>

            <div style={card}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><UserRound size={14} color={t.accent} /><div style={eyebrow}>Identity</div></div>
              <div style={sectionTitle}>Display name</div>
              <p style={{ ...hint, margin: '5px 0 14px' }}>Shown on your audit entries and in the admin team list.</p>
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                  <TextField label="Display name" value={name} onChange={setName} placeholder="Your name" />
                </div>
                <Button variant="secondary" onClick={saveName} loading={busy === 'name'}>Update</Button>
              </div>
            </div>

            <div style={card}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><ShieldCheck size={14} color={t.accent} /><div style={eyebrow}>Login &amp; security</div></div>
              <div style={sectionTitle}>Email &amp; password</div>
              <p style={{ ...hint, margin: '5px 0 16px' }}>The same login works across Subscriber, Creator and Admin.</p>
              <div style={{ display: 'grid', gap: 14 }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                    <TextField label="New email" type="email" value={newEmail} onChange={setNewEmail} placeholder={data.email} hint="Takes effect immediately for an admin account." />
                  </div>
                  <Button variant="secondary" onClick={saveEmail} loading={busy === 'email'}>Change email</Button>
                </div>
                <div style={{ height: 1, background: a(t.text, 0.06) }} />
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                    <TextField label="New password" type="password" value={pw} onChange={setPw} placeholder="At least 6 characters" autoComplete="new-password" />
                  </div>
                  <Button variant="secondary" onClick={savePw} loading={busy === 'password'}>Update password</Button>
                </div>
              </div>
            </div>

            <div style={card}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Smartphone size={14} color={t.accent} /><div style={eyebrow}>Two-factor authentication</div></div>
              <div style={sectionTitle}>Authenticator app</div>
              <p style={{ ...hint, margin: '5px 0 14px', maxWidth: 600 }}>
                Sensitive admin writes need a 6-digit code: team access, submissions, publishing, payouts and account changes. Browsing the console stays open.
              </p>

              {data.mfa.enabled ? (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: t.text, fontWeight: 600 }}>
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: p.protest, display: 'inline-block' }} />
                    Enabled
                  </div>
                  <div style={{ ...hint, marginTop: 6 }}>
                    {data.mfa.recovery_remaining} recovery {data.mfa.recovery_remaining === 1 ? 'code' : 'codes'} remaining.
                    {data.mfa.recovery_remaining <= 2 ? ' Generate a fresh set before you run out.' : ''}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
                    <Button variant="secondary" size="sm" onClick={() => setRegenOpen(true)}>Regenerate recovery codes</Button>
                    <Button variant="ghost" size="sm" onClick={() => setDisableOpen(true)}>Turn off</Button>
                  </div>
                </div>
              ) : (
                <div>
                  <div style={{ fontSize: 13, color: t.muted, lineHeight: 1.6 }}>
                    Not enabled. Until you turn it on, sensitive actions rely on your admin passcode and session.
                  </div>
                  <div style={{ marginTop: 14 }}>
                    <Button onClick={startEnrollment} loading={busy === 'enroll'}>Enable authenticator</Button>
                  </div>
                </div>
              )}
            </div>

            <div style={card}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><KeyRound size={14} color={t.accent} /><div style={eyebrow}>Admin passcode</div></div>
              <div style={sectionTitle}>Gate PIN</div>
              <p style={{ ...hint, margin: '5px 0 14px', maxWidth: 600 }}>
                {data.has_pin
                  ? 'Used for the admin confirm-it’s-you screen. Your current PIN is required to rotate it.'
                  : 'No personal PIN yet. Set one now. Until then the shared development code is accepted.'}
              </p>
              <div className="ah-acct-pin-grid">
                <TextField label="Current PIN" type="password" value={curPin} onChange={setCurPin} autoComplete="one-time-code" />
                <TextField label="New PIN" type="password" value={newPin} onChange={setNewPin} />
                <TextField label="Confirm new PIN" type="password" value={pinConfirm} onChange={setPinConfirm} />
              </div>
              <div style={{ marginTop: 12 }}>
                <Button variant="secondary" onClick={savePin} loading={busy === 'pin'}>Rotate PIN</Button>
              </div>
            </div>

            <div style={card}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Clock size={14} color={t.accent} /><div style={eyebrow}>Your recent activity</div></div>
              <div style={sectionTitle}>Audit trail</div>
              <p style={{ ...hint, margin: '5px 0 8px' }}>Your last 25 account and security actions.</p>
              {data.audit.length === 0 ? (
                <div style={{ ...hint, padding: '10px 0' }}>No changes logged yet.</div>
              ) : (
                <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                  {data.audit.map((row) => (
                    <li key={row.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 14, padding: '10px 0', borderBottom: `1px solid ${a(t.text, 0.06)}` }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, color: t.text }}>{ACTION_LABELS[row.action] || row.action}</div>
                        {row.detail ? <div style={{ ...hint, marginTop: 2, overflowWrap: 'anywhere' }}>{row.detail}</div> : null}
                      </div>
                      <div style={{ ...mono, textAlign: 'right', flexShrink: 0 }}>{dateTimeLabel(row.created_at)}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={card}>
              <div style={eyebrow}>Access</div>
              <div style={{ ...sectionTitle, fontSize: 16 }}>What you can open</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
                {(data.super_admin ? ['Everything, including Team & Access'] : data.permissions.map((key) => PERMISSION_LABELS[key] || key)).map((label) => (
                  <span key={label} style={{ fontSize: 10, fontFamily: f.mono, color: t.text, border: `1px solid ${a(p.newsprint, 0.18)}`, borderRadius: radius.pill, padding: '4px 8px' }}>{label}</span>
                ))}
                {!data.super_admin && data.permissions.length === 0 && <span style={hint}>No sections granted.</span>}
              </div>
              <p style={{ ...hint, margin: '12px 0 0' }}>
                Access is managed by a super admin in Team &amp; Access. Permission changes are audited.
              </p>
            </div>

            <div style={card}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><LogOut size={14} color={t.accent} /><div style={eyebrow}>Sessions</div></div>
              <div style={{ ...sectionTitle, fontSize: 16 }}>Sign out everywhere</div>
              <p style={{ ...hint, margin: '6px 0 14px' }}>
                Revokes every refresh session for this login on all devices. You will sign in again here.
              </p>
              <Button variant="secondary" onClick={() => setSignoutOpen(true)}>Sign out all devices</Button>
            </div>

            <div style={{ ...card, borderColor: a(control.danger, 0.28) }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: control.danger }}><AlertTriangle size={14} /><div style={{ ...eyebrow, color: control.danger }}>Account removal</div></div>
              <div style={{ ...sectionTitle, fontSize: 16 }}>Not self-service</div>
              <p style={{ ...hint, margin: '6px 0 0' }}>
                Admin accounts are removed by another super admin, never from inside the account. Your audit history stays attributed to this identity after removal.
              </p>
            </div>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(enrollment)}
        onClose={cancelEnrollment}
        title="Set up your authenticator"
        footer={
          <>
            <Button variant="secondary" onClick={cancelEnrollment}>Cancel</Button>
            <Button onClick={() => verifyEnrollment(enrollCode)} loading={busy === 'verify'} disabled={enrollCode.length !== 6}>Turn on 2FA</Button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ ...hint, margin: 0 }}>
            Scan the code with Google Authenticator, 1Password, Authy or any TOTP app. Then enter the 6-digit code it shows.
          </p>
          {enrollment && (
            <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ background: p.newsprint, padding: 10, borderRadius: radius.md }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`data:image/svg+xml;utf-8,${encodeURIComponent(enrollment.qr)}`} alt="Authenticator QR code" width={148} height={148} />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ ...eyebrow, color: t.muted }}>Manual key</div>
                <div style={{ fontFamily: f.mono, fontSize: 13, color: t.text, wordBreak: 'break-all', marginTop: 4 }}>{enrollment.secret}</div>
              </div>
            </div>
          )}
          <PasscodeInput value={enrollCode} onChange={setEnrollCode} onComplete={verifyEnrollment} length={6} ariaLabel="Authenticator setup code" invalid={enrollInvalid} disabled={busy === 'verify'} />
          {enrollError && <div role="alert" style={{ fontSize: 12, color: control.danger }}>{enrollError}</div>}
        </div>
      </Modal>

      <Modal
        open={Boolean(recoveryCodes)}
        onClose={() => setRecoveryCodes(null)}
        title="Save your recovery codes"
        footer={<Button onClick={() => setRecoveryCodes(null)}>I have saved them</Button>}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ ...hint, margin: 0 }}>
            Each code works once. Store them offline. They are the only way back in if you lose your authenticator.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {(recoveryCodes || []).map((code) => (
              <div key={code} style={{ fontFamily: f.mono, fontSize: 13, color: t.text, background: t.bg, border: `1px solid ${a(p.newsprint, 0.14)}`, borderRadius: radius.md, padding: '8px 10px', textAlign: 'center' }}>{code}</div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button variant="secondary" size="sm" onClick={copyCodes}>{copied ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy all</>}</Button>
          </div>
          <p style={{ ...hint, margin: 0 }}>
            Lost both the authenticator and these codes? Another super admin must reset your access.
          </p>
        </div>
      </Modal>

      <ConfirmModal
        open={regenOpen}
        title="Regenerate recovery codes?"
        message="Your current codes stop working immediately. Make sure you can save the new set."
        confirmLabel="Generate new codes"
        busy={busy === 'recovery'}
        onConfirm={generateRecovery}
        onCancel={() => setRegenOpen(false)}
      />

      <Modal
        open={disableOpen}
        onClose={() => { setDisableOpen(false); setDisablePin(''); }}
        title="Turn off two-factor?"
        footer={
          <>
            <Button variant="secondary" onClick={() => { setDisableOpen(false); setDisablePin(''); }}>Cancel</Button>
            <Button variant="danger" onClick={disableMfa} loading={busy === 'disable'}>Turn off 2FA</Button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ ...hint, margin: 0 }}>
            This removes your authenticator and every recovery code. Sensitive admin actions will fall back to your session and gate PIN.
          </p>
          <TextField label="Current gate PIN" type="password" value={disablePin} onChange={setDisablePin} autoComplete="one-time-code" />
        </div>
      </Modal>

      <ConfirmModal
        open={signoutOpen}
        title="Sign out of all devices?"
        message="Every active session for this login will be revoked, including this one. You will return to the sign-in screen."
        confirmLabel="Sign out everywhere"
        busy={busy === 'signout'}
        onConfirm={signOutAll}
        onCancel={() => setSignoutOpen(false)}
      />
    </div>
  );
}
