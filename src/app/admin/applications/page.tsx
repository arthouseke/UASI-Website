'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, X, Eye } from 'lucide-react';
import { token, alpha, font } from '@/lib/tokens';

export default function ApplicationsPage() {
  const [applications, setApplications] = useState<any[]>([]);
  const [selectedApp, setSelectedApp] = useState<any | null>(null);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<number | null>(null);

  const load = async () => {
    const { createClient } = await import('@/lib/supabase/client');
    const supabase = createClient();
    const { data } = await (supabase.from('creator_applications') as any)
      .select('*')
      .order('created_at', { ascending: false });
    if (data) setApplications(data);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleDecision = async (id: number, decision: 'approved' | 'rejected') => {
    setProcessing(id);
    const res = await fetch('/api/admin/applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ applicationId: id, decision }),
    });
    if (res.ok) {
      setApplications(prev => prev.map(a => a.id === id ? { ...a, status: decision } : a));
      if (selectedApp?.id === id) setSelectedApp({ ...selectedApp, status: decision });
    }
    setProcessing(null);
  };

  if (loading) {
    return <div style={{ minHeight: '100vh', background: token.bg, color: token.text, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: font.body }}>Loading...</div>;
  }

  if (selectedApp) {
    return (
      <div style={{ minHeight: '100vh', background: token.bg, color: token.text, fontFamily: font.body, padding: 32 }}>
        <button onClick={() => setSelectedApp(null)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: 'pointer', color: alpha(token.text, 0.4), fontSize: 11, fontFamily: font.body, padding: 0, marginBottom: 24 }}>
          <ArrowLeft size={14} /> Back to Applications
        </button>
        <div style={{ maxWidth: 640 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
            <div>
              <h2 style={{ fontFamily: font.display, fontWeight: 800, fontSize: 28, margin: '0 0 4px' }}>{selectedApp.name || 'Unknown'}</h2>
              <div style={{ fontSize: 12, color: alpha(token.text, 0.35) }}>{selectedApp.email} · Applied {new Date(selectedApp.created_at).toLocaleDateString()}</div>
            </div>
            <span style={{ padding: '4px 10px', fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', fontFamily: font.mono, background: selectedApp.status === 'pending' ? alpha(token.text, 0.08) : alpha(token.apparatus, 0.15), color: selectedApp.status === 'pending' ? alpha(token.text, 0.4) : token.apparatus }}>{selectedApp.status}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginBottom: 24 }}>
            {selectedApp.bio && (
              <div>
                <div style={{ fontSize: 9, letterSpacing: '0.16em', color: token.accent, textTransform: 'uppercase', fontWeight: 600, marginBottom: 6 }}>Bio</div>
                <p style={{ fontSize: 13, color: alpha(token.text, 0.6), lineHeight: 1.7 }}>{selectedApp.bio}</p>
              </div>
            )}
            {selectedApp.portfolio && (
              <div>
                <div style={{ fontSize: 9, letterSpacing: '0.16em', color: token.accent, textTransform: 'uppercase', fontWeight: 600, marginBottom: 6 }}>Portfolio</div>
                <a href={`https://${selectedApp.portfolio}`} target="_blank" style={{ fontSize: 13, color: token.accent, textDecoration: 'none' }}>{selectedApp.portfolio}</a>
              </div>
            )}
            {selectedApp.statement && (
              <div>
                <div style={{ fontSize: 9, letterSpacing: '0.16em', color: token.accent, textTransform: 'uppercase', fontWeight: 600, marginBottom: 6 }}>Filmmaker Statement</div>
                <p style={{ fontSize: 13, color: alpha(token.text, 0.6), lineHeight: 1.7, fontStyle: 'italic' }}>"{selectedApp.statement}"</p>
              </div>
            )}
          </div>
          {selectedApp.status === 'pending' && (
            <div style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => handleDecision(selectedApp.id, 'approved')} disabled={processing === selectedApp.id}
                style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 24px', background: token.accent, border: `1px solid ${token.accent}`, cursor: 'pointer', fontFamily: font.body, fontWeight: 700, fontSize: 11, letterSpacing: '0.1em', color: token.bg, textTransform: 'uppercase' }}>
                <Check size={14} /> {processing === selectedApp.id ? 'Processing...' : 'Approve'}
              </button>
              <button onClick={() => handleDecision(selectedApp.id, 'rejected')} disabled={processing === selectedApp.id}
                style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 24px', background: 'transparent', border: `1px solid ${alpha(token.muted, 0.4)}`, cursor: 'pointer', fontFamily: font.body, fontWeight: 700, fontSize: 11, letterSpacing: '0.1em', color: token.text, textTransform: 'uppercase' }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = token.apparatus; e.currentTarget.style.color = token.apparatus; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = alpha(token.muted, 0.4); e.currentTarget.style.color = token.text; }}>
                <X size={14} /> {processing === selectedApp.id ? 'Processing...' : 'Reject'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const pending = applications.filter(a => a.status === 'pending').length;

  return (
    <div style={{ minHeight: '100vh', background: token.bg, color: token.text, fontFamily: font.body, padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
        <Link href="/admin" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: alpha(token.text, 0.4), textDecoration: 'none' }}><ArrowLeft size={14} /> Admin</Link>
      </div>
      <h2 style={{ fontFamily: font.display, fontWeight: 800, fontSize: 24, margin: '0 0 4px' }}>Creator Applications</h2>
      <p style={{ fontSize: 12, color: alpha(token.text, 0.35), marginBottom: 24 }}>{pending} pending review</p>

      {applications.length === 0 ? (
        <div style={{ border: `1px dashed ${token.hairline}`, padding: '60px 40px', textAlign: 'center' }}>
          <div style={{ fontSize: 13, color: alpha(token.text, 0.2) }}>No applications yet</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {applications.map(app => (
            <div key={app.id} onClick={() => setSelectedApp(app)} onMouseEnter={() => setHoveredId(app.id)} onMouseLeave={() => setHoveredId(null)}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', background: alpha(token.text, 0.02), border: hoveredId === app.id ? `1px solid ${alpha(token.muted, 0.25)}` : `1px solid ${alpha(token.text, 0.06)}`, cursor: 'pointer' }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}>{app.name || 'Unknown'}</div>
                <div style={{ fontSize: 10, color: alpha(token.text, 0.3) }}>{app.email} · {new Date(app.created_at).toLocaleDateString()}</div>
              </div>
              <span style={{ padding: '2px 8px', fontSize: 9, letterSpacing: '0.06em', textTransform: 'uppercase', fontFamily: font.mono, background: app.status === 'pending' ? alpha(token.text, 0.08) : alpha(token.apparatus, 0.15), color: app.status === 'pending' ? alpha(token.text, 0.4) : token.apparatus }}>{app.status}</span>
              <Eye size={14} color={alpha(token.text, 0.3)} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
