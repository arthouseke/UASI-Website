'use client';

import { useCallback, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Cropper, { type Area } from 'react-easy-crop';
import { Camera, Check, CreditCard, Lock, Trash2, UserRound, X } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { TextField, FieldShell } from '@/components/ui/Field';
import { Switch } from '@/components/ui/Selection';
import { token as t, font as f, palette as p, alpha as a, control, radius } from '@/lib/tokens';
import { createClient } from '@/lib/supabase/client';
import type { ProfileBundle } from '@/lib/profile';

export type AccountTab = 'profile' | 'notifications' | 'plan' | 'security';
type Tab = AccountTab;

const TABS: Array<{ key: Tab; label: string; icon: React.ReactNode }> = [
  { key: 'profile', label: 'Profile', icon: <UserRound size={13} /> },
  { key: 'notifications', label: 'Notifications', icon: <Check size={13} /> },
  { key: 'plan', label: 'Plan', icon: <CreditCard size={13} /> },
  { key: 'security', label: 'Security', icon: <Lock size={13} /> },
];

const NOTIFICATION_ROWS = [
  { key: 'new_releases', label: 'New releases', hint: 'Films added to the library.' },
  { key: 'platform_updates', label: 'Platform updates', hint: 'New features and changes to Arthouse.' },
  { key: 'account_notices', label: 'Account notices', hint: 'Security and billing messages — email is always on.' },
];

const GENDERS = ['', 'Male', 'Female', 'Other', 'Prefer not to say'];
const COUNTRIES = [
  '', 'Argentina', 'Australia', 'Brazil', 'Canada', 'China', 'Colombia', 'Denmark',
  'Egypt', 'Finland', 'France', 'Germany', 'Ghana', 'Greece', 'India', 'Indonesia',
  'Iran', 'Ireland', 'Israel', 'Italy', 'Japan', 'Jordan', 'Kenya', 'Lebanon',
  'Malaysia', 'Mexico', 'Morocco', 'Netherlands', 'New Zealand', 'Nigeria',
  'Norway', 'Pakistan', 'Peru', 'Philippines', 'Poland', 'Portugal', 'Romania',
  'Senegal', 'Serbia', 'Singapore', 'South Africa', 'South Korea', 'Spain',
  'Sweden', 'Switzerland', 'Tanzania', 'Thailand', 'Turkey', 'Uganda',
  'United Arab Emirates', 'United Kingdom', 'United States', 'Vietnam', 'Zambia', 'Zimbabwe',
];

const selectStyle: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '12px 14px', minHeight: 44,
  background: control.fieldBg, color: t.text, border: `1px solid ${control.fieldBorder}`,
  borderRadius: radius.md, fontFamily: f.body, fontSize: 14,
};

function prepPrefs(raw: ProfileBundle['profile']['notification_prefs']) {
  const out: Record<string, { email: boolean; sms: boolean }> = {};
  for (const row of NOTIFICATION_ROWS) {
    out[row.key] = { email: raw?.[row.key]?.email !== false, sms: raw?.[row.key]?.sms === true };
  }
  return out;
}

export default function ProfileAccountModal({
  open,
  data,
  onClose,
  onSaved,
  initialTab,
}: {
  open: boolean;
  data: ProfileBundle;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  initialTab?: AccountTab;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(initialTab || 'profile');
  const [displayName, setDisplayName] = useState(data.profile.display_name);
  const [gender, setGender] = useState(data.profile.gender);
  const [dob, setDob] = useState(data.profile.date_of_birth);
  const [country, setCountry] = useState(data.profile.country);
  const [prefs, setPrefs] = useState(() => prepPrefs(data.profile.notification_prefs));
  const [avatarPreview, setAvatarPreview] = useState<string | null>(data.profile.avatar_url);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const avatarInput = useRef<HTMLInputElement>(null);

  const [cropImage, setCropImage] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);

  const [password, setPassword] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [signOutOpen, setSignOutOpen] = useState(false);

  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const restricted = data.profile.is_creator || data.profile.is_admin || data.profile.super_admin;

  const patch = async (body: Record<string, unknown>) => {
    const res = await fetch('/api/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.message || j.error || 'Could not save.');
    return j;
  };

  const handleFile = (file: File) => {
    setError('');
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') { setError('Use a JPG, PNG or WebP image.'); return; }
    if (file.size > 10 * 1024 * 1024) { setError('Image too large — 10MB maximum.'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      setCropImage(reader.result as string);
      setCrop({ x: 0, y: 0 });
      setZoom(1);
    };
    reader.readAsDataURL(file);
  };

  const onCropComplete = useCallback((_area: Area, pixels: Area) => setCroppedAreaPixels(pixels), []);

  const applyCrop = async () => {
    if (!cropImage || !croppedAreaPixels) return;
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = cropImage;
    });
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y, width, height } = croppedAreaPixels;
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    ctx.drawImage(image, x, y, width, height, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) return;
    const file = new File([blob], 'avatar.jpg', { type: 'image/jpeg' });
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(blob));
    setCropImage(null);
    setCroppedAreaPixels(null);
    if (avatarInput.current) avatarInput.current.value = '';
  };

  const uploadAvatar = async (): Promise<string | null> => {
    if (!avatarFile) return avatarPreview;
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Your session expired. Sign in again.');
    const filePath = `${user.id}/${Date.now()}.jpg`;
    const { error: uploadError } = await supabase.storage.from('avatars').upload(filePath, avatarFile, { upsert: true });
    if (uploadError) throw new Error(uploadError.message);
    const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(filePath);
    return publicUrl;
  };

  const saveProfile = async () => {
    if (!displayName.trim()) { setError('A display name is required.'); return; }
    setBusy('profile');
    setError('');
    setMsg('');
    try {
      let avatarUrl = avatarPreview;
      if (avatarFile) avatarUrl = await uploadAvatar();
      await patch({
        display_name: displayName,
        gender,
        date_of_birth: dob,
        country,
        ...(avatarUrl !== data.profile.avatar_url ? { avatar_url: avatarUrl } : {}),
      });
      setAvatarFile(null);
      setMsg('Profile updated.');
      await onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your profile.');
    } finally {
      setBusy('');
    }
  };

  const saveNotifications = async () => {
    setBusy('notifications');
    setError('');
    setMsg('');
    try {
      await patch({ notifications: prefs });
      setMsg('Notification preferences saved.');
      await onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save notifications.');
    } finally {
      setBusy('');
    }
  };

  const savePassword = async () => {
    if (password.length < 6) { setError('Use at least 6 characters.'); return; }
    setBusy('password');
    setError('');
    setMsg('');
    try {
      await patch({ action: 'password', password });
      setPassword('');
      setMsg('Password updated.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update your password.');
    } finally {
      setBusy('');
    }
  };

  const signOutAll = async () => {
    setBusy('signout');
    setError('');
    try {
      await patch({ action: 'signout_all' });
      router.push('/login');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not sign out.');
      setBusy('');
    }
  };

  const deleteAccount = async () => {
    if (deleteConfirm !== 'DELETE') { setError('Type DELETE to confirm.'); return; }
    setBusy('delete');
    setError('');
    try {
      const res = await fetch('/api/profile', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: deletePassword }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.message || j.error || 'Could not delete the account.');
      router.push('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete the account.');
      setBusy('');
    }
  };

  const planLabel = data.subscription && data.subscription.status === 'active'
    ? data.subscription.plan.charAt(0).toUpperCase() + data.subscription.plan.slice(1)
    : 'Free';
  const renewal = data.subscription?.current_period_end
    ? new Date(data.subscription.current_period_end).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : null;

  return (
    <>
      <Modal open={open} onClose={onClose} title="Account" wide>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', gap: 4, borderBottom: `1px solid ${a(t.text, 0.08)}`, margin: '-4px 0 0', overflowX: 'auto' }}>
            {TABS.map((item) => (
              <button
                key={item.key}
                onClick={() => { setTab(item.key); setError(''); setMsg(''); }}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 38, padding: '0 10px',
                  background: 'transparent', border: 'none', cursor: 'pointer',
                  borderBottom: `2px solid ${tab === item.key ? p.protest : 'transparent'}`,
                  color: tab === item.key ? t.text : t.muted,
                  fontFamily: f.body, fontSize: 12, fontWeight: tab === item.key ? 600 : 400,
                  whiteSpace: 'nowrap',
                }}
              >
                {item.icon} {item.label}
              </button>
            ))}
          </div>

          {error && (
            <div role="alert" style={{ padding: '10px 12px', background: control.dangerBg, border: `1px solid ${control.dangerBorder}`, color: control.danger, borderRadius: radius.md, fontSize: 12 }}>
              {error}
            </div>
          )}
          {msg && (
            <div role="status" style={{ padding: '10px 12px', background: a(p.protest, 0.08), border: `1px solid ${a(p.protest, 0.22)}`, color: t.text, borderRadius: radius.md, fontSize: 12 }}>
              {msg}
            </div>
          )}

          {tab === 'profile' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <div style={{ width: 68, height: 68, borderRadius: '50%', overflow: 'hidden', background: a(p.protest, 0.16), flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {avatarPreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={avatarPreview} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <span style={{ fontFamily: f.mono, fontSize: 24, fontWeight: 700 }}>{(displayName || data.email || '?').charAt(0).toUpperCase()}</span>
                  )}
                </div>
                <div>
                  <input ref={avatarInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { const file = e.target.files?.[0]; if (file) handleFile(file); }} />
                  <Button variant="secondary" size="sm" onClick={() => avatarInput.current?.click()}><Camera size={13} /> Change photo</Button>
                  <div style={{ fontSize: 11, color: t.muted, marginTop: 6 }}>JPG, PNG or WebP · square crop · max 10MB</div>
                </div>
                {avatarPreview !== data.profile.avatar_url && (
                  <button onClick={() => { setAvatarPreview(data.profile.avatar_url); setAvatarFile(null); }} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: t.muted, cursor: 'pointer', fontSize: 11, minHeight: 24, fontFamily: f.body }}>
                    Reset
                  </button>
                )}
              </div>

              <TextField label="Display name" value={displayName} onChange={setDisplayName} required placeholder="Your name" />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <FieldShell label="Date of birth">
                  <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} style={{ ...selectStyle, fontFamily: f.mono, fontSize: 13 }} />
                </FieldShell>
                <FieldShell label="Gender">
                  <select value={gender} onChange={(e) => setGender(e.target.value)} style={selectStyle}>
                    {GENDERS.map((g) => <option key={g || 'unset'} value={g}>{g || 'Not set'}</option>)}
                  </select>
                </FieldShell>
              </div>
              <FieldShell label="Country">
                <select value={country} onChange={(e) => setCountry(e.target.value)} style={selectStyle}>
                  {COUNTRIES.map((c) => <option key={c || 'unset'} value={c}>{c || 'Not set'}</option>)}
                  {country && !COUNTRIES.includes(country) && <option value={country}>{country}</option>}
                </select>
              </FieldShell>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <Button variant="secondary" onClick={onClose}>Close</Button>
                <Button onClick={saveProfile} loading={busy === 'profile'}>Save changes</Button>
              </div>
            </div>
          )}

          {tab === 'notifications' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <p style={{ margin: 0, fontSize: 12, lineHeight: 1.6, color: t.muted }}>
                Choose what reaches you. Sending starts when the new notification service launches — these preferences are saved now.
              </p>
              {NOTIFICATION_ROWS.map((row) => {
                const current = prefs[row.key] || { email: true, sms: false };
                return (
                  <div key={row.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, padding: '12px 0', borderBottom: `1px solid ${a(t.text, 0.06)}` }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{row.label}</div>
                      <div style={{ fontSize: 11, color: t.muted, marginTop: 2 }}>{row.hint}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 14, flexShrink: 0 }}>
                      <Switch on={current.email} label="Email" ariaLabel={`${row.label} email`} disabled={row.key === 'account_notices'} onChange={(v) => setPrefs({ ...prefs, [row.key]: { ...current, email: v } })} />
                      <Switch on={current.sms} label="SMS" ariaLabel={`${row.label} SMS`} onChange={(v) => setPrefs({ ...prefs, [row.key]: { ...current, sms: v } })} />
                    </div>
                  </div>
                );
              })}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <Button variant="secondary" onClick={onClose}>Close</Button>
                <Button onClick={saveNotifications} loading={busy === 'notifications'}>Save preferences</Button>
              </div>
            </div>
          )}

          {tab === 'plan' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ border: `1px solid ${a(t.text, 0.12)}`, borderRadius: radius.md, padding: 18 }}>
                <div style={{ fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: t.text, fontWeight: 600 }}>Current plan</div>
                <div style={{ fontFamily: f.display, fontWeight: 800, fontSize: 26, marginTop: 6 }}>{planLabel}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 8, fontSize: 12, color: t.muted }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: data.subscription?.status === 'active' ? p.protest : t.muted }} />
                  {data.subscription ? `${data.subscription.status}${renewal ? ` · renews ${renewal}` : ''}` : 'No active subscription'}
                </div>
              </div>
              <p style={{ margin: 0, fontSize: 12, lineHeight: 1.65, color: t.muted }}>
                Plan changes and cancellation arrive with the new payment provider. Until then this page is a read-only view of your current access. Creator payouts live in Studio.
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button variant="secondary" onClick={onClose}>Close</Button>
              </div>
            </div>
          )}

          {tab === 'security' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div>
                <div style={{ fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: t.text, fontWeight: 600 }}>Password</div>
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', marginTop: 10 }}>
                  <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                    <TextField label="New password" type="password" value={password} onChange={setPassword} autoComplete="new-password" />
                  </div>
                  <Button variant="secondary" onClick={savePassword} loading={busy === 'password'}>Update password</Button>
                </div>
              </div>

              <div style={{ borderTop: `1px solid ${a(t.text, 0.08)}`, paddingTop: 16 }}>
                <div style={{ fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: t.text, fontWeight: 600 }}>Sessions</div>
                <p style={{ margin: '6px 0 10px', fontSize: 12, lineHeight: 1.6, color: t.muted }}>Revoke every refresh session on all devices. You will sign in again here.</p>
                <Button variant="secondary" size="sm" onClick={() => setSignOutOpen(true)}>Sign out all devices</Button>
              </div>

              <div style={{ borderTop: `1px solid ${a(control.danger, 0.24)}`, paddingTop: 16 }}>
                <div style={{ fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: control.danger, fontWeight: 600 }}>Delete account</div>
                {restricted ? (
                  <p style={{ margin: '6px 0 0', fontSize: 12, lineHeight: 1.65, color: t.muted }}>
                    This login is a creator or admin account. Account deletion is not available while creator films or admin access are attached. Resolve those first.
                  </p>
                ) : (
                  <>
                    <p style={{ margin: '6px 0 10px', fontSize: 12, lineHeight: 1.65, color: t.muted }}>
                      Permanently removes your account, watch history and list. This cannot be undone. Cancel any active plan first.
                    </p>
                    <Button variant="danger" size="sm" onClick={() => { setDeleteOpen(true); setDeleteConfirm(''); setDeletePassword(''); }}><Trash2 size={13} /> Delete account</Button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={Boolean(cropImage)}
        onClose={() => setCropImage(null)}
        title="Crop your photo"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCropImage(null)}><X size={13} /> Cancel</Button>
            <Button onClick={applyCrop}>Use photo</Button>
          </>
        }
      >
        <div style={{ position: 'relative', width: '100%', height: 300, background: t.bg, borderRadius: radius.md, overflow: 'hidden' }}>
          {cropImage && (
            <Cropper
              image={cropImage}
              crop={crop}
              zoom={zoom}
              aspect={1}
              cropShape="round"
              showGrid={false}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onCropComplete}
            />
          )}
        </div>
        <div style={{ marginTop: 14 }}>
          <label style={{ display: 'block', fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: t.muted, marginBottom: 8 }}>Zoom</label>
          <input type="range" min={1} max={3} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} style={{ width: '100%', accentColor: p.riso }} aria-label="Zoom" />
        </div>
      </Modal>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete your account?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={deleteAccount} loading={busy === 'delete'} disabled={deleteConfirm !== 'DELETE'}>Delete permanently</Button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ margin: 0, fontSize: 12, lineHeight: 1.65, color: t.muted }}>
            Your watch history and list are erased. This cannot be undone. Type DELETE and enter your password to confirm.
          </p>
          <TextField label="Confirm" value={deleteConfirm} onChange={setDeleteConfirm} placeholder="DELETE" />
          <TextField label="Password" type="password" value={deletePassword} onChange={setDeletePassword} autoComplete="current-password" />
        </div>
      </Modal>

      <Modal
        open={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        title="Sign out everywhere?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSignOutOpen(false)}>Cancel</Button>
            <Button onClick={signOutAll} loading={busy === 'signout'}>Sign out all devices</Button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: 12, lineHeight: 1.65, color: t.muted }}>
          Every session for this login is revoked, including this one. You will return to the sign-in screen.
        </p>
      </Modal>
    </>
  );
}
