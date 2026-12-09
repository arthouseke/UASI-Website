'use client';

import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { token, font, alpha, control, radius } from '@/lib/tokens';

interface CreatorApplication {
  id: number;
  name: string | null;
  email: string | null;
  bio: string | null;
  portfolio: string | null;
  status: string;
  created_at: string;
}

interface CreatorProfile {
  id: string;
  display_name: string | null;
  email: string | null;
  is_creator: boolean;
  created_at: string;
}

export default function CreatorsTab() {
  const [applications, setApplications] = useState<CreatorApplication[]>([]);
  const [profiles, setProfiles] = useState<CreatorProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [tab, setTab] = useState<'pending' | 'approved'>('pending');
  const supabasePromise = import('@/lib/supabase/client').then(m => m.createClient());

  const load = async () => {
    const supabase = await supabasePromise;
    const { data: apps, error: appErr } = await (supabase.from('creator_applications') as any)
      .select('id,name,email,bio,portfolio,status,created_at').order('created_at', { ascending: false });
    if (appErr) setErrorMsg(appErr.message);
    if (apps) setApplications(apps);
    const { data: profs } = await (supabase.from('profiles') as any)
      .select('id,display_name,email,is_creator,created_at')
      .eq('is_creator', true)
      .order('created_at', { ascending: false });
    if (profs) setProfiles(profs);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleDecision = async (id: number, decision: 'approved' | 'rejected') => {
    setProcessing(id);
    setErrorMsg('');
    const res = await fetch('/api/admin/applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ applicationId: id, decision }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setErrorMsg(err?.error || `Could not ${decision === 'approved' ? 'approve' : 'reject'} this application (${res.status}).`);
    }
    setProcessing(null);
    load();
  };

  if (loading) return <div style={{ fontSize: 13, color: token.muted }}>Loading…</div>;

  const pending = applications.filter(a => a.status === 'pending');
  const reviewed = applications.filter(a => a.status !== 'pending');

  return (
    <div>
      <h2 style={{ fontFamily: font.display, fontWeight: 800, fontSize: 24, marginBottom: 4 }}>Creators</h2>
      <p style={{ fontSize: 13, color: token.muted, marginBottom: 24 }}>
        {pending.length} pending applications · {profiles.length} active creators
      </p>

      {errorMsg && (
        <div role="alert" style={{ marginBottom: 16, padding: '10px 14px', background: alpha(control.danger, 0.12), border: `1px solid ${alpha(control.danger, 0.4)}`, color: control.danger, fontSize: 12, borderRadius: radius.md }}>{errorMsg}</div>
      )}

      <div style={{ display: 'flex', gap: 0, marginBottom: 24, borderBottom: `1px solid ${alpha(token.text, 0.06)}` }}>
        {(['pending', 'approved'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            style={{ padding: '10px 20px', background: 'transparent', border: 'none', cursor: 'pointer', fontFamily: font.body, fontSize: 11, fontWeight: tab === t ? 700 : 400, letterSpacing: '0.12em', textTransform: 'uppercase', color: tab === t ? token.text : token.muted, borderBottom: tab === t ? `2px solid ${token.accent}` : '2px solid transparent', marginBottom: -1 }}>
            {t === 'pending' ? `Pending (${pending.length})` : `Reviewed (${reviewed.length})`}
          </button>
        ))}
      </div>

      {tab === 'pending' ? (
        pending.length === 0 ? (
          <div style={{ border: `1px dashed ${control.fieldBorder}`, padding: '60px 40px', textAlign: 'center', borderRadius: radius.md }}>
            <div style={{ fontSize: 13, color: token.muted }}>Nothing is waiting for a decision.</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {pending.map(app => (
              <div key={app.id} style={{ padding: '14px 16px', background: alpha(token.text, 0.02), border: `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8, gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{app.name || 'Unknown'}</div>
                    <div style={{ fontSize: 10, color: token.muted }}>{app.email} · {new Date(app.created_at).toLocaleDateString()}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={() => handleDecision(app.id, 'approved')} disabled={processing === app.id} style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 30, padding: '6px 14px', background: 'transparent', border: `1px solid ${alpha(token.apparatus, 0.6)}`, cursor: 'pointer', fontFamily: font.body, fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: token.text, borderRadius: radius.md }}>
                      <Check size={12} /> Approve
                    </button>
                    <button onClick={() => handleDecision(app.id, 'rejected')} disabled={processing === app.id} style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 30, padding: '6px 14px', background: control.dangerBg, border: `1px solid ${control.dangerBorder}`, cursor: 'pointer', fontFamily: font.body, fontWeight: 700, fontSize: 10, letterSpacing: '0.08em', color: control.danger, borderRadius: radius.md }}>
                      <X size={12} /> Reject
                    </button>
                  </div>
                </div>
                {app.bio && <div style={{ fontSize: 11, color: token.muted, lineHeight: 1.5, marginBottom: 6 }}>{app.bio}</div>}
                {app.portfolio && <div style={{ fontSize: 10, color: token.text }}>Portfolio: {app.portfolio}</div>}
              </div>
            ))}
          </div>
        )
      ) : (
        <div>
          {reviewed.length > 0 && (
            <div style={{ marginBottom: 24 }}>
              <div style={{ fontSize: 10, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 8, fontWeight: 600 }}>Reviewed Applications ({reviewed.length})</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {reviewed.map(app => (
                  <div key={app.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: alpha(token.text, 0.02), border: `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md }}>
                    <span style={{ flex: 1, fontSize: 12, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{app.name || 'Unknown'}</span>
                    <span style={{ fontSize: 10, color: token.muted }}>{app.email}</span>
                    <span style={{ fontSize: 9, padding: '2px 8px', fontFamily: font.mono, letterSpacing: '0.06em', background: app.status === 'approved' ? alpha(token.apparatus, 0.15) : alpha(token.text, 0.06), color: token.text, borderRadius: radius.pill }}>{app.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div>
            <div style={{ fontSize: 10, letterSpacing: '0.12em', color: token.muted, textTransform: 'uppercase', marginBottom: 8, fontWeight: 600 }}>Active Creators ({profiles.length})</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {profiles.map(p => (
                <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: alpha(token.text, 0.02), border: `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md }}>
                  <span style={{ flex: 1, fontSize: 12 }}>{p.display_name || 'Unknown'}</span>
                  <span style={{ fontSize: 10, color: token.muted }}>{p.email}</span>
                  <span style={{ fontSize: 9, padding: '2px 8px', background: alpha(token.text, 0.06), color: token.text, borderRadius: radius.pill }}>Creator</span>
                </div>
              ))}
              {profiles.length === 0 && <div style={{ fontSize: 12, color: token.muted, textAlign: 'center', padding: 20 }}>No one has been approved as a creator yet.</div>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
