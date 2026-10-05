'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck, Search, UserPlus } from 'lucide-react';
import { ADMIN_CATEGORIES } from '@/lib/adminPermissions';
import { token as t, palette as p, alpha } from '@/lib/tokens';

interface Member {
  id: string;
  display_name: string;
  email: string;
  super_admin: boolean;
  permissions: string[];
}

interface Candidate {
  id: string;
  display_name: string;
  email: string;
  super_admin: boolean;
}

interface AuditEvent {
  id: number;
  action: string;
  entity: string;
  entity_id: string | null;
  actor: string;
  detail: Record<string, unknown>;
  created_at: string;
}

const categoryLabel = (key: string) => ADMIN_CATEGORIES.find((c) => c.key === key)?.label ?? key;

export default function TeamPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [searchQ, setSearchQ] = useState('');
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [addBusy, setAddBusy] = useState<string | null>(null);
  const [activity, setActivity] = useState<AuditEvent[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteMsg, setInviteMsg] = useState('');

  const load = async () => {
    try {
      const res = await fetch('/api/admin/permissions');
      if (!res.ok) {
        setError('Unable to load the team.');
        return;
      }
      const data = await res.json();
      setMembers(data.members || []);
    } catch {
      setError('Unable to load the team.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const post = async (payload: Record<string, unknown>) => {
    const res = await fetch('/api/admin/permissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const b = await res.json().catch(() => ({}));
      throw new Error(b.error || 'Update failed');
    }
  };

  const togglePermission = async (member: Member, key: string) => {
    setError('');
    setBusy(`${member.id}:${key}`);
    try {
      await post({
        action: member.permissions.includes(key) ? 'revoke' : 'grant',
        userId: member.id,
        permissionKey: key,
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setBusy(null);
    }
  };

  const toggleSuper = async (member: Member) => {
    setError('');
    setBusy(`${member.id}:super`);
    try {
      await post({ action: 'set_super_admin', userId: member.id, value: !member.super_admin });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setBusy(null);
    }
  };

  const searchUsers = async (q: string) => {
    if (q.trim().length < 2) {
      setCandidates([]);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(`/api/admin/permissions?q=${encodeURIComponent(q.trim())}`);
      if (res.ok) {
        const data = await res.json();
        setCandidates(data.results || []);
      }
    } catch {
      setCandidates([]);
    } finally {
      setSearching(false);
    }
  };

  const addMember = async (cand: Candidate) => {
    setError('');
    setAddBusy(cand.id);
    try {
      // Adds them to the team by granting their first permission (content.films);
      // the super_admin can refine access via the checkboxes once they appear below.
      await post({ action: 'grant', userId: cand.id, permissionKey: 'content.films' });
      setSearchQ('');
      setCandidates([]);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setAddBusy(null);
    }
  };

  const inviteAdmin = async () => {
    setError('');
    setInviteMsg('');
    const email = inviteEmail.trim().toLowerCase();
    if (!email) { setError('Enter an email to invite'); return; }
    setInviteBusy(true);
    try {
      const res = await fetch('/api/admin/permissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'invite_admin', email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Invite failed');
      setInviteMsg(data.created ? `Invited ${email} as an admin` : `${email} already had an account — promoted to admin`);
      setInviteEmail('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invite failed');
    } finally {
      setInviteBusy(false);
    }
  };

  const loadActivity = async () => {
    setActivityLoading(true);
    try {
      const res = await fetch('/api/admin/audit?limit=25');
      if (res.ok) {
        const data = await res.json();
        setActivity(data.events || []);
      }
    } catch {
      // best-effort
    } finally {
      setActivityLoading(false);
    }
  };

  useEffect(() => { loadActivity(); }, []);

  const name = (m: Member) => m.display_name || m.email || m.id.slice(0, 8);

  return (
    <div style={{ minHeight: '100vh', background: 't.bg', color: 't.text', fontFamily: "'Hanken Grotesk', sans-serif", padding: 32 }}>
      <div style={{ maxWidth: 880, margin: '0 auto' }}>
        <Link href="/admin" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, color: alpha(p.newsprint, 0.4), textDecoration: 'none', marginBottom: 20 }}>
          <ArrowLeft size={14} /> Admin
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <ShieldCheck size={22} color="t.accent" />
          <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 26, margin: 0 }}>Team &amp; Access</h2>
        </div>
        <p style={{ fontSize: 13, color: alpha(p.newsprint, 0.4), margin: '0 0 28px' }}>
          Grant or revoke per-item admin access. Super admins bypass every permission and are the only accounts that can manage this screen.
        </p>

        <div style={{ border: '1px solid rgba(255,255,255,0.08)', background: 't.card', borderRadius: 8, padding: '16px 20px', marginBottom: 24 }}>
          <div style={{ fontSize: 9, letterSpacing: '0.16em', color: 't.accent', textTransform: 'uppercase', fontWeight: 600, marginBottom: 10 }}>Add a member</div>
          <form onSubmit={(e) => { e.preventDefault(); searchUsers(searchQ); }} style={{ display: 'flex', gap: 8 }}>
            <input
              value={searchQ}
              onChange={(e) => { setSearchQ(e.target.value); if (!e.target.value.trim()) setCandidates([]); }}
              placeholder="Search by email or name…"
              aria-label="Search users to add"
              style={{ flex: 1, padding: '10px 12px', background: 't.bg', color: 't.text', border: '1px solid alpha(p.smoke,0.3)', fontSize: 13, outline: 'none', fontFamily: "'Hanken Grotesk', sans-serif" }}
            />
            <button type="submit" disabled={searching} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '0 16px', background: 't.accent', border: '1px solid t.accent', color: 't.bg', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer' }}>
              <Search size={14} /> Search
            </button>
          </form>
          <div style={{ fontSize: 10, color: alpha(p.newsprint, 0.35), marginTop: 8 }}>
            Adding grants Films access to start — refine once they appear below.
          </div>
          {candidates.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 12 }}>
              {candidates.map((c) => (
                <div key={c.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '8px 12px', border: '1px solid rgba(255,255,255,0.06)', background: 't.bg' }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{c.display_name || c.email || c.id.slice(0, 8)}</div>
                    <div style={{ fontSize: 10, color: alpha(p.newsprint, 0.35), fontFamily: "'IBM Plex Mono', monospace" }}>{c.email}</div>
                  </div>
                  <button onClick={() => addMember(c)} disabled={addBusy === c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', background: 'transparent', border: '1px solid p.protest', color: p.protest, fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer' }}>
                    <UserPlus size={13} /> Add
                  </button>
                </div>
              ))}
            </div>
          )}
          {searching && <div style={{ fontSize: 11, color: alpha(p.newsprint, 0.35), marginTop: 10 }}>Searching…</div>}
        </div>

        <div style={{ border: '1px solid rgba(255,255,255,0.08)', background: 't.card', borderRadius: 8, padding: '16px 20px', marginBottom: 24 }}>
          <div style={{ fontSize: 9, letterSpacing: '0.16em', color: 't.accent', textTransform: 'uppercase', fontWeight: 600, marginBottom: 10 }}>Invite an admin by email</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && inviteAdmin()}
              placeholder="admin@example.com"
              aria-label="Email to invite as an admin"
              style={{ flex: 1, padding: '10px 12px', background: 't.bg', color: 't.text', border: '1px solid alpha(p.smoke,0.3)', fontSize: 13, outline: 'none', fontFamily: "'Hanken Grotesk', sans-serif" }}
            />
            <button onClick={inviteAdmin} disabled={inviteBusy} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '0 16px', background: 't.accent', border: '1px solid t.accent', color: 't.bg', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', cursor: 'pointer' }}>
              <UserPlus size={14} /> {inviteBusy ? '…' : 'Invite'}
            </button>
          </div>
          <div style={{ fontSize: 10, color: alpha(p.newsprint, 0.35), marginTop: 8 }}>
            Creates an account + admin access for someone new; promotes an existing user to super admin.
          </div>
          {inviteMsg && <div style={{ marginTop: 10, fontSize: 12, color: p.protest }}>{inviteMsg}</div>}
        </div>

        {error && (
          <div style={{ fontSize: 12, color: '#E05555', background: 'rgba(224,85,85,0.08)', border: '1px solid rgba(224,85,85,0.2)', padding: '10px 14px', marginBottom: 18 }}>
            {error}
          </div>
        )}

        {loading ? (
          <div style={{ fontSize: 13, color: alpha(p.newsprint, 0.4) }}>Loading…</div>
        ) : members.length === 0 ? (
          <div style={{ border: '1px dashed rgba(255,255,255,0.1)', padding: '48px 32px', textAlign: 'center', color: alpha(p.newsprint, 0.3), fontSize: 13 }}>
            No team members yet.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {members.map((m) => (
              <div key={m.id} style={{ border: '1px solid rgba(255,255,255,0.08)', background: 't.card', borderRadius: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{name(m)}</div>
                    <div style={{ fontSize: 11, color: alpha(p.newsprint, 0.35), fontFamily: "'IBM Plex Mono', monospace" }}>{m.email || m.id.slice(0, 8)}</div>
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', color: m.super_admin ? 't.accent' : alpha(p.newsprint, 0.4), cursor: 'pointer' }}>
                    Super admin
                    <input
                      type="checkbox"
                      checked={m.super_admin}
                      disabled={busy === `${m.id}:super`}
                      onChange={() => toggleSuper(m)}
                      aria-label={`Super admin for ${name(m)}`}
                      style={{ width: 16, height: 16, accentColor: 't.accent', cursor: 'pointer' }}
                    />
                  </label>
                </div>

                {m.super_admin ? (
                  <div style={{ padding: '14px 20px', fontSize: 12, color: alpha(p.newsprint, 0.4) }}>
                    Full access — super admin sees every page and manages this screen.
                  </div>
                ) : (
                  <div style={{ padding: '8px 20px 18px' }}>
                    {ADMIN_CATEGORIES.map((cat) => (
                      <div key={cat.key} style={{ marginTop: 12 }}>
                        <div style={{ fontSize: 9, letterSpacing: '0.16em', color: 't.accent', textTransform: 'uppercase', fontWeight: 600, marginBottom: 8 }}>
                          {categoryLabel(cat.key)}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '6px 12px' }}>
                          {cat.permissions.map((key) => {
                            const checked = m.permissions.includes(key);
                            const keyBusy = busy === `${m.id}:${key}`;
                            return (
                              <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: checked ? 't.text' : alpha(p.newsprint, 0.5), cursor: 'pointer' }}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={keyBusy}
                                  onChange={() => togglePermission(m, key)}
                                  aria-label={`${key} for ${name(m)}`}
                                  style={{ width: 15, height: 15, accentColor: p.protest, cursor: 'pointer' }}
                                />
                                {key}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div style={{ marginTop: 32 }}>
          <div style={{ fontSize: 9, letterSpacing: '0.16em', color: 't.accent', textTransform: 'uppercase', fontWeight: 600, marginBottom: 12 }}>Recent activity</div>
          {activityLoading ? (
            <div style={{ fontSize: 12, color: alpha(p.newsprint, 0.4) }}>Loading…</div>
          ) : activity.length === 0 ? (
            <div style={{ fontSize: 12, color: alpha(p.newsprint, 0.3) }}>No activity yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {activity.map((a) => (
                <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px', border: '1px solid rgba(255,255,255,0.06)', background: 't.card', fontSize: 12 }}>
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, color: p.protest, minWidth: 92 }}>{new Date(a.created_at).toLocaleString()}</span>
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: 't.text' }}>{a.action}</span>
                  <span style={{ color: alpha(p.newsprint, 0.35), flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.entity}{a.entity_id ? ` ${a.entity_id}` : ''}</span>
                  <span style={{ color: alpha(p.newsprint, 0.5) }}>{a.actor}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


