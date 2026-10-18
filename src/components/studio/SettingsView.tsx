'use client';

import { useEffect, useRef, useState } from 'react';
import { ImagePlus, ExternalLink } from 'lucide-react';
import { studioFetch, SettingsData } from './studio';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Radio, Switch } from '@/components/ui/Selection';
import { createClient } from '@/lib/supabase/client';
import { token, font, alpha } from '@/lib/tokens';

// Settings (arthouse-studio-full-spec.md §7) — Profile · Payout details ·
// Account security · Notifications · Creator Agreement.
//   * Profile/payout are real (profiles columns).
//   * Account security is SHARED with the Subscriber account (same login), so
//     password change works against the one account; 2FA/session are stubs.
//   * Creator Agreement is shown honestly as "not yet available".

const NOTIF_ROWS: { key: string; label: string; hint: string }[] = [
  { key: 'payout_processed', label: 'Payout processed', hint: 'When a monthly payout is sent.' },
  { key: 'standards_review', label: 'Standards review result', hint: 'When a film passes or is flagged in review.' },
  { key: 'platform_updates', label: 'Platform updates', hint: 'New features and changes to Arthouse.' },
];

function H({ children }: { children: React.ReactNode }) {
  return <div style={{ fontFamily: font.body, fontSize: 12, fontWeight: 600, color: token.text, letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 14 }}>{children}</div>;
}
function Field({ label, children, note }: { label: string; children: React.ReactNode; note?: string }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase', color: token.muted, marginBottom: 6 }}>{label}</div>
      {children}
      {note && <div style={{ fontSize: 10, color: token.muted, marginTop: 5, lineHeight: 1.5 }}>{note}</div>}
    </div>
  );
}
const inputStyle: React.CSSProperties = {
  width: '100%', background: alpha(token.muted, 0.06), border: `1px solid ${alpha(token.muted, 0.3)}`,
  borderRadius: 8, color: token.text, fontFamily: font.body, fontSize: 13, padding: '10px 12px', outline: 'none', boxSizing: 'border-box',
};
function Input({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} style={inputStyle} />;
}
function TextArea({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return <textarea value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} rows={3} style={{ ...inputStyle, resize: 'vertical' }} />;
}
function Stub({ note }: { note: string }) {
  return <div style={{ fontSize: 11, color: token.muted, lineHeight: 1.6, border: `1px dashed ${alpha(token.muted, 0.25)}`, padding: 12 }}>{note}</div>;
}

interface FormState {
  display_name: string;
  bio: string;
  method: 'mpesa' | 'bank';
  mpesa_phone: string;
  bank_name: string;
  bank_account_name: string;
  bank_account_number: string;
  kra_pin: string;
  notifications: { key: string; email: boolean; sms: boolean }[];
}


export default function SettingsView({ onSaved }: { onSaved?: () => void }) {
  const [data, setData] = useState<SettingsData | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [pw, setPw] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const avatarInput = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<FormState>({
    display_name: '', bio: '', method: 'mpesa', mpesa_phone: '',
    bank_name: '', bank_account_name: '', bank_account_number: '', kra_pin: '',
    notifications: [],
  });

  useEffect(() => {
    studioFetch<SettingsData>('/api/studio/settings')
      .then((d) => {
        setData(d);
        setAvatarUrl(d.profile.avatar_url);
        setForm({
          display_name: d.profile.display_name, bio: d.profile.bio,
          method: d.payout.method, mpesa_phone: d.payout.mpesa_phone,
          bank_name: d.payout.bank_name, bank_account_name: d.payout.bank_account_name,
          bank_account_number: d.payout.bank_account_number, kra_pin: d.payout.kra_pin,
          notifications: d.notifications.map((n) => ({ ...n })),
        });
      })
      .catch((e) => setError(e.message));
  }, []);

  const uploadAvatar = async (file: File) => {
    setAvatarBusy(true);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setAvatarBusy(false); return; }
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') { setAvatarBusy(false); setError('Only image files are allowed.'); return; }
    if (file.size > 10 * 1024 * 1024) { setAvatarBusy(false); setError('Image too large. Max 10MB.'); return; }
    const ext = file.name.split('.').pop() || 'png';
    const filePath = `${user.id}/${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from('avatars').upload(filePath, file, { upsert: true });
    if (upErr) { setAvatarBusy(false); setError(upErr.message); return; }
    const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(filePath);
    setAvatarUrl(publicUrl);
    await studioFetch('/api/studio/settings', { method: 'PUT', body: JSON.stringify({ avatar_url: publicUrl }) }).catch(() => {});
    setAvatarBusy(false);
  };

  const save = async () => {
    setSaving(true); setSavedMsg(''); setError('');
    try {
      await studioFetch('/api/studio/settings', {
        method: 'PUT',
        body: JSON.stringify({
          display_name: form.display_name, bio: form.bio,
          payout_method: form.method, mpesa_phone: form.mpesa_phone,
          bank_name: form.bank_name, bank_account_name: form.bank_account_name,
          bank_account_number: form.bank_account_number, kra_pin: form.kra_pin,
          notifications: form.notifications,
        }),
      });
      setSavedMsg('Saved.');
      onSaved?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async () => {
    if (pw.length < 6) { setPwMsg('Use at least 6 characters.'); return; }
    setPwMsg('');
    const supabase = createClient();
    const { error: e } = await supabase.auth.updateUser({ password: pw });
    if (e) setPwMsg(e.message);
    else { setPw(''); setPwMsg('Password updated.'); }
  };

  return (
    <div style={{ maxWidth: 760 }}>
      <PageHeader
        eyebrow="Studio"
        title="Settings"
        sub="Profile, payouts, notifications and account security."
        actions={error ? <span style={{ color: token.accent, fontFamily: font.mono, fontSize: 11 }}>{error}</span> : undefined}
      />

      {!data && !error && <div style={{ fontFamily: font.mono, fontSize: 12, color: token.muted }}>Loading…</div>}

      {data && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

          {/* 1. Profile */}
          <Card>
            <H>Profile</H>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 14 }}>
              <div style={{ width: 64, height: 64, borderRadius: '50%', overflow: 'hidden', background: token.bg, border: `1px solid ${token.hairline}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {avatarUrl ? <img src={avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  : <span style={{ fontFamily: font.mono, fontSize: 20, color: token.muted }}>{(form.display_name || '?').charAt(0).toUpperCase()}</span>}
              </div>
              <input ref={avatarInput} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadAvatar(f); e.target.value = ''; }} />
              <button onClick={() => avatarInput.current?.click()} disabled={avatarBusy}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 16px', background: 'transparent', border: `1px solid ${token.hairline}`, color: token.text, fontFamily: font.body, fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer' }}>
                <ImagePlus size={13} /> {avatarBusy ? 'Uploading…' : 'Change portrait'}
              </button>
            </div>
            <Field label="Name">
              <Input value={form.display_name} onChange={(v) => setForm({ ...form, display_name: v })} placeholder="Your name" />
            </Field>
            <Field label="Bio">
              <TextArea value={form.bio} onChange={(v) => setForm({ ...form, bio: v })} placeholder="A short bio shown on your films." />
            </Field>
            <Field label="Public creator page">
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: token.muted, fontSize: 11, border: `1px dashed ${alpha(token.muted, 0.3)}`, padding: '8px 12px' }}>
                <ExternalLink size={12} /> Coming soon — your public creator page isn’t live yet.
              </div>
            </Field>
          </Card>



          {/* 2. Payout details */}
          <Card>
            <H>Payout details</H>
            <Field label="Method">
              <div style={{ display: 'flex', gap: 18 }}>
                <Radio name="payout-method" checked={form.method === 'mpesa'} onChange={() => setForm({ ...form, method: 'mpesa' })} label="M-Pesa" />
                <Radio name="payout-method" checked={form.method === 'bank'} onChange={() => setForm({ ...form, method: 'bank' })} label="Bank transfer" />
              </div>
            </Field>

            {form.method === 'mpesa' ? (
              <Field label="M-Pesa number">
                <Input value={form.mpesa_phone} onChange={(v) => setForm({ ...form, mpesa_phone: v })} placeholder="+254 7XX XXX XXX" />
              </Field>
            ) : (
              <>
                <Field label="Bank name">
                  <Input value={form.bank_name} onChange={(v) => setForm({ ...form, bank_name: v })} placeholder="e.g. Equity Bank" />
                </Field>
                <Field label="Account name">
                  <Input value={form.bank_account_name} onChange={(v) => setForm({ ...form, bank_account_name: v })} placeholder="Account holder name" />
                </Field>
                <Field label="Account number">
                  <Input value={form.bank_account_number} onChange={(v) => setForm({ ...form, bank_account_number: v })} placeholder="Account number" />
                </Field>
              </>
            )}

            <Field
              label="KRA PIN"
              note="Stored for tax withholding. The actual withholding policy is still open in the decisions log — adding your PIN here does not settle it."
            >
              <Input value={form.kra_pin} onChange={(v) => setForm({ ...form, kra_pin: v })} placeholder="A########X" />
            </Field>
          </Card>

          {/* 3. Account security */}
          <Card>
            <H>Account security</H>
            <div style={{ fontSize: 11, color: token.muted, lineHeight: 1.6, marginBottom: 14, border: `1px solid ${alpha(token.apparatus, 0.2)}`, background: alpha(token.apparatus, 0.05), padding: 10 }}>
              {data.account_security.note}
            </div>
            <Field label="Change password">
              <div style={{ display: 'flex', gap: 10 }}>
                <Input value={pw} onChange={setPw} placeholder="New password" />
                <button onClick={changePassword} style={{ padding: '10px 18px', background: 'transparent', border: `1px solid ${token.apparatus}`, color: token.text, fontFamily: font.body, fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                  Update
                </button>
              </div>
              {pwMsg && <div style={{ marginTop: 6, fontSize: 11, color: pwMsg.includes('updated') ? token.apparatus : token.accent }}>{pwMsg}</div>}
            </Field>
            <Stub note="Two-factor authentication and active-session management are coming soon — they’re the same account as your Subscriber login." />
          </Card>

          {/* 4. Notifications */}
          <Card>
            <H>Notifications</H>
            {NOTIF_ROWS.map((row) => {
              const n = form.notifications.find((x) => x.key === row.key) || { key: row.key, email: true, sms: false };
              return (
                <div key={row.key} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '12px 0', borderBottom: `1px solid ${token.hairline}` }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: token.text }}>{row.label}</div>
                    <div style={{ fontSize: 11, color: token.muted, marginTop: 3 }}>{row.hint}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexShrink: 0 }}>
                    <Switch on={n.email} onChange={(v) => setForm({ ...form, notifications: form.notifications.map((x) => x.key === row.key ? { ...x, email: v } : x) })} label="Email" />
                    <Switch on={n.sms} onChange={(v) => setForm({ ...form, notifications: form.notifications.map((x) => x.key === row.key ? { ...x, sms: v } : x) })} label="SMS" />
                  </div>
                </div>
              );
            })}
          </Card>

          {/* 5. Creator Agreement */}
          <Card>
            <H>Creator Agreement</H>
            <Stub note="Not yet available — the creator agreement document doesn’t exist yet. You’ll be able to review and accept it here once it’s drafted." />
          </Card>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <button onClick={save} disabled={saving}
              style={{
                background: token.accent, border: `1px solid ${token.accent}`, color: token.text,
                fontFamily: font.body, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em',
                textTransform: 'uppercase', cursor: saving ? 'default' : 'pointer', padding: '11px 22px',
              }}>
              {saving ? 'Saving…' : 'Save settings'}
            </button>
            {savedMsg && <span style={{ color: token.apparatus, fontFamily: font.mono, fontSize: 11 }}>{savedMsg}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

