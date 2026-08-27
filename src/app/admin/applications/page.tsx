'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, X, Eye } from 'lucide-react';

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
    const { createClient } = await import('@/lib/supabase/client');
    const supabase = createClient();
    const app = applications.find(a => a.id === id);
    if (!app) return;

    await (supabase.from('creator_applications') as any)
      .update({ status: decision, reviewed_at: new Date().toISOString() })
      .eq('id', id);

    if (decision === 'approved') {
      await (supabase.from('profiles') as any)
        .update({ role: 'creator', is_creator: true })
        .eq('id', app.user_id);
    }

    setApplications(prev => prev.map(a => a.id === id ? { ...a, status: decision } : a));
    if (selectedApp?.id === id) setSelectedApp({ ...selectedApp, status: decision });
    setProcessing(null);
  };

  if (loading) {
    return <div style={{ minHeight: '100vh', background: '#050505', color: '#EDE6D6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Hanken Grotesk', sans-serif" }}>Loading...</div>;
  }

  if (selectedApp) {
    return (
      <div style={{ minHeight: '100vh', background: '#050505', color: '#EDE6D6', fontFamily: "'Hanken Grotesk', sans-serif", padding: 32 }}>
        <button onClick={() => setSelectedApp(null)} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(237,230,214,0.4)', fontSize: 11, fontFamily: "'Hanken Grotesk', sans-serif", padding: 0, marginBottom: 24 }}>
          <ArrowLeft size={14} /> Back to Applications
        </button>
        <div style={{ maxWidth: 640 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
            <div>
              <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 28, margin: '0 0 4px' }}>{selectedApp.name || 'Unknown'}</h2>
              <div style={{ fontSize: 12, color: 'rgba(237,230,214,0.35)' }}>{selectedApp.email} · Applied {new Date(selectedApp.created_at).toLocaleDateString()}</div>
            </div>
            <span style={{ padding: '4px 10px', fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', fontFamily: "'IBM Plex Mono', monospace", background: selectedApp.status === 'pending' ? 'rgba(237,230,214,0.08)' : 'rgba(45,95,232,0.15)', color: selectedApp.status === 'pending' ? 'rgba(237,230,214,0.4)' : '#2D5FE8' }}>{selectedApp.status}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginBottom: 24 }}>
            {selectedApp.bio && (
              <div>
                <div style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600, marginBottom: 6 }}>Bio</div>
                <p style={{ fontSize: 13, color: 'rgba(237,230,214,0.6)', lineHeight: 1.7 }}>{selectedApp.bio}</p>
              </div>
            )}
            {selectedApp.portfolio && (
              <div>
                <div style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600, marginBottom: 6 }}>Portfolio</div>
                <a href={`https://${selectedApp.portfolio}`} target="_blank" style={{ fontSize: 13, color: '#E8362F', textDecoration: 'none' }}>{selectedApp.portfolio}</a>
              </div>
            )}
            {selectedApp.statement && (
              <div>
                <div style={{ fontSize: 9, letterSpacing: '0.16em', color: '#E8362F', textTransform: 'uppercase', fontWeight: 600, marginBottom: 6 }}>Filmmaker Statement</div>
                <p style={{ fontSize: 13, color: 'rgba(237,230,214,0.6)', lineHeight: 1.7, fontStyle: 'italic' }}>"{selectedApp.statement}"</p>
              </div>
            )}
          </div>
          {selectedApp.status === 'pending' && (
            <div style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => handleDecision(selectedApp.id, 'approved')} disabled={processing === selectedApp.id}
                style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 24px', background: '#E8362F', border: '1px solid #E8362F', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.1em', color: '#050505', textTransform: 'uppercase' }}>
                <Check size={14} /> {processing === selectedApp.id ? 'Processing...' : 'Approve'}
              </button>
              <button onClick={() => handleDecision(selectedApp.id, 'rejected')} disabled={processing === selectedApp.id}
                style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 24px', background: 'transparent', border: '1px solid rgba(155,160,172,0.4)', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontWeight: 700, fontSize: 11, letterSpacing: '0.1em', color: '#EDE6D6', textTransform: 'uppercase' }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = '#2D5FE8'; e.currentTarget.style.color = '#2D5FE8'; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(155,160,172,0.4)'; e.currentTarget.style.color = '#EDE6D6'; }}>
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
    <div style={{ minHeight: '100vh', background: '#050505', color: '#EDE6D6', fontFamily: "'Hanken Grotesk', sans-serif", padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
        <Link href="/admin" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'rgba(237,230,214,0.4)', textDecoration: 'none' }}><ArrowLeft size={14} /> Admin</Link>
      </div>
      <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 24, margin: '0 0 4px' }}>Creator Applications</h2>
      <p style={{ fontSize: 12, color: 'rgba(237,230,214,0.35)', marginBottom: 24 }}>{pending} pending review</p>

      {applications.length === 0 ? (
        <div style={{ border: '1px dashed rgba(255,255,255,0.08)', padding: '60px 40px', textAlign: 'center' }}>
          <div style={{ fontSize: 13, color: 'rgba(237,230,214,0.2)' }}>No applications yet</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {applications.map(app => (
            <div key={app.id} onClick={() => setSelectedApp(app)} onMouseEnter={() => setHoveredId(app.id)} onMouseLeave={() => setHoveredId(null)}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', background: 'rgba(255,255,255,0.02)', border: hoveredId === app.id ? '1px solid rgba(155,160,172,0.25)' : '1px solid rgba(255,255,255,0.06)', cursor: 'pointer' }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}>{app.name || 'Unknown'}</div>
                <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.3)' }}>{app.email} · {new Date(app.created_at).toLocaleDateString()}</div>
              </div>
              <span style={{ padding: '2px 8px', fontSize: 9, letterSpacing: '0.06em', textTransform: 'uppercase', fontFamily: "'IBM Plex Mono', monospace", background: app.status === 'pending' ? 'rgba(237,230,214,0.08)' : 'rgba(45,95,232,0.15)', color: app.status === 'pending' ? 'rgba(237,230,214,0.4)' : '#2D5FE8' }}>{app.status}</span>
              <Eye size={14} color="rgba(237,230,214,0.3)" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
