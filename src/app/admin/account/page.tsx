'use client';

import { useEffect, useState } from 'react';
import { KeyRound, Mail, Save, ShieldCheck } from 'lucide-react';
import { token as t, font as f, palette as p, alpha as a, control, radius } from '@/lib/tokens';

interface AuditRow {
  id: string;
  action: string;
  entity: string;
  entity_id: string;
  detail: string | null;
  created_at: string;
}
interface AccountData {
  email: string;
  display_name: string;
  super_admin: boolean;
  permissions: string[];
  has_pin: boolean;
  audit: AuditRow[];
}

const card = { border: `1px solid ${t.hairline}`, background: t.surface, borderRadius: radius.md, padding: '20px 22px' } as const;
const eyebrow = { fontSize: 9, letterSpacing: '0.16em', color: t.accent, textTransform: 'uppercase', fontWeight: 600 } as const;
const inputStyle = {
  width: '100%', boxSizing: 'border-box', padding: '12px 14px',
  background: t.bg, color: t.text, border: `1px solid ${a(p.newsprint, 0.18)}`, borderRadius: radius.md,
  fontFamily: f.mono, fontSize: 14, outline: 'none',
} as const;

const ACTION_LABELS: Record<string, string> = {
  admin_change_email: 'Changed email',
  admin_change_password: 'Changed password',
  admin_change_display_name: 'Changed display name',
  admin_change_pin: 'Rotated access PIN',
  admin_pin_adopt: 'Adopted access PIN',
};

export default function AdminAccountPage() {
  const [data, setData] = useState<AccountData | null>(null);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [pw, setPw] = useState('');
  const [curPin, setCurPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/admin/account');
        if (!res.ok) { setError('Unable to load your account.'); return; }
        const j = await res.json();
        setData(j);
        setName(j.display_name);
      } catch { setError('Unable to load your account.'); }
    })();
  }, []);

  const post = async (action: string, body: Record<string, string>) => {
    setMsg('');
    setError('');
    try {
      const res = await fetch('/api/admin/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...body }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setError(j.error || 'Something went wrong.'); return false; }
      return true;
    } catch {
      setError('Something went wrong.');
      return false;
    }
  };

  const saveName = async () => {
    if (!name.trim()) { setError('A display name is required.'); return; }
    if (await post('display_name', { display_name: name })) {
      setMsg('Display name updated.');
      if (data) setData({ ...data, display_name: name });
    }
  };
  const saveEmail = async () => {
    if (!newEmail.trim()) { setError('Enter a new email.'); return; }
    if (await post('email', { email: newEmail })) { setMsg('Email change requested — confirm from the new address.'); setNewEmail(''); }
  };
  const savePw = async () => {
    if (pw.length < 6) { setError('Use at least 6 characters.'); return; }
    if (await post('password', { password: pw })) { setMsg('Password updated.'); setPw(''); }
  };
  const savePin = async () => {
    if (newPin.length < 4) { setError('Use at least 4 characters for your gate PIN.'); return; }
    if (newPin !== pinConfirm) { setError('New gate PINs don\u2019t match.'); return; }
    if (await post('pin', { current: curPin, pin: newPin })) { setMsg('Gate PIN rotated.'); setCurPin(''); setNewPin(''); setPinConfirm(''); if (data) setData({ ...data, has_pin: true }); }
  };

  const scope = data ? (data.super_admin ? 'Full access' : (data.permissions.join(', ') || 'No access')) : '';
  const initial = (data?.display_name && data.display_name[0]) || (data?.email && data.email[0]) || 'A';

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <div style={eyebrow}>Account</div>
        <h2 style={{ fontFamily: f.display, fontWeight: 800, fontSize: 24, margin: '6px 0 0' }}>Admin profile &amp; security</h2>
      </div>

      {error && <div style={{ fontSize: 12, color: control.danger, background: control.dangerBg, border: `1px solid ${control.dangerBorder}`, padding: '10px 14px', marginBottom: 16 }}>{error}</div>}
      {msg && <div style={{ fontSize: 12, color: t.apparatus, background: a(p.protest, 0.08), border: `1px solid ${a(p.protest, 0.2)}`, padding: '10px 14px', marginBottom: 16 }}>{msg}</div>}

      {!data && !error && <div style={{ fontSize: 13, color: a(p.newsprint, 0.4) }}>Loading…</div>}
      {data && (
        <>
          {/* Identity */}
          <div style={{ ...card, marginBottom: 16 }}>
            <div style={eyebrow}>Identity</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <span style={{ width: 44, height: 44, borderRadius: '50%', flexShrink: 0, background: a(p.protest, 0.18), color: t.text, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 700, fontFamily: f.mono }}>{initial}</span>
              <div>
                <div style={{ fontSize: 16, fontWeight: 600, color: t.text }}>{data.display_name || 'Admin'}</div>
                <div style={{ fontSize: 12, color: a(p.newsprint, 0.6), fontFamily: f.mono }}>{data.email}</div>
                <div style={{ fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', color: a(p.newsprint, 0.4) }}>{scope}</div>
              </div>
            </div>
            <div style={{ marginTop: 14, display: 'flex', gap: 10, alignItems: 'center' }}>
              <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Display name" placeholder="Display name (shown on audit)" style={{ ...inputStyle, maxWidth: 280 }} />
              <button onClick={saveName} style={{ padding: '10px 18px', background: 'transparent', border: `1px solid ${t.apparatus}`, color: t.text, fontFamily: f.body, fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', cursor: 'pointer', whiteSpace: 'nowrap', borderRadius: radius.md }}><Save size={13} /> Update</button>
            </div>
          </div>

          {/* Email */}
          <div style={{ ...card, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}><Mail size={14} color={t.accent} /><div style={eyebrow}>Email address</div></div>
            <div style={{ fontSize: 13, color: a(p.newsprint, 0.7), marginBottom: 12 }}>Changing email sends a confirmation to the new address before it takes effect.</div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <input value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder={data.email} aria-label="New email" type="email" style={{ ...inputStyle, maxWidth: 320 }} />
              <button onClick={saveEmail} style={{ padding: '10px 18px', background: 'transparent', border: `1px solid ${t.apparatus}`, color: t.text, fontFamily: f.body, fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', cursor: 'pointer', whiteSpace: 'nowrap', borderRadius: radius.md }}>Change email</button>
            </div>
          </div>

          {/* Password */}
          <div style={{ ...card, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}><ShieldCheck size={14} color={t.accent} /><div style={eyebrow}>Login password · sign in</div></div>
            <div style={{ fontSize: 13, color: a(p.newsprint, 0.7), marginBottom: 12 }}>The password you type to sign in — the same login across Subscriber, Creator and Admin.</div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <input value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password" type="password" autoComplete="new-password" aria-label="New password" style={{ ...inputStyle, maxWidth: 320 }} />
              <button onClick={savePw} style={{ padding: '10px 18px', background: 'transparent', border: `1px solid ${t.apparatus}`, color: t.text, fontFamily: f.body, fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', cursor: 'pointer', whiteSpace: 'nowrap', borderRadius: radius.md }}>Update password</button>
            </div>
          </div>

          {/* Gate PIN */}
          <div style={{ ...card, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}><KeyRound size={14} color={t.accent} /><div style={eyebrow}>Admin passcode · confirm-it’s-you</div></div>
            <div style={{ fontSize: 13, color: a(p.newsprint, 0.7), marginBottom: 12 }}>
              {data.has_pin ? 'Rotate your personal gate code (used for the admin confirm-it\u2019s-you screen).' : 'No personal code yet \u2014 set one. Until then the shared/dev code is used.'}
              {'\u00a0'}Your current code is required to rotate it.
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input value={curPin} onChange={(e) => setCurPin(e.target.value)} placeholder="Current code" type="password" autoComplete="one-time-code" aria-label="Current admin PIN" style={inputStyle} />
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <input value={newPin} onChange={(e) => setNewPin(e.target.value)} placeholder="New code" type="password" aria-label="New admin PIN" style={{ ...inputStyle, maxWidth: 200 }} />
                <input value={pinConfirm} onChange={(e) => setPinConfirm(e.target.value)} placeholder="Confirm new" type="password" aria-label="Confirm new admin PIN" style={{ ...inputStyle, maxWidth: 200 }} />
                <button onClick={savePin} style={{ padding: '10px 18px', background: 'transparent', border: `1px solid ${t.apparatus}`, color: t.text, fontFamily: f.body, fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', cursor: 'pointer', whiteSpace: 'nowrap', borderRadius: radius.md }}>Rotate</button>
              </div>
            </div>
          </div>

          {/* Audit */}
          <div style={{ ...card }}>
            <div style={eyebrow}>Your recent activity</div>
            <div style={{ marginTop: 10 }}>
              {data.audit.length === 0 ? (
                <div style={{ fontSize: 13, color: a(p.newsprint, 0.4) }}>No changes logged yet.</div>
              ) : (
                <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                  {data.audit.map((row: AuditRow) => (
                    <li key={row.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderBottom: `1px solid ${a(t.text, 0.06)}` }}>
                      <div>
                        <div style={{ fontSize: 13, color: t.text }}>{ACTION_LABELS[row.action] || row.action}</div>
                        {typeof row.detail === 'string' && row.detail ? <div style={{ fontSize: 11, color: a(p.newsprint, 0.45) }}>{row.detail}</div> : null}
                      </div>
                      <div style={{ fontFamily: f.mono, fontSize: 10, color: a(p.newsprint, 0.35), textAlign: 'right' }}>{new Date(row.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
