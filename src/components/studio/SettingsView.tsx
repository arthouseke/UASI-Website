'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ExternalLink, ImagePlus, KeyRound, LogOut, Mail } from 'lucide-react';
import { studioFetch, SettingsData } from './studio';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { TextField, Textarea } from '@/components/ui/Field';
import { Radio, Switch } from '@/components/ui/Selection';
import { createClient } from '@/lib/supabase/client';
import { token, font, alpha, control, radius } from '@/lib/tokens';

// Studio account centre (studioNav.ts → Account) — the Creator counterpart of
// the Admin account page: identity, payout, notifications, and a security
// block of its own rather than a link out to the Subscriber modal.
//
// Security runs on the Supabase client, not a service-role route: every action
// here (email change, password change, global sign-out) is something the signed
// in person is already entitled to do to their own account, and none of it
// needs an elevated key. An email change sends a confirmation to the new
// address — the account moves only when that link is used.
//
// Not mirrored from Admin, deliberately: the per-admin gate PIN and TOTP +
// recovery codes. A creator with no recovery path has no /recover-2fa
// equivalent, so two-factor for creators needs its recovery story designed
// first and is left as an honest "coming soon".

const NOTIF_ROWS: { key: string; label: string; hint: string }[] = [
  { key: 'payout_processed', label: 'Payout processed', hint: 'When a monthly payout is sent.' },
  { key: 'standards_review', label: 'Standards review result', hint: 'When a film passes or is flagged in review.' },
  { key: 'platform_updates', label: 'Platform updates', hint: 'New features and changes to Arthouse.' },
];

function H({ children }: { children: React.ReactNode }) {
  return <div style={{ fontFamily: font.body, fontSize: 12, fontWeight: 600, color: token.text, letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 16 }}>{children}</div>;
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 11, color: token.muted, lineHeight: 1.6, border: `1px dashed ${alpha(token.muted, 0.3)}`, borderRadius: radius.md, padding: 12 }}>
      {children}
    </div>
  );
}

function Rule() {
  return <div style={{ height: 1, background: token.hairline, margin: '18px 0' }} />;
}

function ActionRow({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', justifyContent: 'space-between' }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 10, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', fontWeight: 600, fontFamily: font.body, marginBottom: 4 }}>{label}</div>
        <div style={{ fontFamily: font.mono, fontSize: 12, color: token.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</div>
      </div>
      {children}
    </div>
  );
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
  const router = useRouter();
  const uid = useId();
  const [data, setData] = useState<SettingsData | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const avatarInput = useRef<HTMLInputElement>(null);

  // Security — its own state and its own messages, because these actions do not
  // go through Save and must not borrow the profile form's outcome.
  const [secError, setSecError] = useState('');
  const [secMsg, setSecMsg] = useState('');
  const [emailOpen, setEmailOpen] = useState(false);
  const [emailDraft, setEmailDraft] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNext, setPwNext] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [signOutBusy, setSignOutBusy] = useState(false);

  const [form, setForm] = useState<FormState>({
    display_name: '', bio: '', method: 'mpesa', mpesa_phone: '',
    bank_name: '', bank_account_name: '', bank_account_number: '', kra_pin: '',
    notifications: [],
  });

  useEffect(() => {
    let alive = true;
    studioFetch<SettingsData>('/api/studio/settings')
      .then((d) => {
        if (!alive) return;
        setData(d);
        setAvatarUrl(d.profile.avatar_url);
        setForm({
          display_name: d.profile.display_name, bio: d.profile.bio,
          method: d.payout.method, mpesa_phone: d.payout.mpesa_phone,
          bank_name: d.payout.bank_name, bank_account_name: d.payout.bank_account_name,
          bank_account_number: d.payout.bank_account_number, kra_pin: d.payout.kra_pin,
          notifications: d.notifications.map((n) => ({ ...n })),
        });
        setError('');
      })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : 'Could not load settings.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [reloadKey]);

  const clearSecurityNotes = () => { setSecError(''); setSecMsg(''); };

  const uploadAvatar = async (file: File) => {
    setAvatarBusy(true);
    setError('');
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setAvatarBusy(false); setError('You must be logged in to update your portrait.'); return; }
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') { setAvatarBusy(false); setError('Only image files are allowed.'); return; }
    if (file.size > 10 * 1024 * 1024) { setAvatarBusy(false); setError('Image too large. Max 10MB.'); return; }
    const ext = file.name.split('.').pop() || 'png';
    const filePath = `${user.id}/${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from('avatars').upload(filePath, file, { upsert: true });
    if (upErr) { setAvatarBusy(false); setError(upErr.message); return; }
    const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(filePath);
    try {
      await studioFetch('/api/studio/settings', { method: 'PUT', body: JSON.stringify({ avatar_url: publicUrl }) });
      setAvatarUrl(publicUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your portrait.');
    } finally {
      setAvatarBusy(false);
    }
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
      setSavedMsg('Settings saved.');
      onSaved?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your settings. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const changeEmail = async () => {
    const next = emailDraft.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) { clearSecurityNotes(); setSecError('Enter a valid email address.'); return; }
    if (next === data?.profile.email) { clearSecurityNotes(); setSecError('That is already your email address.'); return; }
    setEmailBusy(true); clearSecurityNotes();
    const { error: e } = await createClient().auth.updateUser(
      { email: next },
      { emailRedirectTo: `${window.location.origin}/studio/settings` },
    );
    setEmailBusy(false);
    if (e) { setSecError(e.message); return; }
    setEmailOpen(false);
    setEmailDraft('');
    setSecMsg(`Confirmation sent to ${next}. Your address changes once you confirm it.`);
  };

  const changePassword = async () => {
    const email = data?.profile.email || '';
    if (!email) { clearSecurityNotes(); setSecError('No email is attached to this account.'); return; }
    if (pwNext.length < 6) { clearSecurityNotes(); setSecError('New password is too short. Use at least 6 characters.'); return; }
    if (pwNext !== pwConfirm) { clearSecurityNotes(); setSecError('The two new passwords do not match.'); return; }
    setPwBusy(true); clearSecurityNotes();
    const supabase = createClient();
    // Re-authenticate first: Supabase will happily set a password on a stolen
    // session, so the current one has to be proved before it is replaced.
    const { error: reauth } = await supabase.auth.signInWithPassword({ email, password: pwCurrent });
    if (reauth) {
      setPwBusy(false);
      setSecError('Your current password is not correct.');
      return;
    }
    const { error: e } = await supabase.auth.updateUser({ password: pwNext });
    setPwBusy(false);
    if (e) { setSecError(e.message); return; }
    setPwCurrent(''); setPwNext(''); setPwConfirm('');
    setSecMsg('Password updated.');
  };

  const signOutEverywhere = async () => {
    setSignOutBusy(true); clearSecurityNotes();
    const { error: e } = await createClient().auth.signOut({ scope: 'global' });
    if (e) { setSecError(e.message); setSignOutBusy(false); return; }
    router.push('/login');
  };

  return (
    <div>
      <style>{`
        .ah-settings-columns { display: flex; flex-direction: column; gap: 20px; }
        @media (min-width: 1024px) {
          .ah-settings-columns {
            display: grid;
            grid-template-columns: minmax(0, 1.3fr) minmax(300px, 0.9fr);
            align-items: start;
          }
        }
      `}</style>
      <PageHeader
        eyebrow="Studio"
        title="Settings"
        sub="Identity, payouts, notifications and account security."
        actions={error ? <span role="alert" style={{ color: control.danger, fontFamily: font.mono, fontSize: 11, maxWidth: 360 }}>{error}</span> : undefined}
      />

      {loading && !data && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ height: i === 0 ? 220 : 120, borderRadius: radius.md, background: alpha(token.text, 0.04), border: `1px solid ${token.hairline}` }} />
          ))}
        </div>
      )}

      {!loading && !data && error && (
        <Card>
          <div style={{ fontSize: 13, color: control.danger, marginBottom: 14 }}>{error}</div>
          <Button variant="secondary" size="sm" onClick={() => { setLoading(true); setReloadKey((k) => k + 1); }}>Try again</Button>
        </Card>
      )}

      {data && (
        <div className="ah-settings-columns">
          <form onSubmit={(e) => { e.preventDefault(); save(); }} style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
            <Card>
              <H>Identity</H>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20, flexWrap: 'wrap' }}>
                <div style={{ width: 64, height: 64, borderRadius: '50%', overflow: 'hidden', background: token.bg, border: `1px solid ${token.hairline}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={avatarUrl} alt={`${form.display_name || 'Creator'} portrait`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <span style={{ fontFamily: font.mono, fontSize: 20, color: token.muted }}>{(form.display_name || '?').charAt(0).toUpperCase()}</span>
                  )}
                </div>
                <input ref={avatarInput} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadAvatar(f); e.target.value = ''; }} />
                <Button variant="secondary" size="sm" onClick={() => avatarInput.current?.click()} disabled={avatarBusy}>
                  <ImagePlus size={13} aria-hidden /> {avatarBusy ? 'Uploading…' : 'Change portrait'}
                </Button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <TextField
                  id={`${uid}-name`}
                  label="Name"
                  value={form.display_name}
                  onChange={(v) => setForm({ ...form, display_name: v })}
                  placeholder="Your name"
                  autoComplete="name"
                  required
                />
                <Textarea
                  id={`${uid}-bio`}
                  label="Bio"
                  value={form.bio}
                  onChange={(v) => setForm({ ...form, bio: v })}
                  placeholder="A short bio shown on your films."
                  rows={4}
                  hint="Up to 500 characters."
                />
                <div>
                  <div style={{ fontSize: 10, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', display: 'block', marginBottom: 6, fontWeight: 600, fontFamily: font.body }}>Public creator page</div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: token.muted, fontSize: 11, border: `1px dashed ${alpha(token.muted, 0.3)}`, borderRadius: radius.md, padding: '9px 12px' }}>
                    <ExternalLink size={12} aria-hidden /> Coming soon. Your public creator page is not live yet.
                  </div>
                </div>
              </div>
            </Card>

            <Card>
              <H>Payout details</H>
              <div role="radiogroup" aria-label="Payout method" style={{ display: 'flex', gap: 20, marginBottom: 18, flexWrap: 'wrap' }}>
                <Radio name="payout-method" checked={form.method === 'mpesa'} onChange={() => setForm({ ...form, method: 'mpesa' })} label="M-Pesa" />
                <Radio name="payout-method" checked={form.method === 'bank'} onChange={() => setForm({ ...form, method: 'bank' })} label="Bank transfer" />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {form.method === 'mpesa' ? (
                  <TextField
                    id={`${uid}-mpesa`}
                    label="M-Pesa number"
                    value={form.mpesa_phone}
                    onChange={(v) => setForm({ ...form, mpesa_phone: v })}
                    placeholder="+254 7XX XXX XXX"
                    inputMode="tel"
                    autoComplete="tel"
                  />
                ) : (
                  <>
                    <TextField id={`${uid}-bank`} label="Bank name" value={form.bank_name} onChange={(v) => setForm({ ...form, bank_name: v })} placeholder="e.g. Equity Bank" />
                    <TextField id={`${uid}-account-name`} label="Account name" value={form.bank_account_name} onChange={(v) => setForm({ ...form, bank_account_name: v })} placeholder="Account holder name" />
                    <TextField id={`${uid}-account-number`} label="Account number" value={form.bank_account_number} onChange={(v) => setForm({ ...form, bank_account_number: v })} placeholder="Account number" inputMode="numeric" />
                  </>
                )}

                <TextField
                  id={`${uid}-kra`}
                  label="KRA PIN"
                  value={form.kra_pin}
                  onChange={(v) => setForm({ ...form, kra_pin: v })}
                  placeholder="A########X"
                  hint="Stored for tax withholding. The withholding policy is still open, so a PIN alone does not settle it."
                />
              </div>
            </Card>

            <Card>
              <H>Notifications</H>
              {NOTIF_ROWS.map((row, index) => {
                const n = form.notifications.find((x) => x.key === row.key) || { key: row.key, email: true, sms: false };
                return (
                  <div key={row.key} style={{ display: 'flex', alignItems: 'flex-start', gap: 16, padding: '13px 0', borderBottom: index === NOTIF_ROWS.length - 1 ? 'none' : `1px solid ${token.hairline}`, flexWrap: 'wrap' }}>
                    <div style={{ flex: '1 1 180px', minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: token.text }}>{row.label}</div>
                      <div style={{ fontSize: 11, color: token.muted, marginTop: 3, lineHeight: 1.5 }}>{row.hint}</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexShrink: 0, paddingTop: 2 }}>
                      <Switch on={n.email} ariaLabel={`${row.label} email`} onChange={(v) => setForm({ ...form, notifications: form.notifications.map((x) => x.key === row.key ? { ...x, email: v } : x) })} label="Email" />
                      <Switch on={n.sms} ariaLabel={`${row.label} SMS`} onChange={(v) => setForm({ ...form, notifications: form.notifications.map((x) => x.key === row.key ? { ...x, sms: v } : x) })} label="SMS" />
                    </div>
                  </div>
                );
              })}
            </Card>

            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</Button>
              {savedMsg && <span role="status" style={{ color: token.text, fontFamily: font.mono, fontSize: 11 }}>{savedMsg}</span>}
            </div>
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
            <Card>
              <H>Account security</H>

              {(secError || secMsg) && (
                <div
                  role={secError ? 'alert' : 'status'}
                  style={{
                    fontSize: 11, lineHeight: 1.55, marginBottom: 16,
                    color: secError ? control.danger : token.text,
                    border: `1px solid ${secError ? control.dangerBorder : token.hairline}`,
                    borderRadius: radius.md, padding: '10px 12px',
                  }}
                >
                  {secError || secMsg}
                </div>
              )}

              <ActionRow label="Email" value={data.profile.email || '—'}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => { clearSecurityNotes(); setEmailOpen((v) => !v); }}
                  aria-expanded={emailOpen}
                >
                  <Mail size={12} aria-hidden /> {emailOpen ? 'Cancel' : 'Change'}
                </Button>
              </ActionRow>

              {emailOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
                  <TextField
                    id={`${uid}-email`}
                    label="New email"
                    type="email"
                    value={emailDraft}
                    onChange={setEmailDraft}
                    placeholder="you@example.com"
                    inputMode="email"
                    autoComplete="email"
                    hint="We send a confirmation link to the new address before anything changes."
                  />
                  <div>
                    <Button size="sm" onClick={changeEmail} loading={emailBusy} disabled={!emailDraft.trim()}>
                      Send confirmation
                    </Button>
                  </div>
                </div>
              )}

              <Rule />

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <KeyRound size={13} aria-hidden style={{ color: token.muted }} />
                <div style={{ fontFamily: font.body, fontSize: 12, fontWeight: 600, color: token.text }}>Password</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <TextField
                  id={`${uid}-pw-current`}
                  label="Current password"
                  type="password"
                  value={pwCurrent}
                  onChange={setPwCurrent}
                  autoComplete="current-password"
                />
                <TextField
                  id={`${uid}-pw-next`}
                  label="New password"
                  type="password"
                  value={pwNext}
                  onChange={setPwNext}
                  autoComplete="new-password"
                  hint="At least 6 characters."
                />
                <TextField
                  id={`${uid}-pw-confirm`}
                  label="Confirm new password"
                  type="password"
                  value={pwConfirm}
                  onChange={setPwConfirm}
                  autoComplete="new-password"
                />
                <div>
                  <Button
                    size="sm"
                    onClick={changePassword}
                    loading={pwBusy}
                    disabled={!pwCurrent || !pwNext || !pwConfirm}
                  >
                    Update password
                  </Button>
                </div>
              </div>

              <Rule />

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <LogOut size={13} aria-hidden style={{ color: token.muted }} />
                <div style={{ fontFamily: font.body, fontSize: 12, fontWeight: 600, color: token.text }}>Sessions</div>
              </div>
              <p style={{ margin: '0 0 12px', fontSize: 11, color: token.muted, lineHeight: 1.6 }}>
                Signing out everywhere ends every session on every device, including this one.
              </p>
              <Button variant="danger" size="sm" onClick={signOutEverywhere} loading={signOutBusy}>
                Sign out of all devices
              </Button>

              <div style={{ marginTop: 18 }}>
                <Note>Two-factor authentication is coming. It will cover Studio and your member account together, once we can also offer a way back in if you lose your device.</Note>
              </div>
            </Card>

            <Card>
              <H>Creator Agreement</H>
              <Note>The creator agreement is still being drafted. You can review and accept it here once it is ready.</Note>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
