'use client';

import { useEffect, useState } from 'react';
import { Check, Inbox, X } from 'lucide-react';
import { token, font, alpha, control, radius } from '@/lib/tokens';

interface AdminNotification {
  id: number;
  message: string;
  film_id: number | null;
  creator_id: string | null;
  is_read: boolean;
  created_at: string;
  type: string | null;
}

export default function AdminNotifications() {
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = async () => {
    const { createClient } = await import('@/lib/supabase/client');
    const supabase = createClient();
    const { data, error } = await (supabase.from('admin_notifications') as any)
      .select('id,message,film_id,creator_id,is_read,created_at,type')
      .eq('is_read', false)
      .order('created_at', { ascending: false })
      .limit(6);
    if (error) setErrorMsg(error.message);
    setNotifications(data || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const dismiss = async (id: number) => {
    setNotifications(current => current.filter(n => n.id !== id));
    const { createClient } = await import('@/lib/supabase/client');
    const supabase = createClient();
    const { error } = await (supabase.from('admin_notifications') as any)
      .update({ is_read: true })
      .eq('id', id);
    if (error) {
      setErrorMsg(error.message);
      load();
    }
  };

  const approveDowngrade = async (notification: AdminNotification) => {
    if (!notification.film_id) return;
    setBusyId(notification.id);
    setErrorMsg('');
    const { createClient } = await import('@/lib/supabase/client');
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch('/api/media/approve-downgrade', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
      },
      body: JSON.stringify({ film_id: notification.film_id }),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setErrorMsg(json.error || 'Could not approve that downgrade. Try again.');
      setBusyId(null);
      load();
      return;
    }
    // The route marks this film's manual_review notifications as read — drop them from view.
    setNotifications(current => current.filter(n => n.id !== notification.id));
    setBusyId(null);
  };

  if (loading || notifications.length === 0) return null;

  return (
    <section style={{ marginBottom: 24, border: `1px solid ${alpha(token.apparatus, 0.34)}`, background: alpha(token.apparatus, 0.08), borderRadius: radius.md, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderBottom: `1px solid ${alpha(token.apparatus, 0.24)}` }}>
        <Inbox size={14} color={token.apparatus} />
        <div style={{ fontFamily: font.mono, fontSize: 10, letterSpacing: '0.14em', color: token.text, textTransform: 'uppercase' }}>Admin notifications</div>
      </div>
      {errorMsg && (
        <div role="alert" style={{ padding: '8px 14px', borderBottom: `1px solid ${alpha(control.danger, 0.4)}`, color: control.danger, fontSize: 12 }}>{errorMsg}</div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {notifications.map(notification => (
          <div key={notification.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 14px', borderTop: `1px solid ${alpha(token.text, 0.06)}`, borderLeft: notification.type === 'manual_review' ? `2px solid ${token.apparatus}` : '2px solid transparent' }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, lineHeight: 1.45, color: token.text }}>{notification.message}</div>
              <div style={{ marginTop: 4, fontFamily: font.mono, fontSize: 9, color: token.muted }}>{new Date(notification.created_at).toLocaleString()}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
              {notification.type === 'manual_review' && notification.film_id && (
                <button onClick={() => approveDowngrade(notification)} disabled={busyId === notification.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', background: token.accent, border: 'none', cursor: 'pointer', color: token.bg, fontFamily: font.body, fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, borderRadius: radius.md }}>
                  <Check size={12} /> Approve downgrade
                </button>
              )}
              <button onClick={() => dismiss(notification.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', background: 'transparent', border: `1px solid ${alpha(token.muted, 0.45)}`, color: token.muted, cursor: 'pointer', fontFamily: font.body, fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', borderRadius: radius.md }}>
                <X size={12} /> {notification.type === 'manual_review' ? 'Wait for storage' : 'Dismiss'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
